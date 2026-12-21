import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";

const drawerCss = fs.readFileSync(
  "src/components/ui/RightDrawer.module.css",
  "utf8",
);

import {
  EXAM_STATUS_FILTERS,
  STATUS_LABELS,
  buildCalendarMonth,
  buildExamHistory,
  buildExamRows,
  buildExamScheduleCsv,
  buildPublishedResultsMap,
  buildScheduleUpdates,
  calendarWeekdays,
  collectExamInstructions,
  countdownLabel,
  daysUntil,
  deriveSessionStatus,
  durationMinutes,
  filterExamRows,
  formatDuration,
  formatExamDate,
  formatExamDay,
  formatExamTime,
  formatFullDate,
  formatTimeRange,
  groupRowsByDate,
  monthLabel,
  shiftMonth,
  sortExamRows,
  statusTone,
  summarizeExamRows,
} from "../src/utils/parentExamSchedule.js";

import {
  buildExamSchedulePdfModel,
  examSchedulePdfFilename,
} from "../src/utils/parentExamSchedulePdf.js";

const read = (file) => fs.readFileSync(file, "utf8");

/* -------------------------------------------------------------------------- */
/* Fixtures                                                                   */
/* -------------------------------------------------------------------------- */

const NOW = new Date(2026, 10, 24); // Tue 24 Nov 2026, local time.

const session = (id, overrides = {}) => ({
  session_id: id,
  exam_id: 10,
  class_id: 5,
  subject_id: id,
  subject_name: `Subject ${id}`,
  date: "2026-11-25",
  start_time: "09:00:00",
  end_time: "11:00:00",
  venue: "Hall A",
  max_marks: 100,
  status: "scheduled",
  exam_name: "Mid-Term Examination",
  exam_type_name: "Term",
  class_name: "Class 5",
  ...overrides,
});

const examinations = [
  {
    exam_id: 10,
    name: "Mid-Term Examination",
    status: "published",
    period_id: 2,
    year_id: 1,
    type_name: "Term",
  },
  {
    exam_id: 11,
    name: "Draft Examination",
    status: "draft",
    period_id: 2,
    year_id: 1,
    type_name: "Unit Test",
  },
];

const sessions = [
  session(1, { subject_name: "Mathematics", date: "2026-11-25", start_time: "09:00:00", end_time: "11:00:00" }),
  session(2, { subject_name: "Science", date: "2026-11-27", start_time: "09:00:00", end_time: "10:30:00" }),
  session(3, { subject_name: "English", date: "2026-11-20", start_time: "09:00:00", end_time: "09:45:00", status: "completed" }),
  session(4, { subject_name: "Hindi", date: "2026-11-28", start_time: "09:00:00", end_time: "11:00:00", status: "cancelled" }),
  session(5, { subject_name: "Computer", date: "2026-11-26", start_time: "11:00:00", end_time: "12:00:00", status: "rescheduled" }),
  session(6, { exam_id: 11, subject_name: "Draft Subject", date: "2026-11-29" }),
];

const rows = buildExamRows({ sessions, examinations, now: NOW });

/* -------------------------------------------------------------------------- */
/* Routes + navigation                                                        */
/* -------------------------------------------------------------------------- */

test("parent navigation and routes expose Examination Schedule", () => {
  assert.match(
    read("src/components/layout/ParentShell.jsx"),
    /\/parent\/exams[^\n]*Examination Schedule/
  );
  assert.match(read("src/App.jsx"), /import ParentExamSchedule from/);
  assert.match(read("src/App.jsx"), /path="exams" element=\{<ParentExamSchedule \/>\}/);
});

