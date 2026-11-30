import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['./tests/setup.js'],
    include: ['tests/**/*.test.js'],
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'mysql://teste:teste@localhost:3306/teste',
      JWT_SECRET: 'segredo-de-teste-com-mais-de-32-caracteres-ok',
      BCRYPT_ROUNDS: '4',
    },
  },
});
