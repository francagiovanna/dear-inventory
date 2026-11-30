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

    return db.alerta.create({
      data: {
        tipo: 'ESTOQUE_BAIXO',
        produtoId: produto.id,
        mensagem: `Estoque baixo: ${produto.nome} (${saldo} ${produto.unidade}, mínimo ${produto.estoqueMinimo})`.slice(0, 255),
      },
    });
  },
};