import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const component = readFileSync(new URL("../src/pages/admin/AdminRoutes.jsx", import.meta.url), "utf8");
const drawers = readFileSync(new URL("../src/pages/admin/TransportDrawers.jsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/pages/admin/AdminRoutes.module.css", import.meta.url), "utf8");
const transport = readFileSync(new URL("../src/api/transport.js", import.meta.url), "utf8");

test("Transport page is split into Routes and Vehicles management sections", () => {
  assert.match(component, /AdminRoutes\.module\.css/);
  assert.match(component, /className=\{styles\.page\}/);
  assert.match(component, /<PageHeader\b/);
  assert.match(component, />Routes<\/h2>/);
  assert.match(component, /Manage school transportation routes, assigned vehicles and drivers\./);
  assert.match(component, />Vehicles<\/h2>/);
  assert.match(component, /Manage school vehicles and their availability\./);
  assert.match(component, /\+ Add Route/);
  assert.match(component, /\+ Add Vehicle/);
  assert.match(component, /Route Name/);
  assert.match(component, /Assigned Vehicle/);
  assert.match(component, /Driver/);
  assert.match(component, /Vehicle Number/);
  assert.match(component, /Vehicle Type/);
  assert.match(component, /Registration Number/);
  assert.match(component, /Assigned Route/);
  assert.match(component, /View Details/);
  assert.match(component, /Edit/);
  assert.match(component, /Remove/);
  assert.match(component, /data-table/);
  assert.match(component, /table-scroll/);
  assert.match(component, /<Spinner\b/);
  assert.match(component, /<ErrorBanner\b/);
  assert.match(component, /<Empty>/);
  assert.match(component, /<Pagination\b/);
});

