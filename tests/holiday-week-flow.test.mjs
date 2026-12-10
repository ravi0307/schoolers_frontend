import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  TIMETABLE_DAYS,
  buildWeekColumns,
  formatWeekRange,
  formatHolidayDate,
  holidayMapByDate,
  holidayNamesByWeekday,
  isSameWeekIso,
  mergeWeekColumns,
  shiftWeekIso,
  startOfWeekIso,
  toIsoDate,
} from "../src/utils/timetableFlow.js";
import {
  addDaysIso,
  buildTeacherPeriodRows,
  computeTeacherWorkload,
  entryDurationMinutes,
  formatDuration,
  isTeacherEntryLive,
  matchesTeacherFilters,
  teacherEntryStatus,
} from "../src/utils/teacherTimetable.js";

const root = path.resolve(".");

function source(file) {
  return fs.readFileSync(path.join(root, file), "utf8");
}

function assertContains(file, patterns) {
  const text = source(file);
  for (const pattern of patterns) {
    assert.match(text, pattern, `${file} is missing ${pattern}`);
  }
}

/*
 * The week helpers must agree with the backend's common/week.py. If they drift,
 * the timetable would highlight the wrong column as a holiday, so the Monday
 * arithmetic is pinned here rather than only smoke-tested through the UI.
 */

test("startOfWeekIso snaps every day back to its Monday", () => {
  // 2026-09-21 is a Monday, 2026-09-27 the Sunday of the same week.
  assert.equal(startOfWeekIso(new Date(2026, 8, 21)), "2026-09-21");
  assert.equal(startOfWeekIso(new Date(2026, 8, 23)), "2026-09-21");
  assert.equal(startOfWeekIso(new Date(2026, 8, 27)), "2026-09-21");
  // Week boundaries roll correctly.
  assert.equal(startOfWeekIso(new Date(2026, 8, 28)), "2026-09-28");
  assert.equal(startOfWeekIso(new Date(2026, 9, 1)), "2026-09-28");
  assert.equal(startOfWeekIso(new Date(2026, 0, 1)), "2025-12-29");
});

test("startOfWeekIso defaults to the current week", () => {
  const now = new Date();
  const expected = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  expected.setDate(expected.getDate() - ((expected.getDay() + 6) % 7));
  assert.equal(startOfWeekIso(), startOfWeekIso(expected));
  assert.equal(isSameWeekIso(startOfWeekIso(), now), true);
});

test("toIsoDate formats in local time, not UTC", () => {
  assert.equal(toIsoDate(new Date(2026, 8, 21)), "2026-09-21");
  assert.equal(toIsoDate(new Date(2026, 0, 5)), "2026-01-05");
  assert.equal(toIsoDate(new Date("nonsense")), "");
});

test("shiftWeekIso moves whole weeks in both directions", () => {
  assert.equal(shiftWeekIso("2026-09-21", 1), "2026-09-28");
  assert.equal(shiftWeekIso("2026-09-21", 2), "2026-10-05");
  assert.equal(shiftWeekIso("2026-09-21", -1), "2026-09-14");
  assert.equal(shiftWeekIso("2026-09-21", 0), "2026-09-21");
  // Crosses a month and a year boundary without drifting.
  assert.equal(shiftWeekIso("2026-09-28", 1), "2026-10-05");
  assert.equal(shiftWeekIso("2026-12-28", 1), "2027-01-04");
  assert.equal(shiftWeekIso("2027-01-04", -1), "2026-12-28");
});

test("isSameWeekIso compares by week, not by exact date", () => {
  assert.equal(isSameWeekIso("2026-09-21", "2026-09-23"), true);
  assert.equal(isSameWeekIso("2026-09-21", "2026-09-27"), true);
  assert.equal(isSameWeekIso("2026-09-21", "2026-09-28"), false);
});

test("formatWeekRange labels the visible week", () => {
  assert.equal(formatWeekRange("2026-09-21"), "21 Sep - 27 Sep 2026");
  // Spanning a month keeps both month names.
  assert.equal(formatWeekRange("2026-09-28"), "28 Sep - 4 Oct 2026");
});

