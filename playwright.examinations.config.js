import { defineConfig } from "@playwright/test";

const executablePath =
  "/Users/ravi/Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-x64/chrome-headless-shell";

export default defineConfig({
  testDir: "./tests",
  testMatch: ["examinations.spec.cjs"],
  timeout: 120_000,
  expect: { timeout: 10_000 },
  workers: 1,
  reporter: "list",
  use: {
    browserName: "chromium",
    headless: true,
    executablePath,
    baseURL: "http://localhost:5174",
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 5174 --strictPort",
    url: "http://127.0.0.1:5174/login",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
