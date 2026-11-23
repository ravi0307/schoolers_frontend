/**
 * Presentation helpers for the self-service "My Report" screen.
 *
 * The screen has three jobs: describe a month's attendance, draw that month as
 * a calendar, and list pay. Each one has a way of lying if it is careless, so
 * the rules live here where the Node tests can reach them:
 *
 *  - a day nobody marked is "Not marked", never an absence;
 *  - a holiday is a holiday even though nobody marked it;
 *  - Sunday is drawn as a weekly off because the system has no configurable
 *    weekly-off calendar -- and a marked day always wins over it;
 *  - a month with no salary record is "No record", never a payment of zero.
 *
 * Nothing here invents data. The statuses come from /reports/staff/me, the
 * holidays from /academics/holidays, and the weekly off is the one convention
 * that has to be stated in the UI because the database has no row for it.
 */

import {
  attendanceLabel,
  attendanceRangeLabel,
  currentMonth,
  formatAmount,
  formatDay,
  hasAttendance,
  monthLabel,
  salaryNote,
  shiftMonth,
} from "./staffReport.js";

/** Sunday first, matching the way the calendar is drawn. */
export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * One entry per status the calendar can paint.
 *
 * `key` is what the day cell and the legend share, `tone` names the CSS module
 * class, and `label` is the visible wording. The order is the legend order:
 * the four marked statuses first, then the three non-attendance ones.
 */
export const DAY_STATUS = {
  present: { label: "Present", tone: "present" },
  absent: { label: "Absent", tone: "absent" },
  leave: { label: "Leave", tone: "leave" },
  half: { label: "Half Day", tone: "half" },
  holiday: { label: "Holiday", tone: "holiday" },
  weeklyOff: { label: "Weekly Off", tone: "weeklyOff" },
  unmarked: { label: "Not Marked", tone: "unmarked" },
};

export const LEGEND_ORDER = [
  "present",
  "absent",
  "leave",
  "half",
  "holiday",
  "weeklyOff",
  "unmarked",
];

/** The status the backend stores, mapped to the calendar's key. */
export function attendanceStatusKey(status) {
  switch (status) {
    case "Present":
      return "present";
    case "Absent":
      return "absent";
    case "On leave":
      return "leave";
    case "Half day":
      return "half";
    default:
      return null;
  }
}

/** "2026-11" parsed into numbers, or null when it is not a month. */
export function parseMonth(month) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(month ?? ""));
  if (!match) return null;
  const year = Number(match[1]);
  const index = Number(match[2]);
  if (index < 1 || index > 12) return null;
  return { year, month: index };
}

function pad(value) {
  return String(value).padStart(2, "0");
}

/** "2026-11" -> { start: "2026-11-01", end: "2026-11-30" }. */
export function monthBounds(month) {
  const parts = parseMonth(month);
  if (!parts) return null;
  const days = new Date(parts.year, parts.month, 0).getDate();
  return {
    start: `${parts.year}-${pad(parts.month)}-01`,
    end: `${parts.year}-${pad(parts.month)}-${pad(days)}`,
  };
}

/**
 * The month as calendar cells, with blanks where the grid needs to line up.
 *
 * A cell is `{ date, day, weekday, key, holiday, record }`.
 *
 * Precedence is deliberate: a marked day wins over everything, then a dated
 * holiday, then the Sunday weekly off, then "not marked". A school that marks
 * a sports day on a holiday must see the marked status, because that is the
 * row an administrator actually saved.
 */
