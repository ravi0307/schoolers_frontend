import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium, expect, test } from "@playwright/test";
import {
  formatWeekRangeLabel,
  shiftWeekIso,
  startOfWeekIso,
} from "../src/utils/timetableFlow.js";

/**
 * End-to-end coverage for the Manage Timetable redesign.
 *
 * The suite drives the real portal against the running gateway, so each cell,
 * drawer and button exercises the same API a school admin uses. It pins the
 * week to the seeded 2026 week (Tue 10 Nov is a holiday) so the holiday and
 * empty-slot assertions do not drift with the calendar, and it snapshots the
 * selected class before every mutating test so a failure cannot leave the
 * seeded timetable changed.
 */

const BASE_URL = "http://localhost:5173";
const API_URL = "http://localhost:8000/api/v1";
const ADMIN = { username: "blue.horizon", password: "admin123" };
const CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const RESULTS_DIR = path.join(process.cwd(), "test-results", "timetable");
const PINNED_WEEK = "2026-11-09";
const PINNED_RANGE = "Mon, 9 Nov 2026 – Sat, 14 Nov 2026";
const CLASS_ID = 1;
const CLASS_NAME = "Grade 1";
const HOLIDAY = "Diwali Balipratipada";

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

async function loginContext(browser, viewport = { width: 1440, height: 1000 }) {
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
  const token = login.access_token;
  return { context, page, errors, token };
}

async function openTimetable(browser, viewport) {
  const session = await loginContext(browser, viewport);
  await session.page.goto(`${BASE_URL}/admin/timetable`, { waitUntil: "networkidle" });
  await expect(session.page.locator("h1")).toHaveText("Manage Timetable");
  // Pin the seeded week so holidays and period slots are deterministic.
  await session.page.getByLabel("Jump to week").fill(PINNED_WEEK);
  await expect(session.page.getByText(PINNED_RANGE).first()).toBeVisible();
  return session;
}

function auth(token) {
  return { headers: { Authorization: `Bearer ${token}` } };
}

async function classEntries(context, token) {
  const response = await context.request.get(
    `${API_URL}/timetable/class/${CLASS_ID}`,
    auth(token),
  );
  assert.equal(response.status(), 200, "class timetable must be readable");
  return response.json();
}

async function snapshotClass(context, token) {
  return classEntries(context, token);
}

/** Put the class back exactly as it was, even if a test failed midway. */
async function restoreClass(context, token, snapshot) {
  const current = await classEntries(context, token);
  const originalIds = new Set(snapshot.map((entry) => entry.entry_id));

  for (const entry of current) {
    if (originalIds.has(entry.entry_id)) continue;
    await context.request.delete(`${API_URL}/timetable/entry/${entry.entry_id}`, auth(token));
  }

  const liveById = new Map(current.map((entry) => [entry.entry_id, entry]));
  for (const original of snapshot) {
    const live = liveById.get(original.entry_id);
    if (!live) continue;
    const patch = {};
    for (const key of ["subject_id", "teacher_id"]) {
      if (live[key] !== original[key]) patch[key] = original[key];
    }
    for (const key of ["period_start_time", "period_end_time"]) {
      const left = String(live[key] || "");
      const right = String(original[key] || "");
      if (left !== right) patch[key] = original[key];
    }
    if (Object.keys(patch).length === 0) continue;
    const response = await context.request.patch(
      `${API_URL}/timetable/entry/${original.entry_id}`,
      { ...auth(token), data: patch },
    );
    assert.equal(response.status(), 200, `could not restore entry ${original.entry_id}`);
  }
}

function cell(page, kind, subject, day, periodTime) {
  const label = subject
    ? `${kind} ${subject} on ${day} at ${periodTime}`
    : `${kind} on ${day} at ${periodTime}`;
  return page.getByRole("button", { name: label });
}

/** The shared Select is a custom combobox, not a native <select>. */
async function chooseSelect(page, trigger, optionLabel) {
  await page.getByRole("combobox", { name: trigger }).click();
  await page.getByRole("option", { name: optionLabel, exact: true }).click();
}

/**
 * The period drawer only. The admin shell sidebar is also an <aside
 * role="dialog"> on mobile, so a bare role locator is ambiguous.
 */
function periodDrawer(page) {
  return page.locator("aside[aria-labelledby='timetable-drawer-title']");
}

function assertNoBrowserErrors(errors) {
  assert.deepEqual(errors, [], `browser reported errors:\n${errors.join("\n")}`);
}

