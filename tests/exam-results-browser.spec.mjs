import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { expect, test } from "playwright/test";

/**
 * Visual + behavioural verification for /admin/exam-results.
 *
 * The page styling is verified against the reference mockup by asserting
 * computed CSS (backgrounds, colors, widths) rather than only class names,
 * so a broken CSS-module lookup can never pass silently.
 */

const outputDir = path.join(process.cwd(), "test-results", "exam-results", "visuals");

const exam = {
  exam_id: 7,
  name: "Mid-Term Examination",
  status: "published",
  year_name: "2026-27",
  period_name: "07 Sep 2026 – 16 Sep 2026",
};

const rows = [
  { student_id: 1, admission_no: "STU0061", name: "Aarav Sharma", class_name: "Grade 6", marks_obtained: 482, maximum_marks: 500, percentage: 96.4, grade: "A+" },
  { student_id: 2, admission_no: "STU0062", name: "Ananya Sen", class_name: "Grade 6", marks_obtained: 468, maximum_marks: 500, percentage: 93.6, grade: "A+" },
  { student_id: 3, admission_no: "STU0063", name: "Vihaan Gupta", class_name: "Grade 6", marks_obtained: 451, maximum_marks: 500, percentage: 90.2, grade: "A+" },
  { student_id: 4, admission_no: "STU0064", name: "Mira Kapoor", class_name: "Grade 6", marks_obtained: 438, maximum_marks: 500, percentage: 87.6, grade: "A" },
  { student_id: 5, admission_no: "STU0065", name: "Rohan Mehta", class_name: "Grade 6", marks_obtained: 421, maximum_marks: 500, percentage: 84.2, grade: "A" },
  { student_id: 6, admission_no: "STU0066", name: "Ishita Rao", class_name: "Grade 6", marks_obtained: 398, maximum_marks: 500, percentage: 79.6, grade: "B+" },
  { student_id: 7, admission_no: "STU0067", name: "Kabir Singh", class_name: "Grade 6", marks_obtained: 376, maximum_marks: 500, percentage: 75.2, grade: "B+" },
  { student_id: 8, admission_no: "STU0068", name: "Diya Verma", class_name: "Grade 6", marks_obtained: 356, maximum_marks: 500, percentage: 71.2, grade: "B" },
  { student_id: 9, admission_no: "STU0069", name: "Arjun Nair", class_name: "Grade 6", marks_obtained: null, maximum_marks: 500, percentage: null, grade: null },
  { student_id: 10, admission_no: "STU0070", name: "Saanvi Chawla", class_name: "Grade 6", marks_obtained: null, maximum_marks: 500, percentage: null, grade: null },
];

const studentDetail = {
  student_id: 2,
  name: "Ananya Sen",
  admission_no: "STU0062",
  class_name: "Grade 6",
  grade: "A+",
  remarks: "Excellent performance. Keep up the good work!",
  overall: { obtained: 468, possible: 500, percentage: 93.6 },
  subjects: [
    { subject_name: "English", score: 94, max_marks: 100, percentage: 94, grade: "A+" },
    { subject_name: "Hindi", score: 92, max_marks: 100, percentage: 92, grade: "A+" },
    { subject_name: "Mathematics", score: 96, max_marks: 100, percentage: 96, grade: "A+" },
    { subject_name: "Science", score: 93, max_marks: 100, percentage: 93, grade: "A+" },
    { subject_name: "Social Studies", score: 93, max_marks: 100, percentage: 93, grade: "A+" },
  ],
};

