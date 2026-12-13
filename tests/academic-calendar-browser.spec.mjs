import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { expect, test } from "playwright/test";

/**
 * Visual + behavioural verification for /admin/academic-calendar.
 *
 * The restyle is checked by reading computed CSS (backgrounds, text colours,
 * widths) instead of class names, so a broken CSS-module lookup fails loudly.
 * The page clock is pinned to 29 Sep 2026 so the month grid matches the
 * reference capture instead of drifting with the real date.
 */

const outputDir = path.join(process.cwd(), "test-results", "academic-calendar", "visuals");

const years = [
  { year_id: 3, name: "2026-27", start_date: "2026-06-01", end_date: "2027-05-31", is_active: true },
  { year_id: 2, name: "2025-26", start_date: "2025-06-01", end_date: "2026-05-31", is_active: false },
  { year_id: 1, name: "2024-25", start_date: "2024-06-01", end_date: "2025-05-31", is_active: false },
];

const periods = [
  { period_id: 1, year_id: 3, name: "Term 1", start_date: "2026-06-01", end_date: "2026-09-30", is_active: true },
];

const eventRows = [
  {
    event_id: 11,
    year_id: 3,
    event_type: "exam_period",
    title: "Mid-Term Examination",
    description: "Written papers for every subject.",
    start_date: "2026-09-07",
    end_date: "2026-09-11",
    applicable_class_ids: [],
    subject_ids: [],
  },
  {
    event_id: 12,
    year_id: 3,
    event_type: "other",
    title: "PTM",
    description: "",
    start_date: "2026-09-19",
    end_date: "2026-09-19",
    applicable_class_ids: [],
    subject_ids: [],
  },
  {
    event_id: 13,
    year_id: 3,
    event_type: "other",
    title: "Science Fair",
    description: "",
    start_date: "2026-09-22",
    end_date: "2026-09-22",
    applicable_class_ids: [],
    subject_ids: [],
  },
  {
    event_id: 14,
    year_id: 3,
    event_type: "result_date",
    title: "Mid-Term Results",
    description: "",
    start_date: "2026-09-28",
    end_date: "2026-09-28",
    applicable_class_ids: [],
    subject_ids: [],
  },
  {
    event_id: 15,
    year_id: 3,
    event_type: "exam_period",
    title: "Unit Test 2",
    description: "",
    start_date: "2026-09-29",
    end_date: "2026-09-29",
    applicable_class_ids: [],
    subject_ids: [],
  },
];

const holidayRows = [
  { holiday_id: 31, holiday_date: "2026-09-25", occasion: "Eid-e-Milad", category: "festival", description: "" },
  { holiday_id: 32, holiday_date: "2026-10-02", occasion: "Gandhi Jayanti", category: "national", description: "" },
  { holiday_id: 33, holiday_date: "2026-11-08", occasion: "Diwali", category: "festival", description: "" },
  { holiday_id: 34, holiday_date: "2026-11-09", occasion: "Diwali", category: "festival", description: "" },
  { holiday_id: 35, holiday_date: "2026-11-10", occasion: "Diwali", category: "festival", description: "" },
  { holiday_id: 36, holiday_date: "2026-11-11", occasion: "Diwali", category: "festival", description: "" },
  { holiday_id: 37, holiday_date: "2026-12-25", occasion: "Christmas", category: "festival", description: "" },
];

async function authenticateAsAdmin(page) {
  await page.addInitScript(() => {
    localStorage.setItem("schoolers_access_token", "academic-calendar-visual-token");
    localStorage.setItem("schoolers_refresh_token", "academic-calendar-visual-refresh");
    localStorage.setItem(
      "schoolers_user",
      JSON.stringify({
        userId: 1,
        role: "admin",
        schoolId: 1,
        username: "blue.horizon",
        displayName: "Blue Horizon Admin",
        name: "Blue Horizon Admin",
        schoolName: "Blue Horizon Academy",
      })
    );
  });
}

