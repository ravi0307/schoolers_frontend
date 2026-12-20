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
