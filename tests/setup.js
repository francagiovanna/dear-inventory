import { vi } from 'vitest';

// Troca o Prisma e os repositories por um banco falso em memória (tests/helpers/fakeDb.js).
// Services, controllers, middlewares e rotas rodam de verdade.
vi.mock('../src/config/prisma.js', () => ({ prisma: {} }));
vi.mock('morgan', () => ({ default: () => (req, res, next) => next() }));

vi.mock('../src/repositories/estoque.repository.js', async () => ({
  estoqueRepository: (await import('./helpers/fakeDb.js')).estoqueRepository,
}));
vi.mock('../src/repositories/alerta.repository.js', async () => ({
  alertaRepository: (await import('./helpers/fakeDb.js')).alertaRepository,
}));
vi.mock('../src/repositories/auditoria.repository.js', async () => ({
  auditoriaRepository: (await import('./helpers/fakeDb.js')).auditoriaRepository,
}));
vi.mock('../src/repositories/usuario.repository.js', async () => ({
  usuarioRepository: (await import('./helpers/fakeDb.js')).usuarioRepository,
}));
vi.mock('../src/repositories/produto.repository.js', async () => ({
  produtoRepository: (await import('./helpers/fakeDb.js')).produtoRepository,
}));
vi.mock('../src/repositories/financeiro.repository.js', async () => ({
  financeiroRepository: (await import('./helpers/fakeFinanceiro.js')).financeiroRepository,
}));