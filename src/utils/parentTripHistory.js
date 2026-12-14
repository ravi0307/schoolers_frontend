/**
 * Parent Trip History view model.
 *
 * Everything here is derived from the parent-scoped trip history response. The
 * parent screen never fetches a route roster, a vehicle list or another
 * student's records: a missing child outcome stays missing instead of being
 * inferred from a completed vehicle journey.
 */

export const DATE_RANGES = [
  { key: "7", label: "Last 7 Days", days: 7 },
  { key: "30", label: "Last 30 Days", days: 30 },
  { key: "90", label: "Last 90 Days", days: 90 },
  { key: "custom", label: "Custom Range" },
];

export const DEFAULT_FILTERS = {
  rangeKey: "90",
  from: "",
  to: "",
  direction: "all",
  status: "all",
  boarding: "all",
  drop: "all",
  search: "",
};

export const TRIP_STATUS_FILTERS = [
  { value: "all", label: "All Status" },
  { value: "completed", label: "Completed" },
  { value: "in_progress", label: "In Progress" },
  { value: "incomplete", label: "Incomplete" },
  { value: "ongoing", label: "Ongoing" },
  { value: "scheduled", label: "Scheduled" },
  { value: "cancelled", label: "Cancelled" },
];

export const TRIP_TYPE_FILTERS = [
  { value: "all", label: "All Trips" },
  { value: "pickup", label: "Pickup" },
  { value: "drop", label: "Drop" },
];

export const PICKUP_FILTERS = [
  { value: "all", label: "All" },
  { value: "picked", label: "Boarded" },
  { value: "did_not_board", label: "Did Not Board" },
  { value: "not_recorded", label: "Not Recorded" },
];

export const DROP_FILTERS = [
  { value: "all", label: "All" },
  { value: "dropped", label: "Dropped" },
  { value: "drop_not_recorded", label: "Not Dropped" },
  { value: "not_recorded", label: "Not Recorded" },
];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function pad(value) {
  return String(value).padStart(2, "0");
}

