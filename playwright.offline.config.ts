import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e-pwa',
  testMatch: 'offline.pwa.spec.ts',
  use: {
    ...devices['iPhone 15 Pro landscape'],
    browserName: 'chromium',
    viewport: { width: 852, height: 393 },
    baseURL: 'http://127.0.0.1:4173',
    launchOptions: process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox'] } : undefined,
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4173',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
  },
});
