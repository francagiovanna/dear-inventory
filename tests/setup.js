import { vi } from 'vitest';

// Troca o Prisma e os repositories por um banco falso em memória (tests/helpers/fakeDb.js).
// Services, controllers, middlewares e rotas rodam de verdade.
vi.mock('../back-end/src/config/prisma.js', () => ({ prisma: {} }));
vi.mock('morgan', () => ({ default: () => (req, res, next) => next() }));

vi.mock('../back-end/src/repositories/estoque.repository.js', async () => ({
  estoqueRepository: (await import('./helpers/fakeDb.js')).estoqueRepository,
}));
vi.mock('../back-end/src/repositories/alerta.repository.js', async () => ({
  alertaRepository: (await import('./helpers/fakeDb.js')).alertaRepository,
}));
vi.mock('../back-end/src/repositories/relatorio.repository.js', async () => ({
  relatorioRepository: (await import('./helpers/fakeDb.js')).relatorioRepository,
}));
vi.mock('../back-end/src/repositories/auditoria.repository.js', async () => ({
  auditoriaRepository: (await import('./helpers/fakeDb.js')).auditoriaRepository,
}));
vi.mock('../back-end/src/repositories/usuario.repository.js', async () => ({
  usuarioRepository: (await import('./helpers/fakeDb.js')).usuarioRepository,
}));
vi.mock('../back-end/src/repositories/produto.repository.js', async () => ({
  produtoRepository: (await import('./helpers/fakeDb.js')).produtoRepository,
}));
vi.mock('../back-end/src/repositories/financeiro.repository.js', async () => ({
  financeiroRepository: (await import('./helpers/fakeFinanceiro.js')).financeiroRepository,
}));