async function installApiFixtures(page) {
  await page.route("**/api/v1/**", async (route) => {
    const pathname = new URL(route.request().url()).pathname;
    let body = {};

    if (pathname.endsWith("/auth/me")) {
      body = {
        user_id: 1,
        role: "admin",
        username: "blue.horizon",
        display_name: "Blue Horizon Admin",
        school_name: "Blue Horizon Academy",
        school_logo_url: null,
        linked_person_id: null,
      };
    } else if (pathname.endsWith("/features")) {
      body = {
        examinations_enabled: true,
        route_enabled: true,
        website_enabled: true,
        fees_enabled: true,
        salary_enabled: true,
        library_enabled: true,
      };
    } else if (pathname.endsWith("/academic-years")) {
      body = years;
    } else if (pathname.endsWith("/academic-periods")) {
      body = periods;
    } else if (pathname.endsWith("/academic-events")) {
      body = eventRows;
    } else if (pathname.endsWith("/holidays")) {
      body = holidayRows;
    } else if (pathname.endsWith("/classes")) {
      body = [];
    } else if (pathname.endsWith("/subjects")) {
      body = [];
    } else if (pathname.endsWith("/schools/1")) {
      body = { school_id: 1, name: "Blue Horizon Academy" };
    }

    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
}

async function openPage(page) {
  // The reference mockup is a 1672x941 desktop capture of September 2026.
  await page.clock.setFixedTime(new Date(2026, 8, 29, 12, 0, 0));
  await page.setViewportSize({ width: 1672, height: 941 });
  await authenticateAsAdmin(page);
  await installApiFixtures(page);
  await page.goto("/admin/academic-calendar", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Academic Calendar", level: 1 })).toBeVisible();
  await expect(page.locator('[class*="calPeriod"]').first()).toContainText("September 2026");
}

function cssOf(locator, pseudo = null) {
  return locator.evaluate((el, pseudoEl) => {
    const s = getComputedStyle(el, pseudoEl);
    const box = el.getBoundingClientRect();
    return {
      backgroundColor: s.backgroundColor,
      backgroundImage: s.backgroundImage,
      color: s.color,
      borderTopColor: s.borderTopColor,
      position: s.position,
      width: Math.round(box.width),
      height: Math.round(box.height),
      x: Math.round(box.x),
      y: Math.round(box.y),
      right: Math.round(box.x + box.width),
    };
  }, pseudo);
}

test.beforeAll(() => {
  fs.mkdirSync(outputDir, { recursive: true });
});

test("academic calendar paints the reference hero, summary cards and light workspace", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await openPage(page);

  // Hero sits on the dark admin shell.
  const title = page.getByRole("heading", { name: "Academic Calendar", level: 1 });
  assert.equal((await cssOf(title)).color, "rgb(244, 248, 250)");
  await expect(page.getByText("Manage academic years, terms, holidays and school events.")).toBeVisible();

  // Year select, ghost and cyan actions.
  await expect(page.getByLabel("Academic year", { exact: true })).toHaveValue("3");
  const addYear = page.getByRole("button", { name: "Add Academic Year" });
  const addEvent = page.getByRole("button", { name: "Add Event" });
  await expect(addYear).toBeVisible();
  assert.equal((await cssOf(addEvent)).backgroundColor, "rgb(103, 246, 249)");
  assert.equal((await cssOf(addEvent)).color, "rgb(6, 35, 48)");

  // Four tinted summary cards like the mockup.
  const cards = page.locator('[class*="summaryCard"]');
  await expect(cards).toHaveCount(4);
  for (let index = 0; index < 4; index += 1) {
    assert.equal((await cssOf(cards.nth(index))).backgroundColor, "rgb(236, 246, 254)");
  }
  const tiles = page.locator('[class*="summaryIcon"]');
  await expect(tiles).toHaveCount(4);
  assert.equal((await cssOf(tiles.nth(0))).backgroundColor, "rgb(207, 234, 254)");
  assert.equal((await cssOf(tiles.nth(1))).backgroundColor, "rgb(220, 223, 254)");
  assert.equal((await cssOf(tiles.nth(2))).backgroundColor, "rgb(205, 245, 216)");
  assert.equal((await cssOf(tiles.nth(3))).backgroundColor, "rgb(230, 217, 254)");

  // Values come from the fixtures: 2 exams + 1 result + 2 events + 4 holidays.
  await expect(cards.nth(0)).toContainText("2026-27");
  await expect(cards.nth(0)).toContainText("Current Academic Year");
  await expect(cards.nth(1)).toContainText("9");
  await expect(cards.nth(1)).toContainText("Total Events");
  await expect(cards.nth(2)).toContainText("2");
  await expect(cards.nth(2)).toContainText("Examination Periods");
  await expect(cards.nth(3)).toContainText("4");
  await expect(cards.nth(3)).toContainText("Holidays");

  const activePill = cards.nth(0).locator('[class*="activePill"]');
  assert.equal((await cssOf(activePill)).backgroundColor, "rgb(217, 248, 226)");
  assert.equal((await cssOf(activePill)).color, "rgb(18, 112, 58)");
  await expect(activePill).toHaveText("Active");

  // The workspace below the hero is the light band from the mockup.
  const workspace = page.locator('[class*="workspace"]').first();
  assert.equal((await cssOf(workspace)).backgroundColor, "rgb(244, 248, 251)");

  assert.deepEqual(errors, [], `Page errors: ${errors.join("\n")}`);

  await page.screenshot({ path: path.join(outputDir, "academic-calendar-full.png"), fullPage: true });
});

test("year rail, categories and month grid carry the reference palette", async ({ page }) => {
  await openPage(page);

  // Left rail: three years, each with its own status treatment.
  const yearRows = page.locator('button[class*="yearRow"]');
  await expect(yearRows).toHaveCount(3);
  await expect(yearRows.nth(0)).toContainText("2026-27");
  await expect(yearRows.nth(0)).toContainText("01 Jun 2026 – 31 May 2027");
  assert.equal((await cssOf(yearRows.nth(0))).backgroundColor, "rgb(189, 241, 246)");

  const statuses = page.locator('[class*="statusPill"]');
  await expect(statuses).toHaveCount(3);
  assert.deepEqual(await statuses.allTextContents(), ["Active", "Completed", "Inactive"]);
  assert.equal((await cssOf(statuses.nth(0))).backgroundColor, "rgb(217, 248, 226)");
  assert.equal((await cssOf(statuses.nth(1))).backgroundColor, "rgb(233, 238, 243)");

  // Category rows and their coloured dots.
  const categoryRows = page.locator('[class*="categoryRow"]');
  await expect(categoryRows).toHaveCount(5);
  assert.deepEqual(
    await page.locator('[class*="categoryLabel"]').allTextContents(),
    ["Examination", "Result Publication", "Holiday", "School Event", "Other"]
  );
  assert.deepEqual(
    await page.locator('[class*="categoryCount"]').allTextContents(),
    ["2", "1", "4", "2", "0"]
  );
  const dots = page.locator('[class*="categoryDot"]');
  assert.deepEqual(
    await dots.evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).backgroundColor)),
    [
      "rgb(75, 43, 181)",
      "rgb(34, 165, 90)",
      "rgb(239, 77, 116)",
      "rgb(22, 115, 230)",
      "rgb(217, 164, 5)",
    ]
  );

  // Calendar header: month title, teal Month toggle, Today button.
  await expect(page.locator('[class*="calPeriod"]').first()).toContainText("September 2026");
  const monthTab = page.getByRole("button", { name: "Month" });
  assert.equal((await cssOf(monthTab)).backgroundColor, "rgb(5, 99, 123)");
  assert.equal((await cssOf(monthTab)).color, "rgb(255, 255, 255)");
  await expect(page.getByRole("button", { name: "Week" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Today" })).toBeVisible();

  // Weekday bar.
  const weekdays = page.locator('[class*="weekdays"] > span');
  await expect(weekdays).toHaveCount(7);
  assert.deepEqual(await weekdays.allTextContents(), ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]);

  // The exam spans Mon 7 - Fri 11 as one bar across five day columns.
  const examBar = page.getByRole("button", { name: "Mid-Term Examination" });
  await expect(examBar).toBeVisible();
  const examCss = await cssOf(examBar);
  assert.equal(examCss.backgroundColor, "rgb(233, 226, 254)");
  assert.equal(examCss.color, "rgb(75, 43, 181)");
  const cellCss = await cssOf(page.locator('[role="gridcell"]').first());
  const ratio = examCss.width / cellCss.width;
  assert.ok(ratio > 4.5 && ratio < 5.1, `exam bar spans ${ratio.toFixed(2)} day columns`);

  // Single-day chips keep their category colours.
  const holidayChip = page.getByRole("link", { name: "Eid-e-Milad" });
  await expect(holidayChip).toBeVisible();
  assert.equal((await cssOf(holidayChip)).backgroundColor, "rgb(253, 228, 234)");
  assert.equal((await cssOf(holidayChip)).color, "rgb(168, 52, 80)");

  const resultChip = page.getByRole("button", { name: "Mid-Term Results" });
  assert.equal((await cssOf(resultChip)).backgroundColor, "rgb(205, 249, 216)");
  assert.equal((await cssOf(resultChip)).color, "rgb(18, 105, 58)");

  const eventChip = page.getByRole("button", { name: "PTM" });
  assert.equal((await cssOf(eventChip)).backgroundColor, "rgb(216, 236, 254)");
  assert.equal((await cssOf(eventChip)).color, "rgb(20, 88, 156)");

  // Today (29 Sep in the pinned clock) is the selected cell with a cyan ring.
  const selected = page.locator('[role="gridcell"][aria-selected="true"]');
  await expect(selected).toHaveCount(1);
  await expect(selected).toContainText("29");
  assert.equal((await cssOf(selected)).backgroundColor, "rgb(230, 253, 255)");
  assert.equal((await cssOf(selected, "::after")).borderTopColor, "rgb(62, 214, 224)");

  // Legend labels from the mockup.
  for (const label of ["School holiday (closure)", "Academic event", "Examination period", "Result date"]) {
    await expect(page.getByText(label, { exact: true })).toBeVisible();
  }

  await page.screenshot({ path: path.join(outputDir, "academic-calendar-month.png"), fullPage: true });
});

test("the event drawer keeps the mockup detail layout and actions", async ({ page }) => {
  await openPage(page);

  await page.getByRole("button", { name: "Mid-Term Examination" }).click();

  const drawer = page.locator('aside[aria-label="Event details"]');
  await expect(drawer).toBeVisible();
  const drawerCss = await cssOf(drawer);
  assert.equal(drawerCss.backgroundColor, "rgb(255, 255, 255)");
  assert.equal(drawerCss.width, 360);

  await expect(drawer.getByRole("heading", { name: "Mid-Term Examination" })).toBeVisible();
  await expect(drawer.locator('[class*="typePill"]')).toHaveText("Examination");
  assert.equal((await cssOf(drawer.locator('[class*="typePill"]'))).backgroundColor, "rgb(233, 226, 254)");
  assert.equal((await cssOf(drawer.locator('[class*="typePill"]'))).color, "rgb(75, 43, 181)");

  await expect(drawer).toContainText("Date Range");
  await expect(drawer).toContainText(/07 Sept? 2026 – 11 Sept? 2026/);
  await expect(drawer).toContainText("Applicable Classes");
  await expect(drawer).toContainText("All Classes");
  await expect(drawer).toContainText("Subjects");
  await expect(drawer).toContainText("All Subjects");
  await expect(drawer).toContainText("Written papers for every subject.");

  const edit = drawer.getByRole("button", { name: "Edit" });
  const duplicate = drawer.getByRole("button", { name: "Duplicate" });
  const remove = drawer.getByRole("button", { name: "Delete" });
  await expect(edit).toBeVisible();
  await expect(duplicate).toBeVisible();
  assert.equal((await cssOf(remove)).color, "rgb(179, 38, 63)");

  // The drawer sits beside the calendar instead of covering it.
  const calendarBox = await page.locator('[class*="calendarCard"]').boundingBox();
  const drawerBox = await drawer.boundingBox();
  assert.ok(
    calendarBox.x + calendarBox.width <= drawerBox.x + 1,
    `calendar right edge ${calendarBox.x + calendarBox.width} overlaps drawer left edge ${drawerBox.x}`
  );

  // Let the slide-in animation settle before capturing.
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(outputDir, "academic-calendar-drawer.png"), fullPage: true });

  // Edit swaps the drawer to the form with the event pre-filled.
  await edit.click();
  await expect(drawer.getByRole("heading", { name: "Edit Event" })).toBeVisible();
  await expect(drawer.getByLabel("Event start date")).toHaveValue("2026-09-07");
  await expect(drawer.getByRole("button", { name: "Save Changes" })).toBeVisible();
  await page.screenshot({ path: path.join(outputDir, "academic-calendar-drawer-edit.png"), fullPage: true });

  // Cancel closes the edit form without saving.
  await drawer.getByRole("button", { name: "Cancel" }).click();
  await expect(drawer).toBeHidden();
});

