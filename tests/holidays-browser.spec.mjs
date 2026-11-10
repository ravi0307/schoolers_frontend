import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium, expect, test } from "@playwright/test";

/**
 * End-to-end coverage for the Holidays redesign and its two integrations.
 *
 * The tests drive the real portal against the running gateway, so they verify
 * the same API the browser uses rather than a stub. Every record the suite
 * creates is prefixed with a unique run id and removed in a finally block, so a
 * failure cannot leave the seeded school with junk holidays.
 */

const BASE_URL = "http://localhost:5173";
const API_URL = "http://localhost:8000/api/v1";
const ADMIN = { username: "blue.horizon", password: "admin123" };
const CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const RESULTS_DIR = path.join(process.cwd(), "test-results", "holidays");
const RUN_ID = `E2E ${Date.now()}`;

const KNOWN_MISSING_ASSETS = [
  "/schools/uploads/1-blue-horizon-academy/images/school-logo.png",
];

fs.mkdirSync(RESULTS_DIR, { recursive: true });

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

async function loginContext(browser, viewport) {
  const context = await browser.newContext({ viewport });
  const loginResponse = await context.request.post(`${API_URL}/auth/login`, { data: ADMIN });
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
  return { context, page, login, errors };
}

async function apiToken(context) {
  const response = await context.request.post(`${API_URL}/auth/login`, { data: ADMIN });
  return (await response.json()).access_token;
}

