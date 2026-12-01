import { Router } from 'express';
import { painelController as c } from '../controllers/painel.controller.js';
import { PERMISSOES } from '../config/permissoes.js';
import { auth } from '../middlewares/auth.js';
import { authorize } from '../middlewares/authorize.js';
import { asyncHandler as h } from '../utils/asyncHandler.js';
const router = Router();
router.get('/resumo', auth, authorize(...PERMISSOES.painel.ler), h(c.resumo));
export default router;
