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

test("Vehicle journey details open in the shared RightDrawer and cover every section", () => {
  const page = read("../src/pages/admin/AdminVehicleMonitoring.jsx");
  const drawer = read("../src/components/ui/RightDrawer.jsx");
  const drawerStyles = read("../src/components/ui/RightDrawer.module.css");

  assert.match(page, /import RightDrawer from "\.\.\/\.\.\/components\/ui\/RightDrawer"/);
  assert.match(page, /import Button from "\.\.\/\.\.\/components\/ui\/Button"/);
  assert.match(page, /import Card from "\.\.\/\.\.\/components\/ui\/Card"/);
  assert.match(page, /import DescriptionList from "\.\.\/\.\.\/components\/ui\/DescriptionList"/);
  assert.doesNotMatch(page, /SideDrawer/);
  assert.doesNotMatch(page, /function JourneyDetails\b/);
  assert.doesNotMatch(page, /<section className=\{styles\.detail\}/);

  // Shared drawer shell is reused as-is for journey details and confirmations.
  assert.match(page, /<RightDrawer[\s\S]*?title="Vehicle Journey Details"[\s\S]*?icon=\{<Bus size=\{20\} \/>\}[\s\S]*?footer=\{/);
  assert.match(page, /onBeforeClose=\{\(\) => !busy\}/);
  assert.match(page, /description=\{`\$\{row\.route_name\}/);
  assert.match(drawer, /data-right-drawer/);
  assert.match(drawer, /createPortal/);
  assert.match(drawerStyles, /width:\s*min\(100%,\s*42rem\)/);
  assert.match(drawerStyles, /background:\s*rgba\(8,\s*25,\s*45,\s*\.48\)/);

  // Journey Summary fields.
  for (const label of [
    "Journey Summary",
    "Route Name",
    "Vehicle Number",
    "Vehicle Type",
    "Pilot / Driver",
    "Journey Type",
    "Journey Date",
    "Journey Status",
    "Scheduled Departure",
    "Expected Arrival",
    "Actual Departure",
    "Actual Arrival",
  ]) {
    assert.ok(page.includes(label), `missing summary field ${label}`);
  }
  assert.match(page, /function vehicleTypeFor\(vehicle, vehicles = \[\]\)/);
  assert.match(page, /\[item\.vehicle_number, item\.registration_number\]/);
  assert.match(page, /record\?\.vehicle_type/);
  assert.match(page, /row\.started_at/);
  assert.match(page, /row\.ended_at/);

  // Journey Progress fields.
  for (const label of [
    "Journey Progress",
    "Completed Stops",
    "Total Stops",
    "Current Stop",
    "Pending Stops",
    "Last Updated",
  ]) {
    assert.ok(page.includes(label), `missing progress field ${label}`);
  }
  assert.match(page, /row\.progress_percent/);
  assert.match(page, /Math\.max\(0, Number\(row\.total_stops \|\| 0\) - Number\(row\.completed_stops \|\| 0\)\)/);
  assert.match(page, /styles\.progressTrack/);

  // Route Progress timeline + Stop-wise Student Activity + Student Activity roster.
  assert.match(page, /Route Origin/);
  assert.match(page, /row\.destination_name \|\| "School"/);
  assert.doesNotMatch(page, /stop\.address/, "monitoring stop addresses are not provided by the API");
  assert.match(page, /stop\.actual_at && <small>Actual \{timeLabel\(stop\.actual_at\)\}<\/small>/);
  assert.match(page, /Stop-wise Student Activity/);
  assert.match(page, /<th>Stop<\/th><th>Schedule<\/th><th>Actual<\/th><th>Students<\/th>/);
  assert.match(page, /Picked Up/);
  assert.match(page, /Dropped/);
  assert.match(page, /<h4>Student Activity<\/h4>/);
  assert.match(page, /No students are scheduled for this journey\./);
  assert.match(page, /No journey updates in over five minutes/);
});

test("Drawer content reuses shared primitives and token-based styles without inline detail CSS", () => {
  const styles = read("../src/pages/admin/AdminVehicleMonitoring.module.css");
  const page = read("../src/pages/admin/AdminVehicleMonitoring.jsx");

  assert.equal([...page.matchAll(/<Card as="section" aria-labelledby=/g)].length, 4, "each labelled drawer section must expose a named region");
  assert.match(page, /<DescriptionList items=\{summaryItems\} emptyLabel="—" \/>/);
  assert.match(page, /<DescriptionList items=\{timingItems\} emptyLabel="—" \/>/);
  assert.match(page, /<Button variant="outline" onClick=\{onClose\} disabled=\{busy\}>Close<\/Button>/);
  assert.match(page, /<Button variant="danger" onClick=\{\(\) => onAction\("cancel", row\)\} disabled=\{busy\}>/);

  for (const obsolete of [
    "detailHeading",
    "backButton",
    "detailSummary",
    "detailProgress",
    "detailTimes",
    "detailActions",
    "vehicleGlyph",
    "detailRoute",
    "routeCard",
    "activityCard",
    "dialogPanel",
    "dialogIcon",
    "dialogActions",
  ]) {
    assert.doesNotMatch(styles, new RegExp(`\\.${obsolete}\\b`), `obsolete style .${obsolete} remains`);
  }
  assert.match(styles, /\.drawerContent\s*\{[^}]*display:\s*grid;[^}]*gap:\s*var\(--space-4\)/s);
  assert.match(styles, /\.readOnly\s*\{[^}]*color:\s*var\(--color-text-muted\)/s);
  assert.doesNotMatch(styles, /\.overlay\b|@keyframes\s+slideIn/);
  assert.match(styles, /\.timelineScroller\s*\{[^}]*overflow-x:\s*auto/s);
  assert.match(styles, /\.activityTableScroller\s*\{[^}]*overflow-x:\s*auto/s);
  assert.match(styles, /\.rosterGrid\s*\{[^}]*grid-template-columns:\s*1fr/s);
});

test("RightDrawer owns the reference-counted body scroll lock", () => {
  const rightDrawer = read("../src/components/ui/RightDrawer.jsx");
  const lock = read("../src/components/ui/bodyScrollLock.js");

  assert.match(rightDrawer, /import \{ lockBodyScroll, releaseBodyScroll \} from "\.\/bodyScrollLock"/);
  assert.match(rightDrawer, /lockBodyScroll\(\)/);
  assert.match(rightDrawer, /releaseBodyScroll\(\)/);
  assert.match(lock, /if \(activeLocks === 0\)/);
  assert.match(lock, /activeLocks = Math\.max\(0, activeLocks - 1\)/);
  assert.match(lock, /document\.body\.style\.overflow = previousOverflow/);
});

test("RightDrawer hides on print, wraps with sentinels and preserves native controls", () => {
  const rightDrawer = read("../src/components/ui/RightDrawer.jsx");
  const drawerStyles = read("../src/components/ui/RightDrawer.module.css");
  const focusable = read("../src/components/ui/focusableElements.js");

  // The exam schedule prints from inside its drawer, so the portal must not
  // paint over the printed page.
  assert.match(drawerStyles, /@media print\s*\{\s*\.overlay,\s*\.panel\s*\{\s*display:\s*none !important;/);
  assert.match(drawerStyles, /\.sentinel\s*\{[^}]*position:\s*fixed/s);

  // Theme tokens from a page are unreachable through the portal, so callers
  // pass their token class onto the overlay root.
  assert.match(rightDrawer, /className=\{`\$\{styles\.overlay\} \$\{className\}`\.trim\(\)\}/);
  assert.match(rightDrawer, /data-right-drawer-overlay/);

  // Boundary sentinels keep native controls (video/audio/summary) traversable.
  assert.match(rightDrawer, /data-drawer-sentinel="start"[\s\S]*?onFocus=\{\(\) => focusEdge\("last"\)\}/);
  assert.match(rightDrawer, /data-drawer-sentinel="end"[\s\S]*?onFocus=\{\(\) => focusEdge\("first"\)\}/);
  assert.match(rightDrawer, /active\.matches\("video\[controls\], audio\[controls\]/);
  assert.match(focusable, /"video\[controls\]"/);
  assert.match(focusable, /"audio\[controls\]"/);
  assert.match(focusable, /"summary"/);
});
