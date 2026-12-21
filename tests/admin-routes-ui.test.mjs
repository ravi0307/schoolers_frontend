import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { routeStatusColor, routeStatusTone } from "../src/pages/admin/transportHelpers.js";

const component = readFileSync(new URL("../src/pages/admin/AdminRoutes.jsx", import.meta.url), "utf8");
const drawers = readFileSync(new URL("../src/pages/admin/TransportDrawers.jsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/pages/admin/AdminRoutes.module.css", import.meta.url), "utf8");
const transport = readFileSync(new URL("../src/api/transport.js", import.meta.url), "utf8");

test("Route status colours are shared between the routes table and transport drawers", () => {
  const expected = {
    Running: ["green", "ok"],
    "On route": ["green", "ok"],
    Completed: ["green", "ok"],
    Delayed: ["amber", "warn"],
    Cancelled: ["red", "warn"],
    "At Stop": ["purple", "info"],
    Scheduled: ["purple", "info"],
    "Starting Soon": ["purple", "info"],
    Unknown: ["gray", "mute"],
  };
  for (const [status, [color, tone]] of Object.entries(expected)) {
    assert.equal(routeStatusColor(status), color, status);
    assert.equal(routeStatusTone(status), tone, status);
  }
  assert.match(component, /import \{ routeStatusTone \} from "\.\/transportHelpers"/);
  assert.match(drawers, /import \{ routeStatusColor \} from "\.\/transportHelpers"/);
  assert.match(drawers, /ROUTE_STATUS_BADGE_CLASS\[routeStatusColor\(status\)\]/);
  assert.doesNotMatch(drawers, /if \(\["running", "on route", "completed"\]\.includes\(value\)\) return styles\.statusGreen/);
  assert.match(drawers, /function routeDriverName\(route, pilotRecords\)/);
  assert.match(drawers, /routeDriverName\(route, pilotRecords\) \|\| "Driver not assigned"/);
  assert.match(drawers, /routeDriverName\(route, pilotRecords\) \|\| "Not assigned"/);
});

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
  // Route status is read-only in the drawer; journey status changes use the
  // dedicated journey actions instead of the generic route PATCH.
  assert.doesNotMatch(drawers, /ROUTE_STATUS_OPTIONS/);
  assert.match(drawers, /Journey status is managed through transport journey actions\./);
  assert.match(drawers, /label: "Route Status"/);
  const updateRoutePayload = drawers.match(
    /transportApi\.updateRoute\(route\.route_id,\s*\{([\s\S]*?)\}\)/
  );
  assert.ok(updateRoutePayload, "RouteDrawer must update routes with an explicit payload");
  assert.match(updateRoutePayload[1], /name:\s*trimmedName/);
  assert.match(updateRoutePayload[1], /vehicle,/);
  assert.match(updateRoutePayload[1], /driver_pilot_id:\s*Number\(driver\)/);
  assert.doesNotMatch(updateRoutePayload[1], /\bstatus\s*:/);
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
  assert.match(drawers, /if \(saving \|\| pending\) return;/);
  assert.match(drawers, /loading=\{saving\}/);
});

