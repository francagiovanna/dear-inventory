import { prisma } from '../config/prisma.js';

// Conta só os produtos ativos da categoria
const comContagem = { _count: { select: { produtos: { where: { ativo: true } } } } };

const mapear = (categoria) => {
  if (!categoria) return categoria;
  const { _count, ...resto } = categoria;
  return { ...resto, produtosAtivos: _count.produtos };
};

export const categoriaRepository = {
  async listar({ busca, ativa } = {}) {
    const categorias = await prisma.categoria.findMany({
      where: {
        ...(ativa !== undefined && { ativa }),
        ...(busca && { OR: [{ nome: { contains: busca } }, { descricao: { contains: busca } }] }),
      },
      include: comContagem,
      orderBy: { nome: 'asc' },
    });
    return categorias.map(mapear);
  },

  async buscarPorId(id) {
    return mapear(await prisma.categoria.findUnique({ where: { id }, include: comContagem }));
  },

  // A collation utf8mb4_unicode_ci ignora maiúsculas/minúsculas e acentos
  buscarPorNome(nome) {
    return prisma.categoria.findFirst({ where: { nome } });
  },

  async criar(data) {
    return mapear(await prisma.categoria.create({ data, include: comContagem }));
  },

  async atualizar(id, data) {
    return mapear(await prisma.categoria.update({ where: { id }, data, include: comContagem }));
  },

  contarProdutosAtivos(categoriaId) {
    return prisma.produto.count({ where: { categoriaId, ativo: true } });
  },
};