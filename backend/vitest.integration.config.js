import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  root: '..',
  resolve: { alias: [{ find: '@prisma/client', replacement: fileURLToPath(new URL('./node_modules/@prisma/client/default.js', import.meta.url)) }] },
  test: { environment: 'node', include: ['tests/integration/**/*.test.js'], testTimeout: 30000, hookTimeout: 30000 },
});
