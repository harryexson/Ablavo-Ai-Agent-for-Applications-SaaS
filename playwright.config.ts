import { defineConfig } from "@playwright/test";

/**
 * Browser end-to-end tests of the assistant inside the sample host application.
 *   pnpm widget:build && pnpm test:e2e
 * Set E2E_CHANNEL=msedge or chrome to use an installed browser instead of Playwright's Chromium.
 */
export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "*.spec.ts",
  workers: 1, // the sample app and database are shared
  timeout: 60_000,
  expect: { timeout: 15_000 },
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:5173",
    channel: process.env.E2E_CHANNEL || undefined,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "node tests/e2e/serve-demo.mjs",
    url: "http://localhost:5173/login",
    timeout: 180_000,
    reuseExistingServer: false,
  },
});
