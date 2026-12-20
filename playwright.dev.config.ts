import { defineConfig, devices } from '@playwright/test';

// Corre las pruebas e2e contra un servidor de desarrollo ya levantado (más rápido que compilar):
// PLAYWRIGHT_BASE=http://127.0.0.1:5173/ npx playwright test --config playwright.dev.config.ts
export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  reporter: 'list',
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE ?? 'http://127.0.0.1:5173/',
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
  },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 820 } } },
    { name: 'celular', use: { ...devices['Pixel 7'] } },
  ],
});
