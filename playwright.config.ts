import 'dotenv/config';
import { defineConfig } from '@playwright/test';

const raw = process.env.IMS_BASE_URL;
if (!raw?.trim()) {
  throw new Error('IMS_BASE_URL must be set in .env');
}
const baseURL = raw.trim().replace(/\/?$/, '/');

export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  fullyParallel: false,
  retries: 0,
  workers: 1,
  reporter: [
    ['list'],
    ['html', { outputFolder: 'reports/html', open: 'never' }],
  ],
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: {} }],
});