test("buildWeekColumns returns seven Monday-first columns with dates", () => {
  const columns = buildWeekColumns("2026-09-21");
  assert.equal(columns.length, 7);
  assert.deepEqual(columns.map((c) => c.day), TIMETABLE_DAYS);
  assert.equal(columns[0].date, "2026-09-21");
  assert.equal(columns[6].date, "2026-09-27");
  // Local columns are not holidays or entries until the API says so.
  assert.ok(columns.every((c) => c.isHoliday === false));
  assert.ok(columns.every((c) => c.entries.length === 0));
});

test("buildWeekColumns accepts a date in the middle of the target week", () => {
  assert.deepEqual(
    buildWeekColumns("2026-09-21").map((c) => c.date),
    buildWeekColumns("2026-09-23").map((c) => c.date)
  );
});

test("mergeWeekColumns applies the server's holiday flags and entries", () => {
  const columns = buildWeekColumns("2026-09-21");
  const week = {
    week_start: "2026-09-21",
    week_end: "2026-09-27",
    days: [
      { day_of_week: "Mon", date: "2026-09-21", is_holiday: false, entries: [{ entry_id: 1 }] },
      { day_of_week: "Sat", date: "2026-09-26", is_holiday: true, entries: [] },
      { day_of_week: "Sun", date: "2026-09-27", is_holiday: true, entries: [] },
    ],
  };
  const merged = mergeWeekColumns(columns, week);
  assert.equal(merged.length, 7);
  const byDay = new Map(merged.map((c) => [c.day, c]));
  assert.equal(byDay.get("Mon").entries.length, 1);
  assert.equal(byDay.get("Mon").isHoliday, false);
  // The days the server did not mention keep their locally built date.
  assert.equal(byDay.get("Tue").date, "2026-09-22");
  assert.equal(byDay.get("Tue").isHoliday, false);
  assert.equal(byDay.get("Sat").isHoliday, true);
  assert.equal(byDay.get("Sun").isHoliday, true);
  // Every column is still present, so the grid never loses a weekday.
  assert.deepEqual(merged.map((c) => c.day), TIMETABLE_DAYS);
});

test("mergeWeekColumns tolerates an empty or absent week response", () => {
  const columns = buildWeekColumns("2026-09-21");
  assert.equal(mergeWeekColumns(columns, null), columns);
  assert.equal(mergeWeekColumns(columns, { days: [] }), columns);
});

test("holidayMapByDate keys the GET /holidays list by date, not weekday", () => {
  const map = holidayMapByDate([
    { occasion: "Diwali", holiday_date: "2026-11-08" },
    { occasion: "Christmas", holiday_date: "2026-12-25" },
  ]);
  assert.equal(map.get("2026-11-08"), "Diwali");
  assert.equal(map.get("2026-12-25"), "Christmas");
  // A weekday key is what made every future Diwali a holiday; it must be absent.
  assert.equal(map.get("Sun"), undefined);
  assert.equal(holidayMapByDate([]).size, 0);
  assert.equal(holidayMapByDate(null).size, 0);
});

test("holidayMapByDate skips rows with no usable date", () => {
  const map = holidayMapByDate([
    { occasion: "No date" },
    { occasion: "Diwali", holiday_date: "2026-11-08" },
  ]);
  assert.equal(map.size, 1);
  assert.equal(map.get("2026-11-08"), "Diwali");
});

test("holidayNamesByWeekday marks only the week that contains a holiday", () => {
  const list = [
    { occasion: "Diwali", holiday_date: "2026-11-08" },   // Sunday
    { occasion: "Christmas", holiday_date: "2026-12-25" }, // Friday
  ];
  // The week containing Diwali highlights that Sunday only.
  assert.deepEqual(holidayNamesByWeekday(list, "2026-11-02"), { Sun: "Diwali" });
  // A different week is clean, even though it shares that weekday.
  assert.deepEqual(holidayNamesByWeekday(list, "2026-11-09"), {});
  // Christmas highlights its own Friday, not Diwali's Sunday.
  assert.deepEqual(holidayNamesByWeekday(list, "2026-12-21"), { Fri: "Christmas" });
  // A mid-week start snaps to the same Monday.
  assert.deepEqual(holidayNamesByWeekday(list, "2026-11-05"), { Sun: "Diwali" });
});

