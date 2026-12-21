import { expect, test } from "@playwright/test";

/**
 * Behavioural coverage for /admin/routes.
 *
 * These tests pin the review fixes around route/vehicle drawers:
 * - journey status is read-only and never sent through the generic route PATCH
 * - driver hydration still happens after another field is edited
 * - vehicle route assignments show loading/error instead of a false "Not assigned"
 * - vehicle renames are locked while route data is loading/errored
 * - pending child mutations and drafts block closing or switching modes
 * - View -> Edit moves focus into the first editable field
 */

const ADMIN_USER = {
  userId: 1,
  role: "admin",
  schoolId: 1,
  username: "blue.horizon",
  displayName: "Blue Horizon Admin",
  name: "Blue Horizon Admin",
  schoolName: "Blue Horizon Academy",
};

const FEATURES = {
  examinations_enabled: true,
  route_enabled: true,
  website_enabled: true,
  fees_enabled: true,
  salary_enabled: true,
  library_enabled: true,
};

const VEHICLE = {
  vehicle_id: 1,
  vehicle_number: "KA-01-AB-1234",
  vehicle_type: "Bus",
  registration_number: "REG-1234",
  is_active: true,
};

const ROUTE = {
  route_id: 1,
  name: "Alpha Route",
  vehicle: VEHICLE.vehicle_number,
  driver_name: "Ravi Driver",
  status: "Running",
};

const PILOTS = [
  {
    pilot_id: 1,
    full_name: "Ravi Driver",
    username: "ravi",
    phone: "9999999999",
    route_id: ROUTE.route_id,
    is_active: true,
  },
  {
    pilot_id: 2,
    full_name: "Second Driver",
    username: "second",
    phone: "8888888888",
    route_id: 2,
    is_active: true,
  },
];

function deferred() {
  let resolve;
  const promise = new Promise((settle) => { resolve = settle; });
  return { promise, resolve };
}

function createState(overrides = {}) {
  return {
    routes: [{ ...ROUTE }],
    vehicles: [{ ...VEHICLE }],
    pilots: PILOTS.map((pilot) => ({ ...pilot })),
    stops: [{
      stop_id: 11,
      pickup_stop_id: 11,
      drop_stop_id: 12,
      stop_name: "Main Gate",
      pickup_time: "7:30 AM",
      pickup_order: 1,
      drop_time: "4:30 PM",
      drop_order: 1,
    }],
    routeStudents: [{
      student_id: 10,
      student_name: "Aarav Sharma",
      admission_no: "BHA-010",
      status: "pending",
      pickup_stop_name: "Main Gate",
    }],
    routeRequests: 0,
    routesFailure: "",
    routesGate: null,
    pilotsGate: null,
    studentDeleteGate: null,
    studentDeleteStarted: null,
    stopDeleteGate: null,
    stopDeleteStarted: null,
    vehiclePatchGate: null,
    vehiclePatchStarted: null,
    stopListRequests: 0,
    routeCreateBodies: [],
    routeDeleteIds: [],
    patchRouteBodies: [],
    vehicleCreateBodies: [],
    patchVehicleBodies: [],
    ...overrides,
  };
}

function json(route, status, body) {
  return route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  });
}

function detailValue(scope, label) {
  return scope.locator(`xpath=.//dt[normalize-space()="${label}"]/following-sibling::dd[1]`);
}

