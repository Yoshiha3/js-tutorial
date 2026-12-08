import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';

const systemChromium = '/usr/bin/chromium';
const useSystemChromium = existsSync(systemChromium);

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  retries: 0,
  use: {
    baseURL: 'http://127.0.0.1:4399/js-tutorial',
    headless: true,
    launchOptions: useSystemChromium
      ? { executablePath: systemChromium }
      : undefined,
  },
  webServer: {
    command: 'PORT=4399 node ./scripts/serve-dist.mjs',
    url: 'http://127.0.0.1:4399/js-tutorial/',
    reuseExistingServer: !process.env.CI,
    timeout: 15_000,
  },
});
