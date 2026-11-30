import { prisma } from '../config/prisma.js';

// Campos devolvidos ao cliente. NUNCA inclui senhaHash.
const select = {
  id: true,
  nome: true,
  cargo: true,
  login: true,
  perfil: true,
  ativo: true,
  ultimoLogin: true,
  criadoEm: true,
  atualizadoEm: true,
};

export const usuarioRepository = {
  buscarPorId(id) {
    return prisma.usuario.findUnique({ where: { id }, select });
  },

  // Traz o registro completo (com senhaHash e controle de bloqueio). Uso interno.
  buscarPorIdComSenha(id) {
    return prisma.usuario.findUnique({ where: { id } });
  },

  buscarPorLogin(login) {
    return prisma.usuario.findUnique({ where: { login } });
  },

  // No MySQL o "contains" já ignora maiúsculas/minúsculas pela collation (não usar "mode")
  listar({ busca, perfil, ativo } = {}) {
    return prisma.usuario.findMany({
      where: {
        ...(perfil && { perfil }),
        ...(ativo !== undefined && { ativo }),
        ...(busca && {
          OR: [
            { nome: { contains: busca } },
            { login: { contains: busca } },
            { cargo: { contains: busca } },
          ],
        }),
      },
      select,
      orderBy: { nome: 'asc' },
    });
  },

  criar(data) {
    return prisma.usuario.create({ data, select });
  },

  atualizar(id, data) {
    return prisma.usuario.update({ where: { id }, data, select });
  },

  contarAdminsAtivos() {
    return prisma.usuario.count({ where: { perfil: 'ADMIN', ativo: true } });
  },

  // A3: incremento ATÔMICO no banco (UPDATE ... SET tentativas = tentativas + 1).
  // Requisições paralelas não "perdem" tentativas, então não dá para furar o bloqueio.
  // Devolve { bloqueado, tentativas }.
  async registrarFalhaLogin(id, { maxTentativas, bloqueioMinutos }) {
    const { tentativasLogin } = await prisma.usuario.update({
      where: { id },
      data: { tentativasLogin: { increment: 1 } },
      select: { tentativasLogin: true },
    });

    if (tentativasLogin < maxTentativas) {
      return { bloqueado: false, tentativas: tentativasLogin };
    }

    // Atingiu o limite: bloqueia e zera o contador. O "gte" no WHERE faz isso uma única vez.
    await prisma.usuario.updateMany({
      where: { id, tentativasLogin: { gte: maxTentativas } },
      data: { tentativasLogin: 0, bloqueadoAte: new Date(Date.now() + bloqueioMinutos * 60000) },
    });
    return { bloqueado: true, tentativas: tentativasLogin };
  },

  // Só conclui o login se a conta NÃO estiver bloqueada neste instante.
  // Fecha a corrida em que a senha certa chega junto com o bloqueio. Devolve true/false.
  async registrarLoginSucesso(id) {
    const r = await prisma.usuario.updateMany({
      where: { id, OR: [{ bloqueadoAte: null }, { bloqueadoAte: { lte: new Date() } }] },
      data: { tentativasLogin: 0, bloqueadoAte: null, ultimoLogin: new Date() },
    });
    return r.count === 1;
  },
};