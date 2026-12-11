import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium, expect, test } from "@playwright/test";

const BASE_URL = "http://localhost:5173";
const API_URL = "http://localhost:8000/api/v1";
const ADMIN = { username: "blue.horizon", password: "admin123" };

const RESULTS_DIR = path.join(process.cwd(), "test-results", "classes-browser");
fs.mkdirSync(RESULTS_DIR, { recursive: true });

const CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const KNOWN_MISSING_ASSETS = ["/schools/uploads/1-blue-horizon-academy/images/school-logo.png"];

function browserErrors(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    if (message.text().startsWith("Failed to load resource")) return;
    errors.push(`console: ${message.text()}`);
  });
  page.on("requestfailed", (request) => {
    errors.push(`requestfailed: ${request.url()} ${request.failure()?.errorText}`);
  });
  page.on("response", (response) => {
    const status = response.status();
    if (status < 400) return;
    if (response.url().endsWith("/favicon.ico")) return;
    if (KNOWN_MISSING_ASSETS.some((asset) => response.url().endsWith(asset))) return;
    errors.push(`response: ${status} ${response.url()}`);
  });
  return errors;
}

async function apiLogin(context) {
  const response = await context.request.post(`${API_URL}/auth/login`, {
    data: { username: ADMIN.username, password: ADMIN.password },
  });
  assert.equal(response.status(), 200, "test admin login must succeed");
  return response.json();
}

function userFromLogin(login) {
  return {
    userId: login.user_id,
    role: login.role,
    schoolId: login.school_id,
    linkedPersonId: login.linked_person_id,
    username: ADMIN.username,
  };
}

const VIEWPORTS = [
  { name: "desktop-1600", width: 1600, height: 1000 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "mobile-390", width: 390, height: 844 },
];

test.describe("Class Management Browser Tests", () => {
  for (const vp of VIEWPORTS) {
    test(`loads page and summary cards - ${vp.name}`, async () => {
      const browser = await chromium.launch({ executablePath: CHROME_PATH });
      try {
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
        });
        const login = await apiLogin(context);

        await context.addInitScript((session) => {
          localStorage.setItem("schoolers_access_token", session.access_token);
          localStorage.setItem("schoolers_refresh_token", session.refresh_token);
          localStorage.setItem("schoolers_user", JSON.stringify(session.user));
        }, { ...login, user: userFromLogin(login) });

        const page = await context.newPage();
        const errors = browserErrors(page);
        await page.goto(`${BASE_URL}/admin/classes`, { waitUntil: "networkidle" });
        await expect(page.locator("h1")).toContainText("Class Management");

        // Verify summary cards exist (look for card-like containers with numbers)
        const summaryCards = page.locator(".summaryCard, [class*='summaryCard']");
        await expect(summaryCards).toHaveCount(4);

        // Verify table exists
        await expect(page.locator("table")).toBeVisible();

        // Verify pagination
        await expect(page.getByRole("navigation", { name: "Pagination" })).toBeVisible();

        await page.screenshot({
          path: path.join(RESULTS_DIR, `classes-${vp.name}.png`),
          fullPage: true,
        });

        assert.deepEqual(errors, [], `no browser errors on ${vp.name}`);
        await context.close();
      } finally {
        await browser.close();
      }
    });

    test(`opens details drawer - ${vp.name}`, async () => {
      const browser = await chromium.launch({ executablePath: CHROME_PATH });
      try {
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
        });
        const login = await apiLogin(context);

        await context.addInitScript((session) => {
          localStorage.setItem("schoolers_access_token", session.access_token);
          localStorage.setItem("schoolers_refresh_token", session.refresh_token);
          localStorage.setItem("schoolers_user", JSON.stringify(session.user));
        }, { ...login, user: userFromLogin(login) });

        const page = await context.newPage();
        const errors = browserErrors(page);
        await page.goto(`${BASE_URL}/admin/classes`, { waitUntil: "networkidle" });
        await expect(page.locator("h1")).toContainText("Class Management");

        // Click View Details on first class row
        const viewBtn = page.locator("button[title='View Details']").first();
        await expect(viewBtn).toBeVisible({ timeout: 10000 });
        await viewBtn.click({ force: true });

        // Verify drawer opens
        const drawer = page.locator("[role='dialog']");
        await expect(drawer).toBeVisible({ timeout: 10000 });
        await expect(page.locator("[class*='drawerName']")).toBeVisible();

        // Switch tabs
        await page.locator("[role='tab']").nth(1).click(); // Students tab
        await expect(page.locator("[class*='drawerSection']").filter({ hasText: "Students in" }).first()).toBeVisible({ timeout: 5000 });

        // Close drawer with Escape
        await page.keyboard.press("Escape");
        await expect(page.locator("[role='dialog']")).not.toBeVisible({ timeout: 5000 });

        // The drawer owns the body scroll lock. Closing it must release the
        // lock so the page below is scrollable again (mobile regression).
        const bodyOverflow = await page.evaluate(() => document.body.style.overflow);
        assert.notEqual(
          bodyOverflow,
          "hidden",
          `body scroll lock must be released after closing the class drawer (${vp.name})`,
        );

        await page.screenshot({
          path: path.join(RESULTS_DIR, `classes-drawer-${vp.name}.png`),
          fullPage: true,
        });

        assert.deepEqual(errors, [], `no browser errors on drawer test ${vp.name}`);
        await context.close();
      } finally {
        await browser.close();
      }
    });
  }
});
