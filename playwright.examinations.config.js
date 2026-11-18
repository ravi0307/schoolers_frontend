import { defineConfig } from "@playwright/test";

// Use the managed Chromium by default. On hosts that cannot run the current
// managed build, point PLAYWRIGHT_CHROMIUM_EXECUTABLE at a local browser —
// Playwright Test reads the override from launchOptions, not from `use`
// directly.
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;

export default defineConfig({
  testDir: "./tests",
  testMatch: ["examinations.spec.cjs", "examinations-focus.spec.cjs"],
  timeout: 120_000,
  expect: { timeout: 10_000 },
  workers: 1,
  reporter: "list",
  use: {
    browserName: "chromium",
    headless: true,
    ...(executablePath ? { launchOptions: { executablePath } } : {}),
    baseURL: "http://localhost:5174",
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 5174 --strictPort",
    url: "http://127.0.0.1:5174/login",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
