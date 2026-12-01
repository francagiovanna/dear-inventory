import { auditoriaRepository } from '../repositories/auditoria.repository.js';
import { resolverPeriodo } from '../utils/periodo.js';

export const auditoriaService = {
  // Exemplo: registrar({ usuarioId, acao: 'CRIAR_USUARIO', entidade: 'usuario', entidadeId: 5, detalhes: {...}, ip })
  // Passe "tx" quando estiver dentro de prisma.$transaction para gravar na mesma transação.
  registrar({ usuarioId = null, acao, entidade, entidadeId = null, detalhes = null, ip = null }, tx) {
    return auditoriaRepository.criar(
      { usuarioId, acao, entidade, entidadeId, detalhes, ip },
      tx
    );
  },
  async listar(filtros) {
    const periodo = filtros.inicio || filtros.fim ? resolverPeriodo(filtros) : {};
    const r = await auditoriaRepository.listar({ ...filtros, ...periodo, skip: (filtros.pagina - 1) * filtros.limite, take: filtros.limite });
    return { dados: r.dados, paginacao: { pagina: filtros.pagina, limite: filtros.limite, total: r.total, totalPaginas: Math.ceil(r.total / filtros.limite) } };
  },
};