test("Pending route-detail mutations block close and Edit Route, and drafts guard both actions", () => {
  // Both inline route panels report draft + pending state to the parent drawer.
  assert.match(drawers, /onStateChange\?\.\(\{ dirty: stopDraftDirty, pending: stopMutationPending \}\)/);
  assert.match(drawers, /onStateChange\?\.\(\{ dirty: studentDraftDirty, pending: studentMutationPending \}\)/);
  assert.match(drawers, /const stopDraftDirty = Boolean\(stopForm && currentDraft !== draftBaseline\)/);
  assert.match(drawers, /const studentDraftDirty = Boolean\(studentForm && \(selectedStudentId \|\| selectedStopId\)\)/);
  // Pending mutations prevent duplicate saves/removes and block closing.
  assert.match(drawers, /if \(saving \|\| pending\) return;/);
  assert.match(drawers, /disabled=\{saving \|\| pending\}/);
  assert.match(drawers, /if \(!stopIds\.length \|\| busy\) return;/);
  assert.match(drawers, /if \(busy\) return;/);
  assert.match(drawers, /disabled=\{loading \|\| Boolean\(error\) \|\| busy\}/);
  assert.match(drawers, /disabled=\{studentsLoading \|\| Boolean\(studentsError\) \|\| busy\}/);
  // Both stop-leg deletes settle before the panel clears its pending state,
  // and the refreshed list is awaited after success or partial failure.
  assert.match(drawers, /await Promise\.allSettled\([\s\S]*?transportApi\.removeStop\(stopId\)/);
  assert.match(drawers, /await reloadStops\(\)\.catch\(\(\) => \{\}\);\s*setRemovingStopId\(null\);/);
  // Route Details passes pending through and disables Edit Route while it is true.
  assert.match(drawers, /pending=\{mode === "view" && detailsPending\}/);
  assert.match(drawers, /<Button key="edit" disabled=\{detailsPending\} onClick=\{\(\) => guardAction\(/);
  // Discarding a draft during View -> Edit runs the pending Edit action, not Close.
  assert.match(drawers, /const action = discardAction \|\| onClose;/);
  assert.match(drawers, /setDiscardAction\(\(\) => action\);/);
  // Moving View -> Edit moves focus into the first editable field.
  assert.match(drawers, /if \(previousMode\.current === "view" && mode === "edit"\) \{\s*routeNameInputRef\.current\?\.focus\(\);/);
  assert.match(drawers, /formRef\.current\s*\?\.\s*querySelector\("input:not\(:disabled\), select:not\(:disabled\), textarea:not\(:disabled\)"\)\s*\?\.\s*focus\(\);/);
});

test("Driver assignment uses authoritative pilot route_id and hydration survives unrelated edits", () => {
  assert.match(drawers, /const currentRouteId = mode === "edit" && route \? route\.route_id : null;/);
  assert.match(drawers, /record\.routeId != null &&\s*String\(record\.routeId\) !== String\(currentRouteId\)/);
  assert.match(drawers, /disabled=\{saving \|\| pilotsLoading \|\| Boolean\(pilotsError\) \|\| !pilotRecords\.length\}/);
  assert.match(drawers, /Drivers are still loading\. Try again in a moment\./);
  // A user editing the route name first must not prevent driver hydration.
  const hydration = drawers.match(
    /useEffect\(\(\) => \{\s*if \(mode === "add" \|\| driverTouched\.current\) return;([\s\S]*?)\}, \[mode, route, pilotRecords\]\);/
  );
  assert.ok(hydration, "driver hydration effect must depend on pilots/route, not form dirty state");
  assert.match(hydration[0], /setDriver\(String\(nextDriver\)\)/);
  assert.doesNotMatch(hydration[0], /\bdirty\b/);
});

test("Vehicle drawer shows route load/error state, locks renames and reloads routes after saves", () => {
  // Table and Vehicle Details distinguish loading/error from a real non-match.
  assert.match(component, /Loading routes…/);
  assert.match(component, /Routes unavailable/);
  assert.match(component, /routesLoading=\{routesLoading\}/);
  assert.match(component, /routesPending=\{routesPending\}/);
  assert.match(component, /routesError=\{routesUnavailable \? routesError : ""\}/);
  assert.match(component, /function handleVehicleSaved\(\) \{\s*reloadVehicles\(\);\s*reloadRoutes\(\);\s*\}/);
  assert.match(drawers, /export function VehicleDrawer\(\{[^}]*routesLoading = false[^}]*routesPending = false[^}]*routesError = ""/);
  const assignedRouteText = drawers.match(
    /const assignedRouteText = routeLookupPending[\s\S]*?Not assigned";/
  );
  assert.ok(assignedRouteText, "route assignment display distinguishes pending, error, assigned and unassigned states");
  assert.match(assignedRouteText[0], /routeLookupPending\s*\?/);
  assert.match(assignedRouteText[0], /routesError\s*\?/);
  assert.match(assignedRouteText[0], /assignedRoutes\.length/);
  assert.match(drawers, /Assigned routes could not be loaded\./);
  assert.match(drawers, /Checking whether this vehicle is assigned to a route…/);
  // Renaming is blocked while assignments exist or route data is loading/errored.
  assert.match(drawers, /const numberLocked = mode === "edit" && \(\s*routeAssignmentsLoading \|\| Boolean\(routesError\) \|\| assignedRoutes\.length > 0\s*\);/);
  assert.match(drawers, /disabled=\{saving \|\| numberLocked\}/);
  assert.match(drawers, /Vehicle number cannot be changed while it is assigned to a route or route assignments are loading or unavailable\./);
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

test("Route Details follows the vehicle monitoring drawer visual language", () => {
  assert.match(drawers, /import Card from "\.\.\/\.\.\/components\/ui\/Card"/);
  assert.match(drawers, /import DescriptionList from "\.\.\/\.\.\/components\/ui\/DescriptionList"/);
  assert.match(drawers, /icon=\{<Bus size=\{20\} \/>\}/);
  assert.match(drawers, /<div className=\{styles\.drawerContent\}>/);
  assert.match(drawers, /<Card as="section" aria-labelledby="route-summary-heading">/);
  assert.match(drawers, /<h3 id="route-summary-heading">Route Summary<\/h3>/);
  assert.match(drawers, /Read-only route overview/);
  assert.match(drawers, /<DescriptionList items=\{routeItems\} emptyLabel="—" \/>/);
  assert.match(drawers, /<DescriptionList items=\{assignmentItems\} emptyLabel="—" \/>/);
  assert.match(drawers, /className=\{`\$\{styles\.statusBadge\} \$\{statusBadgeClass\}`\}/);
  assert.match(drawers, /<Card as="section" aria-label="Pickup and drop points">/);
  assert.match(drawers, /<Card as="section" aria-label="Students on this route">/);
  assert.match(drawers, /className=\{styles\.drawerTable\}/);
  assert.match(drawers, /className=\{styles\.studentList\}/);
  assert.match(styles, /\.drawerContent\s*\{[^}]*display:\s*grid;[^}]*gap:\s*var\(--space-4\)/s);
  assert.match(styles, /\.summaryDetailGrid\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/s);
  assert.match(styles, /\.cardSectionTitle\s*\{/);
  assert.match(styles, /\.statusBadge\s*\{/);
  assert.match(styles, /\.drawerTable\s*\{/);
  assert.match(styles, /\.studentList\s*\{[^}]*grid-template-columns:\s*1fr/s);
});

test("Route add, edit and remove modes reuse the card section layout", () => {
  assert.match(drawers, /className=\{`\$\{styles\.drawerForm\} \$\{styles\.cardForm\}`\}/);
  assert.match(drawers, /<h3 id=\{`route-form-details-\$\{generatedId\}`\}>Route Details<\/h3>/);
  assert.match(drawers, /<h3 id=\{`route-form-assignment-\$\{generatedId\}`\}>Vehicle &amp; Driver Assignment<\/h3>/);
  assert.match(drawers, /<h3 id="route-remove-heading">Confirm Removal<\/h3>/);
  assert.match(drawers, /const removeStatusClass = routeStatusBadgeClass\(route\?\.status\)/);
  assert.match(drawers, /<DescriptionList items=\{removeItems\} emptyLabel="—" \/>/);
  assert.match(drawers, /The route will be removed from the active listing\./);
  assert.match(styles, /\.cardForm :global\(\.field\)\s*\{[^}]*margin-bottom:\s*0/s);
});

test("Vehicle drawer follows the same card layout for view, add, edit and remove", () => {
  assert.match(drawers, /<h3 id="vehicle-summary-heading">Vehicle Summary<\/h3>/);
  assert.match(drawers, /Read-only vehicle overview/);
  assert.match(drawers, /<DescriptionList items=\{vehicleItems\} emptyLabel="—" \/>/);
  assert.match(drawers, /<DescriptionList items=\{assignmentItems\} emptyLabel="—" \/>/);
  assert.match(drawers, /<h3 id="vehicle-remove-heading">Confirm Removal<\/h3>/);
  assert.match(drawers, /<DescriptionList items=\{removeItems\} emptyLabel="—" \/>/);
  assert.match(drawers, /<h3 id=\{`vehicle-form-details-\$\{generatedId\}`\}>Vehicle Details<\/h3>/);
  assert.match(drawers, /className=\{styles\.formStack\}/);
  assert.match(styles, /\.formStack\s*\{[^}]*display:\s*grid;[^}]*gap:\s*var\(--space-4\)/s);
  assert.doesNotMatch(styles, /\.detailGrid\b|\.detailItem\b/);
});

test("Transport API client keeps the existing transport endpoints", () => {
  assert.match(transport, /deleteRoute = \(id\) => client\.delete\(`\/routes\/\$\{id\}`\)/);
  assert.match(transport, /deactivateVehicle = \(id\) => client\.patch\(`\/vehicles\/\$\{id\}`, \{ is_active: false \}\)/);
  assert.match(transport, /addStudentToRoute = \(routeId, studentId, data\)/);
});

test("Vehicle registration is required only on create and cleared type sends an empty string", () => {
  assert.match(drawers, /if \(mode === "add" && !registration\)/);
  assert.doesNotMatch(drawers, /if \(!registration\)/);
  assert.match(drawers, /required=\{mode === "add"\}/);
  assert.match(drawers, /vehicle_type:\s*vehicleType\.trim\(\)/);
  assert.doesNotMatch(drawers, /vehicle_type:\s*vehicleType\.trim\(\)\s*\|\|\s*null/);
});

test("Page styles use design tokens and responsive module rules", () => {
  assert.match(styles, /@media \(max-width:\s*48rem\)/);
  assert.match(styles, /\.tableActions\s*\{/);
  assert.match(styles, /\.summaryDetailGrid\s*\{/);
  assert.match(styles, /\.footerRow\s*\{/);
  assert.match(styles, /\.sectionTitle\s*\{/);
  assert.match(styles, /color:\s*var\(--color-text-muted\)/);
  assert.match(styles, /\.page\s*>\s*\*\s*\{[^}]*min-width:\s*0/s);
});
