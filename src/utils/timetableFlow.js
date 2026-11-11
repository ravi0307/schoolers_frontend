
export const TIMETABLE_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/**
 * Parse YYYY-MM-DD as a local calendar date, not UTC.
 * This prevents timezone-related date shifts.
 */
function parseLocalDate(value) {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return new Date(NaN);

    return new Date(
      value.getFullYear(),
      value.getMonth(),
      value.getDate()
    );
  }

  if (typeof value === "string") {
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);

    if (match) {
      const [, year, month, day] = match;
      const numericYear = Number(year);
      const numericMonth = Number(month);
      const numericDay = Number(day);

      const date = new Date(
        numericYear,
        numericMonth - 1,
        numericDay
      );

      // Reject invalid calendar dates such as 2026-02-30.
      if (
        date.getFullYear() !== numericYear ||
        date.getMonth() !== numericMonth - 1 ||
        date.getDate() !== numericDay
      ) {
        return new Date(NaN);
      }

      return date;
    }
  }

  return new Date(value);
}

/**
 * Return YYYY-MM-DD in local time.
 */
export function toIsoDate(value) {
  const date = value instanceof Date
    ? value
    : parseLocalDate(value);

  if (Number.isNaN(date.getTime())) return "";

  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * Return the Monday of the week containing value.
 * Mirrors the backend's common/week.py.
 */
export function startOfWeekIso(value = new Date()) {
  const date = parseLocalDate(value);

  if (Number.isNaN(date.getTime())) return "";

  const monday = new Date(date);

  monday.setDate(
    monday.getDate() - ((monday.getDay() + 6) % 7)
  );

  return toIsoDate(monday);
}

/** Shift an ISO week start by whole weeks. */
export function shiftWeekIso(weekStartIso, weeks) {
  const [year, month, day] = weekStartIso.split("-").map(Number);

  const shifted = new Date(
    year,
    month - 1,
    day + weeks * 7
  );

  return toIsoDate(shifted);
}

export function isSameWeekIso(weekStartIso, otherIso) {
  return weekStartIso === startOfWeekIso(otherIso);
}

/**
 * Format a week range.
 * Example: 21 Sep - 27 Sep 2026
 */
export function formatWeekRange(weekStartIso) {
  const [year, month, day] = weekStartIso.split("-").map(Number);

  const start = new Date(year, month - 1, day);
  const end = new Date(year, month - 1, day + 6);

  const monthName = (date) => MONTH_NAMES[date.getMonth()];

  return `${start.getDate()} ${monthName(start)} - ${end.getDate()} ${monthName(end)} ${end.getFullYear()}`;
}

const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * Format a readable week range with weekday names.
 * Example: Mon, 9 Nov 2026 – Sat, 14 Nov 2026
 *
 * ``dayCount`` defaults to the six taught days (Mon–Sat); pass 7 when the
 * selected class also uses Sunday.
 */
export function formatWeekRangeLabel(weekStartIso, dayCount = 6) {
  const [year, month, day] = String(weekStartIso || "").split("-").map(Number);

  if (!year || !month || !day) return "";

  const start = new Date(year, month - 1, day);
  const span = Math.max(1, Number(dayCount) || 1);
  const end = new Date(year, month - 1, day + span - 1);

  const weekday = (date) => WEEKDAY_SHORT[(date.getDay() + 6) % 7];

  return `${weekday(start)}, ${start.getDate()} ${MONTH_NAMES[start.getMonth()]} ${start.getFullYear()} – ${weekday(end)}, ${end.getDate()} ${MONTH_NAMES[end.getMonth()]} ${end.getFullYear()}`;
}

/**
 * Build seven Monday-first columns for the selected week.
 */
export function buildWeekColumns(weekStartIso) {
  const mondayIso = startOfWeekIso(weekStartIso);

  if (!mondayIso) return [];

  return weekDatesFromIso(mondayIso);
}

function weekDatesFromIso(mondayIso) {
  const [year, month, day] = mondayIso.split("-").map(Number);

  return TIMETABLE_DAYS.map((dayName, index) => {
    const date = new Date(year, month - 1, day + index);

    return {
      day: dayName,
      date: toIsoDate(date),
      isHoliday: false,
      holidayName: null,
      entries: [],
    };
  });
}

/**
 * Merge a timetable week response onto locally built columns.
 */
export function mergeWeekColumns(columns, week) {
  if (!week?.days?.length) return columns;

  const byDay = new Map(
    week.days.map((day) => [day.day_of_week, day])
  );

  return columns.map((column) => {
    const day = byDay.get(column.day);

    if (!day) return column;

    return {
      ...column,
      date: day.date || column.date,
      isHoliday: Boolean(day.is_holiday),
      holidayName: day.holiday_name || null,
      entries: day.entries || [],
    };
  });
}

/**
 * Build a date-keyed map from a GET /holidays response.
 */
export function holidayMapByDate(holidays = []) {
  return new Map(
    (holidays || [])
      .filter((holiday) => holiday?.holiday_date)
      .map((holiday) => [
        holiday.holiday_date,
        holiday.occasion,
      ])
  );
}

/**
 * Return holiday names for weekdays within the selected week.
 */
export function holidayNamesByWeekday(holidays = [], weekStartIso) {
  const byDate = holidayMapByDate(holidays);
  const byWeekday = {};

  for (const column of buildWeekColumns(weekStartIso)) {
    const name = byDate.get(column.date);

    if (name) {
      byWeekday[column.day] = name;
    }
  }

  return byWeekday;
}

/**
 * Format holiday date.
 * Example: 2026-11-08 -> 8 Nov 2026
 */
export function formatHolidayDate(isoDate) {
  if (!isoDate) return "";

  const [year, month, day] = String(isoDate)
    .split("-")
    .map(Number);

  if (
    !year ||
    !month ||
    !day ||
    month > 12 ||
    day > 31
  ) {
    return String(isoDate);
  }

  return `${day} ${MONTH_NAMES[month - 1]} ${year}`;
}

/** Convert a time value to HTML time-input format. */
export function toTimeInput(value = "") {
  const match = value.trim().match(
    /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i
  );

  if (!match) return "";

  let hours = Number(match[1]);
  const minutes = match[2];
  const meridiem = match[3]?.toUpperCase();

  if (meridiem === "PM" && hours < 12) hours += 12;
  if (meridiem === "AM" && hours === 12) hours = 0;

  return `${String(hours).padStart(2, "0")}:${minutes}`;
}

/** Convert 24-hour time to 12-hour display format. */
export function displayTime(value) {
  const [hours, minutes] = value.split(":").map(Number);

  if (
    !Number.isFinite(hours) ||
    !Number.isFinite(minutes)
  ) {
    return value;
  }

  const suffix = hours >= 12 ? "PM" : "AM";
  const displayHours = hours % 12 || 12;

  return `${displayHours}:${String(minutes).padStart(2, "0")} ${suffix}`;
}

export function isValidTimeRange(start, end) {
  return Boolean(start && end && start < end);
}

export function buildCreatePeriodPayload({
  start,
  end,
  subjectId,
  teacherId,
  day,
  periodId,
}) {
  const payload = {
    period_time: `${displayTime(start)} - ${displayTime(end)}`,
    subject_id: subjectId ? Number(subjectId) : null,
    teacher_id: teacherId ? Number(teacherId) : null,
    day_of_week: day || null,
  };
  // Reusing a row keeps every class on the same period numbers; omitting it
  // creates a genuinely new period template (the "Add Period" action).
  if (periodId) payload.period_id = Number(periodId);
  return payload;
}

/** Resolve an entry's times to "HH:MM" inputs, falling back to its period. */
export function resolveEntryTimes(entry, periodById) {
  const period = periodById?.get?.(String(entry.period_id));
  const fallback = period?.period_time ? period.period_time.split(" - ") : [];
  return [
    entry.period_start_time ? toTimeInput(entry.period_start_time) : toTimeInput(fallback[0] || ""),
    entry.period_end_time ? toTimeInput(entry.period_end_time) : toTimeInput(fallback[1] || ""),
  ];
}

export function buildUpdateEntryPayload({
  start,
  end,
  subjectId,
  teacherId,
}) {
  // An empty selection is sent as an explicit null: the API treats null as
  // "unassign" (a break, or a lesson without a teacher yet), while an absent
  // key would mean "leave it alone".
  return {
    subject_id: subjectId ? Number(subjectId) : null,
    teacher_id: teacherId ? Number(teacherId) : null,
    period_start_time: start,
    period_end_time: end,
  };
}

export function getEntryTime(entry, periodById) {
  if (
    entry.period_start_time &&
    entry.period_end_time
  ) {
    return `${displayTime(entry.period_start_time)} - ${displayTime(entry.period_end_time)}`;
  }

  return periodById.get(String(entry.period_id))?.period_time || "";
}
