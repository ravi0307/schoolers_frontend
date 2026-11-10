import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const page = fs.readFileSync("src/pages/admin/AdminTimetable.jsx", "utf8");
const styles = fs.readFileSync("src/styles/global.css", "utf8");

test("a holiday pauses the weekly template instead of deleting periods", () => {
  // Entries stay in the response and in state; only their *active* rendering
  // is filtered. Nothing in the page calls delete for a holiday.
  assert.match(page, /const activeEntries = column\.entries\.filter\(/);
  assert.match(page, /!column\.isHoliday \|\| entry\.is_holiday_override/);
  assert.match(page, /const pausedCount = column\.entries\.length - activeEntries\.length/);
  assert.doesNotMatch(page, /deleteEntry\([^)]*holiday/i);
  assert.doesNotMatch(page, /removeEntry\([^)]*holiday/i);
});

test("closed columns say School Closed and name the holiday", () => {
  assert.match(page, /className="timetable-closed-block"/);
  assert.match(page, /School Closed/);
  assert.match(page, /column\.holidayName \|\| "Holiday"/);
  assert.match(page, /timetable-closed-title/);
});

test("explicit extra classes still run on a holiday", () => {
  assert.match(page, /entry\.is_holiday_override/);
  assert.match(page, /Extra class held during a school holiday/);
});

test("the week header notice lists every closed date in the selected week", () => {
  assert.match(page, /const weekHolidays = useMemo\(/);
  assert.match(page, /column\.isHoliday/);
  assert.match(page, /className="timetable-closure-notice"/);
  assert.match(page, /formatHolidayDate\(column\.date\)/);
  assert.match(page, /template is unchanged and resumes/);
});

test("the class summary cards mark closed cells rather than showing lessons", () => {
  assert.match(page, /const showsHere = entry && \(!holiday \|\| entry\.is_holiday_override\)/);
  assert.match(page, /timetable-preview-closed/);
  assert.match(page, /Closed/);
});

test("closure styling exists and is tokenized", () => {
  assert.match(styles, /\.timetable-closed-block\s*\{/);
  assert.match(styles, /\.timetable-closure-notice\s*\{/);
  assert.match(styles, /\.timetable-closure-hint\s*\{/);
  assert.match(styles, /color: var\(--red-pen\)/);
});
