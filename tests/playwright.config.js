// EngCalc automated test suite.
// Runs the real app (desktop/dist/index.html: the exact page shipped inside EngCalc.exe, with
// mathjs/KaTeX inlined) in the installed Microsoft Edge, headless. No browser download needed.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './specs',
  globalSetup: './global-setup.js',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'report' }]],
  use: {
    channel: 'msedge',
    locale: 'en-US',                 // the UI language follows the browser; tests read the English texts
    headless: true,
    viewport: { width: 1400, height: 900 },
    acceptDownloads: true,
    trace: 'retain-on-failure',
  },
});
