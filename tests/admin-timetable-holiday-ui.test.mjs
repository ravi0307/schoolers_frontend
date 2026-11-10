import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const page = fs.readFileSync("src/pages/admin/AdminTimetable.jsx", "utf8");
const styles = fs.readFileSync(
  "src/pages/admin/AdminTimetable.module.css",
  "utf8",
);

test("a holiday pauses the weekly template instead of deleting periods", () => {
  // Entries stay in the response and in state; only their *active* rendering
  // is filtered. Nothing in the page deletes a period because of a holiday.
  assert.match(page, /entry && column\.isHoliday && !entry\.is_holiday_override/);
  assert.match(page, /const paused =/);
  assert.match(page, /timetableApi\.deleteEntry\(deleteTarget\.entry_id\)/);
  assert.doesNotMatch(page, /deleteEntry\([^)]*holiday/i);
  assert.doesNotMatch(page, /removeEntry\([^)]*holiday/i);
});

test("closed columns say School closed and name the holiday", () => {
  assert.match(page, /School closed/);
  assert.match(page, /column\.holidayName \|\| "Holiday"/);
  assert.match(page, /styles\.closedLabel/);
  assert.match(page, /styles\.holidayChip/);
});

test("explicit extra classes still run on a holiday", () => {
  assert.match(page, /entry\.is_holiday_override && column\.isHoliday/);
  assert.match(page, /Extra class/);
  assert.match(page, /styles\.overrideTag/);
});

test("the week notice lists every closed date in the selected week", () => {
  assert.match(page, /visibleColumns\.some\(\(column\) => column\.isHoliday\)/);
  assert.match(page, /className=\{styles\.holidayNotice\}/);
  assert.match(page, /formatHolidayDate\(column\.date\)/);
  assert.match(page, /Regular periods are paused for those dates/);
  assert.match(page, /template stays intact/);
});

test("the class cards summarise slots instead of rendering mini timetables", () => {
  assert.match(page, /const counts = classSummary\(classEntries\)/);
  assert.match(page, /counts\.scheduled/);
  assert.match(page, /counts\.empty/);
  assert.doesNotMatch(page, /timetable-preview/);
  assert.doesNotMatch(page, /timetable-class-card/);
});

test("closure styling exists and is tokenized", () => {
  assert.match(styles, /\.slotHoliday\s*\{/);
  assert.match(styles, /\.dayHeadHoliday\s*\{/);
  assert.match(styles, /\.holidayNotice\s*\{/);
  assert.match(styles, /\.lessonPaused\s*\{/);
  assert.match(styles, /\.mobileDayButtonHoliday/);
  assert.match(styles, /var\(--red-pen-light/);
  assert.match(styles, /var\(--color-danger\)/);
});
