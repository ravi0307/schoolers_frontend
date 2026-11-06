import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = (file) => fs.readFileSync(new URL(file, import.meta.url), "utf8");

test("Admin and Subadmin can access the feature-gated school monitoring page", () => {
  const app = read("../src/App.jsx");
  const shell = read("../src/components/layout/AdminShell.jsx");
  const registry = read("../src/features/registry.js");
  const page = read("../src/pages/admin/AdminVehicleMonitoring.jsx");

  assert.match(app, /<ProtectedRoute roles=\{\["admin", "subadmin"\]\}>/);
  assert.match(app, /path="vehicle-monitoring"[\s\S]*?feature="route_enabled"[\s\S]*?<AdminVehicleMonitoring \/>/);
  assert.match(shell, /to: "\/admin\/vehicle-monitoring", icon: Activity, label: "Vehicle Monitoring"/);
  assert.match(registry, /"\/admin\/vehicle-monitoring": "route_enabled"/);
  assert.match(page, /tripsApi\.getVehicleMonitoring\(tripDate\)/);
  assert.match(page, /transportApi\.listVehicles\(\)/);
});

test("Monitoring provides school vehicle summaries, filtering, and responsive journey details", () => {
  const page = read("../src/pages/admin/AdminVehicleMonitoring.jsx");
  const styles = read("../src/pages/admin/AdminVehicleMonitoring.module.css");

  for (const label of ["Total Vehicles", "Running", "Scheduled", "Delayed", "Completed", "Cancelled"]) {
    assert.ok(page.includes(`label="${label}"`), `missing summary ${label}`);
  }
  assert.match(page, /Filter by journey status/);
  assert.match(page, /Filter by route/);
  assert.match(page, /Filter by vehicle/);
  assert.match(page, /Filter by Pilot/);
  assert.match(page, /Search vehicle, route or pilot/);
  assert.match(page, /Scheduled date/);
  assert.match(page, /Current Stop/);
  assert.match(page, /Stop-wise Student Activity/);
  assert.match(page, /No journey updates in over five minutes/);
  assert.match(styles, /\.timelineScroller\s*\{[^}]*overflow-x:\s*auto/s);
  assert.match(styles, /\.tableScroller,\s*\.activityTableScroller\s*\{[^}]*overflow-x:\s*auto/s);
  assert.match(styles, /@media \(max-width:\s*48rem\)/);
});

test("Admin journey lifecycle requires confirmation and leaves student activity read-only", () => {
  const page = read("../src/pages/admin/AdminVehicleMonitoring.jsx");
  const api = read("../src/api/trips.js");

  assert.match(page, /Confirm Start/);
  assert.match(page, /Confirm End/);
  assert.match(page, /Confirm Cancel/);
  assert.match(page, /Cancellation reason/);
  assert.match(page, /row\.cancellation_reason/);
  assert.match(page, /pendingActivities\(row\)\.length/);
  assert.match(page, /Read-only student activity/);
  assert.match(page, /tripsApi\.startTrip\(tripId\)/);
  assert.match(page, /tripsApi\.completeTrip\(row\.trip_id\)/);
  assert.match(page, /tripsApi\.cancelTrip\(tripId, cancelReason\.trim\(\)\)/);
  assert.doesNotMatch(page, /tripsApi\.updateTripStudent/);
  assert.match(api, /getVehicleMonitoring/);
  assert.match(api, /startTrip/);
  assert.match(api, /completeTrip/);
  assert.match(api, /cancelTrip/);
});
