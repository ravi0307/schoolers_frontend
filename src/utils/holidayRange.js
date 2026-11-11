// A holiday range is not a server concept either. The API stores one row per
// calendar day (so the timetable can resolve any single date on its own), and a
// multi-day break arrives as several rows sharing one `occasion`. The portal
// collapses consecutive same-named days back into the single entry the admin
// typed, so "Diwali, 8-11 Nov" is one row rather than four identical ones.
//
// The grouping rule here must match `holiday_group` in the academics service,
// which is what a range edit or delete acts on.

const DAY_MS = 24 * 60 * 60 * 1000;

/** Parse a `YYYY-MM-DD` string as a local date, or null if it is not one.
 *  `new Date("2026-11-08")` is parsed as UTC and then formatted back in local
 *  time, which shifts the day for anyone west of Greenwich. Splitting the parts
 *  avoids that, and noon is used so a daylight-saving jump cannot move it. */
export function parseHolidayDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ""));
  if (!match) return null;
  const [, year, month, day] = match.map(Number);
  const parsed = new Date(year, month - 1, day, 12, 0, 0);
  // The Date constructor rolls impossible parts over ("2026-13-01" becomes
  // January 2027), which would silently shift a range. Round-tripping the
  // components is the only way to tell a real date from a rolled-over one.
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

/** Whole days from `from` to `to`; negative if `to` is earlier. */
export function daysBetween(from, to) {
  return Math.round((to - from) / DAY_MS);
}

/** The number of days a span covers, counting both ends. A reversed span is 0
 *  rather than negative, so callers never display a nonsensical length. */
export function rangeLength(startIso, endIso) {
  const start = parseHolidayDate(startIso);
  const end = parseHolidayDate(endIso ?? startIso);
  if (!start || !end) return 0;
  return Math.max(0, daysBetween(start, end) + 1);
}

/** Collapse dated holiday rows into runs of consecutive days sharing an occasion.
 *
 *  A gap starts a new entry. Grouping across one would mark a school day closed
 *  that nobody asked for, which is the one mistake a holiday list must not make.
 *  Rows are sorted by date here so an API reordering cannot split a break. */
export function groupHolidayRows(rows) {
  const sorted = [...(rows || [])]
    .filter((row) => row?.holiday_date && row?.occasion)
    .sort((a, b) => parseHolidayDate(a.holiday_date) - parseHolidayDate(b.holiday_date));

  const groups = [];
  sorted.forEach((row) => {
    const previous = groups[groups.length - 1];
    if (previous) {
      const gap = daysBetween(parseHolidayDate(previous.end), parseHolidayDate(row.holiday_date));
      if (gap === 1 && previous.occasion === row.occasion) {
        previous.end = row.holiday_date;
        previous.ids.push(row.holiday_id);
        previous.days += 1;
        return;
      }
    }
    groups.push({
      occasion: row.occasion,
      start: row.holiday_date,
      end: row.holiday_date,
      category: rowCategory(row),
      description: row.description || "",
      // The anchor is the first day's id: a range edit or delete addressed to any
      // day of the break reaches the whole thing server-side, so the portal can
      // act on the row the admin clicked without tracking every id.
      anchor_id: row.holiday_id,
      ids: [row.holiday_id],
      days: 1,
    });
  });
  return groups;
}

const SAME_MONTH = { month: "short", day: "numeric" };
const WITH_YEAR = { month: "short", day: "numeric", year: "numeric" };

/** "8 Nov 2026" for one day, "8 - 11 Nov 2026" for a span within a month, and
 *  "30 Nov 2026 - 2 Jan 2027" when it crosses one. */
export function formatHolidaySpan(startIso, endIso) {
  const start = parseHolidayDate(startIso);
  const end = parseHolidayDate(endIso ?? startIso);
  if (!start || !end) return "";
  if (startIso === endIso || !endIso) {
    return start.toLocaleDateString("en-GB", WITH_YEAR);
  }
  const sameYear = start.getFullYear() === end.getFullYear();
  const left = start.toLocaleDateString("en-GB", sameYear ? SAME_MONTH : WITH_YEAR);
  const right = end.toLocaleDateString("en-GB", WITH_YEAR);
  return `${left} - ${right}`;
}

/** "1 day" / "4 days", for the row summary and the delete confirmation. */
export function formatHolidayLength(days) {
  return days === 1 ? "1 day" : `${days} days`;
}

/** "Mon, 28 Dec 2026 – Sat, 02 Jan 2027" formatted for the duration preview. */
export function formatHolidayRangeWithDays(startIso, endIso) {
  const start = parseHolidayDate(startIso);
  const end = parseHolidayDate(endIso ?? startIso);
  if (!start || !end) return "";
  const opts = { weekday: "short", day: "numeric", month: "short", year: "numeric" };
  if (startIso === endIso || !endIso) {
    return start.toLocaleDateString("en-GB", opts);
  }
  return `${start.toLocaleDateString("en-GB", opts)} – ${end.toLocaleDateString("en-GB", opts)}`;
}

