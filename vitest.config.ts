import { defineConfig } from 'vitest/config';

const sure = process.env['CI'] ? 900_000 : 60_000;

export default defineConfig({ test: { include: ['test/**/*.test.{ts,tsx}'], maxWorkers: 6, testTimeout: sure, hookTimeout: sure } });
