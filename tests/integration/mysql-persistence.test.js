import { afterAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';

const url = process.env.MYSQL_TEST_DATABASE_URL;
const prisma = new PrismaClient({ datasources: { db: { url: url || 'mysql://test:test@127.0.0.1:3306/test' } } });

afterAll(async () => { await prisma.$disconnect(); });

describe.skipIf(!url)('persistência real no MySQL', () => {
  it('grava e lê uma categoria no banco de teste', async () => {
    const nome = `codex-it-${Date.now()}`;
    try {
      const created = await prisma.categoria.create({ data: { nome, descricao: 'Teste de integração MySQL' } });
      const loaded = await prisma.categoria.findUnique({ where: { id: created.id } });
      expect(loaded).toMatchObject({ id: created.id, nome });
    } finally {
      await prisma.categoria.deleteMany({ where: { nome } });
    }
  });
});
