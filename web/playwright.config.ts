import { defineConfig, devices } from '@playwright/test'

// The tests use the built site, the real API and a real database: whatever DATABASE_URL the API has.
export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  use: { baseURL: 'http://localhost:4173', launchOptions: { executablePath: process.env.CHROMIUM_PATH } },
  projects: [
    { name: 'pc', use: devices['Desktop Chrome'] },
    { name: 'celular', use: devices['Pixel 7'] },
    { name: 'iphone', use: devices['iPhone 15'] },
  ],
  webServer: [
    {
      command: 'python -m uvicorn app.main:app --port 8000',
      cwd: '../api',
      env: { SITE_URL: 'http://localhost:4173' },
      url: 'http://localhost:8000/health',
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'npm run build && npm run preview',
      url: 'http://localhost:4173',
      reuseExistingServer: !process.env.CI,
    },
  ],
})