async function authenticateAsAdmin(page) {
  await page.addInitScript(() => {
    localStorage.setItem("schoolers_access_token", "exam-results-visual-token");
    localStorage.setItem("schoolers_refresh_token", "exam-results-visual-refresh");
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
    } else if (pathname.endsWith("/examinations")) {
      body = [exam];
    } else if (pathname.includes("/exam-results/overview/")) {
      body = {
        total_students: 1248,
        results_published: 1196,
        incomplete_results: 52,
        class_average: 76.4,
        highest_score: 98,
        published_rate: 95.8,
        incomplete_rate: 4.2,
      };
    } else if (pathname.includes("/student/") && pathname.includes("/exam-results/")) {
      body = studentDetail;
    } else if (pathname.includes("/exam-results/")) {
      body = { items: rows, total: 134, total_pages: 14, page: 1, page_size: 10 };
    } else if (pathname.endsWith("/schools/1")) {
      body = { school_id: 1, name: "Blue Horizon Academy" };
    }

    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
}

async function openPage(page) {
  // The reference mockup is a 1672x941 desktop capture.
  await page.setViewportSize({ width: 1672, height: 941 });
  await authenticateAsAdmin(page);
  await installApiFixtures(page);
  await page.goto("/admin/exam-results", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Exam Results", level: 1 })).toBeVisible();
  await expect(page.locator("table tbody tr")).toHaveCount(10);
}

function cssOf(locator) {
  return locator.evaluate((el) => {
    const s = getComputedStyle(el);
    return {
      backgroundColor: s.backgroundColor,
      color: s.color,
      borderTopColor: s.borderTopColor,
      width: Math.round(el.getBoundingClientRect().width),
    };
  });
}

test.beforeAll(() => {
  fs.mkdirSync(outputDir, { recursive: true });
});

test("exam results page matches the reference layout and palette", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await openPage(page);

  // The page paints its own light surface instead of the dark admin shell.
  const shell = page.locator('[class*="pageShell"]');
  await expect(shell).toBeVisible();
  const shellCss = await cssOf(shell);
  assert.equal(shellCss.backgroundColor, "rgb(244, 248, 250)");
  assert.equal(shellCss.color, "rgb(20, 44, 59)");

  // Breadcrumb + header actions.
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText("Academics");
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText("Exam Results");

  const exportBtn = page.getByRole("button", { name: "Export Results" });
  const printBtn = page.getByRole("button", { name: "Print Report Cards" });
  await expect(exportBtn).toBeVisible();
  await expect(printBtn).toBeVisible();
  const exportCss = await cssOf(exportBtn);
  const printCss = await cssOf(printBtn);
  assert.equal(exportCss.backgroundColor, "rgb(255, 255, 255)");
  assert.equal(printCss.backgroundColor, "rgb(16, 72, 99)");
  assert.equal(printCss.color, "rgb(255, 255, 255)");

  // Published examination strip.
  await expect(page.locator('[class*="examLabel"]').first()).toContainText("Published Examination");
  const examBadge = page.locator('[class*="examBadge"]').first();
  const badgeCss = await cssOf(examBadge);
  assert.equal(badgeCss.backgroundColor, "rgb(231, 247, 236)");
  assert.equal(badgeCss.color, "rgb(21, 128, 61)");
  await expect(page.locator('[class*="examMeta"]')).toHaveCount(2);
  const examCard = page.locator('[class*="examCard"]').first();
  await expect(examCard).toContainText("2026-27");
  await expect(examCard).toContainText("07 Sep 2026 – 16 Sep 2026");

  // Five tinted KPI cards with the mockup values.
  const kpis = page.locator('[class*="kpiCard"]');
  await expect(kpis).toHaveCount(5);
  const kpiText = await kpis.allTextContents();
  for (const expected of ["1,248", "1,196", "52", "76.40%", "98.00%", "Total Students", "Results Published", "Incomplete Results", "Class Average", "Highest Score"]) {
    assert.ok(kpiText.some((t) => t.includes(expected)), `KPI card missing "${expected}"`);
  }
  assert.equal((await cssOf(kpis.nth(0))).backgroundColor, "rgb(238, 244, 255)");
  assert.equal((await cssOf(kpis.nth(1))).backgroundColor, "rgb(236, 253, 243)");
  assert.equal((await cssOf(kpis.nth(2))).backgroundColor, "rgb(254, 242, 242)");
  assert.equal((await cssOf(kpis.nth(4))).backgroundColor, "rgb(246, 240, 255)");

  // Filter card labels and controls.
  for (const label of ["Academic Year", "Examination", "Class", "Subject", "Search Student"]) {
    await expect(page.locator('[class*="filterLabel"]', { hasText: label })).toBeVisible();
  }
  for (const name of ["Academic Year", "Examination", "Class", "Subject", "Search Student"]) {
    await expect(page.getByLabel(name, { exact: true })).toBeVisible();
  }
  const applyBtn = page.getByRole("button", { name: "Apply Filters" });
  await expect(applyBtn).toBeVisible();
  assert.equal((await cssOf(applyBtn)).backgroundColor, "rgb(16, 72, 99)");
  await expect(page.getByRole("button", { name: "Clear" })).toBeVisible();

  // Table header sequence.
  const headers = await page.locator("table thead th").allTextContents();
  const normalized = headers.map((h) => h.trim().toUpperCase());
  assert.deepEqual(normalized, [
    "STUDENT ID",
    "STUDENT NAME",
    "CLASS",
    "MARKS OBTAINED",
    "MAXIMUM MARKS",
    "PERCENTAGE",
    "GRADE",
    "RESULT STATUS",
    "ACTION",
  ]);

  // Grade pills carry a real colored background (the bug this test guards).
  const aPlusPill = page.locator("table tbody tr").first().locator('[class*="gradePill"]');
  const aPlusCss = await cssOf(aPlusPill);
  assert.equal(aPlusCss.backgroundColor, "rgb(220, 252, 231)");
  assert.equal(aPlusCss.color, "rgb(21, 128, 61)");

  const bPlusPill = page.getByText("B+", { exact: true }).first();
  const bPlusCss = await cssOf(bPlusPill);
  assert.equal(bPlusCss.backgroundColor, "rgb(254, 243, 199)");

  // Published / Incomplete status pills.
  const publishedPill = page.locator("table tbody tr").first().locator('[class*="statusPill"]');
  const publishedCss = await cssOf(publishedPill);
  assert.equal(publishedCss.backgroundColor, "rgb(231, 247, 236)");
  assert.equal(publishedCss.color, "rgb(21, 128, 61)");

  const incompletePill = page.locator("table tbody tr").nth(8).locator('[class*="statusPill"]');
  const incompleteCss = await cssOf(incompletePill);
  assert.equal(incompleteCss.backgroundColor, "rgb(254, 226, 226)");
  assert.equal(incompleteCss.color, "rgb(185, 28, 28)");
  await expect(incompletePill).toContainText("Incomplete");

  // Two action buttons per row.
  await expect(page.locator("table tbody tr").first().getByRole("button")).toHaveCount(2);

  // Pagination footer.
  await expect(page.locator('[class*="paginationInfo"]')).toHaveText("Showing 1–10 of 134 students");
  await expect(page.getByLabel("Rows per page")).toHaveValue("10");
  await expect(page.getByRole("button", { name: "Page 1", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: "Page 14" })).toBeVisible();

  // Compact rows like the mockup (36–42px), not the old 55px balloon.
  const rowBox = await page.locator("table tbody tr").first().boundingBox();
  assert.ok(rowBox.height >= 34 && rowBox.height <= 42, `row height ${rowBox.height}px`);

  assert.deepEqual(errors, [], `Page errors: ${errors.join("\n")}`);

  await page.setViewportSize({ width: 1672, height: 941 });
  await page.screenshot({ path: path.join(outputDir, "exam-results-full.png"), fullPage: true });
});

test("result details drawer opens with the student's subject-wise breakdown", async ({ page }) => {
  await openPage(page);
  await page.setViewportSize({ width: 1672, height: 941 });

  await page.getByRole("button", { name: "View details for Ananya Sen" }).click();

  const drawer = page.locator('aside[aria-label="Result Details"]');
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("heading", { name: "Result Details" })).toBeVisible();
  await expect(drawer.getByText("Ananya Sen")).toBeVisible();
  await expect(drawer.getByText("STU0062")).toBeVisible();
  await expect(drawer.getByText("Grade 6")).toBeVisible();

  const drawerCss = await cssOf(drawer);
  assert.equal(drawerCss.backgroundColor, "rgb(255, 255, 255)");
  assert.equal(drawerCss.width, 340);

  // The selected table row is highlighted.
  const selectedRow = page.locator("table tbody tr").nth(1);
  await expect(selectedRow).toHaveClass(/rowSelected/);
  // Move the pointer off the row so the selected (non-hover) tint is measured.
  await page.mouse.move(4, 4);
  await expect
    .poll(async () => (await cssOf(selectedRow)).backgroundColor)
    .toBe("rgb(232, 244, 251)");

  // The drawer sits beside the table instead of covering its Action column.
  const tableBox = await page.locator('[class*="tableCard"]').boundingBox();
  const drawerBox = await drawer.boundingBox();
  assert.ok(
    tableBox.x + tableBox.width <= drawerBox.x,
    `table right edge ${tableBox.x + tableBox.width} overlaps drawer left edge ${drawerBox.x}`
  );

  // Tabs.
  for (const tab of ["Subject-wise Result", "Summary", "History"]) {
    await expect(drawer.getByRole("button", { name: tab })).toBeVisible();
  }

  // Subject-wise table rows.
  const subjectRows = drawer.locator("table tbody tr");
  await expect(subjectRows).toHaveCount(5);
  await expect(drawer.getByText("English")).toBeVisible();
  await expect(drawer.getByText("Mathematics")).toBeVisible();
  await expect(drawer.getByText("Social Studies")).toBeVisible();

  // Overall result card.
  const overall = drawer.locator('[class*="overallResult"]');
  assert.equal((await cssOf(overall)).backgroundColor, "rgb(236, 253, 243)");
  await expect(overall).toContainText("Overall Result");
  await expect(overall).toContainText("468 / 500");
  await expect(overall).toContainText("93.60%");
  await expect(overall.getByText("A+", { exact: true })).toBeVisible();
  await expect(overall).toContainText("Published");

  // Remarks + footer actions.
  await expect(drawer.locator('[class*="remarksBox"]')).toContainText("Excellent performance. Keep up the good work!");
  await expect(drawer.getByRole("button", { name: "Print Report Card" })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Download PDF" })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Close", exact: true })).toBeVisible();

  await page.screenshot({ path: path.join(outputDir, "exam-results-drawer.png"), fullPage: true });

  // Summary tab reuses the overall card, History shows the empty state.
  await drawer.getByRole("button", { name: "Summary" }).click();
  await expect(drawer.locator('[class*="overallResult"]')).toBeVisible();
  await drawer.getByRole("button", { name: "History" }).click();
  await expect(drawer.getByText("Examination history for Ananya Sen")).toBeVisible();

  await drawer.getByRole("button", { name: "Close", exact: true }).click();
  await expect(drawer).toBeHidden();
});

