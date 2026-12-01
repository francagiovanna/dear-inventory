import { prisma } from '../config/prisma.js';

export const auditoriaRepository = {
  // "db" pode ser uma transação (tx) para gravar a auditoria junto com a operação
  criar(data, db = prisma) {
    return db.auditoria.create({ data });
  },
  async listar({ usuarioId, acao, entidade, inicio, fim, skip, take }) {
    const where = { ...(usuarioId && { usuarioId }), ...(acao && { acao }), ...(entidade && { entidade }), ...((inicio || fim) && { criadoEm: { ...(inicio && { gte: new Date(`${inicio}T00:00:00.000-03:00`) }), ...(fim && { lte: new Date(`${fim}T23:59:59.999-03:00`) }) } }) };
    const [total, dados] = await prisma.$transaction([
      prisma.auditoria.count({ where }),
      prisma.auditoria.findMany({ where, include: { usuario: { select: { id: true, nome: true } } }, orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }], skip, take }),
    ]);
    return { total, dados };
  },
};
