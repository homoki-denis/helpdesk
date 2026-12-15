import { defineConfig, devices } from '@playwright/test'

// Test settings (ports, test database, seeded accounts) live in server/.env.test. Loading it
// here also exposes SEED_* credentials to tests via process.env.
process.loadEnvFile('server/.env.test')

const serverURL = process.env.BETTER_AUTH_URL!
const clientURL = process.env.CLIENT_URL!

export default defineConfig({
  testDir: './e2e',
  // Keep run output next to the tests instead of the repo root (both gitignored).
  outputDir: './e2e/test-results',
  // Every test shares one database, so run them one at a time.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI
    ? 'github'
    : [['html', { outputFolder: './e2e/playwright-report' }]],
  // Migrates, wipes and seeds the test database before the run.
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: clientURL,
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // Separate ports from `bun run dev` (3000/5173), so both can run side by side.
  webServer: [
    {
      name: 'server',
      command: 'bun run --cwd server start:test',
      url: `${serverURL}/api/health`,
      reuseExistingServer: !process.env.CI,
    },
    {
      name: 'client',
      command: `bun run --cwd client dev --port ${new URL(clientURL).port} --strictPort`,
      url: clientURL,
      env: { API_URL: serverURL },
      reuseExistingServer: !process.env.CI,
    },
  ],
})
