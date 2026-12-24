import { defineConfig, devices } from '@playwright/test'

/** Run through `npm run test:e2e`, which starts a throwaway database and the built app. */
export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  workers: 6,
  retries: 0,
  timeout: 25_000,
  forbidOnly: true,
  expect: { timeout: 7_000 },
  reporter: [['line']],
  use: {
    baseURL: process.env['APP_URL'] ?? 'http://localhost:4297',
    trace: 'retain-on-failure',
    contextOptions: { reducedMotion: 'reduce' },
    viewport: { width: 1280, height: 800 },
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' }, testIgnore: /dev\.spec/ },
    { name: 'dev', use: { browserName: 'chromium' }, testMatch: /dev\.spec/ },
    { name: 'firefox', use: { browserName: 'firefox' }, testIgnore: /(layout|offline|dev)\.spec/ },
    { name: 'webkit', use: { browserName: 'webkit' }, testIgnore: /(layout|offline|dev)\.spec/ },
    { name: 'phone', use: { ...devices['iPhone 13'], defaultBrowserType: 'webkit' }, testMatch: /play\.spec/ },
  ],
})
