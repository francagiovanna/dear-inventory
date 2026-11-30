import { prisma } from '../config/prisma.js';
import { fimDoDia, inicioDoDia } from '../utils/dates.js';

const incluirMovimentacao = {
  produto: { select: { id: true, codigo: true, nome: true, unidade: true } },
  usuario: { select: { id: true, nome: true } },
  estornadaPor: { select: { id: true, nome: true } },
};
const incluirSaida = { ...incluirMovimentacao, autorizadaPor: { select: { id: true, nome: true } } };

const bool = (v) => v === true || Number(v) === 1;

// Filtros comuns de histórico. "campoData" é dataEntrada ou dataSaida.
function montarWhere(f, campoData) {
  return {
    ...(f.produtoId && { produtoId: f.produtoId }),
    ...(f.usuarioId && { usuarioId: f.usuarioId }),
    ...(f.status && { status: f.status }),
    ...(f.categoriaId && { produto: { categoriaId: f.categoriaId } }),
    ...((f.inicio || f.fim) && {
      [campoData]: {
        ...(f.inicio && { gte: inicioDoDia(f.inicio) }),
        ...(f.fim && { lte: fimDoDia(f.fim) }),
      },
    }),
  };
}

export const estoqueRepository = {
  // Toda operação que muda saldo roda aqui dentro (RNF-05)
  transacao(fn) {
    return prisma.$transaction(fn, { maxWait: 5000, timeout: 15000 });
  },

  // Trava a linha do produto até o fim da transação (SELECT ... FOR UPDATE) e devolve valores atuais.
  // Operações no mesmo produto passam a ser sequenciais, então o saldo lido não muda até o commit.
  async travarProduto(tx, id) {
    const linhas = await tx.$queryRaw`
      SELECT id, codigo, nome, unidade, ativo,
             controla_validade AS controlaValidade,
             custo, preco_venda AS precoVenda,
             estoque_atual AS estoqueAtual, estoque_minimo AS estoqueMinimo
      FROM produtos WHERE id = ${id} FOR UPDATE`;
    if (linhas.length === 0) return null;
    const p = linhas[0];
    return {
      id: Number(p.id),
      codigo: p.codigo,
      nome: p.nome,
      unidade: p.unidade,
      ativo: bool(p.ativo),
      controlaValidade: bool(p.controlaValidade),
      custo: String(p.custo),
      precoVenda: String(p.precoVenda),
      estoqueAtual: String(p.estoqueAtual),
      estoqueMinimo: String(p.estoqueMinimo),
    };
  },

  // Baixa condicional: só executa se ainda houver saldo. Devolve quantas linhas mudaram (0 = sem saldo).
  async baixarSaldo(tx, produtoId, quantidade) {
    const r = await tx.produto.updateMany({
      where: { id: produtoId, estoqueAtual: { gte: quantidade } },
      data: { estoqueAtual: { decrement: quantidade } },
    });
    return r.count;
  },

  async acrescentarSaldo(tx, produtoId, quantidade) {
    await tx.produto.update({
      where: { id: produtoId },
      data: { estoqueAtual: { increment: quantidade } },
    });
  },

  async atualizarCusto(tx, produtoId, custo) {
    await tx.produto.update({ where: { id: produtoId }, data: { custo } });
  },

  criarEntrada(tx, data) {
    return tx.entrada.create({ data, include: incluirMovimentacao });
  },

  criarSaida(tx, data) {
    return tx.saida.create({ data, include: incluirSaida });
  },

  buscarEntrada(id, db = prisma) {
    return db.entrada.findUnique({ where: { id }, include: incluirMovimentacao });
  },

  buscarSaida(id, db = prisma) {
    return db.saida.findUnique({ where: { id }, include: incluirSaida });
  },

  // Os "updateMany" com status no WHERE impedem processar a mesma movimentação duas vezes.
  // Devolvem a quantidade de linhas alteradas (0 = outra requisição chegou primeiro).
  async marcarEntradaEstornada(tx, id, { usuarioId, justificativa }) {
    const r = await tx.entrada.updateMany({
      where: { id, status: 'CONCLUIDA' },
      data: {
        status: 'ESTORNADA',
        estornadaEm: new Date(),
        estornadaPorId: usuarioId,
        justificativaEstorno: justificativa,
      },
    });
    return r.count;
  },

  async marcarSaidaEstornada(tx, id, { usuarioId, justificativa }) {
    const r = await tx.saida.updateMany({
      where: { id, status: 'CONCLUIDA' },
      data: {
        status: 'ESTORNADA',
        estornadaEm: new Date(),
        estornadaPorId: usuarioId,
        justificativaEstorno: justificativa,
      },
    });
    return r.count;
  },

  // saldoApos só é preenchido aqui, quando a saída pendente é autorizada (A1)
  async concluirSaidaPendente(tx, id, { autorizadaPorId, custoUnitario, saldoApos }) {
    const r = await tx.saida.updateMany({
      where: { id, status: 'PENDENTE' },
      data: { status: 'CONCLUIDA', autorizadaPorId, custoUnitario, saldoApos, dataSaida: new Date() },
    });
    return r.count;
  },

  // Recusa reaproveita os campos de estorno (quem, quando e por quê)
  async recusarSaidaPendente(tx, id, { usuarioId, motivo }) {
    const r = await tx.saida.updateMany({
      where: { id, status: 'PENDENTE' },
      data: {
        status: 'RECUSADA',
        estornadaEm: new Date(),
        estornadaPorId: usuarioId,
        justificativaEstorno: motivo,
      },
    });
    return r.count;
  },

  // Entradas válidas dos produtos, para descobrir os lotes que ainda estão no estoque
  entradasConcluidas(db = prisma, produtoIds) {
    return db.entrada.findMany({
      where: { produtoId: { in: produtoIds }, status: 'CONCLUIDA' },
      select: { id: true, produtoId: true, quantidade: true, lote: true, validade: true },
    });
  },

  async obterDiasAlertaVencimento(db = prisma) {
    const config = await db.configuracao.findUnique({ where: { chave: 'DIAS_ALERTA_VENCIMENTO' } });
    const dias = Number(config?.valor);
    return Number.isInteger(dias) && dias >= 0 ? dias : 30;
  },

  // RF-18 / RF-20
  async listarSaldos({ busca, categoriaId, ativo, situacao, pagina, limite, ordenarPor, ordem }) {
    const minimo = prisma.produto.fields.estoqueMinimo; // compara coluna com coluna
    const where = {
      ...(ativo !== undefined && { ativo }),
      ...(categoriaId && { categoriaId }),
      ...(busca && { OR: [{ nome: { contains: busca } }, { codigo: { contains: busca } }] }),
      ...(situacao === 'ZERADO' && { estoqueAtual: { lte: 0 } }),
      ...(situacao === 'BAIXO' && { estoqueAtual: { gt: 0, lte: minimo } }),
      ...(situacao === 'OK' && { estoqueAtual: { gt: minimo } }),
    };

    const [total, dados] = await prisma.$transaction([
      prisma.produto.count({ where }),
      prisma.produto.findMany({
        where,
        include: { categoria: { select: { id: true, nome: true } } },
        orderBy: { [ordenarPor]: ordem },
        skip: (pagina - 1) * limite,
        take: limite,
      }),
    ]);
    return { total, dados };
  },

  produtosComValidadeEmEstoque() {
    return prisma.produto.findMany({
      where: { ativo: true, controlaValidade: true, estoqueAtual: { gt: 0 } },
      include: { categoria: { select: { id: true, nome: true } } },
      orderBy: { nome: 'asc' },
    });
  },

  // RF-19: "skip/take" permitem juntar entradas e saídas em uma única linha do tempo
  async listarEntradas(filtros, { skip, take }) {
    const where = montarWhere(filtros, 'dataEntrada');
    const [total, dados] = await prisma.$transaction([
      prisma.entrada.count({ where }),
      prisma.entrada.findMany({
        where,
        include: incluirMovimentacao,
        orderBy: [{ dataEntrada: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
    ]);
    return { total, dados };
  },

  async listarSaidas(filtros, { skip, take }) {
    const where = {
      ...montarWhere(filtros, 'dataSaida'),
      ...(filtros.tipoSaida && { tipo: filtros.tipoSaida }),
    };
    const [total, dados] = await prisma.$transaction([
      prisma.saida.count({ where }),
      prisma.saida.findMany({
        where,
        include: incluirSaida,
        orderBy: [{ dataSaida: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
    ]);
    return { total, dados };
  },
};