test("holidayNamesByWeekday can report two holidays in one week", () => {
  const list = [
    { occasion: "A", holiday_date: "2026-11-10" },
    { occasion: "B", holiday_date: "2026-11-12" },
  ];
  assert.deepEqual(holidayNamesByWeekday(list, "2026-11-09"), { Tue: "A", Thu: "B" });
});

test("formatHolidayDate renders a stable label for the table", () => {
  assert.equal(formatHolidayDate("2026-11-08"), "8 Nov 2026");
  assert.equal(formatHolidayDate("2026-01-01"), "1 Jan 2026");
  assert.equal(formatHolidayDate("2026-12-25"), "25 Dec 2026");
  assert.equal(formatHolidayDate(""), "");
  assert.equal(formatHolidayDate(null), "");
  // Unparseable input is passed through rather than rendered as "NaN".
  assert.equal(formatHolidayDate("nonsense"), "nonsense");
});

test("academics client exposes holiday CRUD and conflict review", () => {
  assertContains("src/api/academics.js", [
    /export const listHolidays = \(params = \{\}\) =>/,
    /client\.get\("\/holidays", \{ params \}\)/,
    /export const holidayConflicts = \(params\) =>/,
    /client\.get\("\/holidays\/conflicts", \{ params \}\)/,
    /export const createHoliday = \(data\) => client\.post\("\/holidays", data\)/,
    /export const updateHoliday = \(id, data\) => client\.patch\(`\/holidays\/\$\{id\}`, data\)/,
    /export const deleteHoliday = \(id\) => client\.delete\(`\/holidays\/\$\{id\}`\)/,
  ]);
});

test("timetable client can fetch a single week", () => {
  assertContains("src/api/timetable.js", [
    /classTimetableWeek = \(classId, weekStart\)/,
    /\/timetable\/class\/\$\{classId\}\/week/,
    /week_start: weekStart/,
  ]);
});