test("layout stays inside the viewport at 1440px with the drawer open", async ({ page }) => {
  await openPage(page);
  await page.setViewportSize({ width: 1440, height: 900 });

  const pageWidth = () => page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
  }));

  const base = await pageWidth();
  assert.ok(base.document <= base.viewport, `document.scrollWidth ${base.document} > viewport ${base.viewport}`);

  await page.getByRole("button", { name: "Mid-Term Examination" }).click();
  const drawer = page.locator('aside[aria-label="Event details"]');
  await expect(drawer).toBeVisible();

  const withDrawer = await pageWidth();
  assert.ok(
    withDrawer.document <= withDrawer.viewport,
    `drawer layout scrollWidth ${withDrawer.document} > viewport ${withDrawer.viewport}`
  );
  // Below 95rem the drawer floats over the page instead of squeezing the
  // calendar to unreadable columns, and it spans the viewport height.
  const drawerCss = await cssOf(drawer);
  assert.equal(drawerCss.position, "fixed");
  assert.ok(drawerCss.height >= 850, `floating drawer height ${drawerCss.height}px`);
  const calendarBox = await page.locator('[class*="calendarCard"]').boundingBox();
  const drawerBox = await drawer.boundingBox();
  assert.ok(drawerBox.x >= calendarBox.x + 280, "floating drawer left the page");

  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(outputDir, "academic-calendar-1440.png"), fullPage: true });
});

