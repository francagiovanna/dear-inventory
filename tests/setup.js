import { vi } from 'vitest';

// Troca o Prisma e os repositories por um banco falso em memória (tests/helpers/fakeDb.js).
// Services, controllers, middlewares e rotas rodam de verdade.
vi.mock('../backend/src/config/prisma.js', () => ({ prisma: {} }));
vi.mock('morgan', () => ({ default: () => (req, res, next) => next() }));

vi.mock('../backend/src/repositories/estoque.repository.js', async () => ({
  estoqueRepository: (await import('./helpers/fakeDb.js')).estoqueRepository,
}));
vi.mock('../backend/src/repositories/alerta.repository.js', async () => ({
  alertaRepository: (await import('./helpers/fakeDb.js')).alertaRepository,
}));
vi.mock('../backend/src/repositories/relatorio.repository.js', async () => ({
  relatorioRepository: (await import('./helpers/fakeDb.js')).relatorioRepository,
}));
vi.mock('../backend/src/repositories/auditoria.repository.js', async () => ({
  auditoriaRepository: (await import('./helpers/fakeDb.js')).auditoriaRepository,
}));
vi.mock('../backend/src/repositories/usuario.repository.js', async () => ({
  usuarioRepository: (await import('./helpers/fakeDb.js')).usuarioRepository,
}));
vi.mock('../backend/src/repositories/produto.repository.js', async () => ({
  produtoRepository: (await import('./helpers/fakeDb.js')).produtoRepository,
}));
vi.mock('../backend/src/repositories/financeiro.repository.js', async () => ({
  financeiroRepository: (await import('./helpers/fakeFinanceiro.js')).financeiroRepository,
}));
