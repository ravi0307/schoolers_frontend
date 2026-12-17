import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const component = readFileSync(new URL("../src/pages/admin/AdminRoutes.jsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/pages/admin/AdminRoutes.module.css", import.meta.url), "utf8");
const globalStyles = readFileSync(new URL("../src/styles/global.css", import.meta.url), "utf8");

test("Transport page uses responsive module styles and RightDrawer for all workflows", () => {
  assert.match(component, /AdminRoutes\.module\.css/);
  assert.match(component, /className=\{styles\.page\}/);
  assert.match(component, /<PageHeader\b/);
  assert.match(component, /<RightDrawer\b/);
  assert.match(component, /drawerMode/);
  assert.match(component, /<table[\s>]/);  // Route table still exists
  assert.match(component, /<thead[\s>]/);  // Route list has table header
  assert.match(component, /<tbody[\s>]/);  // Route list has table body
  assert.match(component, /className=\{styles\.dataTable\}/);  // Uses module table styles
  assert.match(component, /className=\{styles\.routeTableWrap\}/); // Scroll wrapper
  assert.match(component, /className=\{styles\.routeRow\}/); // Row style
  assert.match(styles, /@media \(max-width:\s*48rem\)/);
  assert.match(styles, /\.sectionHead\s*\{/);
  assert.match(styles, /\.sectionActions\s*\{/);
  assert.match(styles, /\.tableActions\s*\{[^}]*margin-inline-start:\s*auto/);
  assert.match(styles, /color:\s*var\(--color-text-muted\)/);
  assert.doesNotMatch(globalStyles, /\.route-assignment\b/);
});

test("Route driver select is fed by the pilot endpoint and keyed on pilot_id", () => {
  assert.match(component, /transportApi\.listPilots\(\)/);
  assert.match(component, /filter\(\(p\) => p\.is_active !== false\)/);
  assert.match(component, /p\.full_name \|\| p\.username/);
  assert.match(component, /<Select[\s\S]*?value=\{routeDriver\}[\s\S]*?<option key=\{p\.id\} value=\{p\.id\}/);
});

test("Admin route form assigns a driver via driver_pilot_id, not a free-text name", () => {
  assert.match(component, /transportApi\.createRoute\(\{[\s\S]*?driver_pilot_id: Number\(routeDriver\)[\s\S]*?\}\)/);
  assert.match(component, /transportApi\.updateRoute\([\s\S]*?driver_pilot_id: Number\(routeDriver\)/);
  // driver_name is derived server-side, so it must not appear in either route write payload
  const page = component;
  for (const call of ["updateRoute", "createRoute"]) {
    const start = page.indexOf(`transportApi.${call}(`);
    assert.notEqual(start, -1, `AdminRoutes.jsx must call transportApi.${call}`);
    const payload = page.slice(start, start + 300);
    assert.doesNotMatch(
      payload,
      /driver_name\s*:/,
      `${call} must send driver_pilot_id, not a derived driver_name`
    );
  }
});

test("Admin route display uses the server-derived driver_name", () => {
  assert.match(component, /\{r\.driver_name \|\| "Not assigned"\}/);
  // The edit form reverse-maps the derived name back to an id
  assert.match(component, /const findPilotId/);
  assert.match(component, /pilotRecords\.find\(\(p\) => p\.value === name\)/);
});

test("Route Management section has header with + Add Route button", () => {
  assert.match(component, /<h2 className=\{styles\.sectionTitle\}>\s*Routes\s*<\/h2>/);
  assert.match(component, /Manage school transportation routes, assigned vehicles and drivers/);
  assert.match(component, /<Button variant="outline" size="sm" type="button" onClick=\{\(\) => setDrawerMode\("add-route"\)\}>\s*\+\s*Add Route\s*<\/Button>/);
});

test("Vehicle Management section has header with + Add Vehicle button", () => {
  assert.match(component, /<h2 className=\{styles\.sectionTitle\}>\s*Vehicles\s*<\/h2>/);
  assert.match(component, /Manage school vehicles and their availability/);
  assert.match(component, /<Button variant="outline" size="sm" type="button" onClick=\{\(\) => setDrawerMode\("add-vehicle"\)\}>\s*\+\s*Add Vehicle\s*<\/Button>/);
});

test("Route table columns include Name, Vehicle, Driver, Status, Actions", () => {
  assert.match(component, /<th>Route Name<\/th>/);
  assert.match(component, /<th>Assigned Vehicle<\/th>/);
  assert.match(component, /<th>Driver<\/th>/);
  assert.match(component, /<th>Status<\/th>/);
  assert.match(component, /<th className=\{styles\.actionsHeader\}>\s*Actions\s*<\/th>/);
});

test("Vehicle table columns include Number, Type, Registration, Capacity, Assigned Route, Status, Actions", () => {
  assert.match(component, /<th>Vehicle Number<\/th>/);
  assert.match(component, /<th>Vehicle Type<\/th>/);
  assert.match(component, /<th>Registration Number<\/th>/);
  assert.match(component, /<th>Capacity<\/th>/);
  assert.match(component, /<th>Assigned Route<\/th>/);
  assert.match(component, /<th>Status<\/th>/);
  assert.match(component, /<th className=\{styles\.actionsHeader\}>\s*Actions\s*<\/th>/);
});

test("Route actions: View Details, Edit, Remove with confirmation", () => {
  assert.match(component, /View Details/);
  assert.match(component, /Edit/);
  assert.match(component, /Remove/);
  assert.match(component, /Remove route "\$\{route\.name\}"\? This will deactivate it\./);
  assert.match(component, /deletingRouteId === r\.route_id/);
});

test("Vehicle actions: View Details, Edit, Remove with confirmation", () => {
  assert.match(component, /View Details/);
  assert.match(component, /Edit/);
  assert.match(component, /Remove vehicle/);
  assert.match(component, /deletingVehicleId === v\.vehicle_id/);
});

test("RightDrawer opens for add-route, view-route, edit-route, add-vehicle, view-vehicle, edit-vehicle modes", () => {
  assert.match(component, /drawerMode === "add-route"/);
  assert.match(component, /drawerMode === "view-route"/);
  assert.match(component, /drawerMode === "edit-route"/);
  assert.match(component, /drawerMode === "add-vehicle"/);
  assert.match(component, /drawerMode === "view-vehicle"/);
  assert.match(component, /drawerMode === "edit-vehicle"/);
  assert.match(component, /size="wide"/);
});

test("View-to-Edit transition happens inside same drawer without closing", () => {
  assert.match(component, /setDrawerMode\("edit-route"\)/);
  assert.match(component, /setDrawerMode\("edit-vehicle"\)/);
});

test("Form validation for required route fields", () => {
  assert.match(component, /routeName\.trim\(\)/) ;
  assert.match(component, /routeVehicle/) ;
  assert.match(component, /routeDriver/) ;
  assert.match(component, /Fill in required fields/);
});

test("Form validation for required vehicle fields", () => {
  assert.match(component, /vehicleNumber\.trim\(\)/) ;
  assert.match(component, /vehicleRegistration\.trim\(\)/) ;
  assert.match(component, /Fill in required fields/);
});

test("Unsaved changes confirmation before closing drawer", () => {
  assert.match(component, /You have unsaved route changes\. Discard them\?/);
  assert.match(component, /You have unsaved vehicle changes\. Discard them\?/);
});

test("Listing refreshes after successful create/update/remove", () => {
  assert.match(component, /refetch\(\);[\s\S]*?refetchVehicles\(\)/);
  assert.match(component, /refetchVehicles\(\);[\s\S]*?refetch\(\)/);
});

test("Drawer footer view-edit and form-submit buttons render as distinct nodes", () => {
  assert.match(component, /key="route-edit"/);
  assert.match(component, /key="route-submit"/);
  assert.match(component, /key="vehicle-edit"/);
  assert.match(component, /key="vehicle-submit"/);
});