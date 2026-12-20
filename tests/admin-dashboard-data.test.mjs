import assert from "node:assert/strict";
import test from "node:test";
import {
  mergeRouteStatuses,
  studentsByClass,
  summarizeTransport,
  upcomingSchoolEvents,
} from "../src/utils/adminDashboard.js";

test("transport summary counts persisted active routes and vehicles by journey status", () => {
  const summary = summarizeTransport(
    [
      { route_id: 1, status: "Running", last_status_update: "2026-11-06T08:00:00" },
      { route_id: 2, status: "At Stop" },
      { route_id: 3, status: "Scheduled" },
      { route_id: 4, status: "Delayed" },
      { route_id: 5, status: "Completed", is_active: false },
    ],
    [{ vehicle_id: 1 }, { vehicle_id: 2, is_active: false }]
  );

  assert.deepEqual(
    {
      vehicles: summary.vehicles,
      routes: summary.routes,
      running: summary.running,
      scheduled: summary.scheduled,
      delayed: summary.delayed,
    },
    { vehicles: 1, routes: 4, running: 2, scheduled: 1, delayed: 1 }
  );
  assert.equal(summary.recentRoutes[0].route_id, 1);
});

test("live trip monitoring overrides a stale persisted route status", () => {
  const routes = [
    { route_id: 1, status: "Scheduled" },
    { route_id: 2, status: "Scheduled" },
    { route_id: 3, status: "Scheduled" },
    { route_id: 4, status: "Scheduled" },
  ];
  const monitoring = [
    { route_id: 1, direction: "pickup", status: "scheduled" },
    { route_id: 1, direction: "drop", status: "in_progress" },
    { route_id: 2, direction: "pickup", status: "scheduled" },
    { route_id: 2, direction: "drop", status: "delayed" },
    { route_id: 3, direction: "pickup", status: "scheduled" },
    { route_id: 3, direction: "drop", status: "scheduled" },
    // route 4 has no monitoring row: its persisted status must survive.
  ];

  const merged = mergeRouteStatuses(routes, monitoring);
  assert.deepEqual(merged.map((route) => route.status), [
    "Running",
    "Delayed",
    "Scheduled",
    "Scheduled",
  ]);

  const summary = summarizeTransport(merged, []);
  assert.equal(summary.running, 1);
  assert.equal(summary.scheduled, 2);
  assert.equal(summary.delayed, 1);
});

test("mergeRouteStatuses leaves routes untouched when monitoring is empty or rows lack route ids", () => {
  const routes = [
    { route_id: 1, status: "Scheduled" },
    { route_id: 2, status: "Delayed" },
  ];
  const snapshot = structuredClone(routes);

  assert.equal(mergeRouteStatuses(routes, []), routes);
  assert.equal(mergeRouteStatuses(routes, undefined), routes);

  const merged = mergeRouteStatuses(routes, [
    { status: "in_progress" },
    { route_id: null, status: "at_stop" },
    { route_id: undefined, status: "delayed" },
    { route_id: 99, status: "at_stop" },
  ]);
  assert.deepEqual(merged, snapshot);
  assert.deepEqual(routes, snapshot);
});

test("mergeRouteStatuses applies live labels by priority and ignores terminal runs", () => {
  const routes = [
    { route_id: 1, status: "Scheduled" },
    { route_id: 2, status: "Scheduled" },
    { route_id: 3, status: "Scheduled" },
    { route_id: 4, status: "Scheduled" },
    { route_id: 5, status: "Scheduled" },
  ];
  const monitoring = [
    { route_id: 1, status: "starting_soon" },
    { route_id: 1, status: "delayed" },
    { route_id: 1, status: "in_progress" },
    { route_id: 1, status: "at_stop" },
    { route_id: 2, status: "starting soon" },
    { route_id: 2, status: "delayed" },
    { route_id: 2, status: "in_progress" },
    { route_id: 3, status: "starting soon" },
    { route_id: 3, status: "delayed" },
    { route_id: 4, status: "starting soon" },
    { route_id: 5, status: "completed" },
    { route_id: 5, status: "cancelled" },
  ];

  const merged = mergeRouteStatuses(routes, monitoring);
  assert.deepEqual(merged.map((route) => route.status), [
    "At Stop",
    "Running",
    "Delayed",
    "Starting Soon",
    "Scheduled",
  ]);

  // Priority is independent of row order.
  const reversed = mergeRouteStatuses(routes, [...monitoring].reverse());
  assert.deepEqual(reversed.map((route) => route.status), merged.map((route) => route.status));
});

test("mergeRouteStatuses normalizes live statuses without mutating inputs", () => {
  const routes = [
    { route_id: 1, status: "Scheduled", is_active: true },
    { route_id: 2, status: "Delayed" },
    { route_id: 3, status: "Scheduled" },
  ];
  const monitoring = [
    { route_id: 1, status: "  In   Progress  " },
    { route_id: 2, status: "AT_STOP" },
    { route_id: 3, status: "completed" },
    { status: "delayed" },
    { route_id: null, status: "at_stop" },
  ];
  const routesBefore = structuredClone(routes);
  const monitoringBefore = structuredClone(monitoring);

  const merged = mergeRouteStatuses(routes, monitoring);
  assert.deepEqual(merged.map((route) => route.status), [
    "Running",
    "At Stop",
    "Scheduled",
  ]);
  assert.notEqual(merged[0], routes[0]);
  assert.deepEqual(merged[0], { ...routes[0], status: "Running" });
  assert.equal(merged[2], routes[2]);
  assert.deepEqual(routes, routesBefore);
  assert.deepEqual(monitoring, monitoringBefore);
});

test("class enrollment breakdown is derived only from the provided student roster", () => {
  assert.deepEqual(
    studentsByClass(
      [{ class_id: 1 }, { class_id: 1 }, { class_id: 2 }, { class_id: null }],
      [
        { class_id: 1, name: "Grade 1" },
        { class_id: 2, name: "Grade 2" },
        { class_id: 3, name: "Grade 3", is_active: false },
      ]
    ),
    [
      { id: 1, name: "Grade 1", count: 2 },
      { id: 2, name: "Grade 2", count: 1 },
    ]
  );
});

test("upcoming events combine actual holidays and academic dates, excluding past dates", () => {
  const events = upcomingSchoolEvents(
    [
      { holiday_id: 1, occasion: "Past Break", holiday_date: "2026-11-04" },
      { holiday_id: 2, occasion: "Winter Break", holiday_date: "2026-11-10" },
      { holiday_id: 3, occasion: "Winter Break", holiday_date: "2026-11-11" },
    ],
    [
      { event_id: 1, title: "Mock Exams", event_type: "exam_period", start_date: "2026-11-08" },
    ],
    new Date(2026, 10, 6)
  );

  assert.deepEqual(events.map((event) => [event.title, event.date, event.endDate]), [
    ["Mock Exams", "2026-11-08", undefined],
    ["Winter Break", "2026-11-10", "2026-11-11"],
  ]);
});