test("page stays readable without horizontal overflow at 1440px", async ({ page }) => {
  await openPage(page);
  await page.setViewportSize({ width: 1440, height: 900 });

  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
  }));
  assert.ok(
    dimensions.document <= dimensions.viewport,
    `document.scrollWidth ${dimensions.document} > viewport ${dimensions.viewport}`
  );

  await expect(page.locator('[class*="kpiCard"]')).toHaveCount(5);

  // With the drawer open the split layout must still not overflow the page.
  await page.getByRole("button", { name: "View details for Ananya Sen" }).click();
  await expect(page.locator('aside[aria-label="Result Details"]')).toBeVisible();
  const withDrawer = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
  }));
  assert.ok(
    withDrawer.document <= withDrawer.viewport,
    `drawer layout scrollWidth ${withDrawer.document} > viewport ${withDrawer.viewport}`
  );

  await page.screenshot({ path: path.join(outputDir, "exam-results-1440.png"), fullPage: true });
});

test("search, clear and rows-per-page stay in sync with the filters", async ({ page }) => {
  await openPage(page);

  const search = page.getByLabel("Search Student", { exact: true });
  await search.fill("Ananya");
  await expect(search).toHaveValue("Ananya");

  await page.getByRole("button", { name: "Clear" }).click();
  await expect(search).toHaveValue("");

  await page.getByLabel("Rows per page").selectOption("20");
  await expect(page.locator('[class*="paginationInfo"]')).toHaveText("Showing 1–20 of 134 students");
});
