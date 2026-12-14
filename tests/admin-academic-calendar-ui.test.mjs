import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const page = fs.readFileSync("src/pages/admin/AdminAcademicCalendar.jsx", "utf8");
const styles = fs.readFileSync("src/pages/admin/AdminAcademicCalendar.module.css", "utf8");

test("academic calendar reads holidays live instead of copying events", () => {
  assert.match(page, /academicsApi\.listHolidays\(\)/);
  assert.match(page, /groupHolidayRows\(holidaysApi\.data\)/);
  assert.match(page, /holidayDateMap\(holidayGroups\)/);
  // A holiday must not be written into academic_events, or it would double up
  // and drift after every edit.
  assert.doesNotMatch(page, /createAcademicEvent\([^)]*holiday/s);
  assert.doesNotMatch(page, /occasion:\s*holiday/i);
});

test("the month grid renders holidays and academic events side by side", () => {
  assert.match(page, /buildMonthGrid\(calYear, calMonth, today\)/);
  assert.match(page, /aria-label="Previous"/);
  assert.match(page, /aria-label="Next"/);
  assert.match(page, /monthTitle\(calYear, calMonth\)/);
  assert.match(page, /styles\.holidayChip/);
  assert.match(page, /styles\.eventChip/);
  assert.match(page, /School holiday \(closure\)/);
  assert.match(page, /Academic event/);
});

test("holidays are distinguishable from events and link back to their owner", () => {
  // Holidays are a read-only, clearly labelled source with a link to the page
  // that actually edits them.
  assert.match(page, /href="\/admin\/holidays"/);
  assert.match(page, /School holiday \(closure\)/);
  assert.match(page, /Managed in Holidays/);
  assert.match(page, /styles\.listItemBadgeHoliday/);
  assert.match(page, /Holiday/);
  assert.match(page, /School Closures/);
  // The existing event type names remain so exams stay labelled as exams.
  assert.match(page, /Examination period/);
  assert.match(page, /Result date/);
});

test("holidays spanning an academic year boundary stay in both views", () => {
  assert.match(page, /groupsOverlappingYear\(groupHolidayRows\(holidaysApi\.data\), calendarYear\)/);
  assert.match(page, /ev\.start_date <= calendarYear\.end_date && ev\.end_date >= calendarYear\.start_date/);
});

test("existing academic event management is preserved untouched", () => {
  assert.match(page, /academicsApi\.createAcademicEvent\(/);
  assert.match(page, /academicsApi\.deleteAcademicEvent\(/);
  assert.match(page, /title="Remove event"/);
  assert.match(page, /academicsApi\.createAcademicYear\(/);
  assert.match(page, /academicsApi\.createAcademicPeriod\(/);
});

test("calendar styles are tokenized and responsive", () => {
  assert.match(styles, /color: var\(--color-text\)/);
  assert.match(styles, /@media \(max-width: 42rem\)/);
  // No hex colors, no !important. Allow px in:
  // - border-width declarations (e.g., "3px solid")
  // - transform functions (e.g., "translateY(-1px)") for hover animations
  assert.doesNotMatch(styles, /#[0-9a-fA-F]{3,8}\b|!important/);
  const pxMatches = styles.match(/\b\d+px\b/g) || [];
  const nonBorderPx = pxMatches.filter((m) => {
    const context = styles.slice(Math.max(0, styles.indexOf(m) - 30), styles.indexOf(m) + m.length);
    return !/border-(?:left|right|top|bottom|width)\s*:/.test(context) &&
           !/transform\s*:/.test(context);
  });
  assert.equal(nonBorderPx.length, 0, `Unexpected px values outside border/transform declarations: ${nonBorderPx.join(", ")}`);
});
