import { Router } from 'express';
import { z } from 'zod';
import { relatorioController as c } from '../controllers/relatorio.controller.js';
import { PERMISSOES } from '../config/permissoes.js';
import { auth } from '../middlewares/auth.js';
import { authorize } from '../middlewares/authorize.js';
import { validate } from '../middlewares/validate.js';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { dataISO } from '../validators/common.validator.js';
import { CATEGORIAS_DESPESA } from '../config/financeiro.js';

const router = Router();
const query = z.object({ inicio: dataISO('O início').optional(), fim: dataISO('O fim').optional(), categoriaId: z.coerce.number().int().positive().optional(), categoria: z.enum(CATEGORIAS_DESPESA).optional(), tipo: z.enum(['VENDA', 'DESCARTE', 'PERDA', 'DEVOLUCAO', 'AJUSTE']).optional(), pagina: z.coerce.number().int().min(1).default(1), limite: z.coerce.number().int().min(1).max(100).default(50), ordenarPor: z.enum(['dataEntrada', 'dataSaida', 'quantidade', 'tipo', 'id', 'codigo', 'nome', 'estoqueAtual', 'custo', 'categoria']).optional(), ordem: z.enum(['asc', 'desc']).default('desc') }).refine((q) => Boolean(q.inicio) === Boolean(q.fim), { path: ['fim'], message: 'Informe início e fim juntos' }).refine((q) => !q.inicio || q.inicio <= q.fim, { path: ['fim'], message: 'O fim deve ser igual ou posterior ao início' });
router.use(auth);
const all = authorize(...PERMISSOES.relatorios.estoque);
const financeiro = authorize(...PERMISSOES.relatorios.financeiro);
for (const nome of ['entradas', 'saidas', 'estoque']) router.get(`/${nome}`, all, validate(query, 'query'), h(c[nome]));
for (const nome of ['financeiro', 'lucro']) router.get(`/${nome}`, financeiro, validate(query, 'query'), h(c[nome]));
export default router;