test("existing parent destinations are untouched and the nav stays flat", () => {
  const shell = read("src/components/layout/ParentShell.jsx");
  assert.match(shell, /\/parent\/report[^\n]*My Report/);
  assert.match(shell, /\/parent\/performance[^\n]*Academic Performance/);
  assert.doesNotMatch(shell, /group:\s*"/);
  assert.match(shell, /setSelectedChildId\(Number\(e\.target\.value\)\)/);
});

/* -------------------------------------------------------------------------- */
/* Screen contract                                                            */
/* -------------------------------------------------------------------------- */

test("examination schedule screen uses parent context and real APIs", () => {
  const page = read("src/pages/parent/ParentExamSchedule.jsx");
  assert.match(page, /useParentContext/);
  assert.match(page, /selectedChild/);
  assert.match(page, /academicsApi\.examinationTimetable/);
  assert.match(page, /academicsApi\.listExaminations/);
  assert.match(page, /academicsApi\.listAcademicYears/);
  assert.match(page, /academicsApi\.listAcademicPeriods/);
  assert.match(page, /marksApi\.examResultsHistory/);
  assert.match(page, /communicationApi\.listBroadcasts/);
});

test("schedule data is scoped to the selected child and class", () => {
  const page = read("src/pages/parent/ParentExamSchedule.jsx");
  assert.match(page, /selectedChild\?\.class_id/);
  assert.match(page, /selectedChild\?\.student_id/);
  assert.match(page, /class_id: Number\(classId\)/);
  assert.match(page, /examResultsHistory\(studentId, schoolId\)/);
  assert.match(page, /studentId && schoolId/);
});

test("parents never get administrative examination operations", () => {
  const page = read("src/pages/parent/ParentExamSchedule.jsx");
  assert.doesNotMatch(page, /createExamination|updateExamination|deleteExamination/);
  assert.doesNotMatch(page, /createSession|updateSession|deleteSession/);
  assert.doesNotMatch(page, /publishExamination|publishSession|completeSession/);
  assert.doesNotMatch(page, /teacher remark|contact teacher|call teacher/i);
});

test("examination schedule has every required section", () => {
  const page = read("src/pages/parent/ParentExamSchedule.jsx");
  for (const section of [
    "Examination Schedule",
    "View upcoming examinations, subject-wise schedules and important examination instructions.",
    "Total Examinations",
    "Upcoming Examinations",
    "Completed Examinations",
    "Next Examination",
    "Calendar View",
    "List View",
    "Examination Instructions",
    "Recent Announcements",
    "Schedule Updates",
    "Examination History",
    "View Details",
  ]) {
    assert.ok(page.includes(section), `missing section: ${section}`);
  }
});

test("filters, table columns and actions are all present", () => {
  const page = read("src/pages/parent/ParentExamSchedule.jsx");
  for (const label of ["Academic Year", "Term", "Examination", "Status", "Reset"]) {
    assert.ok(page.includes(label), `missing filter: ${label}`);
  }
  for (const column of [
    "Subject",
    "Examination",
    "Date",
    "Day",
    "Time",
    "Duration",
    "Max Marks",
    "Status",
  ]) {
    assert.ok(page.includes(`>${column}<`), `missing column: ${column}`);
  }
  assert.match(page, /Download Schedule \(PDF\)/);
  assert.match(page, /Print Schedule/);
  assert.match(page, /Search by subject or examination/);
  assert.match(page, /Clear filters/);
  assert.match(page, /Download CSV/);
});

test("details drawer is accessible and shows only configured extras", () => {
  const page = read("src/pages/parent/ParentExamSchedule.jsx");
  assert.match(page, /<RightDrawer/);
  assert.match(page, /title=\{row\.subjectName\}/);
  assert.match(page, /description=\{row\.examName\}/);
  assert.match(page, /onClose=\{onClose\}/);
  assert.match(page, /row\.reportingTime &&/);
  assert.match(page, /row\.instructions &&/);
  assert.match(page, /materials\.length > 0/);
  assert.match(page, /has not published additional instructions/);
});

test("screen handles honest loading, empty, unavailable and error states", () => {
  const page = read("src/pages/parent/ParentExamSchedule.jsx");
  assert.match(page, /Loading examination schedule/);
  assert.match(page, /Please select a child to view the examination schedule\./);
  assert.match(page, /has not been published yet/);
  assert.match(page, /No examinations match these filters\./);
  assert.match(page, /No upcoming examination/);
  assert.match(page, /No completed examinations in this selection yet\./);
  assert.match(page, /Announcements are unavailable right now\./);
  assert.match(page, /Published results are unavailable right now/);
  assert.match(page, /<ErrorBanner message=\{errorMessage\} \/>/);
});

test("examination schedule stylesheet follows token and unit rules", () => {
  const css = read("src/pages/parent/ParentExamSchedule.module.css");
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/, "hex colours are not allowed");
  assert.doesNotMatch(css, /\b\d+(?:\.\d+)?px\b/, "px units are not allowed");
  assert.doesNotMatch(css, /!important/, "!important is not allowed");

  const jsx = read("src/pages/parent/ParentExamSchedule.jsx");
  const used = [...new Set([...jsx.matchAll(/styles\.([A-Za-z0-9_]+)/g)].map((m) => m[1]))];
  const defined = new Set([...css.matchAll(/\.([A-Za-z0-9_-]+)/g)].map((m) => m[1]));
  const missing = used.filter((name) => !defined.has(name));
  assert.deepEqual(missing, [], `missing CSS classes: ${missing.join(", ")}`);

  // The subject tile class is built dynamically from the subject id.
  for (let index = 0; index < 6; index += 1) {
    assert.ok(defined.has(`tile${index}`), `missing dynamic tile class tile${index}`);
  }
});

