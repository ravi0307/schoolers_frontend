/**
 * Examination Schedule helpers for the parent portal.
 *
 * The schedule comes from two existing, read-only APIs:
 *   - academicsApi.examinationTimetable({ class_id, year_id }) — one row per
 *     schedulable session (class × subject × date/time/venue/max marks).
 *   - academicsApi.listExaminations(year_id) — the examination context (term,
 *     publication status, type) each session belongs to.
 *
 * Nothing here invents data: every value is either read from a row or derived
 * from its real dates/times. Sessions that belong to a draft examination are
 * hidden from parents, and a session is only "completed" once its date has
 * passed (or the school explicitly completed it).
 */

import { localDateKey, toLocalDate } from "./parentDashboard.js";
import { csvCell } from "./csv.js";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAYS_LONG = [
  "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
];
const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const MS_PER_DAY = 86_400_000;

export const EXAM_STATUS_FILTERS = [
  { id: "all", label: "All Statuses" },
  { id: "upcoming", label: "Upcoming" },
  { id: "completed", label: "Completed" },
  { id: "cancelled", label: "Cancelled" },
];

export const STATUS_LABELS = {
  upcoming: "Upcoming",
  completed: "Completed",
  cancelled: "Cancelled",
  rescheduled: "Rescheduled",
};

/** Tone tokens consumed by the page's pill classes. */
export function statusTone(status) {
  if (status === "completed") return "ok";
  if (status === "cancelled") return "danger";
  if (status === "rescheduled") return "warn";
  return "info";
}

function parseClock(value) {
  if (value == null || value === "") return null;
  const match = String(value).match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;
  return { hour, minute };
}

/** Minutes between two HH:MM(:SS) clock values, crossing midnight if needed. */
export function durationMinutes(start, end) {
  const from = parseClock(start);
  const to = parseClock(end);
  if (!from || !to) return null;
  let diff = to.hour * 60 + to.minute - (from.hour * 60 + from.minute);
  if (diff < 0) diff += 24 * 60;
  return diff > 0 ? diff : null;
}

/** "2 Hours", "1.5 Hours", "45 Mins" — matches the reference schedule. */
export function formatDuration(start, end) {
  const minutes = durationMinutes(start, end);
  if (minutes == null) return "—";
  if (minutes % 60 === 0) {
    const hours = minutes / 60;
    return `${hours} ${hours === 1 ? "Hour" : "Hours"}`;
  }
  if (minutes > 60) {
    return `${Number((minutes / 60).toFixed(1))} Hours`;
  }
  return `${minutes} Mins`;
}

/** "09:00 AM" */
export function formatExamTime(value) {
  const clock = parseClock(value);
  if (!clock) return "—";
  const suffix = clock.hour >= 12 ? "PM" : "AM";
  const hour12 = clock.hour % 12 === 0 ? 12 : clock.hour % 12;
  return `${String(hour12).padStart(2, "0")}:${String(clock.minute).padStart(2, "0")} ${suffix}`;
}

/** "09:00 AM – 11:00 AM" */
export function formatTimeRange(start, end) {
  if (!start && !end) return "—";
  if (!end) return formatExamTime(start);
  return `${formatExamTime(start)} – ${formatExamTime(end)}`;
}