test("admin holidays page is a calendar/list dashboard over grouped holiday spans", () => {
  const page = source("src/pages/admin/AdminHolidays.jsx");
  assertContains("src/pages/admin/AdminHolidays.jsx", [
    /academicsApi\.listHolidays\(\)/,
    /academicsApi\.createHoliday\(/,
    /academicsApi\.updateHoliday\(/,
    /academicsApi\.deleteHoliday\(/,
    /Calendar View/,
    /List View/,
    /groupHolidayRows\(holidays\)/,
    /formatHolidaySpan\(group\.start, group\.end\)/,
    /AcademicsApi|holidayStatus/,
  ]);
  // The old recurring-weekday form must be gone, and the old inline row edit
  // has been replaced by a drawer.
  for (const forbidden of [
    "holiday-toggle",
    "createHolidays",
    "selectedHolidayDays",
    "day_of_week",
    "editingId",
  ]) {
    assert.ok(!page.includes(forbidden), `holidays page must not contain ${forbidden}`);
  }
});

test("holiday edits submit the complete span so the server rewrites the range", () => {
  // A range edit is addressed to the span's anchor row; the server replaces the
  // whole group, so the request carries the new start and end together.
  const page = source("src/pages/admin/AdminHolidays.jsx");
  assert.match(page, /academicsApi\.updateHoliday\(editing\.anchor_id, \{/);
  assert.match(page, /holiday_date: draft\.holiday_date/);
  assert.match(page, /end_date: draft\.end_date/);
  assert.match(page, /category: draft\.category/);
  assert.match(page, /description: draft\.description\.trim\(\)/);
});

test("the holiday drawer requires both dates and previews the inclusive span", () => {
  const page = source("src/pages/admin/AdminHolidays.jsx");
  assertContains("src/pages/admin/AdminHolidays.jsx", [
    /Start Date/,
    /End Date/,
    /<DatePicker[\s\S]*type="date"/,
    /cannot be earlier than the start date/,
    /both dates included/,
  ]);
  // The end field must not allow a day before the start.
  assert.match(page, /min=\{draft\.holiday_date \|\| undefined\}/);
});

test("a holiday span reports its length so the admin can see what is covered", () => {
  const page = source("src/pages/admin/AdminHolidays.jsx");
  assertContains("src/pages/admin/AdminHolidays.jsx", [
    /rangeLength\(draft\.holiday_date, draft\.end_date\)/,
    /Duration: \{formatHolidayLength\(duration\)\}/,
    /formatHolidayLength\(group\.days\)/,
  ]);
  // Deleting a multi-day break removes every day of it, so the confirmation has
  // to spell out the full span.
  assert.match(page, /formatHolidaySpan\(confirming\.start, confirming\.end\)/);
});

test("admin holidays page is routed and linked", () => {
  assertContains("src/App.jsx", [
    /import AdminHolidays from "\.\/pages\/admin\/AdminHolidays"/,
    /<Route path="holidays" element=\{<AdminHolidays \/>\} \/>/,
  ]);
  assertContains("src/components/layout/AdminShell.jsx", [
    /to: "\/admin\/holidays"/,
  ]);
});

test("both timetables default to the current week and navigate weeks", () => {
  assertContains("src/pages/admin/AdminTimetable.jsx", [
    /useState\(\(\) => startOfWeekIso\(\)\)/,
    /timetableApi\.classTimetableWeek\(selectedClassId, weekStart\)/,
    /mergeWeekColumns\(buildWeekColumns\(weekStart\), week\)/,
    /shiftWeekIso\(weekStart, -1\)/,
    /shiftWeekIso\(weekStart, 1\)/,
    /changeWeek\(startOfWeekIso\(\)\)/,
  ]);
  assertContains("src/pages/teacher/TeacherTimetable.jsx", [
    /useState\(\(\) => startOfWeekIso\(\)\)/,
    /timetableApi\.teacherWeek\(weekStart\)/,
    /mergeWeekColumns\(buildWeekColumns\(weekStart\), week\)/,
    /<WeekSelector weekStart=\{weekStart\} onChange=\{setWeekStart\}/,
  ]);
});

test("both timetables mark holiday columns in red", () => {
  const admin = source("src/pages/admin/AdminTimetable.jsx");
  const teacher = source("src/pages/teacher/TeacherTimetable.jsx");
  assert.match(admin, /column\.isHoliday \? styles\.dayHeadHoliday : ""/);
  assert.match(admin, /styles\.slotHoliday/);
  assert.match(teacher, /className=\{column\.isHoliday \? "timetable-day-holiday" : undefined\}/);
  assertContains("src/components/ui/TimetableWeekHeader.jsx", [
    /className=\{column\.isHoliday \? "timetable-day-holiday" : undefined\}/,
    /timetable-day-flag/,
    /formatWeekRange\(weekStart\)/,
  ]);
  // The red treatment exists in CSS, not just as a class name.
  const css = source("src/styles/global.css");
  assert.match(css, /\.timetable-day-holiday[^}]*var\(--red-pen\)/);
  assert.match(css, /\.timetable-day-holiday[^}]*var\(--red-pen-light\)/);
  const adminCss = source("src/pages/admin/AdminTimetable.module.css");
  assert.match(adminCss, /\.dayHeadHoliday\s*\{[^}]*var\(--red-pen-light/);
  assert.match(adminCss, /\.slotHoliday\s*\{[^}]*var\(--red-pen-light/);
});

test("week selector offers previous, next, and back-to-this-week", () => {
  assertContains("src/components/ui/WeekNavigator.jsx", [
    /go\(-1\)/,
    /go\(1\)/,
    /goToToday/,
    /startOfWeekIso\(\)/,
    /formatWeekRange\(weekStart\)/,
    /<DatePicker[\s\S]*type="date"/,
    /new Intl\.DateTimeFormat\("en-GB"/,
    /setPickerValue\(weekStart\)/,
  ]);
});

test("class cards summarise each class without miniature timetables", () => {
  const page = source("src/pages/admin/AdminTimetable.jsx");
  const css = source("src/pages/admin/AdminTimetable.module.css");
  assertContains("src/pages/admin/AdminTimetable.jsx", [
    /styles\.classRail/,
    /counts\.scheduled/,
    /counts\.empty/,
    /scheduled\}/,
    /No class teacher assigned/,
    /styles\.classCardSelected/,
  ]);
  assert.match(css, /\.classRail\s*\{[\s\S]*?display:\s*flex/);
  assert.match(css, /\.classRail\s*\{[\s\S]*?overflow-x:\s*auto/);
  assert.match(css, /\.classRail\s*\{[\s\S]*?scroll-snap-type:\s*x mandatory/);
  assert.match(css, /\.classCardSelected/);
  assert.doesNotMatch(page, /timetable-preview/);
});

test("teacher timetable stays read-only with the week view", () => {
  const teacher = source("src/pages/teacher/TeacherTimetable.jsx");
  for (const forbidden of [
    "timetableApi.createWeekPeriod",
    "timetableApi.updateEntry",
    "timetableApi.deleteEntry",
    "timetableApi.clearOverride",
    "Add period",
    "Save changes",
  ]) {
    assert.ok(!teacher.includes(forbidden), `teacher timetable must not contain ${forbidden}`);
  }
});

/*
 * Column alignment between the week header and the grid body.
 *
 * The header leads with a caption column, so the body needs a matching leading
 * cell. When it was missing, all seven day cells rendered one column to the
 * left: the header correctly showed Gandhi Jayanti on Fri 2 Oct while the body
 * note landed under Thu 1 Oct, so the holiday appeared to fall on two days.
 */

test("admin timetable header and body agree on the leading period and time columns", () => {
  const admin = source("src/pages/admin/AdminTimetable.jsx");
  assert.match(admin, /<th scope="col" className=\{styles\.periodHead\}>/);
  assert.match(admin, /<th scope="col" className=\{styles\.timeHead\}>/);
  assert.match(admin, /<th scope="row" className=\{styles\.periodCell\}>/);
  assert.match(admin, /<td className=\{styles\.timeCell\}>/);
  assert.match(admin, /visibleColumns\.map\(\(column\) => \{[\s\S]*?<th/);
  assert.doesNotMatch(admin, /TimetableWeekHeader/);
});

test("teacher timetable body opens with the same corner cell", () => {
  const teacher = source("src/pages/teacher/TeacherTimetable.jsx");
  assert.match(
    teacher,
    /<tr>\s*\{?\/\*[^*]*\*\/\}?\s*<td className="timetable-week-corner"\s*\/>\s*\{weekColumns\.map/,
    "teacher timetable body must render timetable-week-corner before the day cells"
  );
  assert.match(teacher, /TimetableWeekHeader columns=\{weekColumns\}/);
});

test("the week header emits a caption cell that the body corner cell must match", () => {
  // Guards the count relationship rather than a literal: one caption + 7 days.
  const header = source("src/components/ui/TimetableWeekHeader.jsx");
  assert.match(header, /timetable-week-caption/);
  assert.match(header, /columns\.map\(\(column\) => \(/);
  const columns = buildWeekColumns("2026-09-28");
  assert.equal(columns.length, 7, "a week is seven day columns");
  assert.equal(columns.length + 1, 8, "header is caption + seven day cells");
});

test("a holiday note renders in the same column as its header flag", () => {
  // The two holidays from the reported bug: Gandhi Jayanti on Fri 2 Oct and
  // Founders Day on Sun 4 Oct, both inside the week of Mon 28 Sep.
  const week = {
    days: [
      { day_of_week: "Mon", date: "2026-09-28", is_holiday: false, entries: [] },
      { day_of_week: "Tue", date: "2026-09-29", is_holiday: false, entries: [] },
      { day_of_week: "Wed", date: "2026-09-30", is_holiday: false, entries: [] },
      { day_of_week: "Thu", date: "2026-10-01", is_holiday: false, entries: [] },
      { day_of_week: "Fri", date: "2026-10-02", is_holiday: true, holiday_name: "Gandhi Jayanti", entries: [] },
      { day_of_week: "Sat", date: "2026-10-03", is_holiday: false, entries: [] },
      { day_of_week: "Sun", date: "2026-10-04", is_holiday: true, holiday_name: "Founders Day", entries: [] },
    ],
  };
  const columns = mergeWeekColumns(buildWeekColumns("2026-09-28"), week);

  // Header cells: index 0 is the caption, so day columns start at 1.
  const headerCells = ["Period", ...columns.map((c) => c.day)];
  assert.equal(headerCells.length, 8);

  // Body cells: the corner cell plus one per column.
  const bodyCells = ["corner", ...columns];
  assert.equal(bodyCells.length, headerCells.length);

  const flagged = columns
    .map((column, index) => ({ column, bodyIndex: index + 1 }))
    .filter(({ column }) => column.isHoliday);

  assert.equal(flagged.length, 2);
  assert.equal(flagged[0].bodyIndex, 5, "Gandhi Jayanti is the 5th day cell = Fri 2 Oct");
  assert.equal(headerCells[flagged[0].bodyIndex], "Fri");
  assert.equal(flagged[0].column.date, "2026-10-02");
  assert.equal(flagged[1].bodyIndex, 7, "Founders Day is the 7th day cell = Sun 4 Oct");
  assert.equal(headerCells[flagged[1].bodyIndex], "Sun");
  assert.equal(flagged[1].column.date, "2026-10-04");

  // The two holidays must not collide on a neighbouring day.
  assert.notEqual(flagged[0].column.date, flagged[1].column.date);
  assert.equal(
    columns.filter((c) => c.isHoliday).reduce((sum, c) => sum + Number(c.date.slice(-2)), 0),
    2 + 4,
    "holiday day-of-month numbers should be 2 and 4"
  );
});

/*
 * Week selector placement and legibility.
 *
 * It moved into the "Manage Timetable" title row so a week can be chosen before
 * picking a class. The shared `.btn.ghost` rule is styled for the dark sidebar,
 * which left the arrows near-white on the light page background.
 */

test("week controls live in the page header and work before a class is picked", () => {
  const admin = source("src/pages/admin/AdminTimetable.jsx");
  const controls = admin.slice(
    admin.indexOf("const headerControls"),
    admin.indexOf("const headerControls") + 3200
  );
  assert.match(controls, /aria-label="Previous week"/, "week navigation must sit in the header");
  assert.match(controls, /aria-label="Next week"/);
  assert.match(controls, /aria-label="Jump to week"/);
  assert.match(controls, /formatWeekRangeLabel\(weekStart/);
  assert.match(controls, /aria-label="Academic year"/);
  assert.match(controls, />\s*Today\s*</);
  assert.match(admin, /action=\{headerControls\}/);
  // Week navigation is never gated on a class; Add Period moved into the
  // timetable card header, where it stays disabled until a class is picked.
  assert.doesNotMatch(controls, /disabled=\{!selectedClassId\}/);
  const head = admin.slice(admin.indexOf("styles.timetableHead"));
  assert.match(head, /onClick=\{openNewPeriod\}[\s\S]*?disabled=\{!selectedClassId\}/);
  assert.doesNotMatch(admin, /<WeekSelector/);
});

test("week selector buttons are legible on the light page background", () => {
  const css = source("src/styles/global.css");
  // Scoped light-surface styling, not the dark-sidebar ghost default.
  assert.match(css, /\.web-content \.week-selector \.btn\.ghost \{[\s\S]*?color: var\(--chalk-green-dark\)/);
  assert.match(css, /\.web-content \.week-selector \.btn\.ghost \{[\s\S]*?background: var\(--paper-light\)/);
  assert.match(css, /\.web-content \.week-selector \.btn\.ghost \{[\s\S]*?border-color: var\(--ruled-blue\)/);
  // The current week is a chip, not bare 14px text between two arrows.
  assert.match(css, /\.web-content \.week-selector-range \{[\s\S]*?font-size: var\(--font-size-md\)/);
  assert.match(css, /\.web-content \.week-selector-range \{[\s\S]*?background: var\(--ruled-blue-light\)/);
  assert.match(css, /\.web-content \.week-selector-range \{[\s\S]*?white-space: nowrap/);
});

test("the title row keeps the teacher selector's standalone margins", () => {
  const css = source("src/styles/global.css");
  assert.match(css, /\.scr-title-row \.week-selector \{ margin: 0; \}/);
  assert.match(css, /\.week-selector \{[\s\S]*?margin: 10px 0 14px;/);
  assert.match(css, /\.scr-title-row \{[\s\S]*?align-items: flex-end/);
});

/*
 * Teacher-only timetable helpers.
 *
 * The redesigned page must not invent "live" or "completed" states from broken
 * times or elapsed clocks: the API exposes no attendance state at all.
 */

test("live status needs a real assigned entry inside its real local interval", () => {
  const now = new Date(2026, 9, 2, 9, 15, 0); // Fri 2 Oct 2026, 09:15 local.
  const date = "2026-10-02";
  const base = {
    subject_id: 7,
    date,
    period_start_time: "09:00",
    period_end_time: "09:45",
    is_active_on_date: true,
  };

  assert.equal(isTeacherEntryLive(base, now), true, "an active assigned lesson is live inside its interval");
  assert.equal(isTeacherEntryLive({ ...base, subject_id: null }, now), false, "an unassigned slot is never live");
  assert.equal(isTeacherEntryLive({ ...base, is_active_on_date: false }, now), false, "an inactive override is never live");
  assert.equal(isTeacherEntryLive({ ...base, date: "2026-10-01" }, now), false, "another day is never live");
  assert.equal(isTeacherEntryLive({ ...base, period_start_time: "09:16" }, now), false, "a future start is not live");
  assert.equal(isTeacherEntryLive({ ...base, period_end_time: "09:14" }, now), false, "an elapsed end is not live");
  assert.equal(isTeacherEntryLive({ ...base, period_start_time: "", period_end_time: "" }, now), false, "missing times cannot be live");

  const earlier = new Date(2026, 9, 2, 10, 0, 0);
  assert.equal(teacherEntryStatus(base, earlier), "Earlier");
  assert.notEqual(teacherEntryStatus(base, earlier), "Completed", "the API never reports completion");
  assert.equal(
    teacherEntryStatus({ ...base, period_start_time: "10:00", period_end_time: "10:45" }, now),
    "Upcoming",
  );
  assert.equal(teacherEntryStatus({ ...base, date: "2026-10-01" }, now), "Earlier");
  assert.equal(teacherEntryStatus({ ...base, date: "2026-10-03" }, now), "Upcoming");
  assert.equal(teacherEntryStatus({ ...base, subject_id: null }, now), "Free");
  assert.equal(teacherEntryStatus({ ...base, is_active_on_date: false }, now), "Holiday");
  assert.equal(teacherEntryStatus(null, now), "Free");
});

test("day shifts stay in the local calendar and never invent a date", () => {
  assert.equal(addDaysIso("2026-10-02", 1), "2026-10-03");
  assert.equal(addDaysIso("2026-10-31", 1), "2026-11-01");
  assert.equal(addDaysIso("2026-12-31", 1), "2027-01-01");
  assert.equal(addDaysIso("2026-01-01", -1), "2025-12-31");
  assert.equal(addDaysIso("", 1), "");
});

test("durations come only from real start/end times", () => {
  const entry = { period_start_time: "09:00", period_end_time: "10:30" };
  assert.equal(entryDurationMinutes(entry), 90);
  assert.equal(entryDurationMinutes({ period_start_time: "09:00" }), 0);
  assert.equal(entryDurationMinutes({ period_start_time: "10:00", period_end_time: "09:00" }), 0);
  assert.equal(formatDuration(90), "1 h 30 min");
  assert.equal(formatDuration(120), "2 h");
  assert.equal(formatDuration(45), "45 min");
  assert.equal(formatDuration(0), "0 min");
});

test("period rows use the catalog and keep orphaned entry slots visible", () => {
  const rows = buildTeacherPeriodRows(
    [
      { period_id: 2, period_no: 2, period_time: "08:50 - 09:35" },
      { period_id: 1, period_no: 1, period_time: "08:00 - 08:45" },
    ],
    [{ period_id: 3, period_no: 3, period_start_time: "09:45:00", period_end_time: "10:30:00" }],
  );
  assert.deepEqual(rows, [
    { period_id: 1, period_no: 1, period_time: "08:00 - 08:45" },
    { period_id: 2, period_no: 2, period_time: "08:50 - 09:35" },
    { period_id: 3, period_no: 3, period_time: "09:45 - 10:30" },
  ]);
});

test("subject and text filters search only the loaded authorized entries", () => {
  const entry = {
    subject_id: 7,
    subject_name: "Mathematics",
    class_name: "10A",
    teacher_name: "Ravi",
    period_no: 2,
    period_start_time: "09:00",
    period_end_time: "09:45",
  };
  assert.equal(matchesTeacherFilters(entry, { subjectId: "7", query: "math" }), true);
  assert.equal(matchesTeacherFilters(entry, { query: "10a" }), true);
  assert.equal(matchesTeacherFilters(entry, { query: "p2" }), true);
  assert.equal(matchesTeacherFilters(entry, { query: "09:00" }), true);
  assert.equal(matchesTeacherFilters(entry, { subjectId: "8" }), false);
  assert.equal(matchesTeacherFilters(entry, { query: "science" }), false);
  assert.equal(matchesTeacherFilters(null, {}), false);
});

test("workload counts, hours, classes, subjects and free periods from the week data", () => {
  const week = {
    days: [
      {
        day_of_week: "Mon",
        date: "2026-09-28",
        is_school_day: true,
        entries: [
          { period_id: 1, subject_id: 7, class_id: 1, period_start_time: "09:00", period_end_time: "09:45" },
          { period_id: 2, subject_id: 8, class_id: 2, period_start_time: "10:00", period_end_time: "10:45" },
          { period_id: 3, subject_id: null },
        ],
      },
      {
        day_of_week: "Tue",
        date: "2026-09-29",
        is_school_day: true,
        entries: [
          { period_id: 1, subject_id: 7, class_id: 1, period_start_time: "09:00", period_end_time: "09:30" },
        ],
      },
      {
        day_of_week: "Wed",
        date: "2026-09-30",
        is_holiday: true,
        is_school_day: false,
        entries: [],
      },
    ],
  };
  const result = computeTeacherWorkload(week);

  assert.equal(result.teachingPeriods, 3);
  assert.equal(result.minutes, 120);
  assert.equal(result.hoursLabel, "2 h");
  assert.equal(result.classes, 2);
  assert.equal(result.subjects, 2);
  assert.equal(result.periodRows, 3);
  assert.equal(result.teachingDays, 2);
  assert.equal(result.freePeriods, 3, "3 period rows x 2 teaching days - 3 assigned lessons");
  assert.deepEqual(result.daily, [
    { day: "Mon", date: "2026-09-28", isHoliday: false, periods: 2 },
    { day: "Tue", date: "2026-09-29", isHoliday: false, periods: 1 },
    { day: "Wed", date: "2026-09-30", isHoliday: true, periods: 0 },
  ]);

  const withCatalog = computeTeacherWorkload(week, [
    { period_id: 1 }, { period_id: 2 }, { period_id: 3 }, { period_id: 4 },
  ]);
  assert.equal(
    withCatalog.freePeriods,
    5,
    "free periods use the configured catalog (4 slots x 2 teaching days - 3 lessons)",
  );

  const overrideWeek = {
    days: [
      {
        day_of_week: "Thu",
        date: "2026-10-01",
        is_holiday: true,
        is_school_day: false,
        entries: [
          {
            period_id: 1,
            subject_id: 7,
            class_id: 1,
            is_holiday_override: true,
            is_active_on_date: true,
            period_start_time: "09:00",
            period_end_time: "09:45",
          },
        ],
      },
    ],
  };
  assert.equal(computeTeacherWorkload(overrideWeek).teachingDays, 1, "an active holiday override is a teaching day");
  assert.equal(
    computeTeacherWorkload({
      days: [{ ...overrideWeek.days[0], entries: [{ ...overrideWeek.days[0].entries[0], is_active_on_date: false }] }],
    }).teachingDays,
    0,
    "an inactive holiday override is not a teaching day",
  );

  const sixPeriods = [1, 2, 3, 4, 5, 6].map((period_id) => ({ period_id }));
  assert.equal(
    computeTeacherWorkload(overrideWeek, sixPeriods).freePeriods,
    0,
    "a holiday opens only the override slot, not all six catalog periods",
  );
  const oneLessonWeek = {
    days: [{
      day_of_week: "Mon",
      date: "2026-10-05",
      is_school_day: true,
      entries: [{ period_id: 1, subject_id: 7, class_id: 1 }],
    }],
  };
  assert.equal(
    computeTeacherWorkload(oneLessonWeek, sixPeriods).freePeriods,
    5,
    "a normal six-period day with one lesson still has five free periods",
  );
});
