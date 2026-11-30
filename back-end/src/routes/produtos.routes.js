import { Router } from 'express';
import { produtoController } from '../controllers/produto.controller.js';
import { auth } from '../middlewares/auth.js';
import { PERMISSOES } from '../config/permissoes.js';
import { authorize } from '../middlewares/authorize.js';
import { validate } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  atualizarProdutoSchema,
  criarProdutoSchema,
  listarProdutosQuerySchema,
} from '../validators/produto.validator.js';

const router = Router();

// Consultar: qualquer perfil logado (o Financeiro consulta estoque e valores).
// Cadastrar e editar: ADMIN e GERENTE. Excluir (só produto sem histórico): ADMIN.
router.use(auth);

router.get(
  '/',
  authorize(...PERMISSOES.produtos.ler),
  validate(listarProdutosQuerySchema, 'query'),
  asyncHandler(produtoController.listar)
);
router.get(
  '/:id',
  authorize(...PERMISSOES.produtos.ler),
  validate(idParamSchema, 'params'),
  asyncHandler(produtoController.buscar)
);

router.post(
  '/',
  authorize(...PERMISSOES.produtos.escrever),
  validate(criarProdutoSchema),
  asyncHandler(produtoController.criar)
);
router.patch(
  '/:id',
  authorize(...PERMISSOES.produtos.escrever),
  validate(idParamSchema, 'params'),
  validate(atualizarProdutoSchema),
  asyncHandler(produtoController.atualizar)
);
router.delete(
  '/:id',
  authorize(...PERMISSOES.produtos.excluir),
  validate(idParamSchema, 'params'),
  asyncHandler(produtoController.excluir)
);

export default router;