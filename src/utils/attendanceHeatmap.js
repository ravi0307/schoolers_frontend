/**
 * Attendance calendar heatmap.
 *
 * The reference screenshot shows one month per column with a grid of days, each
 * cell coloured by status. This turns the flat day list the report API returns
 * into that grid: a month column per month in the period, cells for the days
 * that exist in the register, and a legend row.
 *
 * Days nobody marked are not rendered as cells -- there is nothing to show for
 * them, and a blank square reads as a day that was missed rather than a day
 * that has no record.
 */

const STATUS_TONE = {
  Present: "present",
  Absent: "absent",
  "Half day": "half",
  "On leave": "leave",
};

/** "2026-09" -> { year: 2026, month: 9 }. Returns null for anything else. */
function parseMonth(value) {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})$/.exec(String(value));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return { year, month };
}

/** Days in a calendar month, as day-of-month numbers. */
function daysInMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

/**
 * One month's grid.
 *
 * `weeks` is one array per week, each cell null (no cell) or a status string.
 * The first week is padded with leading nulls so the column of day 1 lands on
 * the right weekday, exactly like a wall calendar.
 */
function buildMonthGrid(year, month, daysByDate) {
  const firstWeekday = new Date(year, month - 1, 1).getDay(); // 0 = Sunday
  const count = daysInMonth(year, month);
  const weeks = [];
  let week = [];
  for (let i = 0; i < firstWeekday; i++) week.push(null);
  for (let day = 1; day <= count; day++) {
    const key = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    week.push(daysByDate.get(key) || null);
    if (week.length === 7) {
      weeks.push(week);
      week = [];
    }
  }
  if (week.length) weeks.push(week);
  return weeks;
}

/**
 * The heatmap for a report's attendance section.
 *
 * `attendance` is the section the API returns: it carries `from_date` and
 * `to_date` plus a `days` list of { date, status }. Months with no marked day
 * are omitted entirely -- a column of blanks would read as a month the child
 * missed, not as a month with no register.
 */
export function buildHeatmap(attendance) {
  if (!attendance || !attendance.days || !attendance.days.length) {
    return { months: [], legend: LEGEND, empty: true };
  }

  const daysByDate = new Map(
    attendance.days.map((d) => [String(d.date).slice(0, 10), d.status])
  );

  const from = parseMonth(attendance.from_date);
  const to = parseMonth(attendance.to_date);
  if (!from || !to) {
    // No usable range: show the marked months only, oldest first.
    const months = new Map();
    for (const [key, status] of daysByDate) {
      const monthKey = key.slice(0, 7);
      if (!months.has(monthKey)) months.set(monthKey, { month: monthKey, days: new Map() });
      months.get(monthKey).days.set(key, status);
    }
    return {
      months: [...months.values()].map((m) => ({
        month: m.month,
        weeks: buildMonthGrid(
          Number(m.month.slice(0, 4)),
          Number(m.month.slice(5, 7)),
          m.days
        ),
      })),
      legend: LEGEND,
      empty: false,
    };
  }

  const months = [];
  let year = from.year;
  let month = from.month;
  const end = to.year * 12 + to.month;
  const start = from.year * 12 + from.month;
  for (let index = start; index <= end; index++) {
    const y = Math.floor(index / 12);
    const m = (index % 12) + 1;
    const monthKey = `${y}-${String(m).padStart(2, "0")}`;
    const monthDays = new Map();
    for (const [key, status] of daysByDate) {
      if (key.startsWith(monthKey)) monthDays.set(key, status);
    }
    if (monthDays.size) {
      months.push({
        month: monthKey,
        weeks: buildMonthGrid(y, m, monthDays),
      });
    }
  }
  return { months, legend: LEGEND, empty: false };
}

export const LEGEND = [
  { tone: "present", label: "Present" },
  { tone: "absent", label: "Absent" },
  { tone: "half", label: "Half day" },
  { tone: "leave", label: "On leave" },
];

/** Map a status string to a CSS class. */
export function toneFor(status) {
  return STATUS_TONE[status] || "unknown";
}