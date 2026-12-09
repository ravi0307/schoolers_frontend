import { defineConfig } from "@playwright/test";

/**
 * Behavioral tests for the support ticket drawers.
 *
 * Unlike the source-text assertions in tests/support-flow.test.mjs, these run
 * the real components in Chromium (Vite dev React, so React Strict Mode's
 * effect replay is active) against Playwright route mocks instead of the
 * backend, so drawer lifecycle bugs — not just missing snippets — fail here.
 */
export default defineConfig({
  testDir: "./tests",
  testMatch: ["support-drawer-browser.spec.mjs"],
  timeout: 120_000,
  expect: { timeout: 10_000 },
  workers: 1,
  reporter: "list",
  use: {
    browserName: "chromium",
    headless: true,
    baseURL: "http://127.0.0.1:4179",
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 4179 --strictPort",
    url: "http://127.0.0.1:4179/login",
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
