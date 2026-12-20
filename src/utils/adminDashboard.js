import { groupHolidayRows } from "./holidayRange.js";

const RUNNING_ROUTE_STATUSES = new Set(["running", "at stop"]);
const SCHEDULED_ROUTE_STATUSES = new Set(["scheduled", "starting soon"]);

// Today's trip runs live on /trips/monitoring, while Route.status is the
// persisted journey state. The two lifecycles are separate, so a route can
// still say "Scheduled" while one of its legs is already in progress. The
// dashboard reports live activity, so an active trip run wins over the stale
// route row. Completed/cancelled runs are deliberately not overlaid: a route
// with a finished morning leg and a planned evening leg is still scheduled.
const LIVE_ROUTE_STATUS_LABEL = {
  at_stop: "At Stop",
  in_progress: "Running",
  delayed: "Delayed",
  starting_soon: "Starting Soon",
};
const LIVE_ROUTE_STATUS_ORDER = ["at_stop", "in_progress", "delayed", "starting_soon"];

function normalizedStatus(status) {
  return String(status || "").trim().replace(/_/g, " ").toLowerCase();
}

function liveStatusForRows(rows) {
  const statuses = new Set(
    rows.map((row) => String(row.status || "").trim().toLowerCase().replace(/\s+/g, "_"))
  );
  for (const status of LIVE_ROUTE_STATUS_ORDER) {
    if (statuses.has(status)) return LIVE_ROUTE_STATUS_LABEL[status];
  }
  return null;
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
    const live = liveStatusForRows(rowsByRoute.get(route.route_id) || []);
    return live ? { ...route, status: live } : route;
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
