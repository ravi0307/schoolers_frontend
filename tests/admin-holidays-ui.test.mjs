import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const page = fs.readFileSync("src/pages/admin/AdminHolidays.jsx", "utf8");
const styles = fs.readFileSync("src/pages/admin/AdminHolidays.module.css", "utf8");
const globalStyles = fs.readFileSync("src/styles/global.css", "utf8");
const rangeUtils = fs.readFileSync("src/utils/holidayRange.js", "utf8");

test("holiday page owns its responsive tokenized styles in a CSS module", () => {
  assert.match(page, /import styles from "\.\/AdminHolidays\.module\.css"/);
  assert.doesNotMatch(page, /style=\{\{/);
  assert.doesNotMatch(page, /className="holiday-(?:form-row|table|actions-head|days-badge|span-note|editing|edit-input|edit-dates)/);
  assert.match(styles, /color: var\(--color-text\)/);
  assert.match(styles, /@media \(max-width: 42rem\)/);
  assert.doesNotMatch(styles, /#[0-9a-fA-F]{3,8}\b|!important|\b\d+px\b/);
  assert.doesNotMatch(globalStyles, /\.holiday-(?:form-row|table|actions-head|days-badge|span-note|editing|edit-input|edit-dates)/);
});

test("page header names the page, explains it, and offers the add action", () => {
  assert.match(page, /<PageHeader\b/);
  assert.match(page, /title="Holidays"/);
  assert.match(page, /subtitle="Manage school holidays, vacations and closure dates\."/);
  assert.match(page, /Add Holiday/);
  assert.match(page, /onClick=\{openAdd\}/);
});

test("summary cards are derived from the fetched holidays, never hardcoded", () => {
  assert.match(page, /summarizeHolidays\(/);
  assert.match(page, /const summary = summarizeHolidays\(/);
  assert.match(page, /Total Holidays/);
  assert.match(page, /Upcoming Holidays/);
  assert.match(page, /Total Days Off/);
  assert.match(page, /Next Holiday/);
  // The card values come from the summary object, not literal numbers.
  assert.match(page, /value: summary\.totalHolidays/);
  assert.match(page, /value: summary\.upcomingHolidays/);
  assert.match(page, /value: summary\.totalDaysOff/);
  assert.match(page, /value: nextHoliday \? nextHoliday\.occasion/);
  // Every card is rendered with a map over the derived list.
  assert.match(page, /summaryCards\.map\(\(card\)/);
});

test("calendar and list views are both provided behind a toggle", () => {
  assert.match(page, /aria-label="Holiday view"/);
  assert.match(page, /Calendar View/);
  assert.match(page, /List View/);
  assert.match(page, /viewMode === "calendar"/);
  assert.match(page, /setViewMode\("list"\)/);
});

test("calendar view supports month navigation, ranges, labels and a legend", () => {
  assert.match(page, /aria-label="Previous month"/);
  assert.match(page, /aria-label="Next month"/);
  assert.match(page, /shiftCalendar\(-1\)/);
  assert.match(page, /shiftCalendar\(1\)/);
  assert.match(page, /buildMonthGrid\(calYear, calMonth, today\)/);
  assert.match(page, /holidayDateMap\(yearGroups\)/);
  assert.match(page, /monthTitle\(calYear, calMonth\)/);
  assert.match(page, /styles\.dayHolidayLabel/);
  assert.match(page, /HOLIDAY_CATEGORIES\.map\(\(category\)/);
  assert.match(page, /Weekend/);
  assert.match(page, /Today/);
  // Multi-day ranges are drawn as one continuous run, not isolated days.
  assert.match(page, /styles\.dayRangeStart/);
  assert.match(page, /styles\.dayRangeEnd/);
});

test("list view carries the required columns, filters, sorting and pagination", () => {
  for (const heading of [
    "Holiday",
    "Start Date",
    "End Date",
    "Duration",
    "Category",
    "Academic Year",
    "Status",
  ]) {
    assert.match(page, new RegExp(`<th>${heading}</th>`), `missing ${heading} column`);
  }
  assert.match(page, /<th className=\{styles\.actionsHead\}>Actions<\/th>/);
  assert.match(page, /placeholder="Search holiday by name…"/);
  assert.match(page, /All Months/);
  assert.match(page, /All Categories/);
  assert.match(page, /All Status/);
  assert.match(page, /Soonest first/);
  assert.match(page, /Latest first/);
  assert.match(page, /<Pagination\b/);
  assert.match(page, /usePagination\(filtered, pageSize\)/);
  // Status and years are computed, not stored on the row.
  assert.match(page, /holidayStatus\(group\.start, group\.end, today\)/);
  assert.match(page, /yearNameFor\(group\)/);
});

test("add and edit use a right-side drawer rather than an inline table row", () => {
  const drawer = fs.readFileSync("src/components/ui/RightDrawer.jsx", "utf8");
  assert.match(page, /<RightDrawer/);
  assert.match(page, /onClose=\{closeForm\}/);
  assert.match(page, /closeLabel="Close holiday form"/);
  assert.match(page, /initialFocusRef=\{nameFieldRef\}/);
  assert.match(page, /ref=\{nameFieldRef\}/);
  assert.match(page, /styles\.drawerFooter/);
  assert.match(page, /form="holiday-form"/);
  assert.match(page, /Edit Holiday/);
  assert.match(page, /Add Holiday/);
  assert.doesNotMatch(page, /editingId/);
  // Escape, scroll locking and focus are owned by the shared drawer shell.
  // RightDrawer exposes the holiday-specific label and initial focus target.
  assert.match(drawer, /closeLabel = "Close drawer"/);
  assert.match(drawer, /initialFocusRef/);
  assert.match(drawer, /const initialTarget = initialFocusRef\?\.current/);
});

test("drawer validates the range and previews the inclusive duration", () => {
  assert.match(page, /Holiday Name/);
  assert.match(page, /Holiday Category/);
  assert.match(page, /Start Date/);
  assert.match(page, /End Date/);
  assert.match(page, /Description \(optional\)/);
  assert.match(page, /cannot be earlier than the start date/);
  assert.match(page, /const duration = rangeLength\(draft\.holiday_date, draft\.end_date\)/);
  assert.match(page, /Duration: \{formatHolidayLength\(duration\)\}/);
  assert.match(page, /both dates included/);
  assert.match(page, /Academic year:/);
});

test("conflicts are reviewed and must be acknowledged before saving", () => {
  assert.match(page, /academicsApi\s*\.holidayConflicts\(/s);
  assert.match(page, /exclude_holiday_id: editing\.anchor_id/);
  assert.match(page, /Schedule conflicts/);
  assert.match(page, /Academic events/);
  assert.match(page, /Examination sessions/);
  assert.match(page, /Nothing will be deleted or/);
  assert.match(page, /type="checkbox"/);
  assert.match(page, /Boolean\(acknowledgedProblem\)/);
  // An existing holiday on a date is a hard stop, not an overwrite.
  assert.match(page, /These dates already have a holiday/);
  assert.match(page, /holidayConflicts\.length > 0/);
});

test("deletion requires confirmation and explains the timetable effect", () => {
  assert.match(page, /<ConfirmDialog\b/);
  assert.match(page, /title="Delete holiday"/);
  assert.match(page, /return to the normal timetable/);
  assert.match(page, /onConfirm=\{removeHoliday\}/);
});

test("categories are defined once and shared with the API contract", () => {
  assert.match(rangeUtils, /export const HOLIDAY_CATEGORIES/);
  for (const value of ["national", "religious", "school_event", "vacation", "other"]) {
    assert.match(rangeUtils, new RegExp(`value: "${value}"`), `missing category ${value}`);
  }
});
