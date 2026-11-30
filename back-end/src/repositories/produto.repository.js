import { prisma } from '../config/prisma.js';

const incluirCategoria = { categoria: { select: { id: true, nome: true } } };

export const produtoRepository = {
  async listar({ busca, categoriaId, ativo, pagina, limite, ordenarPor, ordem }) {
    const where = {
      ...(ativo !== undefined && { ativo }),
      ...(categoriaId && { categoriaId }),
      ...(busca && { OR: [{ nome: { contains: busca } }, { codigo: { contains: busca } }] }),
    };

    // "ordenarPor" já vem restrito a uma lista pelo validator
    const [total, dados] = await prisma.$transaction([
      prisma.produto.count({ where }),
      prisma.produto.findMany({
        where,
        include: incluirCategoria,
        orderBy: { [ordenarPor]: ordem },
        skip: (pagina - 1) * limite,
        take: limite,
      }),
    ]);
    return { total, dados };
  },

  buscarPorId(id) {
    return prisma.produto.findUnique({ where: { id }, include: incluirCategoria });
  },

  buscarPorCodigo(codigo, excetoId) {
    return prisma.produto.findFirst({
      where: { codigo, ...(excetoId && { id: { not: excetoId } }) },
      select: { id: true },
    });
  },

  buscarPorNome(nome, excetoId) {
    return prisma.produto.findFirst({
      where: { nome, ...(excetoId && { id: { not: excetoId } }) },
      select: { id: true },
    });
  },

  criar(data) {
    return prisma.produto.create({ data, include: incluirCategoria });
  },

  atualizar(id, data) {
    return prisma.produto.update({ where: { id }, data, include: incluirCategoria });
  },

  excluir(id) {
    return prisma.produto.delete({ where: { id } });
  },

  // RF-09 / RN-11: produto com qualquer entrada ou saída tem histórico
  async temMovimentacao(produtoId) {
    const [entrada, saida] = await Promise.all([
      prisma.entrada.findFirst({ where: { produtoId }, select: { id: true } }),
      prisma.saida.findFirst({ where: { produtoId }, select: { id: true } }),
    ]);
    return Boolean(entrada || saida);
  },
};