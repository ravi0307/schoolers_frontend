import { groupHolidayRows } from "./holidayRange.js";

const RUNNING_ROUTE_STATUSES = new Set(["running", "at stop"]);
const SCHEDULED_ROUTE_STATUSES = new Set(["scheduled", "starting soon"]);

// Today's trip runs live on /trips/monitoring, while Route.status is the
// persisted journey state. The two lifecycles are separate, so a route can
// still say "Scheduled" while one of its legs is already in progress. The
// dashboard reports live activity, so when a route has monitoring rows for
// today they drive the displayed status: active legs win, a scheduled leg
// keeps the route scheduled, and terminal legs clear a stale active status.
const LIVE_ROUTE_STATUS_LABEL = {
  at_stop: "At Stop",
  in_progress: "Running",
  delayed: "Delayed",
  starting_soon: "Starting Soon",
};
const LIVE_ROUTE_STATUS_ORDER = ["at_stop", "in_progress", "delayed", "starting_soon"];
const TERMINAL_ROUTE_STATUSES = ["completed", "cancelled"];

function normalizedStatus(status) {
  return String(status || "").trim().replace(/_/g, " ").toLowerCase();
}

function normalizedMonitoringStatus(status) {
  return String(status || "").trim().toLowerCase().replace(/\s+/g, "_");
}

function liveStatusForRows(rows) {
  const statuses = new Set(rows.map((row) => normalizedMonitoringStatus(row.status)));
  for (const status of LIVE_ROUTE_STATUS_ORDER) {
    if (statuses.has(status)) return LIVE_ROUTE_STATUS_LABEL[status];
  }
  // Today's monitoring rows are authoritative for this route: a scheduled leg
  // means the route is still scheduled, and a fully finished set of legs clears
  // a stale persisted Running/Delayed status.
  if (statuses.has("scheduled")) return "Scheduled";
  for (const status of TERMINAL_ROUTE_STATUSES) {
    if (statuses.has(status)) return status === "completed" ? "Completed" : "Cancelled";
  }
  return null;
}

function latestMonitoringActivity(rows) {
  let latest = null;
  let latestValue = null;
  for (const row of rows) {
    for (const field of ["last_updated", "ended_at", "started_at", "cancelled_at"]) {
      if (!row[field]) continue;
      const time = new Date(row[field]).getTime();
      if (Number.isFinite(time) && (latest === null || time > latest)) {
        latest = time;
        latestValue = row[field];
      }
    }
  }
  return latestValue;
}

export function mergeRouteStatuses(routes = [], monitoringRows = []) {
  if (!monitoringRows.length) return routes;
  const rowsByRoute = new Map();
  for (const row of monitoringRows) {
    if (row.route_id == null) continue;
    const bucket = rowsByRoute.get(row.route_id);
    if (bucket) bucket.push(row);
    else rowsByRoute.set(row.route_id, [row]);
  }
  return routes.map((route) => {
    const rows = rowsByRoute.get(route.route_id) || [];
    const live = liveStatusForRows(rows);
    if (!live) return route;
    const activityAt = latestMonitoringActivity(rows);
    const persistedAt = route.last_status_update ? new Date(route.last_status_update).getTime() : NaN;
    const activityTime = activityAt ? new Date(activityAt).getTime() : NaN;
    const timestampPatch = Number.isFinite(activityTime)
      && (!Number.isFinite(persistedAt) || activityTime > persistedAt)
      ? { last_status_update: activityAt }
      : {};
    return { ...route, status: live, ...timestampPatch };
  });
}

export function summarizeTransport(routes = [], vehicles = []) {
  const activeRoutes = routes.filter((route) => route.is_active !== false);
  return {
    vehicles: vehicles.filter((vehicle) => vehicle.is_active !== false).length,
    routes: activeRoutes.length,
    running: activeRoutes.filter((route) => RUNNING_ROUTE_STATUSES.has(normalizedStatus(route.status))).length,
    scheduled: activeRoutes.filter((route) => SCHEDULED_ROUTE_STATUSES.has(normalizedStatus(route.status))).length,
    delayed: activeRoutes.filter((route) => normalizedStatus(route.status) === "delayed").length,
    recentRoutes: [...activeRoutes]
      .sort((a, b) => new Date(b.last_status_update || 0) - new Date(a.last_status_update || 0))
      .slice(0, 4),
  };
}

export function studentsByClass(students = [], classes = []) {
  const counts = new Map();
  for (const student of students) {
    if (student.class_id != null) {
      counts.set(student.class_id, (counts.get(student.class_id) || 0) + 1);
    }
  }
  return classes
    .filter((schoolClass) => schoolClass.is_active !== false)
    .map((schoolClass) => ({
      id: schoolClass.class_id,
      name: schoolClass.name,
      count: counts.get(schoolClass.class_id) || 0,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

export function upcomingSchoolEvents(holidays = [], academicEvents = [], today = new Date()) {
  const todayKey = localDateKey(today);
  const holidayEvents = groupHolidayRows(holidays).map((holiday) => ({
    id: `holiday-${holiday.anchor_id}`,
    title: holiday.occasion,
    date: holiday.start,
    endDate: holiday.end,
    type: "Holiday",
  }));
  const datedAcademicEvents = academicEvents
    .filter((event) => event.start_date)
    .map((event) => ({
      id: `academic-${event.event_id}`,
      title: event.title,
      date: event.start_date,
      endDate: event.end_date,
      type: event.event_type || "Academic event",
    }));

  return [...holidayEvents, ...datedAcademicEvents]
    .filter((event) => event.date >= todayKey && event.title)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 4);
}

export function localDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