export function isoDay(value) {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function daysAgoIso(days, now = new Date()) {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  date.setDate(date.getDate() - days);
  return isoDay(date);
}

export function tripDateIso(trip) {
  const raw = trip?.trip_date || trip?.journey_date || trip?.date;
  const match = String(raw || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : "";
}

export function rangeBounds(filters, now = new Date()) {
  if (filters.rangeKey === "custom") {
    const from = filters.from || "";
    const to = filters.to || "";
    if (from && to && from > to) return { from: to, to: from };
    return { from, to };
  }
  const preset = DATE_RANGES.find((item) => item.key === String(filters.rangeKey));
  if (!preset?.days) return { from: "", to: "" };
  // Presets are inclusive at both ends, so seven days means today plus the
  // previous six calendar dates, not eight dates.
  return { from: daysAgoIso(preset.days - 1, now), to: isoDay(now) };
}

export function rangeLabel(filters, now = new Date()) {
  if (filters.rangeKey === "custom") {
    const { from, to } = rangeBounds(filters, now);
    if (!from && !to) return "Custom range";
    return `${from || "Any date"} – ${to || "Any date"}`;
  }
  return DATE_RANGES.find((item) => item.key === String(filters.rangeKey))?.label || "All dates";
}

export function tripInRange(trip, bounds) {
  const date = tripDateIso(trip);
  if (!date) return !bounds.from && !bounds.to;
  if (bounds.from && date < bounds.from) return false;
  if (bounds.to && date > bounds.to) return false;
  return true;
}

/** April–March academic years: Jan–Mar belongs to the previous calendar year. */
export function academicStartYear(date) {
  return date.getMonth() < 3 ? date.getFullYear() - 1 : date.getFullYear();
}

export function yearOptionsFromApi(source, trips = []) {
  const options = new Map();
  for (const year of Array.isArray(source) ? source : []) {
    if (!year?.year_id || !year?.start_date || !year?.end_date) continue;
    options.set(String(year.year_id), {
      id: String(year.year_id),
      label: year.name || `${year.start_date.slice(0, 4)} – ${year.end_date.slice(0, 4)}`,
      start_date: year.start_date,
      end_date: year.end_date,
    });
  }
  for (const trip of trips) {
    const date = parseCalendarDate(tripDateIso(trip));
    if (!date) continue;
    const startYear = academicStartYear(date);
    const id = String(startYear);
    if (options.has(id)) continue;
    options.set(id, {
      id,
      label: `${startYear} – ${startYear + 1}`,
      start_date: `${startYear}-04-01`,
      end_date: `${startYear + 1}-03-31`,
    });
  }
  return [...options.values()].sort((a, b) => b.start_date.localeCompare(a.start_date));
}

export function defaultYearId(years, now = new Date()) {
  const iso = isoDay(now);
  const active = years.find((year) => iso >= year.start_date && iso <= year.end_date);
  if (active) return active.id;
  const currentYear = String(academicStartYear(now));
  if (years.some((year) => year.id === currentYear)) return currentYear;
  return years[0]?.id || "";
}

export function tripInYear(trip, year) {
  if (!year) return true;
  const date = tripDateIso(trip);
  return Boolean(date && date >= year.start_date && date <= year.end_date);
}

export function academicFetchBounds(year, now = new Date()) {
  if (!year?.start_date || !year?.end_date) return {};
  const today = isoDay(now);
  const from = year.start_date > today ? today : year.start_date;
  const to = year.end_date > today ? today : year.end_date;
  return from > to ? {} : { from_date: from, to_date: to };
}

function parseCalendarDate(value) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatTripDateValue(value) {
  const date = parseCalendarDate(value);
  if (!date) return "—";
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatClock(value) {
  if (value === null || value === undefined || value === "") return "Not recorded";
  const text = String(value);
  const timeOnly = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (timeOnly) {
    const hours = Number(timeOnly[1]);
    const minutes = Number(timeOnly[2]);
    if (hours < 0 || hours > 23 || minutes > 59) return "Not recorded";
    const suffix = hours >= 12 ? "PM" : "AM";
    const displayHour = hours % 12 || 12;
    return `${pad(displayHour)}:${pad(minutes)} ${suffix}`;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true });
}

export function tripStatusMeta(status) {
  const value = status || "unknown";
  const labels = {
    completed: "Completed",
    cancelled: "Cancelled",
    in_progress: "In Progress",
    incomplete: "Incomplete",
    ongoing: "Ongoing",
    scheduled: "Scheduled",
  };
  const tones = {
    completed: "success",
    in_progress: "warning",
    ongoing: "warning",
    incomplete: "warning",
    cancelled: "danger",
    scheduled: "muted",
  };
  return {
    label: labels[value] || value.replace(/_/g, " "),
    tone: tones[value] || "muted",
  };
}

export function boardingOutcome(trip) {
  const value = trip?.boarding_status ?? trip?.pickup_status ?? trip?.student_boarding_status;
  return value === "" ? null : value ?? null;
}

export function dropOutcome(trip) {
  const value = trip?.drop_status ?? trip?.student_drop_status;
  return value === "" ? null : value ?? null;
}

export function outcomeMeta(kind, status) {
  if (kind === "pickup") {
    if (status === "picked") return { label: "Boarded", tone: "success", filterKey: "picked" };
    if (status === "did_not_board") return { label: "Did Not Board", tone: "danger", filterKey: "did_not_board" };
    if (status === "pending") return { label: "Pending", tone: "warning", filterKey: "not_recorded" };
    return { label: "Not Recorded", tone: "muted", filterKey: "not_recorded" };
  }
  if (status === "dropped") return { label: "Dropped", tone: "success", filterKey: "dropped" };
  if (status === "drop_not_recorded") return { label: "Not Dropped", tone: "danger", filterKey: "drop_not_recorded" };
  if (status === "pending") return { label: "Pending", tone: "warning", filterKey: "not_recorded" };
  return { label: "Not Recorded", tone: "muted", filterKey: "not_recorded" };
}

export function matchesTripFilters(trip, filters, bounds = rangeBounds(filters)) {
  if (!tripInRange(trip, bounds)) return false;
  if (filters.direction && filters.direction !== "all") {
    if ((trip.direction || "pickup") !== filters.direction) return false;
  }
  if (filters.status && filters.status !== "all" && trip.status !== filters.status) return false;

  const boarding = outcomeMeta("pickup", boardingOutcome(trip));
  if (filters.boarding && filters.boarding !== "all" && boarding.filterKey !== filters.boarding) return false;
  const drop = outcomeMeta("drop", dropOutcome(trip));
  if (filters.drop && filters.drop !== "all" && drop.filterKey !== filters.drop) return false;

  const query = String(filters.search || "").trim().toLowerCase();
  if (!query) return true;
  const haystack = [
    trip.trip_id,
    trip.route_name,
    trip.vehicle,
    trip.driver_name,
    trip.boarding_stop_name,
    trip.drop_stop_name,
  ].filter(Boolean).join(" ").toLowerCase();
  return haystack.includes(query);
}

export function buildTripSummary(trips) {
  const total = trips.length;
  const completed = trips.filter((trip) => trip.status === "completed").length;
  const boarded = trips.filter((trip) => boardingOutcome(trip) === "picked").length;
  const missed = trips.filter((trip) => boardingOutcome(trip) === "did_not_board").length;
  const percent = (count) => (total ? Math.round((count / total) * 100) : 0);
  return {
    total,
    completed,
    boarded,
    missed,
    completedPercent: percent(completed),
    boardedPercent: percent(boarded),
    missedPercent: percent(missed),
  };
}

function firstValue(...values) {
  return values.find((value) => value !== null && value !== undefined && value !== "");
}

/**
 * A comparable timestamp for API values that may be a full ISO timestamp or a
 * clock-only schedule. Clock-only values are anchored to the trip date so
 * same-day trips sort by their recorded time instead of collapsing to epoch.
 */
function parseTemporalValue(value, baseDate = null) {
  if (value === null || value === undefined || value === "") return null;
  const text = String(value);
  const timeOnly = text.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (timeOnly) {
    const hours = Number(timeOnly[1]);
    const minutes = Number(timeOnly[2]);
    const seconds = Number(timeOnly[3] || 0);
    if (hours > 23 || minutes > 59 || seconds > 59) return null;
    const date = baseDate || new Date();
    return new Date(date.getFullYear(), date.getMonth(), date.getDate(), hours, minutes, seconds).getTime();
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return parseCalendarDate(text)?.getTime() ?? null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.getTime();
}

export function scheduledStartValue(trip) {
  return firstValue(
    trip?.scheduled_start_at,
    trip?.scheduled_start_time,
    trip?.scheduled_pickup_at,
    trip?.scheduled_pickup_time,
    trip?.pickup_time,
    trip?.start_time,
    trip?.scheduled_time,
    trip?.scheduled_start,
  );
}

export function scheduledEndValue(trip) {
  return firstValue(
    trip?.scheduled_end_at,
    trip?.scheduled_end_time,
    trip?.scheduled_drop_at,
    trip?.scheduled_drop_time,
    trip?.drop_time,
    trip?.end_time,
    trip?.scheduled_time,
    trip?.scheduled_end,
  );
}

function sortTimeValue(trip) {
  const baseDate = parseCalendarDate(tripDateIso(trip));
  const actual = trip?.direction === "drop"
    ? firstValue(trip?.drop_at, trip?.boarding_at, trip?.started_at)
    : firstValue(trip?.boarding_at, trip?.drop_at, trip?.started_at);
  const schedule = trip?.direction === "drop"
    ? firstValue(scheduledEndValue(trip), scheduledStartValue(trip))
    : firstValue(scheduledStartValue(trip), scheduledEndValue(trip));
  return parseTemporalValue(firstValue(actual, schedule, tripDateIso(trip)), baseDate) ?? 0;
}

export function sortTrips(trips, order = "desc") {
  const direction = order === "asc" ? 1 : -1;
  return [...(trips || [])].sort((left, right) => {
    const dateCompare = String(tripDateIso(left)).localeCompare(String(tripDateIso(right)));
    if (dateCompare) return dateCompare * direction;
    return (sortTimeValue(left) - sortTimeValue(right)) * direction;
  });
}

export function groupTripsByDate(trips, order = "desc") {
  const groups = new Map();
  for (const trip of sortTrips(trips, order)) {
    const date = tripDateIso(trip) || "unknown";
    if (!groups.has(date)) groups.set(date, []);
    groups.get(date).push(trip);
  }
  const direction = order === "asc" ? 1 : -1;
  return [...groups.entries()]
    .sort(([left], [right]) => left.localeCompare(right) * direction)
    .map(([date, records]) => ({ date, trips: records }));
}

function recordedStops(trip) {
  const candidates = firstValue(
    trip?.stop_progress,
    trip?.intermediate_stops,
    trip?.recorded_stops,
    trip?.stops,
  );
  if (!Array.isArray(candidates)) return [];
  return candidates.filter((stop) => {
    if (!stop || typeof stop !== "object") return false;
    return Boolean(
      stop.arrived_at ||
      stop.pickup_completed_at ||
      stop.drop_completed_at ||
      stop.completed_at ||
      stop.is_completed,
    );
  });
}

function isRecordedOutcome(status) {
  return status !== null && status !== undefined && status !== "" && status !== "pending";
}

/** Keep outcome-only entries in a defined slot while timestamped events move by time. */
function orderJourneyEvents(events, baseDate) {
  const entries = events.map((event, index) => ({
    event,
    index,
    anchor: event.actual
      ? parseTemporalValue(event.actual, baseDate)
      : event.key === "scheduled" || event.key.startsWith("stop-")
        ? parseTemporalValue(event.scheduled, baseDate)
        : null,
  }));
  const anchors = entries.map((entry) => entry.anchor);
  entries.forEach((entry, index) => {
    if (entry.anchor !== null) return;
    let previous = null;
    for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
      if (anchors[cursor] !== null) {
        previous = anchors[cursor];
        break;
      }
    }
    let next = null;
    for (let cursor = index + 1; cursor < entries.length; cursor += 1) {
      if (anchors[cursor] !== null) {
        next = anchors[cursor];
        break;
      }
    }
    if (previous !== null && next !== null) entry.anchor = (previous + next) / 2;
    else if (previous !== null) entry.anchor = previous + 1;
    else if (next !== null) entry.anchor = next - 1;
    else entry.anchor = entry.index;
  });
  return entries
    .sort((left, right) => left.anchor - right.anchor || left.index - right.index)
    .map(({ event }) => event);
}

export function buildJourneyTimeline(trip) {
  const recorded = (...values) => firstValue(...values) ?? null;
  const scheduledStart = recorded(scheduledStartValue(trip));
  const scheduledEnd = recorded(scheduledEndValue(trip));
  const boardingStatus = boardingOutcome(trip);
  const dropStatus = dropOutcome(trip);
  const boarding = outcomeMeta("pickup", boardingStatus);
  const drop = outcomeMeta("drop", dropStatus);
  const startedAt = recorded(trip?.started_at);
  const boardingAt = recorded(trip?.boarding_at);
  const dropAt = recorded(trip?.drop_at);
  const endedAt = recorded(trip?.ended_at, trip?.cancelled_at);
  const events = [];

  // The timeline is an audit of what was persisted, not a projection of the
  // planned route. Absent timestamps never become invented events.
  if (scheduledStart) {
    events.push({
      key: "scheduled",
      title: "Scheduled Journey",
      scheduled: scheduledStart,
      actual: null,
      location: null,
      label: "Scheduled",
      tone: "muted",
    });
  }
  if (startedAt) {
    events.push({
      key: "started",
      title: "Journey Started",
      scheduled: scheduledStart,
      actual: startedAt,
      location: null,
      label: "Recorded",
      tone: "success",
    });
  }
  if (isRecordedOutcome(boardingStatus) || boardingAt) {
    events.push({
      key: "pickup",
      title: "Child Pickup",
      scheduled: scheduledStart,
      actual: boardingAt,
      location: recorded(trip?.boarding_stop_name),
      label: boarding.label,
      tone: boarding.tone,
    });
  }

  recordedStops(trip).forEach((stop, index) => {
    events.push({
      key: `stop-${stop.stop_id ?? index}`,
      title: `Intermediate Stop · ${stop.stop_name || `Stop ${index + 1}`}`,
      scheduled: recorded(stop.scheduled_time, stop.pickup_time, stop.drop_time),
      actual: recorded(stop.arrived_at, stop.pickup_completed_at, stop.drop_completed_at, stop.completed_at),
      location: recorded(stop.stop_name),
      label: "Recorded",
      tone: "success",
    });
  });

  if (isRecordedOutcome(dropStatus) || dropAt) {
    events.push({
      key: "drop",
      title: "Child Drop",
      scheduled: scheduledEnd,
      actual: dropAt,
      location: recorded(trip?.drop_stop_name),
      label: drop.label,
      tone: drop.tone,
    });
  }
  if (endedAt) {
    events.push({
      key: "completed",
      title: trip?.cancelled_at && !trip?.ended_at ? "Journey Cancelled" : "Journey Completed",
      scheduled: scheduledEnd,
      actual: endedAt,
      location: null,
      label: trip?.cancelled_at && !trip?.ended_at ? "Cancelled" : "Recorded",
      tone: trip?.cancelled_at && !trip?.ended_at ? "danger" : "success",
    });
  }
  return orderJourneyEvents(events, parseCalendarDate(tripDateIso(trip)));
}

function textValue(...values) {
  const value = firstValue(...values);
  return value ? String(value).trim() : "";
}

export function tripRemarks(trip) {
  return {
    pilot: textValue(
      trip?.pilot_remarks,
      trip?.driver_remarks,
      trip?.remarks?.pilot,
      trip?.remarks?.pilot_remarks,
    ),
    admin: textValue(
      trip?.admin_remarks,
      trip?.school_admin_remarks,
      trip?.remarks?.admin,
      trip?.remarks?.admin_remarks,
    ),
    incident: textValue(
      trip?.incident_remarks,
      trip?.transport_incident,
      trip?.incident_notes,
      trip?.remarks?.incident,
      trip?.cancellation_reason,
    ),
  };
}

export function outcomeLocation(trip, kind) {
  return textValue(
    kind === "pickup" ? trip?.boarding_stop_name : trip?.drop_stop_name,
    kind === "pickup" ? trip?.pickup_location : trip?.drop_location,
  );
}

export function csvRowsForTrips(trips) {
  const rows = [[
    "Date", "Trip ID", "Type", "Route", "Vehicle", "Driver",
    "Scheduled Start", "Scheduled End", "Trip Status",
    "Pickup Location", "Pickup Outcome", "Pickup Time",
    "Drop Location", "Drop Outcome", "Drop Time",
    "Journey Started", "Journey Completed",
  ]];
  for (const trip of trips || []) {
    const boarding = outcomeMeta("pickup", boardingOutcome(trip));
    const drop = outcomeMeta("drop", dropOutcome(trip));
    rows.push([
      tripDateIso(trip),
      trip.trip_id ?? "",
      trip.direction === "drop" ? "Drop" : "Pickup",
      trip.route_name || "",
      trip.vehicle || "",
      trip.driver_name || "",
      formatClock(scheduledStartValue(trip)),
      formatClock(scheduledEndValue(trip)),
      tripStatusMeta(trip.status).label,
      outcomeLocation(trip, "pickup"),
      boarding.label,
      firstValue(trip.boarding_at) || "Not recorded",
      outcomeLocation(trip, "drop"),
      drop.label,
      firstValue(trip.drop_at) || "Not recorded",
      firstValue(trip.started_at) || "Not recorded",
      firstValue(trip.ended_at) || "Not recorded",
    ]);
  }
  return rows;
}

export function tripExportName(child, filters, now = new Date()) {
  const name = String(child?.name || "child").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
  return `transport-history-${name || "child"}-${isoDay(now)}`;
}