async function preparePage(page, state) {
  await page.addInitScript((user) => {
    localStorage.setItem("schoolers_access_token", "transport-browser-token");
    localStorage.setItem("schoolers_user", JSON.stringify(user));
  }, ADMIN_USER);

  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const method = request.method();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api\/v1/, "");

    if (path === "/auth/me") {
      return json(route, 200, {
        user_id: 1,
        role: "admin",
        username: "blue.horizon",
        display_name: "Blue Horizon Admin",
        school_name: "Blue Horizon Academy",
        school_logo_url: null,
        linked_person_id: null,
        features: FEATURES,
      });
    }
    if (path === "/schools/1/features") return json(route, 200, FEATURES);

    if (path === "/routes" && method === "GET") {
      state.routeRequests += 1;
      if (state.routesGate) await state.routesGate.promise;
      if (state.routesFailure) {
        return json(route, 500, { detail: state.routesFailure });
      }
      return json(route, 200, state.routes);
    }

    if (path === "/routes" && method === "POST") {
      const body = request.postDataJSON();
      state.routeCreateBodies.push(body);
      const pilot = state.pilots.find((item) => item.pilot_id === body.driver_pilot_id);
      const created = {
        route_id: Math.max(0, ...state.routes.map((item) => item.route_id)) + 1,
        ...body,
        driver_name: pilot?.full_name || "",
      };
      state.routes = [...state.routes, created];
      return json(route, 201, created);
    }
    if (/^\/routes\/\d+$/.test(path) && method === "DELETE") {
      const id = Number(path.split("/").at(-1));
      state.routeDeleteIds.push(id);
      state.routes = state.routes.filter((item) => item.route_id !== id);
      return route.fulfill({ status: 204 });
    }

    if (/^\/routes\/\d+$/.test(path) && method === "PATCH") {
      const body = request.postDataJSON();
      state.patchRouteBodies.push(body);
      const id = Number(path.split("/").at(-1));
      state.routes = state.routes.map((item) => (
        item.route_id === id ? { ...item, ...body } : item
      ));
      return json(route, 200, state.routes.find((item) => item.route_id === id));
    }

    if ((path === "/vehicles" || path === "/routes/vehicles") && method === "GET") {
      return json(route, 200, state.vehicles);
    }
    if (path === "/vehicles" && method === "POST") {
      const body = request.postDataJSON();
      state.vehicleCreateBodies.push(body);
      const created = {
        vehicle_id: Math.max(0, ...state.vehicles.map((item) => item.vehicle_id)) + 1,
        ...body,
        is_active: true,
      };
      state.vehicles = [...state.vehicles, created];
      return json(route, 201, created);
    }
    if (/^\/(routes\/)?vehicles\/\d+$/.test(path) && method === "PATCH") {
      const body = request.postDataJSON();
      state.patchVehicleBodies.push(body);
      state.vehiclePatchStarted?.resolve();
      if (state.vehiclePatchGate) await state.vehiclePatchGate.promise;
      const id = Number(path.split("/").at(-1));
      state.vehicles = state.vehicles.map((item) => (
        item.vehicle_id === id ? { ...item, ...body } : item
      ));
      return json(route, 200, state.vehicles.find((item) => item.vehicle_id === id));
    }

    if ((path === "/pilots" || path === "/routes/pilots") && method === "GET") {
      if (state.pilotsGate) await state.pilotsGate.promise;
      return json(route, 200, state.pilots);
    }

    if (/^\/routes\/\d+\/stops$/.test(path) && method === "GET") {
      state.stopListRequests += 1;
      return json(route, 200, state.stops);
    }
    if (/^\/routes\/stops\/\d+$/.test(path) && method === "DELETE") {
      const stopId = Number(path.split("/").at(-1));
      if (stopId === 11) return json(route, 500, { detail: "Pickup stop delete failed" });
      if (stopId === 12) {
        state.stopDeleteStarted?.resolve();
        if (state.stopDeleteGate) await state.stopDeleteGate.promise;
      }
      return route.fulfill({ status: 204 });
    }

    if (/^\/routes\/\d+\/students$/.test(path) && method === "GET") {
      return json(route, 200, state.routeStudents);
    }
    if (/^\/routes\/\d+\/students\/\d+$/.test(path) && method === "DELETE") {
      state.studentDeleteStarted?.resolve();
      if (state.studentDeleteGate) await state.studentDeleteGate.promise;
      const studentId = Number(path.split("/").at(-1));
      state.routeStudents = state.routeStudents.filter(
        (student) => student.student_id !== studentId
      );
      return route.fulfill({ status: 204 });
    }

    if (path === "/students" && method === "GET") return json(route, 200, []);
    if (path.includes("/media/")) {
      return route.fulfill({ status: 404, contentType: "text/plain", body: "missing" });
    }
    return json(route, 200, {});
  });
}