/** Parse a display date, treating null/empty as "no date" rather than 1970. */
function toDisplayDate(value) {
  if (value == null || value === "") return null;
  const date = toLocalDate(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "25 Nov 2026" */
export function formatExamDate(value) {
  const date = toDisplayDate(value);
  if (!date) return "—";
  return `${String(date.getDate()).padStart(2, "0")} ${MONTHS_SHORT[date.getMonth()]} ${date.getFullYear()}`;
}

/** "Wed" */
export function formatExamDay(value) {
  const date = toDisplayDate(value);
  if (!date) return "—";
  return WEEKDAYS[date.getDay()];
}

/** "Wed, 25 Nov 2026" */
export function formatFullDate(value) {
  const date = toDisplayDate(value);
  if (!date) return "—";
  return `${WEEKDAYS[date.getDay()]}, ${formatExamDate(value)}`;
}

/** Whole days from today's local midnight to the exam date. */
export function daysUntil(value, now = new Date()) {
  const date = toDisplayDate(value);
  if (!date) return null;
  const today = toLocalDate(localDateKey(now));
  return Math.round((date.getTime() - today.getTime()) / MS_PER_DAY);
}

/** "3 Days Remaining", "Tomorrow", "Today", "Completed". */
export function countdownLabel(value, now = new Date()) {
  const days = daysUntil(value, now);
  if (days == null) return "";
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days > 1) return `${days} Days Remaining`;
  if (days === -1) return "Yesterday";
  return `${Math.abs(days)} Days Ago`;
}

/**
 * Session display status. A published schedule becomes "completed" once its
 * date is in the past, even before an admin flips the stored status, so the
 * parent never sees last week's paper as "upcoming".
 */
export function deriveSessionStatus(session, exam, now = new Date()) {
  if (!session) return "cancelled";
  if (session.status === "cancelled") return "cancelled";
  if (exam && exam.status === "cancelled") return "cancelled";
  if (session.status === "completed") return "completed";
  const date = toDisplayDate(session.date);
  const today = toLocalDate(localDateKey(now));
  if (date && date < today) return "completed";
  return "upcoming";
}

function byDateTime(a, b) {
  const left = `${a.dateKey || ""} ${a.startTime || ""}`;
  const right = `${b.dateKey || ""} ${b.startTime || ""}`;
  return left.localeCompare(right);
}

/**
 * Normalise raw timetable sessions into display rows.
 *
 * `examinations` supplies the publication status and term for each session.
 * Draft examinations are withheld from parents; when the catalog is missing a
 * row we keep the session rather than silently hiding real scheduled work.
 */
export function buildExamRows({ sessions = [], examinations = [], now = new Date() } = {}) {
  const examById = new Map();
  for (const exam of Array.isArray(examinations) ? examinations : []) {
    if (exam && exam.exam_id != null) examById.set(Number(exam.exam_id), exam);
  }

  const rows = [];
  for (const session of Array.isArray(sessions) ? sessions : []) {
    if (!session) continue;
    const exam = examById.get(Number(session.exam_id)) || null;
    if (exam && exam.status === "draft") continue;

    const status = deriveSessionStatus(session, exam, now);
    const startTime = session.start_time || "";
    const endTime = session.end_time || "";
    rows.push({
      id: session.session_id,
      sessionId: session.session_id,
      examId: session.exam_id,
      examName: session.exam_name || exam?.name || "Examination",
      examType: session.exam_type_name || exam?.type_name || "",
      subjectId: session.subject_id,
      subjectName: session.subject_name || `Subject #${session.subject_id}`,
      className: session.class_name || "",
      date: session.date || "",
      dateKey: session.date ? localDateKey(toLocalDate(session.date)) : "",
      dateLabel: formatExamDate(session.date),
      dayLabel: formatExamDay(session.date),
      fullDateLabel: formatFullDate(session.date),
      startTime,
      endTime,
      timeLabel: formatTimeRange(startTime, endTime),
      durationMinutes: durationMinutes(startTime, endTime),
      durationLabel: formatDuration(startTime, endTime),
      venue: session.venue || "",
      maxMarks: session.max_marks ?? null,
      status,
      statusLabel: STATUS_LABELS[status] || "Upcoming",
      rescheduled: session.status === "rescheduled",
      examStatus: exam?.status || "published",
      periodId: exam?.period_id ?? null,
      yearId: exam?.year_id ?? null,
      // Forward-compatible optional fields. The current API does not send
      // these, so they stay null and the UI hides the corresponding rows.
      instructions: session.instructions ?? exam?.instructions ?? null,
      requiredMaterials: session.required_materials ?? exam?.required_materials ?? null,
      reportingTime: session.reporting_time ?? exam?.reporting_time ?? null,
    });
  }

  return rows.sort(byDateTime);
}

/** Four summary values for the KPI row. */
export function summarizeExamRows(rows = [], now = new Date()) {
  const list = Array.isArray(rows) ? rows : [];
  const upcoming = list.filter((row) => row.status === "upcoming");
  const completed = list.filter((row) => row.status === "completed");
  const cancelled = list.filter((row) => row.status === "cancelled");
  const next = upcoming
    .slice()
    .sort(byDateTime)
    .find((row) => row.dateKey >= localDateKey(now)) || null;
  return {
    total: list.length,
    upcoming: upcoming.length,
    completed: completed.length,
    cancelled: cancelled.length,
    next,
  };
}

/** Filter rows by term, examination, status and free-text search. */
export function filterExamRows(rows = [], { periodId, examId, status, search } = {}) {
  const needle = String(search || "").trim().toLowerCase();
  return (Array.isArray(rows) ? rows : []).filter((row) => {
    if (periodId && Number(periodId)) {
      if (row.periodId == null || Number(row.periodId) !== Number(periodId)) return false;
    }
    if (examId && Number(examId)) {
      if (Number(row.examId) !== Number(examId)) return false;
    }
    if (status && status !== "all" && row.status !== status) return false;
    if (needle) {
      const haystack = `${row.subjectName || ""} ${row.examName || ""}`.toLowerCase();
      if (!haystack.includes(needle)) return false;
    }
    return true;
  });
}

/** Sort by date then start time. */
export function sortExamRows(rows = [], direction = "asc") {
  const factor = direction === "desc" ? -1 : 1;
  return (Array.isArray(rows) ? rows : [])
    .slice()
    .sort((a, b) => factor * byDateTime(a, b));
}

/** Map dateKey -> rows for a calendar month. */
export function groupRowsByDate(rows = []) {
  const map = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row.dateKey) continue;
    const bucket = map.get(row.dateKey);
    if (bucket) bucket.push(row);
    else map.set(row.dateKey, [row]);
  }
  return map;
}

/** "November 2026" */
export function monthLabel(year, month) {
  if (!Number.isFinite(year) || !Number.isFinite(month)) return "";
  return `${MONTHS_LONG[((month % 12) + 12) % 12]} ${year}`;
}

