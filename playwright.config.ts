import { defineConfig, devices } from '@playwright/test';

// Prueba de humo: compila la app, la sirve con `vite preview` y la abre en Chromium.
// CHROME_PATH permite usar un Chrome ya instalado en vez del que descarga Playwright.
const executablePath = process.env.CHROME_PATH;

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173/',
    launchOptions: executablePath ? { executablePath } : {},
  },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 820 } } },
    { name: 'celular', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort --host 127.0.0.1',
    url: 'http://127.0.0.1:4173/',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
