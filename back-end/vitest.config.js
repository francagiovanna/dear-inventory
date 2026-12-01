import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const dep = (name, path = 'index.js') => fileURLToPath(new URL(`./node_modules/${name}/${path}`, import.meta.url));

export default defineConfig({
  root: '..',
  resolve: { alias: [{ find: 'vitest', replacement: dep('vitest', 'dist/index.js') }, { find: 'supertest', replacement: dep('supertest') }] },
  test: {
    environment: 'node',
    setupFiles: ['tests/setup.js'],
    include: ['tests/**/*.test.js'],
    exclude: ['tests/integration/**'],
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'mysql://teste:teste@localhost:3306/teste',
      JWT_SECRET: 'segredo-de-teste-com-mais-de-32-caracteres-ok',
      BCRYPT_ROUNDS: '4',
    },
  },
});
