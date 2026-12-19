import {defineConfig, devices} from '@playwright/test';
import fs from 'node:fs';

const preinstalledChromium = '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell';
const launchOptions = fs.existsSync(preinstalledChromium)
  ? {executablePath: preinstalledChromium, args: ['--no-sandbox', '--disable-dev-shm-usage']}
  : undefined;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  retries: 0,
  timeout: 45_000,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'on-first-retry',
    launchOptions,
  },
  projects: [
    {
      name: 'chromium',
      use: {...devices['Desktop Chrome']},
    },
  ],
  webServer: {
    command: 'npm run preview -- --port 4173 --host 127.0.0.1 --bypass-lock',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