test.describe("Manage Timetable", () => {
  test("renders the header, class rail, holiday-aware grid and legend", async () => {
    const browser = await chromium.launch({ executablePath: CHROME_PATH });
    const { context, page, errors } = await openTimetable(browser);
    try {
      await expect(
        page.getByText("Manage weekly class schedules, subjects and periods."),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: /Add Period/ }).first()).toBeVisible();

      // Ten real classes, each compact card carrying a live slot count.
      await expect(page.getByRole("button", { name: /periods scheduled/ })).toHaveCount(10);
      await expect(
        page.getByRole("button", { name: `${CLASS_NAME}, 45 periods scheduled, 9 empty` }),
      ).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByText("Teacher: Ananya Sen").first()).toBeVisible();

      // Nine period rows (one is the shared short break), six taught-day columns.
      await expect(page.locator("table tbody tr")).toHaveCount(9);
      const dayHeaders = page.locator("table thead th");
      await expect(dayHeaders).toHaveCount(8); // Period + Time + 6 days
      for (const day of [
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
      ]) {
        await expect(page.locator("table thead").getByText(day, { exact: true })).toBeVisible();
      }

      // The holiday is named and the template is paused, not deleted. The
      // merged break row carries no lesson, so eight lessons are paused.
      await expect(page.getByText(HOLIDAY).first()).toBeVisible();
      await expect(page.getByText(/Regular periods are paused for those dates/)).toBeVisible();
      await expect(page.getByText("Paused", { exact: true })).toHaveCount(8);
      await expect(page.getByText("Short Break", { exact: false }).first()).toBeVisible();

      // A real lesson cell shows subject, time and teacher.
      await expect(
        cell(page, "Edit", "Mathematics", "Mon", "08:00 AM - 08:45 AM"),
      ).toContainText("8:00 – 8:45");
      await expect(page.getByText("Ananya Sen").first()).toBeVisible();

      // Legend sits below the grid; KPI cards carry the real week totals.
      await expect(page.getByText("Subject Colours:")).toBeVisible();
      await expect(page.getByText("Empty", { exact: true }).last()).toBeVisible();
      const kpis = page
        .getByRole("region", { name: "Timetable summary" })
        .locator("article");
      await expect(kpis).toHaveCount(4);
      await expect(kpis.filter({ hasText: "Total Classes" })).toContainText("10");
      await expect(kpis.filter({ hasText: "Total Periods (Per Week)" })).toContainText("540");
      await expect(kpis.filter({ hasText: "Scheduled Periods" })).toContainText("450");
      await expect(kpis.filter({ hasText: "Unassigned Periods" })).toContainText("90");

      // Classes / Overview tabs drive the same panel.
      await expect(page.getByRole("tab", { name: "Classes" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await expect(page.getByRole("button", { name: "Scroll classes right" })).toBeEnabled();

      // Overview is computed from the same per-class timetables as the rail.
      await page.getByRole("tab", { name: "Overview" }).click();
      await expect(page.getByText("Coverage by class")).toBeVisible();
      await expect(page.getByText("Scheduled periods", { exact: true })).toBeVisible();
      await page
        .getByRole("button", { name: /^Grade 2, \d+ of \d+ periods assigned/ })
        .click();
      await expect(page.getByRole("tab", { name: "Classes" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await expect(page.getByRole("heading", { name: "Timetable – Grade 2" })).toBeVisible();

      assertNoBrowserErrors(errors);
    } finally {
      await context.close();
      await browser.close();
    }
  });

  test("switches class and navigates weeks", async () => {
    const browser = await chromium.launch({ executablePath: CHROME_PATH });
    const { context, page, errors } = await openTimetable(browser);
    try {
      await page.getByRole("button", { name: /^Grade 2,/ }).click();
      await expect(page.getByRole("heading", { name: "Timetable – Grade 2" })).toBeVisible();
      await expect(page.getByRole("button", { name: /^Grade 1,/ })).toHaveAttribute(
        "aria-pressed",
        "false",
      );

      // Previous week loses the Diwali holiday (it falls on the pinned week only).
      await page.getByRole("button", { name: "Previous week" }).click();
      await expect(
        page.getByText(formatWeekRangeLabel(shiftWeekIso(PINNED_WEEK, -1))).first(),
      ).toBeVisible();
      await expect(page.getByText(/Regular periods are paused/)).toHaveCount(0);
      await expect(page.getByText(HOLIDAY)).toHaveCount(0);

      // "Today" is the real current week, not a hard-coded label.
      await page.getByRole("button", { name: "Today", exact: true }).click();
      await expect(
        page.getByText(formatWeekRangeLabel(startOfWeekIso())).first(),
      ).toBeVisible();

      // Re-pin and confirm the holiday returns.
      await page.getByLabel("Jump to week").fill(PINNED_WEEK);
      await expect(page.getByText(HOLIDAY).first()).toBeVisible();

      assertNoBrowserErrors(errors);
    } finally {
      await context.close();
      await browser.close();
    }
  });

  test("edits an existing period, persists it and creates no duplicate", async () => {
    const browser = await chromium.launch({ executablePath: CHROME_PATH });
    const { context, page, token, errors } = await openTimetable(browser);
    const snapshot = await snapshotClass(context, token);
    try {
      await cell(page, "Edit", "Mathematics", "Mon", "08:00 AM - 08:45 AM").click();
      const drawer = periodDrawer(page);
      await expect(drawer.getByRole("heading", { name: "Edit Period" })).toBeVisible();
      await expect(
        drawer.getByText(`${CLASS_NAME} · Monday · P1 (1st Period)`),
      ).toBeVisible();
      await expect(drawer.getByText("Lesson", { exact: true })).toBeVisible();
      await expect(drawer.getByRole("combobox", { name: "Subject" })).toContainText("Mathematics");

      await chooseSelect(page, "Subject", "English");
      await drawer.getByRole("button", { name: "Save Changes" }).click();

      await expect(page.getByText("Timetable period updated")).toBeVisible();
      await expect(
        cell(page, "Edit", "English", "Mon", "08:00 AM - 08:45 AM"),
      ).toBeVisible();

      const after = await classEntries(context, token);
      assert.equal(after.length, snapshot.length, "editing must not add or remove entries");
      const mondayFirst = after.filter(
        (entry) => entry.day_of_week === "Mon" && entry.period_id === 332,
      );
      assert.equal(mondayFirst.length, 1, "a cell can only hold one entry");
      assert.equal(mondayFirst[0].subject_id, 2, "the edit was stored against the existing row");

      // A lesson keeps its teacher: the drawer never offers a blank teacher for
      // a lesson and flags the slot type explicitly.
      await expect(page.getByText("Timetable period updated")).toBeHidden({ timeout: 10_000 });
      await cell(page, "Edit", "English", "Mon", "08:00 AM - 08:45 AM").click();
      await expect(drawer.getByText("Lesson", { exact: true })).toBeVisible();
      await expect(drawer.getByRole("combobox", { name: "Teacher" })).toContainText("Ananya Sen");
      await drawer.getByRole("combobox", { name: "Teacher" }).click();
      await expect(page.getByRole("option", { name: "Unassigned", exact: true })).toHaveCount(0);
      await page.keyboard.press("Escape");

      // Refresh: the change is stored, not just held in component state.
      await page.reload({ waitUntil: "networkidle" });
      await page.getByLabel("Jump to week").fill(PINNED_WEEK);
      await expect(
        cell(page, "Edit", "English", "Mon", "08:00 AM - 08:45 AM"),
      ).toBeVisible();

      assertNoBrowserErrors(errors);
    } finally {
      await restoreClass(context, token, snapshot);
      await context.close();
      await browser.close();
    }
  });

  test("fills an empty slot, blocks an overlapping period and deletes the new entry", async () => {
    const browser = await chromium.launch({ executablePath: CHROME_PATH });
    const { context, page, token, errors } = await openTimetable(browser);
    const snapshot = await snapshotClass(context, token);
    try {
      await cell(page, "Add a period", "", "Sat", "08:00 AM - 08:45 AM").click();
      const drawer = periodDrawer(page);
      await expect(drawer.getByRole("heading", { name: "Add Period" })).toBeVisible();
      await expect(
        drawer.getByText(`${CLASS_NAME} · Saturday · P1 (1st Period)`),
      ).toBeVisible();
      await expect(drawer.getByRole("combobox", { name: "Subject" })).toContainText(
        "No subject — non-teaching slot",
      );
      // An empty subject is a non-teaching slot; its teacher field is disabled.
      await expect(drawer.getByRole("combobox", { name: "Teacher" })).toBeDisabled();
      await expect(drawer.getByText("Non-teaching", { exact: true })).toBeVisible();

      await chooseSelect(page, "Subject", "Science");
      await chooseSelect(page, "Teacher", "Nitin Rao");
      await drawer.getByRole("button", { name: "Add Period" }).click();
      await expect(page.getByText("Period scheduled")).toBeVisible();
      await expect(
        cell(page, "Edit", "Science", "Sat", "08:00 AM - 08:45 AM"),
      ).toBeVisible();

      const afterAdd = await classEntries(context, token);
      assert.equal(
        afterAdd.filter((entry) => entry.day_of_week === "Sat").length,
        1,
        "the empty Saturday cell now has one entry",
      );

      // An overlap must be refused before any write; the API would also 409.
      await expect(page.getByText("Period scheduled")).toBeHidden({ timeout: 10_000 });
      await cell(page, "Edit", "Mathematics", "Mon", "08:00 AM - 08:45 AM").click();
      await page.locator("#tt-end").fill("09:00");
      await drawer.getByRole("button", { name: "Save Changes" }).click();
      await expect(drawer.getByText(/This class already has/)).toBeVisible();
      await expect(drawer.getByRole("heading", { name: "Edit Period" })).toBeVisible();
      await drawer.getByRole("button", { name: "Cancel" }).click();
      const unchanged = await classEntries(context, token);
      assert.equal(unchanged.length, afterAdd.length, "a rejected overlap must not write a row");
      assert.equal(
        unchanged.find((entry) => entry.entry_id === 6623)?.period_end_time,
        snapshot.find((entry) => entry.entry_id === 6623)?.period_end_time,
        "a rejected edit leaves the stored times alone",
      );

      // Delete the created entry through the drawer and its confirmation.
      await cell(page, "Edit", "Science", "Sat", "08:00 AM - 08:45 AM").click();
      await drawer.getByRole("button", { name: "Delete", exact: true }).click();
      const confirm = page.getByRole("dialog", { name: "Delete this period?" });
      await expect(confirm).toContainText("This removes Science on Sat");
      await confirm.getByRole("button", { name: "Delete period" }).click();
      await expect(page.getByText("Period removed")).toBeVisible();
      await expect(
        page.getByRole("button", { name: /^Add a period on Sat at 08:00 AM/ }),
      ).toBeVisible();
      assert.equal(
        (await classEntries(context, token)).filter((entry) => entry.day_of_week === "Sat").length,
        0,
      );

      // A non-teaching slot can be created and reopened without a teacher.
      await expect(page.getByText("Period removed")).toBeHidden({ timeout: 10_000 });
      await cell(page, "Add a period", "", "Sat", "08:00 AM - 08:45 AM").click();
      await drawer.getByRole("button", { name: "Add Period" }).click();
      await expect(page.getByText("Period scheduled")).toBeVisible();
      const nonTeaching = (await classEntries(context, token)).find(
        (entry) => entry.day_of_week === "Sat",
      );
      assert.equal(nonTeaching?.subject_id, null, "the slot stays a non-teaching slot");
      assert.equal(nonTeaching?.teacher_id, null, "no teacher is invented");

      await expect(page.getByText("Period scheduled")).toBeHidden({ timeout: 10_000 });
      await cell(
        page,
        "Edit",
        "unassigned period",
        "Sat",
        "08:00 AM - 08:45 AM",
      ).click();
      await expect(drawer.getByText("Non-teaching", { exact: true })).toBeVisible();
      await expect(drawer.getByRole("combobox", { name: "Teacher" })).toBeDisabled();
      await drawer.getByRole("button", { name: "Delete", exact: true }).click();
      const confirmNonTeaching = page.getByRole("dialog", { name: "Delete this period?" });
      await expect(confirmNonTeaching).toContainText("the unassigned period on Sat");
      await confirmNonTeaching.getByRole("button", { name: "Delete period" }).click();
      await expect(page.getByText("Period removed")).toBeVisible();
      assert.equal(
        (await classEntries(context, token)).filter((entry) => entry.day_of_week === "Sat").length,
        0,
      );

      assertNoBrowserErrors(errors);
    } finally {
      await restoreClass(context, token, snapshot);
      await context.close();
      await browser.close();
    }
  });

  test("copies from another class, confirms clears, prints and exports a PDF", async () => {
    const browser = await chromium.launch({ executablePath: CHROME_PATH });
    const { context, page, token, errors } = await openTimetable(browser);
    const snapshot = await snapshotClass(context, token);
    try {
      // Copying an identical weekly template skips every filled slot.
      await page.getByRole("button", { name: /Copy From Class/ }).click();
      const copy = page.getByRole("dialog", { name: "Copy timetable from another class" });
      await expect(copy).toBeVisible();
      await chooseSelect(page, "Source class", "Grade 2");
      await copy.getByRole("button", { name: "Copy timetable" }).click();
      await expect(page.getByText(/0 periods copied from Grade 2/)).toBeVisible();
      await expect(page.getByText(/45 already filled/)).toBeVisible();
      await expect(page.getByText(/0 periods copied from Grade 2/)).toBeHidden({ timeout: 10_000 });
      assert.equal((await classEntries(context, token)).length, snapshot.length);

      // Clear is destructive, so it must ask first — and Cancel must be visible.
      await page.getByRole("button", { name: /Clear Schedule/ }).click();
      const clear = page.getByRole("dialog", { name: "Clear the weekly schedule?" });
      await expect(clear).toContainText(
        `This removes all ${snapshot.length} scheduled periods from ${CLASS_NAME}.`,
      );
      await expect(clear.getByRole("button", { name: "Cancel" })).toBeVisible();
      await clear.getByRole("button", { name: "Cancel" }).click();
      await expect(clear).toBeHidden();
      assert.equal((await classEntries(context, token)).length, snapshot.length);

      // Print calls the browser, not a fake button.
      await page.evaluate(() => {
        window.__printed = 0;
        window.print = () => {
          window.__printed += 1;
        };
      });
      await page.getByRole("button", { name: "Print" }).click();
      await expect.poll(() => page.evaluate(() => window.__printed)).toBe(1);

      // PDF produces a real, named file.
      const downloadPromise = page.waitForEvent("download");
      await page.getByRole("button", { name: /Export PDF/ }).click();
      const download = await downloadPromise;
      assert.equal(download.suggestedFilename(), `timetable-grade-1-${PINNED_WEEK}.pdf`);
      const target = path.join(RESULTS_DIR, download.suggestedFilename());
      await download.saveAs(target);
      assert.ok(fs.statSync(target).size > 1000, "the exported PDF must not be empty");
      fs.rmSync(target, { force: true });

      assertNoBrowserErrors(errors);
    } finally {
      await restoreClass(context, token, snapshot);
      await context.close();
      await browser.close();
    }
  });

  test("stays usable on tablet and mobile", async () => {
    const browser = await chromium.launch({ executablePath: CHROME_PATH });
    const { context, page, errors } = await loginContext(browser, { width: 900, height: 1000 });
    try {
      await page.goto(`${BASE_URL}/admin/timetable`, { waitUntil: "networkidle" });
      await page.getByLabel("Jump to week").fill(PINNED_WEEK);
      await expect(page.getByText(PINNED_RANGE).first()).toBeVisible();

      // Tablet keeps the grid and scrolls it horizontally.
      await expect(page.locator("table")).toBeVisible();
      await expect(page.getByRole("group", { name: "Choose a day" })).toBeHidden();
      const overflows = await page.locator("table").evaluate((table) => {
        const wrap = table.parentElement;
        return wrap.scrollWidth > wrap.clientWidth;
      });
      assert.equal(overflows, true, "a narrow tablet grid scrolls rather than squashing");

      // Mobile swaps the grid for a day selector and stacked period cards.
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(page.locator("table")).toBeHidden();
      const dayPicker = page.getByRole("group", { name: "Choose a day" });
      await expect(page.getByRole("group", { name: "Choose a day" })).toBeVisible();
      await expect(
        page.getByRole("button", { name: `${CLASS_NAME}, 45 periods scheduled, 9 empty` }),
      ).toBeVisible();

      await dayPicker.getByRole("button", { name: /^Tue/ }).click();
      await expect(page.getByText(`School closed — ${HOLIDAY}`)).toBeVisible();
      // The shared break is its own band, so only the eight teaching slots pause.
      await expect(page.getByText("Paused for holiday")).toHaveCount(8);

      await dayPicker.getByRole("button", { name: /^Mon/ }).click();
      await expect(page.getByText("Paused for holiday")).toHaveCount(0);
      await page.getByRole("button", { name: /Mathematics/ }).first().click();
      const drawer = periodDrawer(page);
      await expect(drawer.getByRole("heading", { name: "Edit Period" })).toBeVisible();
      await expect(drawer.getByText(`${CLASS_NAME} · Monday · P1 (1st Period)`)).toBeVisible();
      await drawer.getByRole("button", { name: "Cancel" }).click();

      assertNoBrowserErrors(errors);
    } finally {
      await context.close();
      await browser.close();
    }
  });
});
