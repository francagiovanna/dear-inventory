import { Router } from 'express';
import { categoriaController } from '../controllers/categoria.controller.js';
import { auth } from '../middlewares/auth.js';
import { PERMISSOES } from '../config/permissoes.js';
import { authorize } from '../middlewares/authorize.js';
import { validate } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  atualizarCategoriaSchema,
  criarCategoriaSchema,
  listarCategoriasQuerySchema,
} from '../validators/categoria.validator.js';

const router = Router();

// Consultar: qualquer perfil logado. Cadastrar e editar: ADMIN e GERENTE (seção 4 do documento).
router.use(auth);

router.get(
  '/',
  authorize(...PERMISSOES.categorias.ler),
  validate(listarCategoriasQuerySchema, 'query'),
  asyncHandler(categoriaController.listar)
);
router.get(
  '/:id',
  authorize(...PERMISSOES.categorias.ler),
  validate(idParamSchema, 'params'),
  asyncHandler(categoriaController.buscar)
);

router.post(
  '/',
  authorize(...PERMISSOES.categorias.escrever),
  validate(criarCategoriaSchema),
  asyncHandler(categoriaController.criar)
);
router.patch(
  '/:id',
  authorize(...PERMISSOES.categorias.escrever),
  validate(idParamSchema, 'params'),
  validate(atualizarCategoriaSchema),
  asyncHandler(categoriaController.atualizar)
);

export default router;