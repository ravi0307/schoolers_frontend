import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium, expect, test } from "@playwright/test";

const BASE_URL = "http://localhost:5173";
const API_URL = "http://localhost:8000/api/v1";
const ADMIN = { username: "blue.horizon", password: "admin123" };
const CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const RESULTS_DIR = path.join(process.cwd(), "test-results", "staff");

fs.mkdirSync(RESULTS_DIR, { recursive: true });

const KNOWN_MISSING_ASSETS = [
  "/schools/uploads/1-blue-horizon-academy/images/school-logo.png",
];

function watchBrowser(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    if (message.text().startsWith("Failed to load resource")) return;
    if (message.text().includes("Download the React DevTools")) return;
    errors.push(`console: ${message.text()}`);
  });
  page.on("requestfailed", (request) => {
    if (request.failure()?.errorText === "net::ERR_ABORTED") return;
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

async function openStaff(browser, viewport) {
  const context = await browser.newContext({ viewport });
  const loginResponse = await context.request.post(`${API_URL}/auth/login`, {
    data: ADMIN,
  });
  assert.equal(loginResponse.status(), 200, "test admin login must succeed");
  const login = await loginResponse.json();

  await context.addInitScript((session) => {
    localStorage.setItem("schoolers_access_token", session.access_token);
    localStorage.setItem("schoolers_refresh_token", session.refresh_token);
    localStorage.setItem("schoolers_user", JSON.stringify(session.user));
  }, {
    ...login,
    user: {
      userId: login.user_id,
      role: login.role,
      schoolId: login.school_id,
      linkedPersonId: login.linked_person_id,
      username: ADMIN.username,
      schoolName: "Blue Horizon Academy",
    },
  });

  const page = await context.newPage();
  const errors = watchBrowser(page);
  await page.goto(`${BASE_URL}/admin/staff`, { waitUntil: "networkidle" });
  await expect(page.locator("h1")).toContainText("Staff Directory");
  return { context, page, login, errors };
}

const VIEWPORTS = [
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "laptop-1280", width: 1280, height: 800 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "mobile-390", width: 390, height: 844 },
];

test.describe("Staff Directory browser tests", () => {
  for (const viewport of VIEWPORTS) {
    test(`renders the staff directory page — ${viewport.name}`, async () => {
      const browser = await chromium.launch({ executablePath: CHROME_PATH });
      try {
        const { context, page, errors } = await openStaff(browser, {
          width: viewport.width,
          height: viewport.height,
        });

        await expect(page.getByText("Total Staff")).toBeVisible();
        await expect(page.getByText("Marked present today")).toBeVisible();
        await expect(page.getByText("Marked absent today")).toBeVisible();
        await expect(page.getByText("Attendance not recorded")).toBeVisible();
        await expect(page.getByPlaceholder("Search by staff name, ID or email…")).toBeVisible();
        await expect(page.getByRole("button", { name: /Apply Filters/ })).toBeVisible();
        await expect(page.getByRole("button", { name: /Clear Filters/ })).toBeVisible();
        await expect(page.getByRole("button", { name: /Add Staff/ })).toBeVisible();
        await expect(page.getByRole("table")).toBeVisible();

        const rowCount = await page.locator("tbody tr").count();
        assert.ok(rowCount > 0, "expected at least one staff row");
        await expect(page.getByText(/Showing \d+–\d+ of \d+ staff members/)).toBeVisible();

        await page.waitForTimeout(500);
        await page.screenshot({
          path: path.join(RESULTS_DIR, `staff-${viewport.name}.png`),
          fullPage: true,
        });

        assert.deepEqual(errors, [], `no browser errors at ${viewport.name}`);
        await context.close();
      } finally {
        await browser.close();
      }
    });
  }

  test("staff details drawer, tabs, edit action, filters and pager", async () => {
    const browser = await chromium.launch({ executablePath: CHROME_PATH });
    try {
      const { context, page, errors } = await openStaff(browser, { width: 1440, height: 900 });

      // --- Staff details drawer ---
      await page.getByRole("button", { name: /View details for/ }).first().click();
      await expect(page.getByRole("heading", { name: "Staff Details" })).toBeVisible();
      await expect(page.getByText("Personal Information")).toBeVisible();
      await expect(page.getByText("Employment Information")).toBeVisible();
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(RESULTS_DIR, "staff-view-drawer.png") });

      for (const tab of ["Attendance", "Documents", "Profile"]) {
        await page.getByRole("tab", { name: tab }).click();
      }

      await page.getByRole("tab", { name: "Attendance" }).click();
      await expect(page.getByText("Current Status")).toBeVisible();
      await expect(page.getByRole("button", { name: /Mark Present/ })).toBeVisible();
      await page.screenshot({ path: path.join(RESULTS_DIR, "staff-drawer-attendance.png") });

      await page.getByRole("button", { name: /Close staff details/ }).click();
      await expect(page.getByRole("heading", { name: "Staff Details" })).toBeHidden();

      // --- Search filter ---
      const searchInput = page.getByPlaceholder("Search by staff name, ID or email…");
      await searchInput.fill("zzzz-no-such-staff");
      await searchInput.press("Enter");
      await expect(page.getByText("No staff members match your search or filters.")).toBeVisible();
      await page.getByRole("button", { name: /Clear Filters/ }).click();
      await expect(page.getByText(/Showing 1–10 of \d+ staff members/)).toBeVisible();

      // --- Pagination ---
      const nextPage = page.getByRole("button", { name: "Next page" });
      if (await nextPage.isVisible()) {
        await nextPage.click();
        await expect(page.getByText(/Showing 11–\d+ of \d+ staff members/)).toBeVisible();
        await page.getByLabel("Rows per page").selectOption("20");
        await expect(page.getByText(/Showing 1–\d+ of \d+ staff members/)).toBeVisible();
        await page.getByLabel("Rows per page").selectOption("10");
        await expect(page.getByText(/Showing 1–10 of \d+ staff members/)).toBeVisible();
      }

      // --- Add Staff opens in a side drawer ---
      await page.getByRole("button", { name: /Add Staff/ }).click();
      await expect(page.getByRole("heading", { name: "Add Staff" })).toBeVisible();
      await expect(page.getByRole("button", { name: /Close staff form/ })).toBeVisible();
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(RESULTS_DIR, "staff-add-drawer.png") });
      await page.getByRole("button", { name: /Close staff form/ }).click();
      await expect(page.getByRole("heading", { name: "Add Staff" })).toBeHidden();

      // --- Edit Staff uses the same drawer, prefilled and Escape-closable ---
      await page.getByRole("button", { name: /^Edit / }).first().click();
      await expect(page.getByRole("heading", { name: "Edit Staff" })).toBeVisible();
      await expect(page.locator('input[placeholder="e.g. Aanya Sen"]')).not.toHaveValue("");
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(RESULTS_DIR, "staff-edit-drawer.png") });
      await page.keyboard.press("Escape");
      await expect(page.getByRole("heading", { name: "Edit Staff" })).toBeHidden();

      assert.deepEqual(errors, [], "no browser errors during the staff workflow");
      await context.close();
    } finally {
      await browser.close();
    }
  });

  test("mobile layout renders correctly", async () => {
    const browser = await chromium.launch({ executablePath: CHROME_PATH });
    try {
      const { context, page, errors } = await openStaff(browser, { width: 390, height: 844 });

      await expect(page.getByText("Total Staff")).toBeVisible();
      await expect(page.getByPlaceholder("Search by staff name, ID or email…")).toBeVisible();
      await expect(page.getByRole("table")).toBeVisible();

      await page.waitForTimeout(500);
      await page.screenshot({
        path: path.join(RESULTS_DIR, "staff-mobile.png"),
        fullPage: true,
      });

      await page.getByRole("button", { name: /Add Staff/ }).click();
      await expect(page.getByRole("heading", { name: "Add Staff" })).toBeVisible();
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(RESULTS_DIR, "staff-mobile-add-drawer.png") });
      await page.getByRole("button", { name: /Close staff form/ }).click();

      await page.getByRole("button", { name: /View details for/ }).first().click();
      await expect(page.getByRole("heading", { name: "Staff Details" })).toBeVisible();
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(RESULTS_DIR, "staff-mobile-drawer.png") });
      await page.getByRole("button", { name: /Close staff details/ }).click();

      assert.deepEqual(errors, [], "no browser errors on mobile");
      await context.close();
    } finally {
      await browser.close();
    }
  });
});
