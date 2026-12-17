import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: ["vehicle-monitoring-browser.spec.mjs"],
  timeout: 90_000,
  expect: { timeout: 10_000 },
  workers: 1,
  reporter: "list",
  outputDir: "./test-results/vehicle-monitoring/playwright-artifacts",
  use: {
    browserName: "chromium",
    headless: true,
    baseURL: "http://127.0.0.1:4181",
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 4181 --strictPort",
    url: "http://127.0.0.1:4181/login",
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
