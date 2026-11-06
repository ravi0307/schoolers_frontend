import { groupHolidayRows } from "./holidayRange.js";

const RUNNING_ROUTE_STATUSES = new Set(["running", "at stop"]);
const SCHEDULED_ROUTE_STATUSES = new Set(["scheduled", "starting soon"]);

function normalizedStatus(status) {
  return String(status || "").trim().replace(/_/g, " ").toLowerCase();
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
