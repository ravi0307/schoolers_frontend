import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: ["transport-management-browser.spec.mjs"],
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 1,
  reporter: "list",
  outputDir: "./test-results/transport-management/playwright-artifacts",
  use: {
    browserName: "chromium",
    headless: true,
    baseURL: "http://127.0.0.1:4179",
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 4179 --strictPort",
    url: "http://127.0.0.1:4179/login",
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
