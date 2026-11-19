import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const source = (file) => fs.readFileSync(path.resolve(file), "utf8");

test("Pilot vehicle status uses assigned route and persisted journey progress", () => {
  const app = source("src/App.jsx");
  const page = source("src/pages/pilot/VehicleCurrentStatus.jsx");
  const api = source("src/api/transport.js");

  assert.match(app, /<Route path="current-status" element={<VehicleCurrentStatus \/>} \/>/);
  assert.match(page, /transportApi\.listRoutes\(\)/);
  assert.match(page, /transportApi\.getRouteJourney\(route\.route_id\)/);
  assert.match(page, /transportApi\.listStops\(route\.route_id\)/);
  assert.match(page, /transportApi\.listRouteStudents\(route\.route_id\)/);
  assert.match(page, /transportApi\.getRouteJourney\(route\.route_id\)/);
  assert.match(page, /actual_started_at/);
  assert.match(page, /actual_completed_at/);
  assert.match(page, /Journey history/);
  assert.match(api, /getRouteJourney/);
  assert.match(api, /startRoute/);
  assert.match(api, /markArrivedAtStop/);
  assert.match(api, /markPickupCompleted/);
  assert.match(api, /markDropCompleted/);
  assert.match(api, /moveToNextStop/);
  assert.match(api, /markRouteDelayed/);
  assert.match(api, /completeRoute/);
  assert.match(page, /tripsApi\.listMyTrips/);
  assert.match(page, /tripsApi\.createTrip/);
  assert.match(page, /tripsApi\.startTrip/);
  assert.match(page, /tripsApi\.completeTrip/);
  assert.match(page, /tripsApi\.updateTripStudent/);
});

test("Pilot journey lifecycle confirms start/end and blocks incomplete activities", () => {
  const page = source("src/pages/pilot/VehicleCurrentStatus.jsx");

  assert.match(page, /Start Journey/);
  assert.match(page, /Confirm Start Journey/);
  assert.match(page, /Confirm End Journey/);
  assert.match(page, /pendingItems\.length > 0/);
  assert.match(page, /Mark Picked Up/);
  assert.match(page, /Mark Absent/);
  assert.match(page, /Mark Dropped/);
  assert.match(page, /Mark Delayed/);
  assert.match(page, /Resume Journey/);
  assert.match(page, /Journey Completed/);
  assert.doesNotMatch(page, /navigator\.geolocation|watchPosition|latitude|longitude/);
});

test("pickup and drop journeys are separate and end is gated by current-direction activities", () => {
  const page = source("src/pages/pilot/VehicleCurrentStatus.jsx");

  assert.match(page, /function stopActivityFor\(stop, students, mode\)/);
  assert.match(page, /pickupStudents\.every/);
  assert.match(page, /dropStudents\.every/);
  assert.match(page, /direction: activityMode/);
  assert.match(page, /const endJourneyAvailable = trip\?\.status === "in_progress" && pendingItems\.length === 0/);
  assert.match(page, /const state = progressFor\(stop, journey, students, activityMode\)/);
  assert.match(page, /tripsApi\.completeTrip\(trip\.trip_id\)/);
  assert.match(page, /boarding_status: status === "picked" \? "picked" : "did_not_board"/);
  assert.match(page, /student\.status === "did_not_board"[\s\S]*?"Absent"/);
  assert.match(page, /student\.tripStudent\?\.boarding_at/);
  assert.match(page, /drop_status: status === "dropped" \? "dropped" : "drop_not_recorded"/);
  assert.match(page, /Vehicle Journey/);
  assert.match(page, /Pickup Student Activity/);
  assert.match(page, /Drop Student Activity/);
  assert.match(page, /activityModeTabs/);
  assert.match(page, /Current Stop/);
  assert.match(page, /Pending \(\{students\.filter/);
  assert.doesNotMatch(page, /Move to Next Stop/);
});

test("Pilot can mark a drop student absent and the outcome completes their drop activity", () => {
  const page = source("src/pages/pilot/VehicleCurrentStatus.jsx");

  assert.match(page, /drop_status === "drop_not_recorded"[\s\S]*?"drop_not_recorded"/);
  assert.match(page, /updateStudent\(student, "absent"\)/);
  assert.match(page, /drop_status: status === "dropped" \? "dropped" : "drop_not_recorded"/);
  assert.match(page, /!?\["dropped", "drop_not_recorded"\]\.includes\(student\.status\)/);
  assert.match(page, /\["did_not_board", "drop_not_recorded"\]\.includes\(student\.status\)[\s\S]*?"Absent"/);
  assert.match(page, /Mark Absent/);
});

test("Pilot pickup and drop tabs show only their respective student actions", () => {
  const page = source("src/pages/pilot/VehicleCurrentStatus.jsx");
  assert.match(page, /setActivityMode\("pickup"\)/);
  assert.match(page, /setActivityMode\("drop"\)/);
  assert.match(page, /activityMode === "pickup" \? "Pickup" : "Drop"/);
  assert.match(page, /activityMode === "pickup" && canPickUp/);
  assert.match(page, /activityMode === "drop" && canDropOff/);
});

test("route timeline and student activity remain usable on mobile", () => {
  const styles = source("src/pages/pilot/VehicleCurrentStatus.module.css");

  assert.match(styles, /\.routeScroller\s*\{[^}]*overflow-x:\s*auto/s);
  assert.match(styles, /\.routeTrack\s*\{[^}]*width:\s*max-content/s);
  assert.match(styles, /\.studentTableScroller\s*\{[^}]*overflow-x:\s*auto/s);
  assert.match(styles, /@media \(max-width:\s*36rem\)[\s\S]*?\.studentFilters\s*\{/);
  assert.match(styles, /@media \(max-width:\s*36rem\)[\s\S]*?\.actionBar\s*\{[^}]*flex-direction:\s*column/s);
});

test("Pilot vehicle status renders the journey dashboard layout", () => {
  const page = source("src/pages/pilot/VehicleCurrentStatus.jsx");
  const styles = source("src/pages/pilot/VehicleCurrentStatus.module.css");

  // Hero: live badge, route identity, progress meter and journey actions.
  assert.match(page, /Live Journey/);
  assert.match(page, /Journey Progress: \{progress\}%/);
  assert.match(page, /Complete Journey/);
  assert.match(page, /Manual Pilot updates · no GPS tracking/);

  // Route progress: ETA to the next stop plus the map shortcut.
  assert.match(page, /ETA to next stop:/);
  assert.match(page, /View Map/);

  // Student activity: stop filter, summary tiles and per-student actions.
  assert.match(page, /All Stops<\/option>/);
  assert.match(page, /styles\.statGrid/);
  assert.match(page, /styles\.statExpected/);
  assert.match(page, /styles\.statBoarded/);
  assert.match(page, /styles\.statPending/);
  assert.match(page, /styles\.statAbsent/);

  // Side column: summary rows and the journey log timeline.
  assert.match(page, /Journey Summary/);
  assert.match(page, /Journey Log/);
  assert.match(page, /styles\.summaryList/);
  assert.match(page, /styles\.logList/);

  assert.match(styles, /\.livePill\s*\{/);
  assert.match(styles, /\.statusRunning\s*\{/);
  assert.match(styles, /\.statGrid\s*\{/);
  assert.match(styles, /\.summaryList\s*\{/);
  assert.match(styles, /\.logList\s*\{/);
});