test("No inline add forms, mock data, or duplicated overlay implementation remain on the page", () => {
  assert.doesNotMatch(component, /routeCreateForm/);
  assert.doesNotMatch(component, /setFormOpen/);
  assert.doesNotMatch(component, /vehicleFormOpen/);
  assert.doesNotMatch(component, /window\.confirm/);
  assert.doesNotMatch(component, /style=\{\{/);
  assert.doesNotMatch(drawers, /style=\{\{/);
  assert.doesNotMatch(drawers, /SideDrawer/);
  assert.doesNotMatch(drawers, /<Modal\b/);
  assert.doesNotMatch(drawers, /window\.confirm/);
  assert.match(drawers, /import RightDrawer from "\.\.\/\.\.\/components\/ui\/RightDrawer"/);
  assert.match(drawers, /<RightDrawer/);
  assert.match(drawers, /apiErrorMessage/);
});

test("Route drawer covers Add, View Details, Edit and Remove in the shared drawer", () => {
  assert.match(drawers, /export function RouteDrawer/);
  assert.match(drawers, /"Add Route"/);
  assert.match(drawers, /"Route Details"/);
  assert.match(drawers, /"Edit Route"/);
  assert.match(drawers, /"Remove Route"/);
  assert.match(drawers, /Route Name/);
  assert.match(drawers, /Vehicle Registration Number/);
  assert.match(drawers, /Route Status/);
  assert.match(drawers, /setMode\("edit"\)/);
  assert.match(drawers, /transportApi\.createRoute/);
  assert.match(drawers, /transportApi\.updateRoute/);
  assert.match(drawers, /transportApi\.deleteRoute/);
  assert.match(drawers, /Create Route/);
  assert.match(drawers, /Save Changes/);
  assert.match(drawers, /Edit Route/);
  assert.match(drawers, /Remove Route/);
  // Route status is editable on the edit form and sent in the update payload.
  assert.match(drawers, /ROUTE_STATUS_OPTIONS/);
  assert.match(drawers, /status,/);
  // A driver already assigned to another active route cannot be chosen.
  assert.match(drawers, /isPilotBusy/);
  assert.match(drawers, /assigned to another route/);
  assert.match(drawers, /That driver is already assigned to another route\./);
});

test("Vehicle drawer covers Add, View Details, Edit and Remove with only supported fields", () => {
  assert.match(drawers, /export function VehicleDrawer/);
  assert.match(drawers, /"Add Vehicle"/);
  assert.match(drawers, /"Vehicle Details"/);
  assert.match(drawers, /"Edit Vehicle"/);
  assert.match(drawers, /"Remove Vehicle"/);
  assert.match(drawers, /transportApi\.createVehicle/);
  assert.match(drawers, /transportApi\.updateVehicle/);
  assert.match(drawers, /transportApi\.deactivateVehicle/);
  assert.match(drawers, /Create Vehicle/);
  assert.match(drawers, /Edit Vehicle/);
  assert.match(drawers, /Remove Vehicle/);
  assert.match(drawers, /vehicle_number/);
  assert.match(drawers, /vehicle_type/);
  assert.match(drawers, /registration_number/);
  // Capacity is not stored in the Vehicle model and must not be invented.
  assert.doesNotMatch(component, /capacity/i);
  assert.doesNotMatch(drawers, /capacity/i);
  assert.doesNotMatch(component, /Seating Capacity/);
});

test("View-to-Edit transitions stay in the same drawer and guard unsaved changes", () => {
  assert.match(drawers, /function GuardDrawer/);
  assert.match(drawers, /confirmingDiscard/);
  assert.match(drawers, /You have unsaved changes\./);
  assert.match(drawers, /Keep editing/);
  assert.match(drawers, /Discard changes/);
  assert.match(drawers, /if \(saving\) return;/);
  assert.match(drawers, /loading=\{saving\}/);
});

test("Route stops and students management lives in the drawer", () => {
  assert.match(drawers, /<RouteStopsPanel\b/);
  assert.match(drawers, /<RouteStudentsPanel\b/);
  assert.match(drawers, /Pickup &amp; drop points/);
  assert.match(drawers, /Students on this route/);
  assert.match(drawers, /initials/);
  assert.match(drawers, /resolveMediaUrl/);
  assert.match(drawers, /studentAvatar/);
  assert.match(drawers, /studentPhoto/);
  assert.match(drawers, /rs\.parent_name/);
  assert.match(drawers, /rs\.class_name/);
  assert.match(drawers, /rs\.pickup_stop_name/);
  assert.match(drawers, /rs\.drop_stop_name/);
  assert.match(drawers, /Parent: \$/);
  assert.match(drawers, /Stop: \$/);
  assert.match(drawers, /Not assigned/);
  assert.match(drawers, /removeRouteStudent\(studentId\)/);
  assert.match(drawers, /<label>Stop point<\/label>/);
  assert.match(drawers, /selectedStopId/);
  assert.match(drawers, /stopOptionLabel/);
  assert.match(drawers, /pickup_stop_id/);
  assert.match(drawers, /drop_stop_id/);
  assert.match(drawers, /Select a stop point for the student/);
  assert.match(drawers, /Add a stop point to this route first/);
  assert.match(drawers, /No stop points yet/);
  assert.match(drawers, /Pickup \$/);
  assert.match(drawers, /Drop \$/);
  assert.match(styles, /\.studentItem\s*\{[^}]*flex-wrap:\s*wrap/s);
  assert.match(styles, /\.studentPhoto\s*\{[^}]*object-fit:\s*cover/s);
});

test("Transport API client keeps the existing transport endpoints", () => {
  assert.match(transport, /deleteRoute = \(id\) => client\.delete\(`\/routes\/\$\{id\}`\)/);
  assert.match(transport, /deactivateVehicle = \(id\) => client\.patch\(`\/vehicles\/\$\{id\}`, \{ is_active: false \}\)/);
  assert.match(transport, /addStudentToRoute = \(routeId, studentId, data\)/);
});

test("Page styles use design tokens and responsive module rules", () => {
  assert.match(styles, /@media \(max-width:\s*48rem\)/);
  assert.match(styles, /\.tableActions\s*\{/);
  assert.match(styles, /\.detailGrid\s*\{/);
  assert.match(styles, /\.footerRow\s*\{/);
  assert.match(styles, /\.sectionTitle\s*\{/);
  assert.match(styles, /color:\s*var\(--color-text-muted\)/);
  assert.match(styles, /\.page\s*>\s*\*\s*\{[^}]*min-width:\s*0/s);
});
