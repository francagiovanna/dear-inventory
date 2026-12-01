import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { CHAVE_DIAS_ALERTA_COBRANCA, DIAS_ALERTA_COBRANCA_PADRAO } from '../config/financeiro.js';
import { isoParaDate } from '../utils/dates.js';

const incluirUsuario = { usuario: { select: { id: true, nome: true } } };

// Whitelist de ordenação (o Zod já restringe; aqui é a segunda trava)
const ORDENAVEIS = {
  vencimento: 'vencimento',
  valor: 'valor',
  descricao: 'descricao',
  dataLancamento: 'dataLancamento',
  dataPagamento: 'dataPagamento',
  situacao: 'situacao',
  categoria: 'categoria',
};

const texto = (v) => (v == null ? '0' : String(v));

// Filtros da listagem. Cada condição vai em AND para não se sobrescreverem.
function montarWhere(f, hoje) {
  const e = [];
  if (!f.incluirCanceladas) e.push({ cancelada: false });
  if (f.situacao) e.push({ situacao: f.situacao });
  if (f.categoria) e.push({ categoria: f.categoria });
  if (f.busca) e.push({ descricao: { contains: f.busca } });
  if (f.inicio) e.push({ vencimento: { gte: isoParaDate(f.inicio) } });
  if (f.fim) e.push({ vencimento: { lte: isoParaDate(f.fim) } });
  if (f.vencidas) {
    e.push({ situacao: 'PENDENTE' }, { cancelada: false }, { vencimento: { lt: isoParaDate(hoje) } });
  }
  return { AND: e };
}

