import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['tests/{unit,backend}/**/*.test.ts'], environment: 'node' },
});
