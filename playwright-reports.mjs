import { chromium } from "playwright";
import fs from "node:fs";

const BASE = "http://localhost:5173";
const SHOTS = "test-results/reports-redesign";
fs.mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}: ${name}${detail ? " - " + detail : ""}`);
}

const consoleErrors = [];
page.on("console", (msg) => {
  if (msg.type() === "error") consoleErrors.push(msg.text());
});
page.on("pageerror", (err) => consoleErrors.push(err.message));

// Login first
await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(500);

await page.fill("input[type='text'], input:not([type='password'])", "blue.horizon");
await page.fill("input[type='password']", "admin123");
await page.click("button[type='submit']:not(.login-link)");
await page.waitForURL("**/admin/**", { timeout: 15000 }).catch(() => {});
await page.waitForTimeout(1500);

check("login succeeds", !page.url().includes("/login"), `URL: ${page.url()}`);

// Navigate to reports page
await page.goto(`${BASE}/admin/reports`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);

const title = await page.textContent("h1");
check("page title shows Reporting", title?.includes("Reporting"), `title: "${title}"`);

const summary = await page.locator("section[aria-label='School summary'] > div").count();
check("six summary cards render", summary === 6, `${summary} cards found`);

const tabCount = await page.locator("[role='tab']").count();
check("four tabs render", tabCount === 4, `${tabCount} tabs found`);

check(
  "academic year selector renders",
  (await page.locator("[role='combobox']").count()) >= 1
);
check(
  "date range inputs render",
  (await page.locator("input[type='date']").count()) === 2
);

// Overview content
for (const label of [
  "Student Attendance Trend",
  "Class-wise Strength",
  "Report Shortcuts",
  "Academic Performance",
  "Recent Reports",
]) {
  check(`overview shows ${label}`, (await page.locator(`text=${label}`).count()) > 0);
}

const donutSegments = await page.locator("text=Excellent").count();
check("academic donut renders bands", donutSegments > 0);

await page.screenshot({ path: `${SHOTS}/overview-desktop.png`, fullPage: true });

// Student Reports tab
await page.click("[role='tab']:has-text('Student Reports')");
await page.waitForTimeout(1500);
check("student table renders", (await page.locator("table[role='grid']").count()) >= 1);
check("student search renders", (await page.locator("input[type='search']").count()) >= 1);
check(
  "class + exam selects render",
  (await page.locator("[role='combobox']").count()) >= 2
);
check(
  "pagination summary renders",
  (await page.locator("text=/Showing \\d+ – \\d+ of \\d+/").count()) > 0
);
check(
  "rows per page control renders",
  (await page.locator("text=Rows per page").count()) > 0
);
check(
  "checkbox column renders",
  (await page.locator("table[role='grid'] input[type='checkbox']").count()) > 1
);
await page.screenshot({ path: `${SHOTS}/students-desktop.png`, fullPage: true });

// Student dialog
await page.locator("tbody tr").first().click();
await page.waitForTimeout(1800);
check("student dialog opens", (await page.locator("[role='dialog']").count()) >= 1);
const studentBox = await page.locator("[role='dialog']").boundingBox();
const viewport = page.viewportSize();
check(
  "student report opens as a right drawer",
  Boolean(studentBox)
    && Math.abs(studentBox.x + studentBox.width - viewport.width) < 2
    && studentBox.height >= viewport.height - 2,
  studentBox ? JSON.stringify(studentBox) : "no box"
);
const studentTabs = await page.locator("[role='dialog'] [role='tab']").count();
check("student dialog has four tabs", studentTabs === 4, `${studentTabs} tabs`);
await page.screenshot({ path: `${SHOTS}/student-dialog-profile.png` });

await page.click("[role='dialog'] [role='tab']:has-text('Attendance')");
await page.waitForTimeout(800);
check(
  "student attendance heatmap renders",
  (await page.locator("[role='dialog']").getByText("Not marked").count()) > 0
);
await page.screenshot({ path: `${SHOTS}/student-dialog-attendance.png` });

// PDF generation must work at runtime (no require("jspdf"))
const [studentDownload] = await Promise.all([
  page.waitForEvent("download", { timeout: 20000 }).catch(() => null),
  page.click("[role='dialog'] button:has-text('Download PDF')"),
]);
check(
  "student PDF downloads",
  Boolean(studentDownload) && /\.pdf$/i.test(studentDownload.suggestedFilename()),
  studentDownload ? studentDownload.suggestedFilename() : "no download event"
);

await page.click("[role='dialog'] button:has-text('Close')");
await page.waitForTimeout(500);

// Staff Reports tab
await page.click("[role='tab']:has-text('Staff Reports')");
await page.waitForTimeout(1500);
check("staff table renders", (await page.locator("table[role='grid']").count()) >= 1);
check("staff rows exist", (await page.locator("tbody tr").count()) > 0);
await page.screenshot({ path: `${SHOTS}/staff-desktop.png`, fullPage: true });

// Staff dialog
await page.locator("tbody tr").first().click();
await page.waitForTimeout(1800);
check("staff dialog opens", (await page.locator("[role='dialog']").count()) >= 1);
const staffBox = await page.locator("[role='dialog']").boundingBox();
check(
  "staff report opens as a right drawer",
  Boolean(staffBox)
    && Math.abs(staffBox.x + staffBox.width - viewport.width) < 2
    && staffBox.height >= viewport.height - 2,
  staffBox ? JSON.stringify(staffBox) : "no box"
);
const staffTabs = await page.locator("[role='dialog'] [role='tab']").count();
check("staff dialog has three tabs", staffTabs === 3, `${staffTabs} tabs`);
await page.screenshot({ path: `${SHOTS}/staff-dialog-profile.png` });

const [staffDownload] = await Promise.all([
  page.waitForEvent("download", { timeout: 20000 }).catch(() => null),
  page.click("[role='dialog'] button:has-text('Download PDF')"),
]);
check(
  "staff PDF downloads",
  Boolean(staffDownload) && /\.pdf$/i.test(staffDownload.suggestedFilename()),
  staffDownload ? staffDownload.suggestedFilename() : "no download event"
);

await page.click("[role='dialog'] button:has-text('Close')");
await page.waitForTimeout(500);

// Analytics tab
await page.click("[role='tab']:has-text('School Analytics')");
await page.waitForTimeout(1500);
check(
  "analytics cards render",
  (await page.locator("text=Student Distribution").count()) > 0
);
await page.screenshot({ path: `${SHOTS}/analytics-desktop.png`, fullPage: true });

// Mobile overview
await page.setViewportSize({ width: 390, height: 844 });
await page.click("[role='tab']:has-text('Overview')");
await page.waitForTimeout(1200);
await page.screenshot({ path: `${SHOTS}/overview-mobile.png`, fullPage: true });

const overflow = await page.evaluate(
  () => document.documentElement.scrollWidth > window.innerWidth + 1
);
check("no horizontal page overflow on mobile", !overflow);

check(
  "no console errors",
  consoleErrors.length === 0,
  consoleErrors.length ? consoleErrors.join(" | ") : ""
);

const failed = results.filter((r) => !r.ok);
console.log(`\n=== ${results.length - failed.length}/${results.length} passed ===`);
if (failed.length) {
  console.log("Failed checks:");
  failed.forEach((f) => console.log(`  - ${f.name}: ${f.detail}`));
}

await browser.close();
process.exit(failed.length ? 1 : 0);