test("stylesheet provides responsive, print and reduced-motion rules", () => {
  const css = read("src/pages/parent/ParentExamSchedule.module.css");
  assert.match(css, /@media \(max-width: 75rem\)/);
  assert.match(css, /@media \(max-width: 56rem\)/);
  assert.match(css, /@media \(max-width: 34rem\)/);
  assert.match(css, /@media print/);
  assert.match(css, /prefers-reduced-motion/);
  // The phone layout turns the table into labelled cards; the drawer becomes a
  // full-height sheet owned by the shared RightDrawer shell.
  assert.match(css, /content: attr\(data-label\)/);
  assert.match(drawerCss, /\.panel\s*\{[^}]*width:\s*min\(100%,\s*42rem\)[^}]*height:\s*100%/s);
  // Printing the schedule while the drawer is open must not paint the portal.
  assert.match(drawerCss, /@media print\s*\{\s*\.overlay,\s*\.panel\s*\{\s*display:\s*none !important;/);
});

/* -------------------------------------------------------------------------- */
/* Formatting helpers                                                         */
/* -------------------------------------------------------------------------- */

test("duration and time formatting derive from real clock values", () => {
  assert.equal(durationMinutes("09:00", "11:00"), 120);
  assert.equal(durationMinutes("09:00", "09:45"), 45);
  assert.equal(durationMinutes("23:30", "00:30"), 60);
  assert.equal(durationMinutes("", "11:00"), null);

  assert.equal(formatDuration("09:00", "11:00"), "2 Hours");
  assert.equal(formatDuration("09:00", "10:30"), "1.5 Hours");
  assert.equal(formatDuration("09:00", "09:45"), "45 Mins");
  assert.equal(formatDuration("09:00", "10:00"), "1 Hour");
  assert.equal(formatDuration(null, null), "—");

  assert.equal(formatExamTime("09:00"), "09:00 AM");
  assert.equal(formatExamTime("13:05"), "01:05 PM");
  assert.equal(formatExamTime("00:00"), "12:00 AM");
  assert.equal(formatTimeRange("09:00", "11:00"), "09:00 AM – 11:00 AM");
  assert.equal(formatTimeRange("09:00", ""), "09:00 AM");
  assert.equal(formatTimeRange("", ""), "—");
});

test("date labels use the local calendar day", () => {
  assert.equal(formatExamDate("2026-11-25"), "25 Nov 2026");
  assert.equal(formatExamDay("2026-11-25"), "Wed");
  assert.equal(formatFullDate("2026-11-25"), "Wed, 25 Nov 2026");
  assert.equal(formatExamDate(null), "—");
});

test("countdown is measured in whole local days", () => {
  assert.equal(daysUntil("2026-11-24", NOW), 0);
  assert.equal(daysUntil("2026-11-27", NOW), 3);
  assert.equal(daysUntil("2026-11-20", NOW), -4);
  assert.equal(countdownLabel("2026-11-24", NOW), "Today");
  assert.equal(countdownLabel("2026-11-25", NOW), "Tomorrow");
  assert.equal(countdownLabel("2026-11-27", NOW), "3 Days Remaining");
  assert.equal(countdownLabel("2026-11-23", NOW), "Yesterday");
  assert.equal(countdownLabel("2026-11-20", NOW), "4 Days Ago");
  assert.equal(countdownLabel(null, NOW), "");
});

/* -------------------------------------------------------------------------- */
/* Row building + status                                                      */
/* -------------------------------------------------------------------------- */

test("draft examinations are withheld from parents", () => {
  assert.equal(rows.length, 5);
  assert.ok(rows.every((row) => row.examId === 10));
  assert.ok(!rows.some((row) => row.subjectName === "Draft Subject"));
});

test("session status follows cancellations, completion and the exam date", () => {
  assert.equal(deriveSessionStatus({ date: "2026-11-25", status: "scheduled" }, null, NOW), "upcoming");
  assert.equal(deriveSessionStatus({ date: "2026-11-20", status: "scheduled" }, null, NOW), "completed");
  assert.equal(deriveSessionStatus({ date: "2026-11-25", status: "cancelled" }, null, NOW), "cancelled");
  assert.equal(deriveSessionStatus({ date: "2026-11-25", status: "scheduled" }, { status: "cancelled" }, NOW), "cancelled");
  assert.equal(deriveSessionStatus({ date: "2026-11-27", status: "completed" }, null, NOW), "completed");

  const statuses = Object.fromEntries(rows.map((row) => [row.subjectName, row.status]));
  assert.equal(statuses.Mathematics, "upcoming");
  assert.equal(statuses.Science, "upcoming");
  assert.equal(statuses.English, "completed");
  assert.equal(statuses.Hindi, "cancelled");
  assert.equal(statuses.Computer, "upcoming");

  assert.equal(statusTone("completed"), "ok");
  assert.equal(statusTone("cancelled"), "danger");
  assert.equal(statusTone("upcoming"), "info");
  assert.equal(statusTone("rescheduled"), "warn");
  assert.equal(STATUS_LABELS.upcoming, "Upcoming");
});

test("rows are ordered by date and start time", () => {
  assert.deepEqual(
    rows.map((row) => row.dateKey),
    ["2026-11-20", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28"]
  );
  assert.equal(rows[1].durationLabel, "2 Hours");
  assert.equal(rows[1].venue, "Hall A");
  assert.equal(rows[1].maxMarks, 100);
  assert.equal(rows[1].periodId, 2);
  assert.equal(rows[1].yearId, 1);
});

test("summary counts and picks the next upcoming examination", () => {
  const summary = summarizeExamRows(rows, NOW);
  assert.equal(summary.total, 5);
  assert.equal(summary.upcoming, 3);
  assert.equal(summary.completed, 1);
  assert.equal(summary.cancelled, 1);
  assert.equal(summary.next.subjectName, "Mathematics");
  assert.equal(summarizeExamRows([], NOW).next, null);
});

test("filters combine term, examination, status and free text", () => {
  assert.equal(filterExamRows(rows, { periodId: 2 }).length, 5);
  assert.equal(filterExamRows(rows, { periodId: 9 }).length, 0);
  assert.equal(filterExamRows(rows, { examId: 11 }).length, 0);
  assert.equal(filterExamRows(rows, { status: "completed" }).length, 1);
  assert.equal(filterExamRows(rows, { status: "all" }).length, 5);
  assert.equal(filterExamRows(rows, { search: "science" }).length, 1);
  assert.equal(filterExamRows(rows, { search: "mid-term" }).length, 5);
  assert.equal(filterExamRows(rows, { search: "nothing" }).length, 0);
  assert.deepEqual(
    EXAM_STATUS_FILTERS.map((option) => option.id),
    ["all", "upcoming", "completed", "cancelled"]
  );
});

test("sorting flips the date order without mutating the input", () => {
  const ascending = sortExamRows(rows, "asc").map((row) => row.sessionId);
  const descending = sortExamRows(rows, "desc").map((row) => row.sessionId);
  assert.deepEqual(ascending, [3, 1, 5, 2, 4]);
  assert.deepEqual(descending, [4, 2, 5, 1, 3]);
  assert.deepEqual(rows.map((row) => row.sessionId), [3, 1, 5, 2, 4]);
});

/* -------------------------------------------------------------------------- */
/* Calendar                                                                   */
/* -------------------------------------------------------------------------- */

test("rows group by date and the calendar marks each examination", () => {
  const grouped = groupRowsByDate(rows);
  assert.equal(grouped.get("2026-11-25").length, 1);

  const calendar = buildCalendarMonth({ year: 2026, month: 10, rows, now: NOW });
  assert.equal(calendar.label, "November 2026");
  assert.equal(calendar.weeks.length, 5);

  const cells = calendar.weeks.flat();
  const examCells = cells.filter((cell) => cell.rows.length > 0);
  assert.equal(examCells.length, 5);

  const cancelled = cells.find((cell) => cell.dateKey === "2026-11-28");
  assert.equal(cancelled.counts.cancelled, 1);

  const today = cells.find((cell) => cell.dateKey === "2026-11-24");
  assert.equal(today.isToday, true);

  const past = cells.find((cell) => cell.dateKey === "2026-11-20");
  assert.equal(past.isPast, true);
});

test("calendar month navigation crosses year boundaries", () => {
  assert.equal(monthLabel(2026, 10), "November 2026");
  assert.equal(monthLabel(2026, 11), "December 2026");
  assert.deepEqual(shiftMonth(2026, 11, 1), { year: 2027, month: 0 });
  assert.deepEqual(shiftMonth(2026, 0, -1), { year: 2025, month: 11 });
  assert.equal(calendarWeekdays().length, 7);
  assert.equal(calendarWeekdays()[0].short, "Sun");
});

/* -------------------------------------------------------------------------- */
/* History, updates, instructions, export                                     */
/* -------------------------------------------------------------------------- */

test("history lists completed examinations with published results only", () => {
  const published = buildPublishedResultsMap({
    history: [
      { exam_id: 10, overall_percentage: 88, overall_grade: "A", result_status: "published" },
    ],
  });
  assert.equal(published.get(10).percentage, 88);

  const history = buildExamHistory(rows, published);
  assert.equal(history.length, 1);
  assert.equal(history[0].subjectName, "English");
  assert.equal(history[0].resultAvailable, true);
  assert.equal(history[0].result.percentage, 88);

  const withoutResults = buildExamHistory(rows, new Map());
  assert.equal(withoutResults[0].resultAvailable, false);
  assert.equal(buildPublishedResultsMap(null).size, 0);
});

test("schedule updates surface cancellations and reschedules only", () => {
  const updates = buildScheduleUpdates(rows);
  assert.equal(updates.length, 2);
  const cancelled = updates.find((item) => item.kind === "cancelled");
  const rescheduled = updates.find((item) => item.kind === "rescheduled");
  assert.ok(cancelled.title.includes("cancelled"));
  assert.equal(cancelled.tone, "danger");
  assert.ok(rescheduled.title.includes("rescheduled"));
  assert.equal(rescheduled.tone, "warn");
});

test("exam-specific instructions appear only when configured", () => {
  assert.deepEqual(collectExamInstructions(rows), []);

  const configured = buildExamRows({
    sessions: [session(1, { instructions: "Bring a geometry box." })],
    examinations,
    now: NOW,
  });
  const instructions = collectExamInstructions(configured);
  assert.equal(instructions.length, 1);
  assert.equal(instructions[0].instructions, "Bring a geometry box.");
});

test("CSV export matches the filtered view", () => {
  const { filename, content } = buildExamScheduleCsv({
    rows,
    studentName: "Aarav Sharma",
    className: "Class 5",
    yearLabel: "2026 – 2027",
    termLabel: "Term 2",
  });
  assert.equal(filename, "examination-schedule-aarav-sharma.csv");
  assert.match(content, /^Examination Schedule/);
  assert.match(content, /Aarav Sharma/);
  assert.match(content, /Subject,Examination,Date,Day,Time,Duration,Max Marks,Venue,Status/);
  assert.match(content, /Mathematics,Mid-Term Examination,25 Nov 2026,Wed,09:00 AM – 11:00 AM,2 Hours,100,Hall A,Upcoming/);
  assert.equal(content.split("\n").length, 7 + rows.length);
});

test("PDF model mirrors the on-screen table", () => {
  const model = buildExamSchedulePdfModel({
    rows,
    studentName: "Aarav Sharma",
    className: "Class 5",
    yearLabel: "2026 – 2027",
    termLabel: "Term 2",
    generatedAt: "Tue, 24 Nov 2026",
  });
  assert.equal(model.title, "Examination Schedule - Aarav Sharma");
  assert.match(model.subtitle, /Class 5/);
  assert.equal(model.filename, "examination-schedule-aarav-sharma-2026-2027.pdf");
  assert.deepEqual(model.head[0], [
    "Subject",
    "Examination",
    "Date",
    "Day",
    "Time",
    "Duration",
    "Max Marks",
    "Status",
  ]);
  assert.equal(model.body.length, rows.length);
  assert.equal(model.body[0][0], "English");
  assert.equal(examSchedulePdfFilename(null, ""), "examination-schedule-student.pdf");
});
