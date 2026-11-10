import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium, expect, test } from "@playwright/test";

const BASE_URL = "http://localhost:5173";
const API_URL = "http://localhost:8000/api/v1";
const ADMIN = { username: "blue.horizon", password: "admin123" };
const CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const RESULTS_DIR = path.join(process.cwd(), "test-results", "students");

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

async function openStudents(browser, viewport) {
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
  await page.goto(`${BASE_URL}/admin/students`, { waitUntil: "networkidle" });
  await expect(page.locator("h1")).toContainText("Student Management");
  return { context, page, login, errors };
}

const VIEWPORTS = [
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "laptop-1280", width: 1280, height: 800 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "mobile-390", width: 390, height: 844 },
];

test.describe("Student Management browser tests", () => {
  for (const viewport of VIEWPORTS) {
    test(`renders the student management page — ${viewport.name}`, async () => {
      const browser = await chromium.launch({ executablePath: CHROME_PATH });
      try {
        const { context, page, errors } = await openStudents(browser, {
          width: viewport.width,
          height: viewport.height,
        });

        await expect(page.getByText("Total Students")).toBeVisible();
        await expect(page.getByText("Active Students")).toBeVisible();
        await expect(page.getByText("Present Today")).toBeVisible();
        await expect(page.getByText("Absent Today")).toBeVisible();
        await expect(page.getByPlaceholder("Name, admission no. or roll no.")).toBeVisible();
        await expect(page.getByRole("button", { name: /Apply Filters/ })).toBeVisible();
        await expect(page.getByRole("button", { name: /Clear Filters/ })).toBeVisible();
        await expect(page.getByRole("table")).toBeVisible();
        const rowCount = await page.locator("tbody tr").count();
        assert.ok(rowCount > 0, "expected at least one student row");
        await expect(page.getByText(/Showing .* of .* students/)).toBeVisible();
        await expect(page.getByRole("button", { name: /\+ Add Student/ })).toBeVisible();

        await page.waitForTimeout(500);
        await page.screenshot({
          path: path.join(RESULTS_DIR, `students-${viewport.name}.png`),
          fullPage: true,
        });

        assert.deepEqual(errors, [], `no browser errors at ${viewport.name}`);
        await context.close();
      } finally {
        await browser.close();
      }
    });
  }

  test("search, filter, pagination, view drawer, edit drawer, and add student workflow", async () => {
    const browser = await chromium.launch({ executablePath: CHROME_PATH });
    try {
      const { context, page, errors } = await openStudents(browser, { width: 1440, height: 900 });

      console.log("STEP 1: page loaded");

      // --- Verify page structure ---
      await expect(page.getByRole("table")).toBeVisible();
      await expect(page.getByText("Total Students")).toBeVisible();
      console.log("STEP 2: table and summary visible");

      // --- View Student drawer ---
      console.log("STEP 3: clicking View student");
      await page.getByRole("button", { name: /View student/ }).first().click();
      await expect(page.getByRole("heading", { name: "Student Details" })).toBeVisible();
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(RESULTS_DIR, "students-view-drawer.png") });
      await expect(page.getByText("Personal Information")).toBeVisible();
      for (const tab of ["Parent / Guardian", "Documents", "Academic", "Overview"]) {
        await page.getByRole("tab", { name: tab }).click();
      }
      await page.getByRole("button", { name: /Close student details/ }).click();
      await expect(page.getByRole("heading", { name: "Student Details" })).toBeHidden();
      console.log("STEP 3f: Student Details hidden");

      // --- Row "More" menu is a real action menu, not a dead button ---
      await page.getByRole("button", { name: /More actions/ }).first().click();
      await expect(page.getByRole("menu")).toBeVisible();
      await expect(page.getByRole("menuitem", { name: "View details" })).toBeVisible();
      await expect(page.getByRole("menuitem", { name: "Edit student" })).toBeVisible();
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(RESULTS_DIR, "students-row-menu.png") });
      await page.keyboard.press("Escape");
      await expect(page.getByRole("menu")).toBeHidden();
      console.log("STEP 3g: row actions menu opens and closes");

      // --- Edit Student drawer (validation + unsaved-changes warning) ---
      console.log("STEP 4a: clicking Edit student");
      await page.getByRole("button", { name: /Edit student/ }).first().click();
      console.log("STEP 4b: edit clicked");
      await expect(page.getByRole("heading", { name: "Edit Student" })).toBeVisible();
      console.log("STEP 4c: edit heading visible");
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(RESULTS_DIR, "students-edit-drawer.png") });
      const nameInput = page.getByRole("textbox", { name: "Full name" });
      await nameInput.fill("");
      console.log("STEP 4d: name cleared");
      await page.getByRole("button", { name: "Save Changes" }).click();
      console.log("STEP 4e: save clicked");
      await expect(page.getByText("Full name is required")).toBeVisible();
      console.log("STEP 4f: validation visible");
      await page.getByRole("button", { name: /Close edit drawer/ }).click();
      console.log("STEP 4g: close edit clicked");
      await expect(page.getByRole("heading", { name: "Discard unsaved changes?" })).toBeVisible();
      console.log("STEP 4h: discard prompt visible");
      await page.getByRole("button", { name: "Discard changes" }).click();
      console.log("STEP 4i: discard clicked");
      await expect(page.getByRole("heading", { name: "Edit Student" })).toBeHidden();
      console.log("STEP 4: edit drawer validated and discarded");

      // --- Add Student ---
      await page.getByRole("button", { name: /\+ Add Student/ }).click();
      await expect(page.getByRole("heading", { name: "Add Student" })).toBeVisible();
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(RESULTS_DIR, "students-add-drawer.png") });
      await page.getByRole("button", { name: "Add Student", exact: true }).click();
      await expect(page.getByText("Full name is required")).toBeVisible();
      await expect(page.getByText("Please select a class")).toBeVisible();
      await page.getByRole("button", { name: /Close add drawer/ }).click();
      await expect(page.getByRole("heading", { name: "Add Student" })).toBeHidden();
      console.log("STEP 5: add drawer validated");

      // --- Search ---
      const searchInput = page.getByPlaceholder("Name, admission no. or roll no.");
      await searchInput.fill("zzzz-no-such-student");
      await searchInput.press("Enter");
      await expect(page.getByText("No students match.")).toBeVisible();
      await page.getByRole("button", { name: /Clear Filters/ }).click();
      await expect(page.getByText(/Showing 1–10 of 53 students/)).toBeVisible();
      console.log("STEP 6: search + clear filters");

      // --- Status filter (no inactive students are seeded in this school) ---
      await page.getByLabel("Filter by status").click();
      await page.getByRole("option", { name: "Inactive" }).click();
      await page.getByRole("button", { name: /Apply Filters/ }).click();
      await expect(page.getByText("No students match.")).toBeVisible();
      await page.getByRole("button", { name: /Clear Filters/ }).click();
      await expect(page.getByText(/Showing 1–10 of 53 students/)).toBeVisible();
      console.log("STEP 7: status filter + clear");

      // --- Pagination ---
      await page.getByRole("button", { name: "Next page" }).click();
      await expect(page.getByText(/Showing 11–20 of 53 students/)).toBeVisible();
      await page.getByLabel("Rows per page").selectOption("20");
      await expect(page.getByText(/Showing 1–20 of 53 students/)).toBeVisible();
      await page.getByRole("button", { name: /Clear Filters/ }).click();
      await page.getByLabel("Rows per page").selectOption("10");
      await expect(page.getByText(/Showing 1–10 of 53 students/)).toBeVisible();
      console.log("STEP 8: pagination works");

      assert.deepEqual(errors, [], "no browser errors during the student workflow");
      await context.close();
    } finally {
      await browser.close();
    }
  });

  test("mobile layout renders correctly", async () => {
    const browser = await chromium.launch({ executablePath: CHROME_PATH });
    try {
      const { context, page, errors } = await openStudents(browser, { width: 390, height: 844 });

      await expect(page.getByText("Total Students")).toBeVisible();
      await expect(page.getByText("Active Students")).toBeVisible();
      await expect(page.getByText("Present Today")).toBeVisible();
      await expect(page.getByText("Absent Today")).toBeVisible();
      await expect(page.getByPlaceholder("Name, admission no. or roll no.")).toBeVisible();
      await expect(page.getByRole("table")).toBeVisible();

      await expect(page.getByRole("button", { name: "Next page" })).toBeVisible();
      await page.getByRole("button", { name: "Next page" }).scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(RESULTS_DIR, "students-mobile-pager.png") });

      await page.getByRole("heading", { name: "Student Management" }).scrollIntoViewIfNeeded();
      await page.waitForTimeout(500);
      await page.screenshot({
        path: path.join(RESULTS_DIR, "students-mobile.png"),
        fullPage: true,
      });

      await page.getByRole("button", { name: /View student/ }).first().click();
      await expect(page.getByRole("heading", { name: "Student Details" })).toBeVisible();
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(RESULTS_DIR, "students-mobile-drawer.png") });
      await page.getByRole("button", { name: /Close student details/ }).click();

      assert.deepEqual(errors, [], "no browser errors on mobile");
      await context.close();
    } finally {
      await browser.close();
    }
  });
});