/* ===== Categories =====
 * Values match the API's Literal. The tone is a CSS-module key; keeping the
 * mapping here means the calendar, the list and the drawer cannot disagree
 * about which category gets which colour or label. */
export const HOLIDAY_CATEGORIES = [
  { value: "national", label: "National Holiday", tone: "national", emoji: "🏛️" },
  { value: "religious", label: "Religious Holiday", tone: "religious", emoji: "✨" },
  { value: "school_event", label: "School Event", tone: "schoolEvent", emoji: "🏫" },
  { value: "vacation", label: "Vacation / School Break", tone: "vacation", emoji: "🌴" },
  { value: "other", label: "Other", tone: "other", emoji: "🗓️" },
];

const CATEGORY_BY_VALUE = new Map(HOLIDAY_CATEGORIES.map((item) => [item.value, item]));

export function holidayCategory(value) {
  return CATEGORY_BY_VALUE.get(value) || CATEGORY_BY_VALUE.get("other");
}

/** Normalise a stored row to the category the UI should render. */
export function rowCategory(row) {
  return holidayCategory(row?.category).value;
}

/** Groups whose dates overlap an academic year, boundaries included.
 *  A break that crosses 31 December belongs to both years it touches. */
export function groupsOverlappingYear(groups, year) {
  if (!year) return groups || [];
  return (groups || []).filter(
    (group) => group.start <= year.end_date && group.end >= year.start_date
  );
}

/** Upcoming / ongoing / past, relative to a plain YYYY-MM-DD date. */
export function holidayStatus(startIso, endIso, todayIso) {
  if (!todayIso) return "upcoming";
  if (endIso < todayIso) return "past";
  if (startIso > todayIso) return "upcoming";
  return "ongoing";
}

/** "Today" / "Tomorrow" / "in 12 days" for the Next Holiday card. */
export function countdownLabel(startIso, todayIso) {
  const start = parseHolidayDate(startIso);
  const today = parseHolidayDate(todayIso);
  if (!start || !today) return "";
  const days = daysBetween(today, start);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days > 1) return `in ${days} days`;
  return `${Math.abs(days)} days ago`;
}

/** The four dashboard cards, always derived from the real groups. */
export function summarizeHolidays(groups, todayIso, year) {
  const scoped = groupsOverlappingYear(groups, year);
  const upcoming = scoped.filter((group) => group.end >= todayIso);
  const next = [...upcoming].sort((a, b) => a.start.localeCompare(b.start))[0] || null;
  return {
    totalHolidays: scoped.length,
    upcomingHolidays: scoped.filter((group) => group.start >= todayIso).length,
    totalDaysOff: scoped.reduce((sum, group) => sum + group.days, 0),
    nextHoliday: next,
    daysUntilNext: next ? countdownLabel(next.start, todayIso) : "",
  };
}

/** `{ 'YYYY-MM-DD': group }` for every day a group covers. */
export function holidayDateMap(groups) {
  const map = new Map();
  for (const group of groups || []) {
    const start = parseHolidayDate(group.start);
    const end = parseHolidayDate(group.end);
    if (!start || !end) continue;
    for (let cursor = start; cursor <= end; cursor.setDate(cursor.getDate() + 1)) {
      map.set(toIso(cursor), group);
    }
  }
  return map;
}

function toIso(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

/** Six Sunday-first weeks covering a month, including the spill-over days.
 *  Fixed at 42 cells so the calendar does not jump height between months. */
export function buildMonthGrid(year, monthIndex, todayIso = "") {
  const first = new Date(year, monthIndex, 1, 12);
  const gridStart = new Date(year, monthIndex, 1 - first.getDay(), 12);
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(
      gridStart.getFullYear(),
      gridStart.getMonth(),
      gridStart.getDate() + index,
      12
    );
    const iso = toIso(date);
    return {
      iso,
      day: date.getDate(),
      inMonth: date.getMonth() === monthIndex,
      isWeekend: date.getDay() === 0 || date.getDay() === 6,
      isToday: Boolean(todayIso) && iso === todayIso,
    };
  });
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function monthTitle(year, monthIndex) {
  return `${MONTH_NAMES[monthIndex]} ${year}`;
}

/** Shift a (year, monthIndex) pair by whole months, rolling the year. */
export function shiftMonth(year, monthIndex, offset) {
  const next = new Date(year, monthIndex + offset, 1, 12);
  return { year: next.getFullYear(), monthIndex: next.getMonth() };
}

/** Today's date as a plain local YYYY-MM-DD string. */
export function todayIso() {
  const now = new Date();
  return toIso(now);
}