/** Move a month cursor by `delta` months, normalising the year. */
export function shiftMonth(year, month, delta) {
  const cursor = new Date(year, month + delta, 1);
  return { year: cursor.getFullYear(), month: cursor.getMonth() };
}

/**
 * A Sunday-first calendar grid for one month.
 * Each cell: { dateKey, day, inMonth, isToday, isPast, rows, counts }.
 */
export function buildCalendarMonth({ year, month, rows = [], now = new Date() } = {}) {
  const byDate = groupRowsByDate(rows);
  const todayKey = localDateKey(now);
  const first = new Date(year, month, 1);
  const startDay = first.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalCells = Math.ceil((startDay + daysInMonth) / 7) * 7;

  const cells = [];
  for (let index = 0; index < totalCells; index += 1) {
    const dayOffset = index - startDay + 1;
    const date = new Date(year, month, dayOffset);
    const key = localDateKey(date);
    const dayRows = byDate.get(key) || [];
    const counts = { upcoming: 0, completed: 0, cancelled: 0 };
    for (const row of dayRows) {
      if (counts[row.status] != null) counts[row.status] += 1;
    }
    cells.push({
      dateKey: key,
      day: date.getDate(),
      month: date.getMonth(),
      inMonth: date.getMonth() === month,
      isToday: key === todayKey,
      isPast: key < todayKey,
      rows: dayRows,
      counts,
    });
  }

  const weeks = [];
  for (let index = 0; index < cells.length; index += 7) {
    weeks.push(cells.slice(index, index + 7));
  }

  return { label: monthLabel(year, month), weeks };
}

/** Unique weekday headers for the calendar. */
export function calendarWeekdays() {
  return WEEKDAYS.map((short, index) => ({ short, long: WEEKDAYS_LONG[index] }));
}

/**
 * Build a Map(exam_id -> published result) from the exam-results history API.
 * Used only to decide whether a completed examination has a result to link to.
 * Only includes items where result_status is explicitly "published".
 */
export function buildPublishedResultsMap(historyResponse) {
  const map = new Map();
  const list = Array.isArray(historyResponse?.history) ? historyResponse.history : [];
  for (const item of list) {
    if (!item || item.exam_id == null) continue;
    // Only include published results - do not default to published
    if (item.result_status !== "published") continue;
    map.set(Number(item.exam_id), {
      percentage: item.overall_percentage ?? null,
      grade: item.overall_grade ?? null,
      status: item.result_status,
    });
  }
  return map;
}

/** Completed examinations, newest first, each annotated with its result link. */
export function buildExamHistory(rows = [], publishedByExamId = new Map()) {
  return (Array.isArray(rows) ? rows : [])
    .filter((row) => row.status === "completed")
    .slice()
    .sort((a, b) => byDateTime(b, a))
    .map((row) => {
      const result = publishedByExamId.get(Number(row.examId)) || null;
      return { ...row, result, resultAvailable: Boolean(result) };
    });
}

/** Rescheduled and cancelled sessions surfaced as schedule-change notices. */
export function buildScheduleUpdates(rows = []) {
  return (Array.isArray(rows) ? rows : [])
    .filter((row) => row.rescheduled || row.status === "cancelled")
    .slice()
    .sort(byDateTime)
    .map((row) => ({
      id: `update-${row.sessionId}`,
      kind: row.status === "cancelled" ? "cancelled" : "rescheduled",
      title:
        row.status === "cancelled"
          ? `${row.subjectName} examination cancelled`
          : `${row.subjectName} examination rescheduled`,
      detail: `${row.examName} · ${row.fullDateLabel} · ${row.timeLabel}`,
      dateLabel: row.dateLabel,
      tone: row.status === "cancelled" ? "danger" : "warn",
    }));
}

/** Per-examination instructions, only for rows that actually carry them. */
export function collectExamInstructions(rows = []) {
  const seen = new Set();
  const items = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row.instructions) continue;
    const key = `${row.examId}-${row.instructions}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      id: key,
      examName: row.examName,
      subjectName: row.subjectName,
      instructions: row.instructions,
    });
  }
  return items;
}

function slug(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** CSV export of the currently filtered schedule. */
export function buildExamScheduleCsv({ rows = [], studentName, className, yearLabel, termLabel } = {}) {
  const lines = [
    ["Examination Schedule"],
    ["Student", studentName || ""],
    ["Class", className || ""],
    ["Academic Year", yearLabel || ""],
    ["Term", termLabel || ""],
    [],
    ["Subject", "Examination", "Date", "Day", "Time", "Duration", "Max Marks", "Venue", "Status"],
  ];
  for (const row of Array.isArray(rows) ? rows : []) {
    lines.push([
      row.subjectName,
      row.examName,
      row.dateLabel,
      row.dayLabel,
      row.timeLabel,
      row.durationLabel,
      row.maxMarks ?? "",
      row.venue || "",
      row.statusLabel,
    ]);
  }
  return {
    filename: `examination-schedule-${slug(studentName) || "student"}.csv`,
    content: lines.map((line) => line.map(csvCell).join(",")).join("\n"),
  };
}
