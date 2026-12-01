import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { fimDoDia, inicioDoDia } from '../utils/dates.js';

const incluir = { produto: { select: { id: true, codigo: true, nome: true, unidade: true, custo: true, precoVenda: true, categoria: { select: { id: true, nome: true } } } }, usuario: { select: { id: true, nome: true } } };

export const relatorioRepository = {
  async entradas({ inicio, fim, categoriaId, ordenarPor = 'dataEntrada', ordem = 'desc', pagina = 1, limite = 50 }) {
    const campoOrdem = ['dataEntrada', 'quantidade', 'id'].includes(ordenarPor) ? ordenarPor : 'dataEntrada';
    const where = { status: 'CONCLUIDA', ...(categoriaId && { produto: { categoriaId } }), ...(inicio || fim ? { dataEntrada: { ...(inicio && { gte: inicioDoDia(inicio) }), ...(fim && { lte: fimDoDia(fim) }) } } : {}) };
    const condicoes = [Prisma.sql`e.status = 'CONCLUIDA'`];
    if (categoriaId) condicoes.push(Prisma.sql`p.categoria_id = ${categoriaId}`);
    if (inicio) condicoes.push(Prisma.sql`e.data_entrada >= ${inicioDoDia(inicio)}`);
    if (fim) condicoes.push(Prisma.sql`e.data_entrada <= ${fimDoDia(fim)}`);
    const [total, dados, agregados] = await Promise.all([
      prisma.entrada.count({ where }),
      prisma.entrada.findMany({ where, include: incluir, orderBy: { [campoOrdem]: ordem }, skip: (pagina - 1) * limite, take: limite }),
      prisma.$queryRaw(Prisma.sql`SELECT c.id AS categoriaId, c.nome AS categoria, COALESCE(SUM(e.quantidade), 0) AS quantidade, COALESCE(SUM(e.quantidade * e.custo_unitario), 0) AS valor FROM entradas e JOIN produtos p ON p.id = e.produto_id JOIN categorias c ON c.id = p.categoria_id WHERE ${Prisma.join(condicoes, ' AND ')} GROUP BY c.id, c.nome ORDER BY c.nome`),
    ]);
    return { total, dados, agregados };
  },
  async saidas({ inicio, fim, categoriaId, tipo, ordenarPor = 'dataSaida', ordem = 'desc', pagina = 1, limite = 50 }) {
    const campoOrdem = ['dataSaida', 'quantidade', 'tipo', 'id'].includes(ordenarPor) ? ordenarPor : 'dataSaida';
    const where = { status: 'CONCLUIDA', ...(tipo && { tipo }), ...(categoriaId && { produto: { categoriaId } }), ...(inicio || fim ? { dataSaida: { ...(inicio && { gte: inicioDoDia(inicio) }), ...(fim && { lte: fimDoDia(fim) }) } } : {}) };
    const condicoes = [Prisma.sql`s.status = 'CONCLUIDA'`];
    if (tipo) condicoes.push(Prisma.sql`s.tipo = ${tipo}`);
    if (categoriaId) condicoes.push(Prisma.sql`p.categoria_id = ${categoriaId}`);
    if (inicio) condicoes.push(Prisma.sql`s.data_saida >= ${inicioDoDia(inicio)}`);
    if (fim) condicoes.push(Prisma.sql`s.data_saida <= ${fimDoDia(fim)}`);
    const [total, dados, agregados] = await Promise.all([
      prisma.saida.count({ where }),
      prisma.saida.findMany({ where, include: incluir, orderBy: { [campoOrdem]: ordem }, skip: (pagina - 1) * limite, take: limite }),
      prisma.$queryRaw(Prisma.sql`SELECT c.id AS categoriaId, c.nome AS categoria, COALESCE(SUM(s.quantidade), 0) AS quantidade, COALESCE(SUM(CASE WHEN s.tipo = 'VENDA' THEN s.quantidade * s.valor_unitario ELSE 0 END), 0) AS vendas, COALESCE(SUM(CASE WHEN s.tipo = 'VENDA' THEN s.quantidade * s.custo_unitario ELSE 0 END), 0) AS custoVendas, COALESCE(SUM(CASE WHEN s.tipo IN ('PERDA', 'DESCARTE') THEN s.quantidade * s.custo_unitario ELSE 0 END), 0) AS perdas, COALESCE(SUM(s.quantidade * s.valor_unitario), 0) AS valor FROM saidas s JOIN produtos p ON p.id = s.produto_id JOIN categorias c ON c.id = p.categoria_id WHERE ${Prisma.join(condicoes, ' AND ')} GROUP BY c.id, c.nome ORDER BY c.nome`),
    ]);
    return { total, dados, agregados };
  },
  async saldos({ categoriaId, pagina = 1, limite = 50, ordenarPor = 'categoria', ordem = 'asc' }) {
    const where = { ativo: true, ...(categoriaId && { categoriaId }) };
    const campo = ['codigo', 'nome', 'estoqueAtual', 'custo'].includes(ordenarPor) ? ordenarPor : 'categoria';
    const orderBy = campo === 'categoria' ? [{ categoria: { nome: ordem } }, { nome: ordem }] : [{ [campo]: ordem }, { id: 'asc' }];
    const [total, dados, agregados] = await Promise.all([
      prisma.produto.count({ where }),
      prisma.produto.findMany({ where, include: { categoria: { select: { id: true, nome: true } } }, orderBy, skip: (pagina - 1) * limite, take: limite }),
      prisma.$queryRaw(Prisma.sql`SELECT c.id AS categoriaId, c.nome AS categoria, COUNT(p.id) AS produtos, COALESCE(SUM(p.estoque_atual), 0) AS unidades, COALESCE(SUM(p.estoque_atual * p.custo), 0) AS valor, SUM(CASE WHEN p.estoque_atual > 0 AND p.estoque_atual <= p.estoque_minimo THEN 1 ELSE 0 END) AS abaixoDoMinimo, SUM(CASE WHEN p.estoque_atual <= 0 THEN 1 ELSE 0 END) AS zerados FROM produtos p JOIN categorias c ON c.id = p.categoria_id WHERE p.ativo = true ${categoriaId ? Prisma.sql`AND p.categoria_id = ${categoriaId}` : Prisma.empty} GROUP BY c.id, c.nome ORDER BY c.nome`),
    ]);
    return { total, dados, agregados };
  },
};
