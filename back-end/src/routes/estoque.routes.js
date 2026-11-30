import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { estoqueController as c } from '../controllers/estoque.controller.js';
import { auth } from '../middlewares/auth.js';
import { PERMISSOES } from '../config/permissoes.js';
import { authorize } from '../middlewares/authorize.js';
import { validate } from '../middlewares/validate.js';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  ajusteSchema,
  criarEntradaSchema,
  criarSaidaSchema,
  estornoSchema,
  listarSaldosQuerySchema,
  movimentacoesQuerySchema,
  recusarSaidaSchema,
} from '../validators/estoque.validator.js';

const router = Router();

// Perfis definidos em config/permissoes.js
// Consultar: qualquer perfil logado (Financeiro consulta saldo e valores).
// Movimentar, estornar e ajustar: ADMIN e GERENTE. Autorizar/recusar saída: ADMIN e GERENTE.
router.use(auth);

const consulta = authorize(...PERMISSOES.estoque.ler);
const movimenta = authorize(...PERMISSOES.estoque.escrever);
const autoriza = authorize(...PERMISSOES.estoque.autorizar);
const id = validate(idParamSchema, 'params');

// Freio contra automação e duplo clique em massa nas rotas que gravam
const limiteEscrita = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { erro: 'Muitas operações em pouco tempo. Aguarde um instante.', codigo: 'MUITAS_REQUISICOES' },
});

// ---- consultas
router.get('/', consulta, validate(listarSaldosQuerySchema, 'query'), h(c.listarSaldos));
router.get('/vencimentos', consulta, h(c.listarVencimentos));
router.get('/produtos/:id', consulta, id, h(c.detalharProduto));
router.get('/movimentacoes', consulta, validate(movimentacoesQuerySchema, 'query'), h(c.listarMovimentacoes));
router.get('/entradas', consulta, validate(movimentacoesQuerySchema, 'query'), h(c.listarEntradas));
router.get('/saidas', consulta, validate(movimentacoesQuerySchema, 'query'), h(c.listarSaidas));
router.get('/entradas/:id', consulta, id, h(c.buscarEntrada));
router.get('/saidas/:id', consulta, id, h(c.buscarSaida));

// ---- movimentações
router.post('/entradas', limiteEscrita, movimenta, validate(criarEntradaSchema), h(c.registrarEntrada));
router.post('/saidas', limiteEscrita, movimenta, validate(criarSaidaSchema), h(c.registrarSaida));

// ---- liberação do gerente (RF-22)
router.patch('/saidas/:id/autorizar', limiteEscrita, autoriza, id, h(c.autorizarSaida));
router.patch('/saidas/:id/recusar', limiteEscrita, autoriza, id, validate(recusarSaidaSchema), h(c.recusarSaida));

// ---- estorno (RF-23) e inventário (RF-24)
router.post('/entradas/:id/estorno', limiteEscrita, movimenta, id, validate(estornoSchema), h(c.estornarEntrada));
router.post('/saidas/:id/estorno', limiteEscrita, movimenta, id, validate(estornoSchema), h(c.estornarSaida));
router.post('/ajustes', limiteEscrita, movimenta, validate(ajusteSchema), h(c.ajustarInventario));

export default router;