async function openRoutes(page) {
  await page.goto("/admin/routes", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Commute Management", level: 1 })).toBeVisible();
}

test("route edit keeps journey status read-only, hydrates the driver after edits, and omits status", async ({ page }) => {
  const state = createState();
  state.pilotsGate = deferred();
  await preparePage(page, state);
  await openRoutes(page);

  const routeTable = page.getByLabel("Routes");
  const routeRow = routeTable.getByRole("row").filter({ hasText: ROUTE.name });
  await expect(routeRow).toBeVisible();
  await routeRow.getByRole("button", { name: "Edit", exact: true }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Edit Route" })).toBeVisible();
  await expect(dialog.getByText("Journey status is managed through transport journey actions.")).toBeVisible();
  await expect(dialog.getByRole("combobox", { name: "Status" })).toHaveCount(0);

  const driver = dialog.getByRole("combobox", { name: "Driver" });
  await expect(driver).toBeDisabled();

  // Editing the name first must not stop the driver from hydrating once the
  // pilots response lands.
  await dialog.getByLabel("Route Name").fill("Alpha Route Updated");
  state.pilotsGate.resolve();

  await expect(driver).toBeEnabled();
  await expect(driver).toContainText("Ravi Driver");
  await driver.click();
  await expect(page.getByRole("option", { name: /Second Driver/ })).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Escape");

  await dialog.getByRole("button", { name: "Save Changes" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(routeTable.getByRole("row").filter({ hasText: "Alpha Route Updated" })).toBeVisible();

  expect(state.patchRouteBodies).toHaveLength(1);
  expect(state.patchRouteBodies[0]).toEqual({
    name: "Alpha Route Updated",
    vehicle: VEHICLE.vehicle_number,
    driver_pilot_id: 1,
  });
});

test("vehicle details distinguish missing route data and lock the number until routes reload", async ({ page }) => {
  const state = createState({ routesFailure: "Routes service unavailable" });
  await preparePage(page, state);
  await openRoutes(page);

  const vehicleRow = page.getByRole("row").filter({ hasText: VEHICLE.vehicle_number });
  await expect(vehicleRow).toBeVisible();
  await expect(vehicleRow).toContainText("Routes unavailable");
  await expect(vehicleRow).not.toContainText("Not assigned");

  await vehicleRow.getByRole("button", { name: "View Details", exact: true }).click();
  let dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Vehicle Details" })).toBeVisible();
  await expect(dialog.getByText("Routes unavailable")).toBeVisible();
  const requestsBeforeEdit = state.routeRequests;
  await dialog.getByRole("button", { name: "Edit Vehicle", exact: true }).click();
  await expect(dialog.getByRole("heading", { name: "Edit Vehicle" })).toBeVisible();
  await expect(dialog.getByLabel("Vehicle Number")).toBeDisabled();
  await expect(dialog.getByText("Route assignments are unavailable, so the vehicle number is locked.")).toBeVisible();
  // The disabled number field is skipped; focus lands on the next editable field.
  await expect(dialog.getByLabel("Vehicle Type")).toBeFocused();

  await dialog.getByLabel("Vehicle Type").fill("Mini Bus");
  await dialog.getByRole("button", { name: "Save Changes" }).click();
  await expect(dialog).toHaveCount(0);

  expect(state.patchVehicleBodies).toHaveLength(1);
  expect(state.patchVehicleBodies[0]).toEqual({
    vehicle_number: VEHICLE.vehicle_number,
    vehicle_type: "Mini Bus",
    registration_number: VEHICLE.registration_number,
  });
  // A vehicle save refreshes routes so assigned-route labels stay current.
  expect(state.routeRequests).toBeGreaterThan(requestsBeforeEdit);
});

test("pending route-detail mutations block closing and drafts discard into Edit with focus", async ({ page }) => {
  const state = createState();
  state.studentDeleteGate = deferred();
  state.studentDeleteStarted = deferred();
  await preparePage(page, state);
  await openRoutes(page);

  const routeRow = page.getByLabel("Routes").getByRole("row").filter({ hasText: ROUTE.name });
  await routeRow.getByRole("button", { name: "View Details", exact: true }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Route Details" })).toBeVisible();
  const studentItem = dialog.locator('[class*="studentItem"]').filter({ hasText: "Aarav Sharma" });
  await expect(studentItem).toBeVisible();

  await studentItem.getByRole("button", { name: "Remove", exact: true }).click();
  await state.studentDeleteStarted.promise;

  // While the delete is in flight the drawer cannot close or switch modes.
  await expect(dialog.getByRole("button", { name: "Edit Route" })).toBeDisabled();
  await dialog.getByRole("button", { name: "Close drawer" }).click();
  await expect(dialog).toBeVisible();

  state.studentDeleteGate.resolve();
  await expect(dialog.getByText("No students assigned.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Edit Route" })).toBeEnabled();

  // A stop draft must open the discard guard, and discarding must continue to
  // Edit Route instead of closing the drawer.
  await dialog.getByRole("button", { name: /Add Pickup/ }).click();
  await dialog.getByLabel("Stop name").fill("New Gate");
  await dialog.getByRole("button", { name: "Edit Route" }).click();
  await expect(dialog.getByText("You have unsaved changes.")).toBeVisible();
  await dialog.getByRole("button", { name: "Discard changes" }).click();

  await expect(dialog.getByRole("heading", { name: "Edit Route" })).toBeVisible();
  await expect(dialog.getByLabel("Route Name")).toBeFocused();
});

test("legacy vehicle without registration can be edited and saved", async ({ page }) => {
  const state = createState({
    routes: [],
    vehicles: [{ ...VEHICLE, registration_number: "" }],
  });
  await preparePage(page, state);
  await openRoutes(page);

  const vehicleRow = page.getByRole("row").filter({ hasText: VEHICLE.vehicle_number });
  await vehicleRow.getByRole("button", { name: "Edit", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Edit Vehicle" })).toBeVisible();
  await expect(dialog.getByLabel("Registration Number")).toHaveValue("");

  await dialog.getByLabel("Vehicle Type").fill("Mini Bus");
  await dialog.getByRole("button", { name: "Save Changes" }).click();
  await expect(dialog).toHaveCount(0);

  expect(state.patchVehicleBodies).toEqual([{
    vehicle_number: VEHICLE.vehicle_number,
    vehicle_type: "Mini Bus",
    registration_number: "",
  }]);
  await expect(page.getByRole("row").filter({ hasText: VEHICLE.vehicle_number })).toContainText("Mini Bus");
});

test("clearing vehicle type sends an empty string instead of null", async ({ page }) => {
  const state = createState({ routes: [] });
  await preparePage(page, state);
  await openRoutes(page);

  const vehicleRow = page.getByRole("row").filter({ hasText: VEHICLE.vehicle_number });
  await vehicleRow.getByRole("button", { name: "Edit", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Vehicle Type").fill("");
  await dialog.getByRole("button", { name: "Save Changes" }).click();
  await expect(dialog).toHaveCount(0);

  expect(state.patchVehicleBodies).toHaveLength(1);
  expect(state.patchVehicleBodies[0].vehicle_type).toBe("");
  await expect(page.getByRole("row").filter({ hasText: VEHICLE.vehicle_number })).toBeVisible();
});

test("vehicle assigned to a route locks its number in Edit Vehicle", async ({ page }) => {
  const state = createState();
  await preparePage(page, state);
  await openRoutes(page);

  const vehicleRow = page.getByLabel("Vehicles").getByRole("row").filter({ hasText: VEHICLE.vehicle_number });
  await vehicleRow.getByRole("button", { name: "Edit", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Edit Vehicle" })).toBeVisible();
  await expect(dialog.getByLabel("Vehicle Number")).toBeDisabled();
  await expect(dialog.getByText("Unassign this vehicle from its routes before renaming it.")).toBeVisible();
});

test("in-flight vehicle save keeps the drawer open until it completes", async ({ page }) => {
  const state = createState({ routes: [] });
  state.vehiclePatchGate = deferred();
  state.vehiclePatchStarted = deferred();
  await preparePage(page, state);
  await openRoutes(page);

  const vehicleRow = page.getByRole("row").filter({ hasText: VEHICLE.vehicle_number });
  await vehicleRow.getByRole("button", { name: "Edit", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Vehicle Type").fill("Mini Bus");
  await dialog.getByRole("button", { name: "Save Changes" }).click();
  await state.vehiclePatchStarted.promise;

  await dialog.getByRole("button", { name: "Close drawer" }).click();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();

  state.vehiclePatchGate.resolve();
  await expect(dialog).toHaveCount(0);
  expect(state.patchVehicleBodies).toHaveLength(1);
  expect(state.patchVehicleBodies[0].vehicle_type).toBe("Mini Bus");
});

test("partial stop deletion waits for both legs and refreshes before Details can close", async ({ page }) => {
  const state = createState();
  state.stopDeleteGate = deferred();
  state.stopDeleteStarted = deferred();
  await preparePage(page, state);
  await openRoutes(page);

  const routeRow = page.getByLabel("Routes").getByRole("row").filter({ hasText: ROUTE.name });
  await routeRow.getByRole("button", { name: "View Details", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const stopRow = dialog.getByRole("row").filter({ hasText: "Main Gate" });
  const initialStopReads = state.stopListRequests;

  await stopRow.getByRole("button", { name: "Remove", exact: true }).click();
  await state.stopDeleteStarted.promise;
  await expect(dialog.getByRole("button", { name: "Edit Route" })).toBeDisabled();
  await dialog.getByRole("button", { name: "Close drawer" }).click();
  await expect(dialog).toBeVisible();

  state.stopDeleteGate.resolve();
  await expect.poll(() => state.stopListRequests).toBeGreaterThan(initialStopReads);
  await expect(dialog.getByRole("button", { name: "Edit Route" })).toBeEnabled();
  await expect(dialog.getByRole("cell", { name: "Main Gate", exact: true })).toBeVisible();
});

test("route view and remove drawers use the card summary layout", async ({ page }) => {
  const state = createState();
  await preparePage(page, state);
  await openRoutes(page);

  const routeRow = page.getByLabel("Routes").getByRole("row").filter({ hasText: ROUTE.name });
  await routeRow.getByRole("button", { name: "View Details", exact: true }).click();
  let dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Route Details" })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Route Summary" })).toBeVisible();
  await expect(dialog.getByText("Read-only route overview")).toBeVisible();
  await expect(detailValue(dialog, "Route Name")).toHaveText(ROUTE.name);
  await expect(detailValue(dialog, "Assigned Vehicle")).toHaveText(VEHICLE.vehicle_number);
  await expect(detailValue(dialog, "Vehicle Registration Number")).toHaveText(VEHICLE.registration_number);
  await expect(detailValue(dialog, "Vehicle Type")).toHaveText(VEHICLE.vehicle_type);
  await expect(detailValue(dialog, "Assigned Driver")).toHaveText(ROUTE.driver_name);
  await expect(detailValue(dialog, "Driver Phone")).toHaveText(PILOTS[0].phone);
  await expect(detailValue(dialog, "Route Status")).toHaveText(ROUTE.status);
  await expect(dialog.getByRole("heading", { name: "Pickup & drop points" })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Students on this route" })).toBeVisible();
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(dialog).toHaveCount(0);

  await routeRow.getByRole("button", { name: "Remove", exact: true }).click();
  dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Remove Route" })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Confirm Removal" })).toBeVisible();
  await expect(dialog.getByText(/Remove route .*Alpha Route.*This will deactivate it\./)).toBeVisible();
  await expect(detailValue(dialog, "Route Name")).toHaveText(ROUTE.name);
  await expect(detailValue(dialog, "Assigned Vehicle")).toHaveText(VEHICLE.vehicle_number);
  await expect(detailValue(dialog, "Assigned Driver")).toHaveText(ROUTE.driver_name);
  await expect(detailValue(dialog, "Route Status")).toHaveText(ROUTE.status);
  await expect(dialog.getByText("The route will be removed from the active listing.")).toBeVisible();
  await dialog.getByRole("button", { name: "Remove Route" }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.routeDeleteIds).toEqual([ROUTE.route_id]);
  await expect(routeRow).toHaveCount(0);
});

test("vehicle add and view drawers render card summaries", async ({ page }) => {
  const state = createState();
  await preparePage(page, state);
  await openRoutes(page);

  await page.getByRole("button", { name: /Add Vehicle/ }).click();
  let dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Add Vehicle" })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Vehicle Details" })).toBeVisible();
  await dialog.getByLabel("Vehicle Number").fill("KA-02-CD-5678");
  await dialog.getByLabel("Vehicle Type").fill("Mini Bus");
  await dialog.getByLabel("Registration Number").fill("REG-5678");
  await dialog.getByRole("button", { name: "Create Vehicle" }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.vehicleCreateBodies).toEqual([{
    vehicle_number: "KA-02-CD-5678",
    vehicle_type: "Mini Bus",
    registration_number: "REG-5678",
  }]);

  const vehicleRow = page.getByLabel("Vehicles").getByRole("row").filter({ hasText: "KA-02-CD-5678" });
  await expect(vehicleRow).toBeVisible();
  await vehicleRow.getByRole("button", { name: "View Details", exact: true }).click();
  dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Vehicle Details" })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Vehicle Summary" })).toBeVisible();
  await expect(dialog.getByText("Read-only vehicle overview")).toBeVisible();
  await expect(detailValue(dialog, "Vehicle Number")).toHaveText("KA-02-CD-5678");
  await expect(detailValue(dialog, "Vehicle Type")).toHaveText("Mini Bus");
  await expect(detailValue(dialog, "Registration Number")).toHaveText("REG-5678");
  await expect(detailValue(dialog, "Assigned Route")).toHaveText("Not assigned");
  await expect(detailValue(dialog, "Status")).toHaveText("Active");
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(dialog).toHaveCount(0);
});

test("vehicle edit and remove drawers render card summaries", async ({ page }) => {
  const state = createState();
  await preparePage(page, state);
  await openRoutes(page);

  const vehicleRow = page.getByLabel("Vehicles").getByRole("row").filter({ hasText: VEHICLE.vehicle_number });
  await vehicleRow.getByRole("button", { name: "Edit", exact: true }).click();
  let dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Edit Vehicle" })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Vehicle Details" })).toBeVisible();
  await expect(dialog.getByLabel("Vehicle Number")).toHaveValue(VEHICLE.vehicle_number);
  await expect(dialog.getByLabel("Vehicle Type")).toHaveValue(VEHICLE.vehicle_type);
  await expect(dialog.getByLabel("Registration Number")).toHaveValue(VEHICLE.registration_number);
  await dialog.getByLabel("Vehicle Type").fill("School Bus");
  await dialog.getByRole("button", { name: "Save Changes" }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.patchVehicleBodies).toEqual([{
    vehicle_number: VEHICLE.vehicle_number,
    vehicle_type: "School Bus",
    registration_number: VEHICLE.registration_number,
  }]);
  await expect(vehicleRow).toContainText("School Bus");

  await vehicleRow.getByRole("button", { name: "Remove", exact: true }).click();
  dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Remove Vehicle" })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Confirm Removal" })).toBeVisible();
  await expect(dialog.getByText(/Remove vehicle .*KA-01-AB-1234.*This will deactivate it\./)).toBeVisible();
  await expect(detailValue(dialog, "Vehicle Number")).toHaveText(VEHICLE.vehicle_number);
  await expect(detailValue(dialog, "Vehicle Type")).toHaveText("School Bus");
  await expect(detailValue(dialog, "Registration Number")).toHaveText(VEHICLE.registration_number);
  await expect(detailValue(dialog, "Assigned Route")).toHaveText(ROUTE.name);
  await expect(detailValue(dialog, "Status")).toHaveText("Active");
  await expect(dialog.getByText("This vehicle is currently assigned to Alpha Route.")).toBeVisible();
  await dialog.getByRole("button", { name: "Remove Vehicle" }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.patchVehicleBodies).toHaveLength(2);
  expect(state.patchVehicleBodies[1]).toEqual({ is_active: false });
});
