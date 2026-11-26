import assert from "node:assert/strict";
import test from "node:test";
import {
  buildTimetablePdfModel,
  timetablePdfFilename,
} from "../src/utils/timetablePdf.js";

const columns = [
  { day: "Mon", date: "2026-11-09", isHoliday: false, holidayName: null },
  {
    day: "Tue",
    date: "2026-11-10",
    isHoliday: true,
    holidayName: "Diwali Balipratipada",
  },
];

const rows = [
  { period_id: 332, period_no: 1, period_time: "8:00 AM - 8:45 AM" },
  { period_id: 333, period_no: 2, period_time: "8:45 AM - 9:30 AM" },
];

const entries = {
  "Mon|332": {
    entry_id: 1,
    subject_id: 1,
    teacher_id: 2,
  },
  "Mon|333": {
    entry_id: 2,
    subject_id: null,
    teacher_id: null,
  },
  // Tuesday is a holiday: the template still exists and must print as paused.
  "Tue|332": {
    entry_id: 3,
    subject_id: 2,
    teacher_id: 3,
    is_holiday_override: false,
  },
};

test("the PDF is the same table the admin sees on screen", () => {
  const model = buildTimetablePdfModel({
    className: "Grade 1",
    weekLabel: "9 Nov - 15 Nov 2026",
    weekStart: "2026-11-09",
    columns,
    rows,
    entryAt: (periodId, day) => entries[`${day}|${periodId}`],
    subjectName: (id) => (id === 1 ? "Mathematics" : "English"),
    teacherName: (id) => (id === 2 ? "Asha Rao" : "Vikram Sen"),
  });

  assert.equal(model.title, "Timetable - Grade 1");
  assert.equal(model.subtitle, "9 Nov - 15 Nov 2026");
  assert.equal(model.filename, "timetable-grade-1-2026-11-09.pdf");

  assert.deepEqual(model.head, [
    ["Period", "Time", "Mon", "Tue (Diwali Balipratipada)"],
  ]);
  assert.deepEqual(model.body[0], [
    "P1",
    "8:00 AM - 8:45 AM",
    "Mathematics\nAsha Rao",
    "English\nVikram Sen",
  ]);
});

test("an empty cell prints a dash, never a confident subject", () => {
  const model = buildTimetablePdfModel({
    className: "Grade 1",
    weekLabel: "week",
    weekStart: "2026-11-09",
    columns,
    rows,
    entryAt: () => undefined,
    subjectName: () => "Mathematics",
    teacherName: () => "Asha Rao",
  });
  assert.deepEqual(model.body[0].slice(2), ["—", "—"]);
});

test("an unassigned period is labelled, not left blank", () => {
  const model = buildTimetablePdfModel({
    className: "Grade 1",
    weekLabel: "week",
    weekStart: "2026-11-09",
    columns,
    rows,
    entryAt: (periodId, day) =>
      day === "Mon" && periodId === 333 ? entries["Mon|333"] : undefined,
    subjectName: () => "Mathematics",
    teacherName: () => "Asha Rao",
  });
  assert.deepEqual(model.body[1].slice(2), ["Unassigned", "—"]);
});

test("optional callbacks preserve on-screen period numbers and override times", () => {
  const model = buildTimetablePdfModel({
    className: "Grade 1",
    weekLabel: "week",
    weekStart: "2026-11-09",
    columns,
    rows,
    entryAt: (periodId, day) => entries[`${day}|${periodId}`],
    subjectName: (id) => (id === 1 ? "Mathematics" : "English"),
    teacherName: (id) => (id === 2 ? "Asha Rao" : "Vikram Sen"),
    periodLabel: (periodId) => (periodId === 332 ? 7 : 8),
    entryTimeLabel: (entry, periodId) =>
      periodId === 332 && entry.entry_id === 1 ? "9:00 AM – 9:45 AM" : null,
  });

  assert.equal(model.body[0][0], "P7");
  assert.equal(model.body[1][0], "P8");
  assert.ok(model.body[0][2].includes("Moved to 9:00 AM – 9:45 AM"));
  assert.equal(model.body[0][3], "English\nVikram Sen");
});

test("filenames are stable and safe for any class name", () => {
  assert.equal(
    timetablePdfFilename("Grade 1 / A", "2026-11-09"),
    "timetable-grade-1-a-2026-11-09.pdf",
  );
  assert.equal(timetablePdfFilename("", ""), "timetable-class-week.pdf");
});
