import { prisma } from '../config/prisma.js';

export const alertaRepository = {
  // RF-41: não repete o alerta enquanto houver um de estoque baixo ainda não lido para o produto.
  // "db" pode ser a transação (tx).
  async criarEstoqueBaixoSeNaoExiste(db = prisma, produto, saldo) {
    const existente = await db.alerta.findFirst({
      where: { tipo: 'ESTOQUE_BAIXO', produtoId: produto.id, lido: false },
      select: { id: true },
    });
    if (existente) return null;

    return db.alerta.upsert({
      where: { chaveDedupe: `ESTOQUE_BAIXO:${produto.id}` },
      update: {},
      data: {
        tipo: 'ESTOQUE_BAIXO',
        produtoId: produto.id,
        chaveDedupe: `ESTOQUE_BAIXO:${produto.id}`,
        mensagem: `Estoque baixo: ${produto.nome} (${saldo} ${produto.unidade}, mínimo ${produto.estoqueMinimo})`.slice(0, 255),
      },
      create: {
        tipo: 'ESTOQUE_BAIXO', produtoId: produto.id, chaveDedupe: `ESTOQUE_BAIXO:${produto.id}`,
        mensagem: `Estoque baixo: ${produto.nome} (${saldo} ${produto.unidade}, mínimo ${produto.estoqueMinimo})`.slice(0, 255),
      },
    });
  },
  criarSeNaoExiste(data, db = prisma) {
    return db.alerta.upsert({ where: { chaveDedupe: data.chaveDedupe }, update: {}, create: data });
  },
  async sincronizar() {
    const [produtos, despesas] = await Promise.all([
      prisma.produto.findMany({ where: { ativo: true }, include: { categoria: { select: { id: true, nome: true } } } }),
      prisma.despesa.findMany({ where: { situacao: 'PENDENTE', cancelada: false }, select: { id: true, descricao: true, vencimento: true, valor: true } }),
    ]);
    return { produtos, despesas };
  },
  listar({ tipos, lido, skip, take }) {
    return prisma.alerta.findMany({ where: { tipo: { in: tipos }, ...(lido !== undefined && { lido }) }, include: { produto: { select: { id: true, codigo: true, nome: true } }, despesa: { select: { id: true, descricao: true, vencimento: true } } }, orderBy: [{ lido: 'asc' }, { criadoEm: 'desc' }, { id: 'desc' }], skip, take });
  },
  contar({ tipos, lido }) { return prisma.alerta.count({ where: { tipo: { in: tipos }, ...(lido !== undefined && { lido }) } }); },
  async buscar(id) { return prisma.alerta.findUnique({ where: { id } }); },
  async marcarLido(id) { return prisma.alerta.updateMany({ where: { id, lido: false }, data: { lido: true } }); },
};