export function monthCells(month, { days = [], holidays = [] } = {}) {
  const parts = parseMonth(month);
  if (!parts) return [];

  const dayByDate = new Map(
    (days || []).filter((d) => d?.date).map((d) => [String(d.date).slice(0, 10), d])
  );
  const holidayByDate = new Map(
    (holidays || [])
      .filter((h) => h?.holiday_date)
      .map((h) => [String(h.holiday_date).slice(0, 10), h])
  );

  const firstWeekday = new Date(parts.year, parts.month - 1, 1).getDay();
  const dayCount = new Date(parts.year, parts.month, 0).getDate();

  const cells = [];
  for (let i = 0; i < firstWeekday; i += 1) cells.push(null);

  for (let day = 1; day <= dayCount; day += 1) {
    const date = `${parts.year}-${pad(parts.month)}-${pad(day)}`;
    const weekday = (firstWeekday + day - 1) % 7;
    const record = dayByDate.get(date) || null;
    const holiday = holidayByDate.get(date) || null;
    const markedKey = record ? attendanceStatusKey(record.status) : null;

    let key = "unmarked";
    if (markedKey) key = markedKey;
    else if (holiday) key = "holiday";
    else if (weekday === 0) key = "weeklyOff";

    cells.push({
      date,
      day,
      weekday,
      key,
      record,
      holiday,
    });
  }

  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

/** How many of each status the drawn month contains. */
export function legendCounts(cells) {
  const counts = Object.fromEntries(LEGEND_ORDER.map((key) => [key, 0]));
  for (const cell of cells || []) {
    if (!cell) continue;
    counts[cell.key] = (counts[cell.key] || 0) + 1;
  }
  return LEGEND_ORDER.map((key) => ({
    key,
    ...DAY_STATUS[key],
    count: counts[key] || 0,
  }));
}

/** The month's marked day for a date, or null. */
export function attendanceDayFor(days, date) {
  return (days || []).find((d) => String(d?.date || "").slice(0, 10) === date) || null;
}

/** The record for one month, or null when payroll has nothing for it. */
export function salaryRecordForMonth(salary, month) {
  if (!month) return null;
  return (salary?.records || []).find((r) => r.month === month) || null;
}

/**
 * Paid / Pending / No record.
 *
 * Paid is a date on the payment. A record without one is Pending: the amount
 * exists but no money has been marked as moved. No record is not Pending -- it
 * is "we have nothing", which must not read as a scheduled-but-late payment.
 */
export function salaryStatus(record) {
  if (!record) return { key: "none", label: "No record", tone: "none" };
  if (record.paid_on) return { key: "paid", label: "Paid", tone: "paid" };
  return { key: "pending", label: "Pending", tone: "pending" };
}

/**
 * History rows for the table, newest first.
 *
 * The backend's `window` is what was asked for (a rolling window or the
 * recorded months in All time). When it is empty but records exist, the
 * records themselves are the safest source rather than an empty table.
 */
export function salaryHistoryRows(salary) {
  const records = salary?.records || [];
  const byMonth = new Map(records.map((r) => [r.month, r]));
  const months = (salary?.window?.length ? salary.window : records.map((r) => r.month))
    .slice()
    .sort()
    .reverse();

  return months.map((month) => {
    const record = byMonth.get(month) || null;
    return { month, record, status: salaryStatus(record) };
  });
}

/** Month options that actually have a payment, newest first. */
export function salaryMonthOptions(salary) {
  return [...new Set((salary?.records || []).map((r) => r.month))]
    .sort()
    .reverse()
    .map((month) => ({ value: month, label: monthLabel(month) }));
}

/** "09:00:00" -> "09:00"; anything else is shown as it came. */
export function formatTime(value) {
  if (!value) return "";
  const match = /^(\d{2}):(\d{2})/.exec(String(value));
  return match ? `${match[1]}:${match[2]}` : String(value);
}

/**
 * The leave request covering a date, if the caller can read their own leave.
 *
 * Approved wins over a pending request when both cover the day, because the
 * date was actually excused. A rejected request is history, not a reason the
 * day was leave, so it is never used to explain an attendance status.
 */
export function leaveForDate(leaves, date) {
  if (!date) return null;
  const covering = (leaves || []).filter(
    (leave) =>
      leave?.from_date &&
      leave?.to_date &&
      String(leave.from_date) <= date &&
      date <= String(leave.to_date) &&
      leave.status !== "Rejected"
  );
  return (
    covering.find((leave) => leave.status === "Approved") ||
    covering.find((leave) => leave.status === "Pending") ||
    covering[0] ||
    null
  );
}

/** True while the month is the current one or later; the calendar stops there. */
export function isFutureMonth(month, now = currentMonth()) {
  return Boolean(month) && month > now;
}

/** The single month's salary in the same shape as /reports/staff/me. */
function salaryForMonth(salary, month) {
  const record = salaryRecordForMonth(salary, month);
  const isPaid = record && record.paid_on;
  return {
    window: [month],
    window_size: 1,
    records: record ? [record] : [],
    months_paid: isPaid ? 1 : 0,
    outstanding_months: record ? (isPaid ? 0 : 1) : 1,
    total_paid: isPaid ? Number(record.amount) || 0 : 0,
    average_monthly: isPaid ? Number(record.amount) || 0 : null,
    from_month: record ? month : null,
    to_month: record ? month : null,
  };
}

/**
 * The report object the PDF writer already understands, scoped to the filter.
 *
 * A monthly download must not print the salary window the table happens to be
 * browsing: the button says "Download Report" beside a month, so the sheet has
 * to be that month. All time passes the response through unchanged.
 */
export function reportForDownload(data, { scope = "month", month } = {}) {
  if (!data) return null;
  if (scope === "all" || !month) return data;
  return {
    ...data,
    salary: salaryForMonth(data.salary, month),
    attendance: { ...(data.attendance || {}), month },
  };
}

export {
  attendanceLabel,
  attendanceRangeLabel,
  currentMonth,
  formatAmount,
  formatDay,
  hasAttendance,
  monthLabel,
  salaryNote,
  shiftMonth,
};
