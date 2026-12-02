import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  fullyParallel: false,
  timeout: 90000,
  use: {
    baseURL: 'http://127.0.0.1:3000',
    browserName: 'chromium',
    headless: true,
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'node tests/auth-standin.mjs',
      url: 'http://127.0.0.1:54321/ready',
      reuseExistingServer: false,
    },
    {
      command: 'npm run start -- --hostname 127.0.0.1',
      url: 'http://127.0.0.1:3000/sr',
      timeout: 90000,
      reuseExistingServer: false,
      env: {
        SITE_ORIGIN: 'http://127.0.0.1:3000',
        SUPABASE_URL: 'http://127.0.0.1:54321',
        SUPABASE_PUBLISHABLE_KEY: 'local-test-only',
      },
    },
  ],
})
