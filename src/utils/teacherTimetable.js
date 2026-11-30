/**
 * Pure helpers for the read-only teacher timetable.
 *
 * Keeping date, status and workload rules out of JSX means the same logic can
 * drive the weekly grid, the daily timeline, the detail drawer, the PDF model
 * and the flow tests without any of them inventing data the teacher API did
 * not return.
 */

import { toIsoDate, toTimeInput } from "./timetableFlow.js";

/** "08:30" / "08:30:00" -> minutes since midnight, or null when unparseable. */
export function minutesFromTime(value) {
  if (value == null || value === "") return null;
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(String(value).trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/** Only a real, increasing start/end pair is a usable time interval. */
export function intervalForEntry(entry) {
  const start = minutesFromTime(entry?.period_start_time);
  const end = minutesFromTime(entry?.period_end_time);
  if (start == null || end == null || start >= end) return null;
  return { start, end };
}

export function entryDurationMinutes(entry) {
  const interval = intervalForEntry(entry);
  return interval ? interval.end - interval.start : 0;
}

/** 90 -> "1 h 30 min"; missing times stay at zero rather than becoming a guess. */
export function formatDuration(minutes) {
  const total = Math.max(0, Math.round(Number(minutes) || 0));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (!hours) return `${rest} min`;
  if (!rest) return `${hours} h`;
  return `${hours} h ${rest} min`;
}

function currentMinutes(now) {
  return now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
}

/**
 * A period is "live" only for a real assigned lesson that may run on the
 * displayed date and whose stored interval contains the local clock.
 */
export function isTeacherEntryLive(entry, now = new Date()) {
  if (!entry || !entry.subject_id) return false;
  if (entry.is_active_on_date === false) return false;
  const displayedDate = toIsoDate(now);
  if (entry.date && String(entry.date) !== displayedDate) return false;
  const interval = intervalForEntry(entry);
  if (!interval) return false;
  const minutes = currentMinutes(now);
  return minutes >= interval.start && minutes < interval.end;
}

/**
 * "Earlier" is deliberately not "Completed": the API reports no attendance or
 * completion state, so an elapsed slot is only a time comparison.
 */
export function teacherEntryStatus(entry, now = new Date()) {
  if (!entry) return "Free";
  if (isTeacherEntryLive(entry, now)) return "Current";
  if (entry.is_active_on_date === false) return "Holiday";
  if (!entry.subject_id) return "Free";

  const interval = intervalForEntry(entry);
  const displayedDate = toIsoDate(now);
  const entryDate = entry.date ? String(entry.date) : displayedDate;

  // A different displayed day is still ordered relative to today, so the
  // timeline can say Earlier/Upcoming without claiming the slot was attended.
  if (entryDate < displayedDate) return "Earlier";
  if (entryDate > displayedDate) return "Upcoming";

  if (interval) {
    const minutes = currentMinutes(now);
    if (minutes >= interval.end) return "Earlier";
    if (minutes < interval.start) return "Upcoming";
  }
  return "Scheduled";
}

/** Shift an ISO date by whole days, staying in the local calendar. */
export function addDaysIso(isoDate, days) {
  const [year, month, day] = String(isoDate || "").split("-").map(Number);
  if (!year || !month || !day) return "";
  return toIsoDate(new Date(year, month - 1, day + days));
}

/**
 * Real period rows from the period catalog, with any orphaned entry slot kept
 * visible so a lesson is never silently dropped from the grid.
 */
export function buildTeacherPeriodRows(periods = [], entries = []) {
  const rows = new Map();

  for (const period of periods || []) {
    if (period?.period_id == null) continue;
    const [start = "", end = ""] = String(period.period_time || "").split(" - ");
    const startTime = toTimeInput(start);
    const endTime = toTimeInput(end);
    rows.set(String(period.period_id), {
      period_id: period.period_id,
      period_no: period.period_no ?? null,
      period_time: startTime && endTime ? `${startTime} - ${endTime}` : "",
    });
  }

  for (const entry of entries || []) {
    if (entry?.period_id == null) continue;
    const key = String(entry.period_id);
    if (rows.has(key)) continue;
    const startTime = toTimeInput(entry.period_start_time || "");
    const endTime = toTimeInput(entry.period_end_time || "");
    rows.set(key, {
      period_id: entry.period_id,
      period_no: entry.period_no ?? null,
      period_time: startTime && endTime ? `${startTime} - ${endTime}` : "",
    });
  }

  return [...rows.values()].sort(
    (a, b) =>
      (a.period_no ?? Number.MAX_SAFE_INTEGER) -
        (b.period_no ?? Number.MAX_SAFE_INTEGER) ||
      Number(a.period_id) - Number(b.period_id),
  );
}

/** Only the loaded, authorized entries are searched; nothing is fetched here. */
export function matchesTeacherFilters(entry, filters = {}) {
  if (!entry) return false;
  const { subjectId = "", query = "", subjectName = "", teacherName = "" } = filters;

  if (subjectId !== "" && subjectId != null && String(entry.subject_id) !== String(subjectId)) {
    return false;
  }

  const text = String(query || "").trim().toLocaleLowerCase();
  if (!text) return true;

  const [start, end] = String(entry.period_time || "").split(" - ");
  return [
    entry.subject_name,
    subjectName,
    entry.class_name,
    entry.teacher_name,
    teacherName,
    entry.period_no != null ? `P${entry.period_no}` : "",
    entry.period_start_time,
    entry.period_end_time,
    start,
    end,
  ].some((value) => String(value ?? "").toLocaleLowerCase().includes(text));
}

/**
 * Workload comes only from GET /timetable/teacher/me/week. Period capacity is
 * the real period rows on teaching days; holidays are excluded unless a slot
 * is explicitly active there. Breaks are not configured by this endpoint.
 */
export function computeTeacherWorkload(week, periods = []) {
  const days = Array.isArray(week?.days) ? week.days : [];
  const entries = days.flatMap((day) => (Array.isArray(day?.entries) ? day.entries : []));
  const activeLessonsFor = (items) =>
    (Array.isArray(items) ? items : []).filter(
      (entry) => entry?.subject_id != null && entry?.is_active_on_date !== false,
    );
  const activeLessons = activeLessonsFor(entries);

  // Normal-day capacity comes from the real period catalog. Entries remain a
  // fallback so an orphaned slot is still visible when the catalog is absent.
  const configuredPeriodIds = new Set(
    (Array.isArray(periods) ? periods : [])
      .map((period) => period?.period_id)
      .filter((id) => id != null),
  );
  const allPeriodIds = new Set(configuredPeriodIds);
  for (const entry of entries) {
    if (entry?.period_id != null) allPeriodIds.add(entry.period_id);
  }
  const baselinePeriodIds = configuredPeriodIds.size ? configuredPeriodIds : allPeriodIds;
  const isClosedDay = (day) => day?.is_holiday === true || day?.is_school_day === false;

  // Capacity is per day: a holiday opens only its explicit override slots, so
  // the other catalog periods cannot become free periods on that date.
  let freePeriods = 0;
  const daily = days.map((day) => {
    const dayEntries = Array.isArray(day?.entries) ? day.entries : [];
    const activeOnDay = activeLessonsFor(dayEntries);
    let capacity = 0;
    if (isClosedDay(day)) {
      capacity = new Set(
        dayEntries
          .filter((entry) => entry?.is_holiday_override && entry?.is_active_on_date !== false)
          .map((entry) => (entry.period_id != null ? entry.period_id : entry.entry_id))
          .filter((id) => id != null),
      ).size;
    } else {
      capacity = new Set([
        ...baselinePeriodIds,
        ...dayEntries.map((entry) => entry?.period_id).filter((id) => id != null),
      ]).size;
    }
    freePeriods += Math.max(0, capacity - activeOnDay.length);
    return {
      day: day?.day_of_week || "",
      date: day?.date || "",
      isHoliday: Boolean(day?.is_holiday),
      periods: activeOnDay.length,
    };
  });

  const teachingDays = days.filter(
    (day) =>
      !isClosedDay(day) ||
      activeLessonsFor(day?.entries).some((entry) => entry?.is_holiday_override),
  ).length;
  const minutes = activeLessons.reduce(
    (total, entry) => total + entryDurationMinutes(entry),
    0,
  );

  return {
    teachingPeriods: activeLessons.length,
    minutes,
    hoursLabel: formatDuration(minutes),
    classes: new Set(activeLessons.map((entry) => entry.class_id).filter((id) => id != null)).size,
    subjects: new Set(activeLessons.map((entry) => entry.subject_id).filter((id) => id != null)).size,
    periodRows: allPeriodIds.size,
    teachingDays,
    freePeriods,
    daily,
  };
}
