import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/worlds/**/*.test.ts'],
    maxWorkers: 4,
    coverage: {
      provider: 'v8',
      include: ['packages/engine/src/**', 'packages/content/src/rewards.ts'],
      reporter: ['text-summary', 'json-summary'],
      reportsDirectory: 'coverage',
    },
  },
})
