import { defineConfig } from '@playwright/test';

/** Each test starts its own server on the built client, so run this through `npm run test:e2e`. */
export default defineConfig({
  testDir: './tests/e2e',
  workers: process.env.CI ? 2 : 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: { channel: 'chrome', trace: 'retain-on-failure' },
});