test("academic year and terms management stay reachable from the new chrome", async ({ page }) => {
  await openPage(page);

  await page.getByRole("button", { name: "Add Academic Year" }).click();
  const yearModal = page.getByRole("heading", { name: "New academic year" });
  await expect(yearModal).toBeVisible();
  await expect(page.getByLabel("Year start date")).toBeVisible();
  await expect(page.getByLabel("Year end date")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add year" })).toBeVisible();
  await page.getByLabel("Close drawer", { exact: true }).click();
  await expect(yearModal).toBeHidden();

  await page.getByRole("button", { name: /Terms & events in 2026-27/ }).click();
  const termsDrawer = page.getByRole("dialog", { name: "Terms in 2026-27", exact: true });
  await expect(termsDrawer).toBeVisible();
  await expect(termsDrawer.getByText("Term 1")).toBeVisible();
  // Scoped to the terms drawer: the year's "Deactivate 2026-27" button is separate.
  await expect(termsDrawer.getByRole("button", { name: "Deactivate", exact: true })).toBeVisible();
  await expect(termsDrawer.getByRole("button", { name: "Add term" })).toBeVisible();
  await page.getByLabel("Close drawer", { exact: true }).click();
  await expect(termsDrawer).toBeHidden();
});

test("month navigation and the week/list views still work after the restyle", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await openPage(page);

  // Month churn: next then previous returns to September 2026.
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.locator('[class*="calPeriod"]').first()).toContainText("October 2026");
  await page.getByRole("button", { name: "Previous" }).click();
  await expect(page.locator('[class*="calPeriod"]').first()).toContainText("September 2026");

  // Week view paints seven day columns with the exam in the first week.
  await page.getByRole("button", { name: "Week" }).click();
  const weekHeader = page.locator('[class*="weekDayHeader"]');
  await expect(weekHeader).toHaveCount(7);
  await expect(weekHeader.first()).toContainText("Sun");
  await expect(page.locator('[class*="calPeriod"]').first()).toContainText("Week of Sep 27, 2026");
  await expect(page.getByRole("button", { name: "Today" })).toBeVisible();
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(outputDir, "academic-calendar-week.png"), fullPage: true });

  // List view lists academic events and school closures side by side.
  await page.getByRole("button", { name: "List" }).click();
  await expect(page.getByRole("heading", { name: "Academic Events" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "School Closures" })).toBeVisible();
  await expect(page.locator('button[class*="listItem"]').filter({ hasText: "Mid-Term Examination" })).toBeVisible();
  await expect(page.locator('a[class*="listItemHoliday"]').filter({ hasText: "Eid-e-Milad" })).toBeVisible();
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(outputDir, "academic-calendar-list.png"), fullPage: true });

  // Back to the month grid for a clean capture.
  await page.getByRole("button", { name: "Month" }).click();
  await expect(page.locator('[class*="weekdays"]')).toBeVisible();

  assert.deepEqual(errors, [], `Page errors: ${errors.join("\n")}`);
});
