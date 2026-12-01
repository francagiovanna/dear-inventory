import { Router } from 'express';
import { prisma } from '../config/prisma.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import authRoutes from './auth.routes.js';
import usuariosRoutes from './usuarios.routes.js';
import categoriasRoutes from './categorias.routes.js';
import produtosRoutes from './produtos.routes.js';
import estoqueRoutes from './estoque.routes.js';
import financeiroRoutes from './financeiro.routes.js';
import relatoriosRoutes from './relatorios.routes.js';
import alertasRoutes from './alertas.routes.js';
import painelRoutes from './painel.routes.js';
import auditoriaRoutes from './auditoria.routes.js';

const router = Router();

// Verifica se a API e o banco estão respondendo
router.get(
  '/health',
  asyncHandler(async (req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok' });
  })
);

router.use('/auth', authRoutes);
router.use('/usuarios', usuariosRoutes);
router.use('/categorias', categoriasRoutes);
router.use('/produtos', produtosRoutes);
router.use('/estoque', estoqueRoutes);
router.use('/financeiro', financeiroRoutes);
router.use('/relatorios', relatoriosRoutes);
router.use('/alertas', alertasRoutes);
router.use('/painel', painelRoutes);
router.use('/auditoria', auditoriaRoutes);

export default router;
