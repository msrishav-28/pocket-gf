import { defineConfig, devices } from '@playwright/test'

const appUrl = process.env.APP_URL || 'http://127.0.0.1:3199'
const includeCrossBrowser = process.env.PLAYWRIGHT_ALL_BROWSERS === '1'

const crossBrowserProjects = [
  {
    name: 'firefox',
    use: { ...devices['Desktop Firefox'] },
  },
  {
    name: 'webkit',
    use: { ...devices['Desktop Safari'] },
  },
]

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: '.cache/playwright/results',
  globalSetup: './tests/e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  reporter: [
    ['list'],
    ['html', { outputFolder: '.cache/playwright/report', open: 'never' }],
  ],
  use: {
    baseURL: appUrl,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    ...(includeCrossBrowser ? crossBrowserProjects : []),
  ],
})
