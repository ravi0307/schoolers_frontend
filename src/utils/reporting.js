/**
 * Shared presentation helpers for the reporting workspace.
 *
 * These are pure: they turn the report-shaped data the API returns into the
 * labels, ranges and tones the pages render. A missing value is a meaningful
 * state here -- a student nobody ever marked, a month with no salary record --
 * so the helpers never collapse it to zero.
 */

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/** "2026-09-25" -> "25 Sep 2026". Returns the input if it is not a date. */
export function formatDay(value) {
  if (!value) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
  if (!match) return String(value);
  return `${Number(match[3])} ${MONTHS[Number(match[2]) - 1] || match[2]} ${match[1]}`;
}

/** "2026-09" -> "Sep 2026". Returns the input if it is not a month. */
export function formatMonth(value) {
  if (!value) return "";
  const match = /^(\d{4})-(\d{2})$/.exec(String(value));
  if (!match) return String(value);
  return `${MONTHS[Number(match[2]) - 1] || match[2]} ${match[1]}`;
}

/** "2026-09-25" -> "2026-09". Returns "" for anything that is not a date. */
export function monthOf(value) {
  if (!value) return "";
  const match = /^(\d{4})-(\d{2})/.exec(String(value));
  return match ? `${match[1]}-${match[2]}` : "";
}

/** A range as a phrase: "1 Jun 2026 – 30 Nov 2026". */
export function rangeLabel(from, to) {
  if (!from && !to) return "";
  if (from && to && from === to) return formatDay(from);
  if (from && to) return `${formatDay(from)} – ${formatDay(to)}`;
  return formatDay(from || to);
}

/** Group thousands, keeping decimals: 1255547.5 -> "1,255,547.5". */
export function formatAmount(value) {
  if (value === null || value === undefined || value === "") return "—";
  const [whole, frac] = String(value).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return frac ? `${grouped}.${frac}` : grouped;
}

/** Group a whole number: 1023 -> "1,023". */
export function formatCount(value) {
  if (value === null || value === undefined || value === "") return "0";
  return String(Number(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** A percentage, or null when nothing was ever marked. */
export function percentage(present, marked) {
  if (!marked) return null;
  return Math.round((present * 1000) / marked) / 10;
}

/** "95.7%" or "No records". Never "0%" for a register nobody marked. */
export function attendanceLabel(attendance) {
  const pct = percentage(attendance?.present, attendance?.marked_days);
  if (pct === null) return "No records";
  return `${pct}%`;
}

/** A tone for an attendance percentage, or "mute" for a missing one. */
export function attendanceTone(attendance) {
  const pct = percentage(attendance?.present, attendance?.marked_days);
  if (pct === null) return "mute";
  if (pct >= 90) return "ok";
  if (pct >= 80) return "info";
  return "warn";
}

/** A tone for a raw 0-100 score. A display convention, not a grade policy. */
export function scoreTone(score) {
  if (score === null || score === undefined) return "mute";
  const n = Number(score);
  if (!Number.isFinite(n)) return "mute";
  if (n >= 80) return "ok";
  if (n >= 50) return "info";
  return "warn";
}

/** The default academic-year window for a dashboard with no selection. */
export function defaultYearOption(options) {
  if (!options?.length) return null;
  const active = options.find((o) => o.is_active);
  return active || options[0];
}

/** The default date range for a dashboard: the active academic year, or null. */
export function defaultDateRange(options) {
  const year = defaultYearOption(options);
  if (!year) return { from: null, to: null };
  return { from: year.start_date, to: year.end_date };
}

/** Build the query object a list endpoint expects from the page's filters. */
export function listQuery({ page, pageSize, sort, order, ...rest }) {
  const out = {};
  if (page && page > 1) out.page = page;
  if (pageSize && pageSize !== 20) out.page_size = pageSize;
  if (sort) out.sort = sort;
  if (order && order !== "asc") out.order = order;
  for (const [key, value] of Object.entries(rest)) {
    if (value === "" || value === null || value === undefined) continue;
    out[key] = value;
  }
  return out;
}

/** Whether a dashboard figure is present enough to show as a card. */
export function hasValue(value) {
  return value !== null && value !== undefined && value !== "";
}

/** A short label for a person type, e.g. "teacher" -> "Teacher". */
export function capitalize(value) {
  if (!value) return "";
  return String(value).charAt(0).toUpperCase() + String(value).slice(1);
}