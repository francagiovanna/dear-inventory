import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { financeiroController as c } from '../controllers/financeiro.controller.js';
import { PERMISSOES } from '../config/permissoes.js';
import { auth } from '../middlewares/auth.js';
import { authorize } from '../middlewares/authorize.js';
import { validate } from '../middlewares/validate.js';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  atualizarDespesaSchema,
  criarDespesaSchema,
  justificativaSchema,
  listarDespesasQuerySchema,
  pagarDespesaSchema,
  resumoQuerySchema,
} from '../validators/financeiro.validator.js';

const router = Router();

// Perfis em config/permissoes.js: ADMIN e FINANCEIRO leem e escrevem; GERENTE só lê; reabrir só ADMIN.
router.use(auth);

const leitura = authorize(...PERMISSOES.financeiro.ler);
const escrita = authorize(...PERMISSOES.financeiro.escrever);
const reabre = authorize(...PERMISSOES.financeiro.reabrir);
const id = validate(idParamSchema, 'params');

const limiteEscrita = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { erro: 'Muitas operações em pouco tempo. Aguarde um instante.', codigo: 'MUITAS_REQUISICOES' },
});

// ---- consultas
router.get('/categorias', leitura, h(c.listarCategorias));
router.get('/despesas', leitura, validate(listarDespesasQuerySchema, 'query'), h(c.listarDespesas));
router.get('/despesas/:id', leitura, id, h(c.buscarDespesa));
router.get('/vencimentos', leitura, h(c.vencimentos));
router.get('/resumo', leitura, validate(resumoQuerySchema, 'query'), h(c.resumo));

// ---- escrita (auditada)
router.post('/despesas', limiteEscrita, escrita, validate(criarDespesaSchema), h(c.criarDespesa));
router.patch('/despesas/:id', limiteEscrita, escrita, id, validate(atualizarDespesaSchema), h(c.editarDespesa));
router.patch('/despesas/:id/pagar', limiteEscrita, escrita, id, validate(pagarDespesaSchema), h(c.pagarDespesa));
router.post('/despesas/:id/reabrir', limiteEscrita, reabre, id, validate(justificativaSchema), h(c.reabrirDespesa));
router.post('/despesas/:id/cancelar', limiteEscrita, escrita, id, validate(justificativaSchema), h(c.cancelarDespesa));

export default router;