import assert from "node:assert/strict";
import test from "node:test";
import {
  TIMETABLE_DAYS,
  formatWeekRangeLabel,
  toTimeInput,
  displayTime,
  isValidTimeRange,
  buildCreatePeriodPayload,
  buildUpdateEntryPayload,
  getEntryTime,
  resolveEntryTimes,
} from "../src/utils/timetableFlow.js";

test("supports all timetable days in the expected order", () => {
  assert.deepEqual(TIMETABLE_DAYS, ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
});

test("converts stored display times to time input values", () => {
  assert.equal(toTimeInput("9:01 AM"), "09:01");
  assert.equal(toTimeInput("1:30 PM"), "13:30");
  assert.equal(toTimeInput("12:00 AM"), "00:00");
});

test("formats time input values for timetable display", () => {
  assert.equal(displayTime("09:01"), "9:01 AM");
  assert.equal(displayTime("13:30"), "1:30 PM");
});

test("formats the header week range with weekday names", () => {
  assert.equal(
    formatWeekRangeLabel("2026-11-09"),
    "Mon, 9 Nov 2026 – Sat, 14 Nov 2026"
  );
});

test("a Sunday in use extends the header week range", () => {
  assert.equal(
    formatWeekRangeLabel("2026-11-09", 7),
    "Mon, 9 Nov 2026 – Sun, 15 Nov 2026"
  );
});

test("rejects missing, reversed, or equal time ranges", () => {
  assert.equal(isValidTimeRange("", "10:00"), false);
  assert.equal(isValidTimeRange("10:00", "09:00"), false);
  assert.equal(isValidTimeRange("10:00", "10:00"), false);
  assert.equal(isValidTimeRange("09:00", "09:45"), true);
});

test("builds an all-day period payload with subject and teacher", () => {
  assert.deepEqual(
    buildCreatePeriodPayload({
      start: "09:00",
      end: "09:45",
      subjectId: "3",
      teacherId: "7",
      day: "",
    }),
    {
      period_time: "9:00 AM - 9:45 AM",
      subject_id: 3,
      teacher_id: 7,
      day_of_week: null,
    }
  );
});

test("builds a single-day period payload", () => {
  assert.equal(
    buildCreatePeriodPayload({
      start: "13:00",
      end: "13:45",
      subjectId: "",
      teacherId: "",
      day: "Wed",
    }).day_of_week,
    "Wed"
  );
});

test("builds the timetable entry update payload", () => {
  assert.deepEqual(
    buildUpdateEntryPayload({
      start: "09:00",
      end: "09:45",
      subjectId: "3",
      teacherId: "7",
    }),
    {
      subject_id: 3,
      teacher_id: 7,
      period_start_time: "09:00",
      period_end_time: "09:45",
    }
  );
});

test("an empty subject or teacher unassigns instead of sending zero", () => {
  assert.deepEqual(
    buildUpdateEntryPayload({
      start: "09:00",
      end: "09:45",
      subjectId: "",
      teacherId: "",
    }),
    {
      subject_id: null,
      teacher_id: null,
      period_start_time: "09:00",
      period_end_time: "09:45",
    }
  );
});

test("prefers entry times and falls back to legacy period times", () => {
  const periods = new Map([["2", { period_time: "10:00 AM - 10:45 AM" }]]);
  assert.equal(
    getEntryTime({ period_id: 2, period_start_time: "09:00", period_end_time: "09:45" }, periods),
    "9:00 AM - 9:45 AM"
  );
  assert.equal(getEntryTime({ period_id: 2 }, periods), "10:00 AM - 10:45 AM");
});

test("a filled grid cell reuses the shared period row", () => {
  const payload = buildCreatePeriodPayload({
    start: "09:00",
    end: "09:45",
    subjectId: "3",
    teacherId: "",
    day: "Mon",
    periodId: "332",
  });
  assert.equal(payload.period_id, 332);
  assert.equal(payload.day_of_week, "Mon");
});

test("a brand new period omits period_id", () => {
  const payload = buildCreatePeriodPayload({
    start: "09:00",
    end: "09:45",
    subjectId: "",
    teacherId: "",
    day: "Mon",
  });
  assert.equal("period_id" in payload, false);
});

test("resolves entry times from the entry first, then its period row", () => {
  const periods = new Map([["332", { period_time: "09:00 AM - 09:45 AM" }]]);
  assert.deepEqual(
    resolveEntryTimes(
      { period_id: 332, period_start_time: "08:00:00", period_end_time: "08:45:00" },
      periods
    ),
    ["08:00", "08:45"]
  );
  assert.deepEqual(
    resolveEntryTimes({ period_id: 332, period_start_time: null, period_end_time: null }, periods),
    ["09:00", "09:45"]
  );
  // A dangling period id has no times and must not throw.
  assert.deepEqual(resolveEntryTimes({ period_id: 999 }, periods), ["", ""]);
  assert.deepEqual(resolveEntryTimes({ period_id: 332 }, null), ["", ""]);
});
