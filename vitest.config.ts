import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { include: ['test/**/*.test.{ts,tsx}'], maxWorkers: 6, testTimeout: 60_000, hookTimeout: 60_000 } });
