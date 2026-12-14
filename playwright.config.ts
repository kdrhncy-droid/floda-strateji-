import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:3000',
    ...(process.env.CHROMIUM_EXECUTABLE_PATH ? { launchOptions: { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox'] } } : {}),
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'desktop-1440x900',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: 'iphone-15-pro-landscape',
      use: {
        ...devices['iPhone 15 Pro landscape'],
        ...(process.env.CHROMIUM_EXECUTABLE_PATH ? { browserName: 'chromium' as const } : {}),
        viewport: { width: 852, height: 393 },
      },
    },
    {
      name: 'pixel-7-landscape',
      use: {
        ...devices['Pixel 7 landscape'],
        ...(process.env.CHROMIUM_EXECUTABLE_PATH ? { browserName: 'chromium' as const } : {}),
        viewport: { width: 915, height: 412 },
      },
    },
    {
      name: 'iphone-15-pro-portrait',
      use: {
        ...devices['iPhone 15 Pro'],
        ...(process.env.CHROMIUM_EXECUTABLE_PATH ? { browserName: 'chromium' as const } : {}),
        viewport: { width: 393, height: 852 },
      },
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