export const financeiroRepository = {
  transacao(fn) {
    return prisma.$transaction(fn, { maxWait: 5000, timeout: 15000 });
  },

  criar(tx, data) {
    return tx.despesa.create({ data, include: incluirUsuario });
  },

  buscarPorId(id, db = prisma) {
    return db.despesa.findUnique({ where: { id }, include: incluirUsuario });
  },

  // Os "updateMany" com o estado no WHERE impedem processar a mesma despesa duas vezes
  // (pagamento duplo, editar depois de pagar etc.). Devolvem as linhas alteradas (0 = outra requisição chegou antes).
  async atualizarSePendente(tx, id, data) {
    const r = await tx.despesa.updateMany({ where: { id, situacao: 'PENDENTE', cancelada: false }, data });
    return r.count;
  },

  async pagarSePendente(tx, id, { dataPagamento }) {
    const r = await tx.despesa.updateMany({
      where: { id, situacao: 'PENDENTE', cancelada: false },
      data: { situacao: 'PAGA', dataPagamento },
    });
    return r.count;
  },

  async reabrirSePaga(tx, id) {
    const r = await tx.despesa.updateMany({
      where: { id, situacao: 'PAGA', cancelada: false },
      data: { situacao: 'PENDENTE', dataPagamento: null },
    });
    return r.count;
  },

  async cancelarSePendente(tx, id, { justificativa }) {
    const r = await tx.despesa.updateMany({
      where: { id, situacao: 'PENDENTE', cancelada: false },
      data: { cancelada: true, canceladaEm: new Date(), justificativaCancelamento: justificativa },
    });
    return r.count;
  },

  // RF-25
  async listar(filtros, hoje, { skip, take }) {
    const where = montarWhere(filtros, hoje);
    const campo = ORDENAVEIS[filtros.ordenarPor] ?? 'vencimento';
    const [total, dados] = await prisma.$transaction([
      prisma.despesa.count({ where }),
      prisma.despesa.findMany({
        where,
        include: incluirUsuario,
        orderBy: [{ [campo]: filtros.ordem }, { id: 'desc' }],
        skip,
        take,
      }),
    ]);
    return { total, dados };
  },

  // Totais de TODO o filtro (não só da página), somados no banco
  async totais(filtros, hoje) {
    const where = montarWhere(filtros, hoje);
    const vencidasWhere = {
      AND: [where, { situacao: 'PENDENTE' }, { cancelada: false }, { vencimento: { lt: isoParaDate(hoje) } }],
    };
    const [porSituacao, vencidas] = await prisma.$transaction([
      prisma.despesa.groupBy({ by: ['situacao'], where, _sum: { valor: true }, _count: { _all: true } }),
      prisma.despesa.aggregate({ where: vencidasWhere, _sum: { valor: true }, _count: { _all: true } }),
    ]);
    return {
      porSituacao: porSituacao.map((g) => ({
        situacao: g.situacao,
        quantidade: g._count._all,
        valor: texto(g._sum.valor),
      })),
      vencidas: { quantidade: vencidas._count._all, valor: texto(vencidas._sum.valor) },
    };
  },

  // RF-28: pendentes vencidas e a vencer até "ate". "limite" corta a lista, os totais são completos.
  async vencimentos({ hoje, ate, limite }) {
    const base = { situacao: 'PENDENTE', cancelada: false };
    const hojeD = isoParaDate(hoje);
    const vencidaWhere = { ...base, vencimento: { lt: hojeD } };
    const aVencerWhere = { ...base, vencimento: { gte: hojeD, lte: isoParaDate(ate) } };
    const ordem = [{ vencimento: 'asc' }, { id: 'asc' }];

    const [vencidas, somaVencidas, aVencer, somaAVencer] = await prisma.$transaction([
      prisma.despesa.findMany({ where: vencidaWhere, include: incluirUsuario, orderBy: ordem, take: limite }),
      prisma.despesa.aggregate({ where: vencidaWhere, _sum: { valor: true }, _count: { _all: true } }),
      prisma.despesa.findMany({ where: aVencerWhere, include: incluirUsuario, orderBy: ordem, take: limite }),
      prisma.despesa.aggregate({ where: aVencerWhere, _sum: { valor: true }, _count: { _all: true } }),
    ]);
    return {
      vencidas: { dados: vencidas, quantidade: somaVencidas._count._all, valor: texto(somaVencidas._sum.valor) },
      aVencer: { dados: aVencer, quantidade: somaAVencer._count._all, valor: texto(somaAVencer._sum.valor) },
    };
  },

  async obterDiasAlertaCobranca(db = prisma) {
    const config = await db.configuracao.findUnique({ where: { chave: CHAVE_DIAS_ALERTA_COBRANCA } });
    const dias = Number(config?.valor);
    return Number.isInteger(dias) && dias >= 0 ? dias : DIAS_ALERTA_COBRANCA_PADRAO;
  },

  // RF-26 / RF-27: somas do período feitas no banco, sem Float.
  // $queryRaw só com PARÂMETROS (${...}); os textos fixos do SQL são constantes do código.
  // "inicio"/"fim" são Date (limites do dia em São Paulo); "inicioISO"/"fimISO" são "AAAA-MM-DD" para a coluna DATE.
  async somasDoPeriodo({ inicio, fim, inicioISO, fimISO, categoria }) {
    const [saidas] = await prisma.$queryRaw(Prisma.sql`
      SELECT
        COALESCE(SUM(CASE WHEN tipo = 'VENDA' THEN quantidade * valor_unitario END), 0) AS vendas,
        COALESCE(SUM(CASE WHEN tipo = 'VENDA' THEN quantidade * custo_unitario END), 0) AS cmv,
        COALESCE(SUM(CASE WHEN tipo IN ('DESCARTE', 'PERDA') THEN quantidade * custo_unitario END), 0) AS perdas
      FROM saidas
      WHERE status = 'CONCLUIDA' AND data_saida >= ${inicio} AND data_saida <= ${fim}`);

    const [entradas] = await prisma.$queryRaw(Prisma.sql`
      SELECT COALESCE(SUM(quantidade * custo_unitario), 0) AS total
      FROM entradas
      WHERE status = 'CONCLUIDA' AND tipo = 'COMPRA' AND data_entrada >= ${inicio} AND data_entrada <= ${fim}`);

    // Despesas do período = não canceladas, por vencimento dentro do período
    const despesas = await prisma.despesa.groupBy({
      by: ['situacao'],
      where: { cancelada: false, ...(categoria && { categoria }), vencimento: { gte: isoParaDate(inicioISO), lte: isoParaDate(fimISO) } },
      _sum: { valor: true },
    });
    const soma = (situacao) => texto(despesas.find((d) => d.situacao === situacao)?._sum.valor);

    return {
      vendas: texto(saidas.vendas),
      cmv: texto(saidas.cmv),
      perdas: texto(saidas.perdas),
      entradas: texto(entradas.total),
      despesasPagas: soma('PAGA'),
      despesasPendentes: soma('PENDENTE'),
    };
  },
};