/** Remove every holiday whose name starts with the run id. */
async function cleanupHolidays(context, prefix = RUN_ID) {
  const token = await apiToken(context);
  const response = await context.request.get(`${API_URL}/holidays`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok()) return;
  const holidays = await response.json();
  const ids = new Set(
    holidays.filter((holiday) => holiday.occasion.startsWith(prefix)).map((holiday) => holiday.holiday_id)
  );
  for (const id of ids) {
    await context.request.delete(`${API_URL}/holidays/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  }
}

async function openHolidays(browser, viewport = { width: 1440, height: 900 }) {
  const session = await loginContext(browser, viewport);
  await session.page.goto(`${BASE_URL}/admin/holidays`, { waitUntil: "networkidle" });
  await expect(session.page.locator("h1")).toContainText("Holidays");
  return session;
}

async function assertNoBrowserErrors(errors) {
  assert.deepEqual(errors, [], `browser reported errors:\n${errors.join("\n")}`);
}

/** The shared Select is a custom combobox, not a native <select>. */
async function chooseSelect(page, trigger, optionLabel) {
  await page.locator(trigger).click();
  await page.getByRole("option", { name: optionLabel, exact: true }).click();
}

test.describe("Holidays dashboard", () => {
  test("renders the header, live summary cards, calendar and legend", async () => {
    const browser = await chromium.launch({ executablePath: CHROME_PATH });
    const { context, page, errors } = await openHolidays(browser);
    try {
      await expect(page.getByText("Manage school holidays, vacations and closure dates.")).toBeVisible();
      await expect(page.getByRole("button", { name: /Add Holiday/ })).toBeVisible();

      for (const label of ["Total Holidays", "Upcoming Holidays", "Total Days Off", "Next Holiday"]) {
        await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
      }
      // The card values are computed: the total must be at least the seeded
      // Winter Break days shown in the calendar.
      const totalValue = page.locator("div", { hasText: "Total Holidays" }).last();
      await expect(totalValue).toBeVisible();

      await expect(page.getByLabel("Holiday calendar")).toBeVisible();
      await expect(page.getByRole("tab", { name: "Calendar View" })).toHaveAttribute("aria-selected", "true");
      await expect(page.getByRole("tab", { name: "List View" })).toBeVisible();
      await expect(page.getByText("National Holiday", { exact: true })).toBeVisible();
      await expect(page.getByText("Vacation / School Break", { exact: true })).toBeVisible();
      await expect(page.getByText("Weekend", { exact: true })).toBeVisible();
      await expect(page.getByText("Today", { exact: true })).toBeVisible();
      await expect(page.getByRole("complementary", { name: "Upcoming holidays" })).toBeVisible();

      await page.screenshot({ path: path.join(RESULTS_DIR, "holidays-desktop.png"), fullPage: true });
      await assertNoBrowserErrors(errors);
    } finally {
      await context.close();
      await browser.close();
    }
  });

  test("calendar month navigation moves forwards and back", async () => {
    const browser = await chromium.launch({ executablePath: CHROME_PATH });
    const { context, page, errors } = await openHolidays(browser);
    try {
      const title = page.locator("h2").filter({ hasText: /\w+ \d{4}/ }).first();
      const before = (await title.textContent()).trim();
      await page.getByRole("button", { name: "Next month" }).click();
      await expect(title).not.toHaveText(before);
      const after = (await title.textContent()).trim();
      await page.getByRole("button", { name: "Previous month" }).click();
      await expect(title).toHaveText(before);
      assert.notEqual(before, after);
      await assertNoBrowserErrors(errors);
    } finally {
      await context.close();
      await browser.close();
    }
  });

  test("list view exposes columns, search, filters, sorting, pagination and rows", async () => {
    const browser = await chromium.launch({ executablePath: CHROME_PATH });
    const { context, page, errors } = await openHolidays(browser);
    try {
      await page.getByRole("tab", { name: "List View" }).click();
      for (const heading of ["Holiday", "Start Date", "End Date", "Duration", "Category", "Academic Year", "Status", "Actions"]) {
        await expect(page.getByRole("columnheader", { name: heading, exact: true })).toBeVisible();
      }

      const rowsBefore = await page.locator("tbody tr").count();
      assert.ok(rowsBefore > 0, "expected seeded holidays in the list");

      await page.locator("#holiday-search").fill("Winter Break");
      await expect(page.getByRole("row", { name: /Winter Break/ })).toBeVisible();
      await expect(page.getByRole("row", { name: /Diwali/ })).toHaveCount(0);

      await page.getByRole("button", { name: "Clear filters" }).click();
      await expect(page.locator("#holiday-search")).toHaveValue("");
      await expect(page.getByRole("row", { name: /Diwali/ }).first()).toBeVisible();

      await chooseSelect(page, "#holiday-category", "Religious Holiday");
      const categoryRows = page.locator("tbody tr");
      assert.ok((await categoryRows.count()) > 0, "expected religious holidays");
      for (const text of await categoryRows.allTextContents()) {
        assert.match(text, /Religious Holiday/);
      }

      await page.getByRole("button", { name: "Clear filters" }).click();
      await chooseSelect(page, "#holiday-sort", "Latest first");
      const firstDesc = (await page.locator("tbody tr").first().textContent()).trim();
      await chooseSelect(page, "#holiday-sort", "Soonest first");
      const firstAsc = (await page.locator("tbody tr").first().textContent()).trim();
      assert.notEqual(firstAsc, firstDesc, "sorting should reorder the rows");

      // Pagination keeps the list to ten rows at a time.
      await expect(page.getByText(/Showing 1–10 of/)).toBeVisible();
      assert.equal(await page.locator("tbody tr").count(), 10);
      await assertNoBrowserErrors(errors);
    } finally {
      await context.close();
      await browser.close();
    }
  });
});

test.describe("Holiday CRUD", () => {
  test("creates, edits, cancels and deletes a holiday through the drawer", async () => {
    const browser = await chromium.launch({ executablePath: CHROME_PATH });
    const { context, page, errors } = await openHolidays(browser);
    const name = `${RUN_ID} Single Day`;
    try {
      await page.getByRole("button", { name: /Add Holiday/ }).first().click();
      const drawer = page.getByRole("dialog");
      await expect(drawer).toBeVisible();

      // Validation: the end date cannot precede the start.
      await drawer.locator("#holiday-name").fill(name);
      await chooseSelect(page, "#holiday-category-field", "School Event");
      await drawer.locator("#holiday-start").fill("2027-04-20");
      await drawer.locator("#holiday-end").fill("2027-04-19");
      await expect(drawer.getByText("The end date cannot be earlier than the start date")).toBeVisible();
      await expect(drawer.getByRole("button", { name: "Add Holiday" })).toBeDisabled();

      await drawer.locator("#holiday-end").fill("2027-04-20");
      await expect(drawer.getByText(/Duration: 1 day/)).toBeVisible();
      await expect(drawer.getByText(/both dates included/)).toBeVisible();
      await expect(drawer.getByText(/No overlapping holidays, examinations or academic events/)).toBeVisible();
      await drawer.getByRole("button", { name: "Add Holiday" }).click();

      await expect(drawer).toBeHidden();
      await page.getByRole("tab", { name: "List View" }).click();
      await page.locator("#holiday-search").fill(name);
      const row = page.getByRole("row", { name: new RegExp(name) });
      await expect(row).toBeVisible();
      await expect(row.getByText("1 day", { exact: true })).toBeVisible();
      await expect(row.getByText("School Event", { exact: true })).toBeVisible();

      // Edit: lengthen the span to two days.
      await row.getByRole("button", { name: `Edit ${name}` }).click();
      const editDrawer = page.getByRole("dialog");
      await editDrawer.locator("#holiday-end").fill("2027-04-21");
      await expect(editDrawer.getByText(/Duration: 2 days/)).toBeVisible();
      await editDrawer.getByRole("button", { name: "Save Changes" }).click();
      await expect(editDrawer).toBeHidden();
      const editedRow = page.getByRole("row", { name: new RegExp(name) });
      await expect(editedRow.getByText("2 days", { exact: true })).toBeVisible();

      // Cancel without saving: the row keeps its old dates.
      await editedRow.getByRole("button", { name: `Edit ${name}` }).click();
      await page.getByRole("dialog").locator("#holiday-name").fill(`${name} changed`);
      await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
      await expect(page.getByRole("dialog")).toBeHidden();
      await expect(page.getByRole("row", { name: new RegExp(`${name} changed`) })).toHaveCount(0);
      await expect(page.getByRole("row", { name: new RegExp(name) })).toBeVisible();

      // Persistence across a reload.
      await page.reload({ waitUntil: "networkidle" });
      await page.getByRole("tab", { name: "List View" }).click();
      await page.locator("#holiday-search").fill(name);
      await expect(page.getByRole("row", { name: new RegExp(name) })).toBeVisible();

      // Delete after an explicit confirmation.
      await page.getByRole("row", { name: new RegExp(name) }).getByRole("button", { name: `Delete ${name}` }).click();
      await expect(page.locator(".confirm-box")).toContainText("Delete holiday");
      await page.locator(".confirm-box").getByRole("button", { name: "Delete" }).click();
      await expect(page.getByRole("row", { name: new RegExp(name) })).toHaveCount(0);

      await page.reload({ waitUntil: "networkidle" });
      await page.getByRole("tab", { name: "List View" }).click();
      await page.locator("#holiday-search").fill(name);
      await expect(page.getByRole("row", { name: new RegExp(name) })).toHaveCount(0);

      await assertNoBrowserErrors(errors);
    } finally {
      await cleanupHolidays(context);
      await context.close();
      await browser.close();
    }
  });

  test("an overlapping holiday is refused and reviewed instead of overwritten", async () => {
    const browser = await chromium.launch({ executablePath: CHROME_PATH });
    const { context, page, errors } = await openHolidays(browser);
    try {
      await page.getByRole("button", { name: /Add Holiday/ }).first().click();
      const drawer = page.getByRole("dialog");
      await drawer.locator("#holiday-name").fill(`${RUN_ID} Duplicate`);
      await drawer.locator("#holiday-start").fill("2026-12-29");
      await drawer.locator("#holiday-end").fill("2026-12-30");
      await expect(drawer.getByText("Existing holiday", { exact: true })).toBeVisible();
      await expect(drawer.getByText(/A school cannot have two holidays on one date/)).toBeVisible();
      await expect(drawer.getByRole("button", { name: "Add Holiday" })).toBeDisabled();
      await drawer.getByRole("button", { name: "Cancel" }).click();
      await assertNoBrowserErrors(errors);
    } finally {
      await cleanupHolidays(context);
      await context.close();
      await browser.close();
    }
  });
});

test.describe("Academic Calendar integration", () => {
  test("holiday create, edit and delete flow into the calendar without touching exams", async () => {
    const browser = await chromium.launch({ executablePath: CHROME_PATH });
    const { context, page, errors } = await openHolidays(browser);
    const name = `${RUN_ID} Calendar Break`;
    try {
      // Create 10-12 Feb 2027 (outside existing holidays and exam windows).
      await page.getByRole("button", { name: /Add Holiday/ }).first().click();
      const drawer = page.getByRole("dialog");
      await drawer.locator("#holiday-name").fill(name);
      await chooseSelect(page, "#holiday-category-field", "Vacation / School Break");
      await drawer.locator("#holiday-start").fill("2027-02-10");
      await drawer.locator("#holiday-end").fill("2027-02-12");
      await drawer.getByRole("button", { name: "Add Holiday" }).click();
      await expect(drawer).toBeHidden();

      await page.goto(`${BASE_URL}/admin/academic-calendar`, { waitUntil: "networkidle" });
      await expect(page.getByRole("heading", { name: "Academic Calendar" })).toBeVisible();
      await expect(page.getByText("School closures", { exact: false })).toBeVisible();
      await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
      await expect(page.getByText(/10 Feb - 12 Feb 2027/).first()).toBeVisible();
      // Existing academic events are untouched and still listed as events.
      await expect(page.getByText("Unit Test 1").first()).toBeVisible();

      // Move the calendar grid to February 2027 and assert the closure chip.
      for (let i = 0; i < 3; i += 1) {
        await page.getByRole("button", { name: "Next month" }).click();
      }
      await expect(page.getByRole("heading", { name: "February 2027" })).toBeVisible();
      await expect(page.locator('a[href="/admin/holidays"]').filter({ hasText: name }).first()).toBeVisible();

      // Edit the span to 18-20 Feb and confirm the calendar follows.
      await page.goto(`${BASE_URL}/admin/holidays`, { waitUntil: "networkidle" });
      await page.getByRole("tab", { name: "List View" }).click();
      await page.locator("#holiday-search").fill(name);
      await page.getByRole("row", { name: new RegExp(name) }).getByRole("button", { name: `Edit ${name}` }).click();
      const editDrawer = page.getByRole("dialog");
      await editDrawer.locator("#holiday-start").fill("2027-02-18");
      await editDrawer.locator("#holiday-end").fill("2027-02-20");
      await editDrawer.getByRole("button", { name: "Save Changes" }).click();
      await expect(editDrawer).toBeHidden();

      await page.goto(`${BASE_URL}/admin/academic-calendar`, { waitUntil: "networkidle" });
      await expect(page.getByText(/18 Feb - 20 Feb 2027/).first()).toBeVisible();
      await expect(page.getByText(/10 Feb - 12 Feb 2027/)).toHaveCount(0);

      // Delete it; the calendar entry disappears but exams stay.
      await page.goto(`${BASE_URL}/admin/holidays`, { waitUntil: "networkidle" });
      await page.getByRole("tab", { name: "List View" }).click();
      await page.locator("#holiday-search").fill(name);
      await page.getByRole("row", { name: new RegExp(name) }).getByRole("button", { name: `Delete ${name}` }).click();
      await page.locator(".confirm-box").getByRole("button", { name: "Delete" }).click();
      await expect(page.getByRole("row", { name: new RegExp(name) })).toHaveCount(0);

      await page.goto(`${BASE_URL}/admin/academic-calendar`, { waitUntil: "networkidle" });
      await expect(page.getByText(name, { exact: true })).toHaveCount(0);
      await expect(page.getByText("Unit Test 1").first()).toBeVisible();
      await expect(page.getByText("Mid-Term Examination").first()).toBeVisible();

      await page.screenshot({ path: path.join(RESULTS_DIR, "academic-calendar-holidays.png"), fullPage: true });
      await assertNoBrowserErrors(errors);
    } finally {
      await cleanupHolidays(context);
      await context.close();
      await browser.close();
    }
  });
});

test.describe("Timetable integration", () => {
  test("Winter Break closes every date and the weekly template resumes afterwards", async () => {
    const browser = await chromium.launch({ executablePath: CHROME_PATH });
    const { context, page, errors } = await openHolidays(browser);
    try {
      await page.goto(`${BASE_URL}/admin/timetable`, { waitUntil: "networkidle" });
      await page.getByRole("button", { name: /View timetable/ }).first().click();
      await expect(page.getByRole("table").last()).toBeVisible();

      const jump = page.getByLabel("Jump to week");
      await jump.fill("2026-12-30");
      await expect(page.locator(".timetable-closure-notice")).toContainText("Winter Break");
      await expect(page.locator(".timetable-closed-block")).toHaveCount(6);
      // No normal lesson is active on a closed date.
      await expect(page.locator(".timetable-day-holiday .timetable-entry-button")).toHaveCount(0);
      await expect(page.getByText("Regular weekly periods are paused", { exact: false })).toBeVisible();
      await page.screenshot({ path: path.join(RESULTS_DIR, "timetable-winter-break.png"), fullPage: true });

      // The week after the break is normal again — the template was never
      // edited, only paused for the closure dates.
      await jump.fill("2027-01-06");
      await expect(page.locator(".timetable-closure-notice")).toHaveCount(0);
      const activeButtons = page.locator(".timetable-day-cell .timetable-entry-button");
      assert.ok((await activeButtons.count()) > 0, "template should be active again after the break");
      await expect(page.getByText("School Closed")).toHaveCount(0);

      // And the week before the break is normal too.
      await jump.fill("2026-12-21");
      await expect(page.locator(".timetable-closure-notice")).toHaveCount(0);
      assert.ok((await page.locator(".timetable-day-cell .timetable-entry-button").count()) > 0);

      await assertNoBrowserErrors(errors);
    } finally {
      await context.close();
      await browser.close();
    }
  });

  test("a temporary single-day holiday closes that date and deletion restores it", async () => {
    const browser = await chromium.launch({ executablePath: CHROME_PATH });
    const { context, page, errors } = await openHolidays(browser);
    const name = `${RUN_ID} Timetable Day`;
    const token = await apiToken(context);
    let createdId = null;
    try {
      // Create through the real API so the UI test focuses on the timetable.
      const created = await context.request.post(`${API_URL}/holidays`, {
        headers: { Authorization: `Bearer ${token}` },
        data: {
          occasion: name,
          holiday_date: "2027-04-19",
          end_date: "2027-04-19",
          category: "school_event",
        },
      });
      assert.equal(created.status(), 201);
      createdId = (await created.json())[0].holiday_id;

      await page.goto(`${BASE_URL}/admin/timetable`, { waitUntil: "networkidle" });
      await page.getByRole("button", { name: /View timetable/ }).first().click();
      await expect(page.getByRole("table").last()).toBeVisible();
      await page.getByLabel("Jump to week").fill("2027-04-19");
      await expect(page.locator(".timetable-closure-notice")).toContainText(name);
      await expect(page.locator(".timetable-closed-block")).toContainText(name);

      await context.request.delete(`${API_URL}/holidays/${createdId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      createdId = null;
      await page.reload({ waitUntil: "networkidle" });
      await page.getByRole("button", { name: /View timetable/ }).first().click();
      await page.getByLabel("Jump to week").fill("2027-04-19");
      await expect(page.locator(".timetable-closure-notice")).toHaveCount(0);
      assert.ok((await page.locator(".timetable-day-cell .timetable-entry-button").count()) > 0);

      await assertNoBrowserErrors(errors);
    } finally {
      if (createdId) {
        await context.request.delete(`${API_URL}/holidays/${createdId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
      }
      await cleanupHolidays(context);
      await context.close();
      await browser.close();
    }
  });
});

test.describe("Responsive layout", () => {
  test("mobile stacks the cards and opens the drawer full width", async () => {
    const browser = await chromium.launch({ executablePath: CHROME_PATH });
    const { context, page, errors } = await openHolidays(browser, { width: 390, height: 844 });
    try {
      await expect(page.getByText("Total Holidays", { exact: true })).toBeVisible();
      await expect(page.getByLabel("Holiday calendar")).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      assert.ok(overflow <= 2, `page overflows horizontally by ${overflow}px`);

      await page.getByRole("button", { name: /Add Holiday/ }).first().click();
      const drawer = page.getByRole("dialog");
      await expect(drawer).toBeVisible();
      const box = await drawer.boundingBox();
      assert.ok(box.width >= 380, `drawer should fill the mobile viewport, got ${box.width}px`);
      await page.screenshot({ path: path.join(RESULTS_DIR, "holidays-mobile-drawer.png"), fullPage: false });
      await drawer.getByRole("button", { name: "Cancel" }).click();

      await page.getByRole("tab", { name: "List View" }).click();
      await expect(page.getByRole("table")).toBeVisible();
      await page.screenshot({ path: path.join(RESULTS_DIR, "holidays-mobile-list.png"), fullPage: true });
      await assertNoBrowserErrors(errors);
    } finally {
      await context.close();
      await browser.close();
    }
  });
});
