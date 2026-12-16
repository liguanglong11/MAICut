import { defineConfig } from 'vitest/config';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export default defineConfig({
  root: resolve(here, '../..'),
  test: {
    include: ['research/g1-batch-b/tests/**/*.test.ts'],
    environment: 'node',
    testTimeout: 15000,
  },
});
