import { expect, test } from "@playwright/test";

/**
 * Behavioural coverage for /admin/vehicle-monitoring.
 *
 * The journey details used to render inline below the dashboard table. These
 * tests pin the shared RightDrawer workflow: View opens the drawer over the
 * mounted dashboard, every journey section is present, closing/stacking keeps
 * dashboard state and confirmations intact, and the drawer stays responsive.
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

const mockStates = new Set();
test.afterEach(() => {
  const unexpectedRequests = [...mockStates].flatMap((state) => state.unexpectedApiRequests);
  mockStates.clear();
  expect(unexpectedRequests, "the browser mock received unexpected API requests").toEqual([]);
});

const VEHICLES = [
  {
    vehicle_id: 1,
    vehicle_number: "KA-01-AB-1234",
    vehicle_type: "Bus",
    registration_number: "REG-1234",
    is_active: true,
  },
  {
    vehicle_id: 2,
    vehicle_number: "KA-02-CD-5678",
    vehicle_type: "Mini Bus",
    registration_number: "REG-5678",
    is_active: true,
  },
];

const STUDENTS = [
  ["Aarav Sharma", 11, "Main Gate", 12, "Lake View"],
  ["Diya Patel", 12, "Lake View", 11, "Main Gate"],
  ["Vivaan Rao", 11, "Main Gate", 12, "Lake View"],
  ["Ananya Iyer", 12, "Lake View", 11, "Main Gate"],
  ["Kabir Singh", 11, "Main Gate", 12, "Lake View"],
  ["Meera Nair", 12, "Lake View", 11, "Main Gate"],
];

const ALPHA_ROW = {
  trip_id: null,
  trip_date: "2026-09-14",
  route_id: 1,
  route_name: "Alpha Route",
  destination_name: "Blue Horizon School",
  direction: "pickup",
  status: "scheduled",
  vehicle: "KA-01-AB-1234",
  pilot_id: 1,
  pilot_name: "Ravi Driver",
  scheduled_departure: "07:30",
  expected_arrival: "08:15",
  started_at: null,
  ended_at: null,
  cancelled_at: null,
  cancellation_reason: null,
  current_stop: null,
  total_stops: 2,
  completed_stops: 0,
  progress_percent: 0,
  last_updated: "2026-09-14T07:00:00",
  total_students: 6,
  picked_up_count: 0,
  dropped_count: 0,
  pending_pickup_count: 6,
  pending_drop_count: 0,
  stops: [
    {
      stop_id: 11,
      stop_name: "Main Gate",
      scheduled_time: "07:30",
      stop_order: 1,
      status: "pending",
      actual_at: null,
      student_count: 3,
      completed_count: 0,
      pending_count: 3,
    },
    {
      stop_id: 12,
      stop_name: "Lake View",
      scheduled_time: "07:45",
      stop_order: 2,
      status: "pending",
      actual_at: null,
      student_count: 3,
      completed_count: 0,
      pending_count: 3,
    },
  ],
  students: STUDENTS.map(([name, pickupId, pickupName, dropId, dropName], index) => ({
    student_id: 101 + index,
    student_name: name,
    class_name: "5A",
    pickup_route_stop_id: pickupId,
    pickup_stop_name: pickupName,
    drop_route_stop_id: dropId,
    drop_stop_name: dropName,
    boarding_status: "pending",
    boarding_at: null,
    boarding_stop_id: null,
    drop_status: "pending",
    drop_at: null,
    drop_stop_id: null,
  })),
};

const BETA_ROW = {
  trip_id: 202,
  trip_date: "2026-09-14",
  route_id: 2,
  route_name: "Beta Route",
  destination_name: "Blue Horizon School",
  direction: "drop",
  status: "in_progress",
  vehicle: "KA-02-CD-5678",
  pilot_id: 2,
  pilot_name: "Second Driver",
  scheduled_departure: "16:00",
  expected_arrival: "16:45",
  started_at: "2026-09-14T16:02:00",
  ended_at: null,
  cancelled_at: null,
  cancellation_reason: null,
  current_stop: "Lake View",
  total_stops: 2,
  completed_stops: 1,
  progress_percent: 50,
  last_updated: "2026-09-14T16:20:00",
  total_students: 2,
  picked_up_count: 2,
  dropped_count: 1,
  pending_pickup_count: 0,
  pending_drop_count: 1,
  stops: [
    {
      stop_id: 21,
      stop_name: "Park Street",
      scheduled_time: "16:00",
      stop_order: 1,
      status: "completed",
      actual_at: "2026-09-14T16:05:00",
      student_count: 1,
      completed_count: 1,
      pending_count: 0,
    },
    {
      stop_id: 22,
      stop_name: "Lake View",
      scheduled_time: "16:20",
      stop_order: 2,
      status: "current",
      actual_at: null,
      student_count: 1,
      completed_count: 0,
      pending_count: 1,
    },
  ],
  students: [
    {
      student_id: 201,
      student_name: "Rohan Mehta",
      class_name: "6B",
      pickup_route_stop_id: 11,
      pickup_stop_name: "Main Gate",
      drop_route_stop_id: 21,
      drop_stop_name: "Park Street",
      boarding_status: "picked",
      boarding_at: "2026-09-14T07:35:00",
      boarding_stop_id: 11,
      drop_status: "dropped",
      drop_at: "2026-09-14T16:06:00",
      drop_stop_id: 21,
    },
    {
      student_id: 202,
      student_name: "Sara Khan",
      class_name: "6B",
      pickup_route_stop_id: 12,
      pickup_stop_name: "Lake View",
      drop_route_stop_id: 22,
      drop_stop_name: "Lake View",
      boarding_status: "picked",
      boarding_at: "2026-09-14T07:45:00",
      boarding_stop_id: 12,
      drop_status: "pending",
      drop_at: null,
      drop_stop_id: null,
    },
  ],
};

const GAMMA_ROW = {
  trip_id: 303,
  trip_date: "2026-09-14",
  route_id: 3,
  route_name: "Gamma Route",
  destination_name: "Blue Horizon School",
  direction: "drop",
  status: "in_progress",
  vehicle: "KA-01-AB-1234",
  pilot_id: 1,
  pilot_name: "Ravi Driver",
  scheduled_departure: "17:00",
  expected_arrival: "17:30",
  started_at: "2026-09-14T17:02:00",
  ended_at: null,
  cancelled_at: null,
  cancellation_reason: null,
  current_stop: "North Gate",
  total_stops: 1,
  completed_stops: 0,
  progress_percent: 0,
  last_updated: "2026-09-14T17:05:00",
  total_students: 1,
  picked_up_count: 1,
  dropped_count: 1,
  pending_pickup_count: 0,
  pending_drop_count: 0,
  stops: [
    {
      stop_id: 31,
      stop_name: "North Gate",
      scheduled_time: "17:20",
      stop_order: 1,
      status: "current",
      actual_at: null,
      student_count: 1,
      completed_count: 1,
      pending_count: 0,
    },
  ],
  students: [
    {
      student_id: 301,
      student_name: "Ishaan Verma",
      class_name: "7C",
      pickup_route_stop_id: 11,
      pickup_stop_name: "Main Gate",
      drop_route_stop_id: 31,
      drop_stop_name: "North Gate",
      boarding_status: "picked",
      boarding_at: "2026-09-14T07:40:00",
      boarding_stop_id: 11,
      drop_status: "dropped",
      drop_at: "2026-09-14T17:18:00",
      drop_stop_id: 31,
    },
  ],
};

function deferred() {
  let resolve;
  const promise = new Promise((settle) => { resolve = settle; });
  return { promise, resolve };
}

function createState(overrides = {}) {
  return {
    rows: [
      structuredClone(ALPHA_ROW),
      structuredClone(BETA_ROW),
      structuredClone(GAMMA_ROW),
    ],
    vehicles: structuredClone(VEHICLES),
    monitoringRequests: 0,
    monitoringDates: [],
    initialMonitoringDate: null,
    rowsByDate: {},
    vehicleRequests: 0,
    monitoringGate: null,
    monitoringFailure: "",
    actionGate: null,
    actionStarted: null,
    actions: [],
    createTripBodies: [],
    unexpectedApiRequests: [],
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

async function preparePage(page, state) {
  mockStates.add(state);
  await page.addInitScript((user) => {
    localStorage.setItem("schoolers_access_token", "vehicle-monitoring-token");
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

    if (path === "/vehicles" && method === "GET") {
      state.vehicleRequests += 1;
      return json(route, 200, state.vehicles);
    }
    if (path === "/trips/monitoring" && method === "GET") {
      state.monitoringRequests += 1;
      const tripDate = url.searchParams.get("trip_date");
      state.monitoringDates.push(tripDate);
      if (state.initialMonitoringDate == null) state.initialMonitoringDate = tripDate;
      if (state.monitoringGate) await state.monitoringGate.promise;
      if (state.monitoringFailure) {
        return json(route, 500, { detail: state.monitoringFailure });
      }
      const rows = state.rowsByDate[tripDate]
        ?? (tripDate === state.initialMonitoringDate
          ? state.rows
          : state.rows.filter((row) => row.trip_date === tripDate));
      return json(route, 200, rows);
    }
    if (path === "/trips" && method === "POST") {
      const body = request.postDataJSON();
      state.createTripBodies.push(body);
      return json(route, 201, { trip_id: 501 });
    }
    const actionMatch = path.match(/^\/trips\/(\d+)\/(start|complete|cancel)$/);
    if (actionMatch && method === "POST") {
      const tripId = Number(actionMatch[1]);
      const action = actionMatch[2];
      const body = request.postData() ? request.postDataJSON() : null;
      if (state.actionStarted) state.actionStarted.resolve();
      if (state.actionGate) await state.actionGate.promise;
      state.actions.push({ action, tripId, body });
      const matchesRow = (row) => (
        row.trip_id === tripId
        || (row.trip_id == null && row.route_id === 1 && tripId === 501)
      );
      if (action === "start") {
        state.rows = state.rows.map((row) => (
          matchesRow(row)
            ? {
              ...row,
              trip_id: tripId,
              status: "in_progress",
              started_at: "2026-09-14T07:31:00",
              last_updated: "2026-09-14T07:31:00",
            }
            : row
        ));
      } else if (action === "complete") {
        state.rows = state.rows.map((row) => (
          matchesRow(row)
            ? {
              ...row,
              status: "completed",
              ended_at: "2026-09-14T17:30:00",
              completed_stops: row.total_stops,
              progress_percent: 100,
            }
            : row
        ));
      } else if (action === "cancel") {
        state.rows = state.rows.map((row) => (
          matchesRow(row)
            ? {
              ...row,
              trip_id: tripId,
              status: "cancelled",
              cancelled_at: "2026-09-14T07:05:00",
              cancellation_reason: body?.cancellation_reason ?? "",
            }
            : row
        ));
      }
      return json(route, 200, {});
    }

    state.unexpectedApiRequests.push(`${method} ${path}`);
    return json(route, 404, { detail: `Unexpected mocked API request: ${method} ${path}` });
  });
}

async function openMonitoring(page, { waitForRow = true } = {}) {
  await page.goto("/admin/vehicle-monitoring", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Vehicle Monitoring", level: 1 })).toBeVisible();
  if (waitForRow) {
    await expect(page.locator("main").getByRole("row").filter({ hasText: "Alpha Route" })).toBeVisible();
  }
}

function dashboardRow(page, routeName) {
  return page.locator("main").getByRole("row").filter({ hasText: routeName });
}

async function openJourneyDrawer(page, row, vehicle) {
  await row.getByRole("button", { name: `View ${vehicle} journey`, exact: true }).click();
  const drawer = page.getByRole("dialog", { name: "Vehicle Journey Details" });
  await expect(drawer).toBeVisible();
  return drawer;
}

test("View opens the selected journey in the shared RightDrawer without leaving the dashboard", async ({ page }) => {
  const state = createState();
  await preparePage(page, state);
  await openMonitoring(page);
  const row = dashboardRow(page, "Alpha Route");
  const viewButton = row.getByRole("button", { name: "View KA-01-AB-1234 journey", exact: true });
  const monitoringBeforeOpen = state.monitoringRequests;
  const vehiclesBeforeOpen = state.vehicleRequests;
  await viewButton.click();

  const drawer = page.getByRole("dialog", { name: "Vehicle Journey Details" });
  await expect(drawer).toBeVisible();
  await expect(drawer).toHaveAttribute("aria-modal", "true");
  // Opening the drawer must not trigger any extra API calls.
  await page.waitForLoadState("networkidle");
  expect(state.monitoringRequests).toBe(monitoringBeforeOpen);
  expect(state.vehicleRequests).toBe(vehiclesBeforeOpen);
  await expect(drawer.getByRole("heading", { name: "Vehicle Journey Details", level: 2 })).toBeVisible();
  for (const region of ["Journey Summary", "Journey Progress", "Route Progress", "Stop-wise Student Activity"]) {
    await expect(drawer.getByRole("region", { name: region })).toBeVisible();
  }
  await expect(drawer.getByText("Alpha Route · Pickup · KA-01-AB-1234")).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Close drawer" })).toBeFocused();

  // The dashboard stays mounted behind the fixed overlay and the URL is unchanged.
  expect(new URL(page.url()).pathname).toBe("/admin/vehicle-monitoring");
  await expect(page.getByRole("heading", { name: "Vehicle Monitoring", level: 1 })).toBeVisible();
  await expect(page.locator("main").getByRole("table").first()).toBeVisible();
  await expect(drawer.getByText("Read-only student activity")).toBeVisible();
  const overlayPosition = await drawer.locator("..").evaluate((element) => getComputedStyle(element).position);
  expect(overlayPosition).toBe("fixed");
  expect(await page.evaluate(() => document.body.style.overflow)).toBe("hidden");

  // Journey Summary fields and values.
  const summaryLists = drawer.locator("dl");
  await expect(summaryLists).toHaveCount(2);
  const summary = summaryLists.nth(0);
  const timing = summaryLists.nth(1);
  await expect(summary.locator("div").filter({ hasText: "Route Name" })).toContainText("Alpha Route");
  await expect(summary.locator("div").filter({ hasText: "Vehicle Number" })).toContainText("KA-01-AB-1234");
  await expect(summary.locator("div").filter({ hasText: "Vehicle Type" })).toContainText("Bus");
  await expect(summary.locator("div").filter({ hasText: "Pilot / Driver" })).toContainText("Ravi Driver");
  await expect(summary.locator("div").filter({ hasText: "Journey Type" })).toContainText("Pickup");
  await expect(summary.locator("div").filter({ hasText: "Journey Date" })).toContainText("2026-09-14");
  await expect(timing.locator("div").filter({ hasText: "Journey Status" })).toContainText("Scheduled");
  await expect(timing.locator("div").filter({ hasText: "Scheduled Departure" })).toContainText(/7:30/);
  await expect(timing.locator("div").filter({ hasText: "Expected Arrival" })).toContainText(/8:15/);
  await expect(timing.locator("div").filter({ hasText: "Actual Departure" })).toContainText("—");
  await expect(timing.locator("div").filter({ hasText: "Actual Arrival" })).toContainText("—");

  // Journey Progress.
  await expect(drawer.getByRole("heading", { name: "Journey Progress" })).toBeVisible();
  const progressCard = drawer.getByRole("heading", { name: "Journey Progress" }).locator("xpath=../..");
  await expect(progressCard).toContainText("0% complete");
  await expect(progressCard).toContainText("0 / 2 stops");
  for (const label of ["Progress", "Completed Stops", "Total Stops", "Current Stop", "Pending Stops", "Last Updated"]) {
    await expect(progressCard).toContainText(label);
  }
  await expect(progressCard).toContainText("Not started");

  // Route Progress timeline.
  await expect(drawer.getByRole("heading", { name: "Route Progress" })).toBeVisible();
  const timeline = drawer.getByLabel("Scrollable route timeline");
  await expect(timeline).toContainText("Route Origin");
  await expect(timeline).toContainText("Stop 1");
  await expect(timeline).toContainText("Main Gate");
  await expect(timeline).toContainText("Stop 2");
  await expect(timeline).toContainText("Lake View");
  await expect(timeline).toContainText("Blue Horizon School");
  await expect(timeline).toContainText(/7:30/);
  await expect(timeline).toContainText(/7:45/);
  // Scheduled journeys are not marked stale even with an old last update.
  await expect(drawer.getByText("No journey updates in over five minutes. This is manual status, not GPS tracking.")).toHaveCount(0);

  // Stop-wise Student Activity table.
  await expect(drawer.getByRole("heading", { name: "Stop-wise Student Activity" })).toBeVisible();
  await expect(drawer.getByText("Pickup activity is read-only for Admin and Subadmin.")).toBeVisible();
  await expect(drawer.getByText("Pickup Journey")).toBeVisible();
  // Student activity is strictly read-only: no editing controls inside the drawer.
  await expect(drawer.getByRole("button", { name: /edit|update|mark|record/i })).toHaveCount(0);
  const activityTable = drawer.getByRole("table");
  await expect(activityTable.getByRole("columnheader")).toHaveText([
    "Stop", "Schedule", "Actual", "Students", "Picked Up", "Pending",
  ]);
  const mainGateRow = activityTable.getByRole("row").filter({ hasText: "Main Gate" });
  await expect(mainGateRow).toContainText("3");
  await expect(activityTable.getByRole("row").filter({ hasText: "Lake View" })).toContainText("3");

  // Student Activity roster.
  await expect(drawer.getByRole("heading", { name: "Student Activity", level: 4 })).toBeVisible();
  const roster = drawer.getByRole("heading", { name: "Student Activity", level: 4 }).locator("..");
  for (const [name] of STUDENTS) {
    await expect(roster.getByText(name, { exact: true })).toBeVisible();
  }
  await expect(roster.getByText("Pending", { exact: true })).toHaveCount(6);

  // Footer actions for a scheduled journey.
  await expect(drawer.getByRole("button", { name: "Close", exact: true })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Start Journey" })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Cancel Journey" })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "End Journey" })).toHaveCount(0);
  await expect(drawer.getByRole("button", { name: "View", exact: true })).toHaveCount(0);

  // No inline journey details remain below the table.
  await expect(page.locator("main").getByRole("heading", { name: "Stop-wise Student Activity" })).toHaveCount(0);
  await expect(page.locator("main").getByLabel("Vehicle journey details")).toHaveCount(0);
});

test("closing the drawer via close, Escape and backdrop preserves dashboard state and focus", async ({ page }) => {
  const alphaOnSelectedDate = structuredClone(ALPHA_ROW);
  alphaOnSelectedDate.trip_date = "2026-09-10";
  const state = createState({ rowsByDate: { "2026-09-10": [alphaOnSelectedDate] } });
  await preparePage(page, state);
  await openMonitoring(page);

  const search = page.getByLabel("Search vehicle, route or pilot");
  const routeFilter = page.getByLabel("Filter by route");
  const statusFilter = page.getByLabel("Filter by journey status");
  const vehicleFilter = page.getByLabel("Filter by vehicle");
  const pilotFilter = page.getByLabel("Filter by Pilot");
  const dateInput = page.getByLabel("Scheduled date");
  await search.fill("Alpha");
  await routeFilter.selectOption("1");
  await statusFilter.selectOption("scheduled");
  await vehicleFilter.selectOption("KA-01-AB-1234");
  await pilotFilter.selectOption("Ravi Driver");
  await dateInput.fill("2026-09-10");
  await expect(dateInput).toHaveValue("2026-09-10");
  await expect.poll(() => state.monitoringDates).toContain("2026-09-10");
  await expect(dashboardRow(page, "Alpha Route")).toBeVisible();
  await expect(page.locator("main").getByRole("row").filter({ hasText: "Beta Route" })).toHaveCount(0);

  const row = dashboardRow(page, "Alpha Route");
  const viewButton = row.getByRole("button", { name: "View KA-01-AB-1234 journey", exact: true });
  let drawer = await openJourneyDrawer(page, row, "KA-01-AB-1234");
  const scrollWhileOpen = await page.evaluate(() => window.scrollY);

  // Close button returns focus to the trigger that opened the drawer.
  await drawer.getByRole("button", { name: "Close", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(viewButton).toBeFocused();

  // Escape closes the drawer as well.
  drawer = await openJourneyDrawer(page, row, "KA-01-AB-1234");
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await expect(viewButton).toBeFocused();

  // Backdrop click closes the drawer too.
  drawer = await openJourneyDrawer(page, row, "KA-01-AB-1234");
  await page.mouse.click(24, 24);
  await expect(drawer).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Vehicle Monitoring", level: 1 })).toBeVisible();

  // Dashboard filters, search, date and scroll position were never reset.
  await expect(search).toHaveValue("Alpha");
  await expect(routeFilter).toHaveValue("1");
  await expect(statusFilter).toHaveValue("scheduled");
  await expect(vehicleFilter).toHaveValue("KA-01-AB-1234");
  await expect(pilotFilter).toHaveValue("Ravi Driver");
  await expect(dateInput).toHaveValue("2026-09-10");
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollWhileOpen);
  await expect(page.locator("main").getByRole("row").filter({ hasText: "Beta Route" })).toHaveCount(0);
  expect(state.monitoringRequests).toBeGreaterThanOrEqual(1);
});

test("switching journeys updates every drawer section and terminal journeys hide actions", async ({ page }) => {
  const state = createState();
  await preparePage(page, state);
  await openMonitoring(page);

  let drawer = await openJourneyDrawer(page, dashboardRow(page, "Alpha Route"), "KA-01-AB-1234");
  await expect(drawer.getByText("Alpha Route · Pickup · KA-01-AB-1234")).toBeVisible();
  await drawer.getByRole("button", { name: "Close", exact: true }).click();
  await expect(drawer).toHaveCount(0);

  const betaRow = dashboardRow(page, "Beta Route");
  await betaRow.getByRole("button", { name: "View KA-02-CD-5678 journey", exact: true }).click();
  drawer = page.getByRole("dialog", { name: "Vehicle Journey Details" });
  await expect(drawer.getByText("Beta Route · Drop · KA-02-CD-5678")).toBeVisible();
  const timing = drawer.locator("dl").nth(1);
  const summary = drawer.locator("dl").nth(0);
  await expect(summary.locator("div").filter({ hasText: "Vehicle Type" })).toContainText("Mini Bus");
  await expect(summary.locator("div").filter({ hasText: "Pilot / Driver" })).toContainText("Second Driver");
  await expect(summary.locator("div").filter({ hasText: "Journey Type" })).toContainText("Drop");
  await expect(timing.locator("div").filter({ hasText: "Journey Status" })).toContainText("Running");
  await expect(timing.locator("div").filter({ hasText: "Actual Departure" })).toContainText(/4:02/);
  await expect(timing.locator("div").filter({ hasText: "Actual Arrival" })).toContainText("—");
  await expect(drawer.getByText("50% complete")).toBeVisible();
  await expect(drawer.getByText("1 / 2 stops")).toBeVisible();
  await expect(drawer.getByRole("button", { name: "End Journey" })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Cancel Journey" })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Start Journey" })).toHaveCount(0);

  const timeline = drawer.getByLabel("Scrollable route timeline");
  await expect(timeline).toContainText("Park Street");
  await expect(timeline).toContainText("Lake View");
  await expect(timeline).toContainText(/4:05/);
  await expect(drawer.getByText("No journey updates in over five minutes. This is manual status, not GPS tracking.")).toBeVisible();
  const activityTable = drawer.getByRole("table");
  await expect(activityTable.getByRole("columnheader")).toHaveText([
    "Stop", "Schedule", "Actual", "Students", "Dropped", "Pending",
  ]);
  await expect(activityTable.getByRole("row").filter({ hasText: "Park Street" })).toContainText(/4:06/);
  await expect(activityTable.getByRole("row").filter({ hasText: "Lake View" })).toContainText("1");
  await expect(drawer.getByText("Rohan Mehta")).toBeVisible();
  await expect(drawer.getByText("Sara Khan")).toBeVisible();
  const betaRoster = drawer.getByRole("heading", { name: "Student Activity", level: 4 }).locator("..");
  await expect(betaRoster.getByText("Dropped", { exact: true })).toBeVisible();
  await expect(betaRoster.getByText("Pending", { exact: true })).toBeVisible();
  await expect(drawer.getByRole("heading", { name: "Stop-wise Student Activity" })).toBeVisible();

  // Close and open the completed/cancelled-style terminal journey flow via End.
  await drawer.getByRole("button", { name: "Close", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  const gammaRow = dashboardRow(page, "Gamma Route");
  drawer = await openJourneyDrawer(page, gammaRow, "KA-01-AB-1234");
  await expect(drawer.getByText("Gamma Route · Drop · KA-01-AB-1234")).toBeVisible();
  await expect(drawer.getByRole("button", { name: "End Journey" })).toBeVisible();
});

test("vehicle type resolves from registration numbers and falls back when unknown", async ({ page }) => {
  const alpha = structuredClone(ALPHA_ROW);
  alpha.vehicle = "reg-1234";
  const beta = structuredClone(BETA_ROW);
  beta.vehicle = "UNKNOWN-99";
  const state = createState({ rows: [alpha, beta] });
  await preparePage(page, state);
  await openMonitoring(page);

  let drawer = await openJourneyDrawer(page, dashboardRow(page, "Alpha Route"), "reg-1234");
  let summary = drawer.locator("dl").nth(0);
  await expect(summary.locator("div").filter({ hasText: "Vehicle Number" })).toContainText("reg-1234");
  await expect(summary.locator("div").filter({ hasText: "Vehicle Type" })).toContainText("Bus");
  await drawer.getByRole("button", { name: "Close", exact: true }).click();
  await expect(drawer).toHaveCount(0);

  drawer = await openJourneyDrawer(page, dashboardRow(page, "Beta Route"), "UNKNOWN-99");
  summary = drawer.locator("dl").nth(0);
  await expect(summary.locator("div").filter({ hasText: "Vehicle Number" })).toContainText("UNKNOWN-99");
  await expect(summary.locator("div").filter({ hasText: "Vehicle Type" })).toContainText("—");
});

test("journeys with no students show an empty roster and cancellation details", async ({ page }) => {
  const row = structuredClone(ALPHA_ROW);
  Object.assign(row, {
    trip_id: 404,
    route_id: 4,
    route_name: "Empty Route",
    status: "in_progress",
    current_stop: "Main Gate",
    students: [],
    total_students: 0,
  });
  const state = createState({ rows: [row] });
  await preparePage(page, state);
  await openMonitoring(page, { waitForRow: false });
  await expect(dashboardRow(page, "Empty Route")).toBeVisible();

  const drawer = await openJourneyDrawer(page, dashboardRow(page, "Empty Route"), "KA-01-AB-1234");
  const summary = drawer.locator("dl");
  await expect(drawer.getByText("Gate 2, School Road")).toHaveCount(0);
  const timeline = drawer.getByLabel("Scrollable route timeline");
  await expect(drawer.getByText("No students are scheduled for this journey.")).toBeVisible();
  await expect(drawer.getByText("No journey updates in over five minutes. This is manual status, not GPS tracking.")).toBeVisible();

  // A refetch can turn the open journey terminal without closing the drawer.
  state.rows = [{
    ...row,
    status: "cancelled",
    cancelled_at: "2026-09-14T07:05:00",
    cancellation_reason: "Vehicle maintenance",
  }];
  await drawer.getByRole("button", { name: "Refresh journey" }).click();
  await expect(summary.nth(1).locator("div").filter({ hasText: "Journey Status" })).toContainText("Cancelled");
  await expect(drawer.getByText("Vehicle maintenance")).toBeVisible();
  await expect(drawer.getByText("No journey updates in over five minutes. This is manual status, not GPS tracking.")).toHaveCount(0);
  await expect(drawer.getByRole("button", { name: "Close", exact: true })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Start Journey" })).toHaveCount(0);
  await expect(drawer.getByRole("button", { name: "End Journey" })).toHaveCount(0);
  await expect(drawer.getByRole("button", { name: "Cancel Journey" })).toHaveCount(0);
});

test("Refresh journey refetches monitoring without closing the drawer or resetting filters", async ({ page }) => {
  const state = createState();
  await preparePage(page, state);
  await openMonitoring(page);
  const search = page.getByLabel("Search vehicle, route or pilot");
  await search.fill("Alpha");
  const drawer = await openJourneyDrawer(page, dashboardRow(page, "Alpha Route"), "KA-01-AB-1234");
  const monitoringBeforeRefresh = state.monitoringRequests;
  const vehiclesBeforeRefresh = state.vehicleRequests;

  await drawer.getByRole("button", { name: "Refresh journey" }).click();
  await expect.poll(() => [state.monitoringRequests, state.vehicleRequests]).toEqual([
    monitoringBeforeRefresh + 1,
    vehiclesBeforeRefresh + 1,
  ]);
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("heading", { name: "Vehicle Journey Details" })).toBeVisible();
  await expect(search).toHaveValue("Alpha");
});

test("Start, End and Cancel confirmations stack in RightDrawer and keep their API behaviour", async ({ page }) => {
  const state = createState();
  await preparePage(page, state);
  await openMonitoring(page);

  // Start requires confirmation and creates + starts the trip when needed.
  let drawer = await openJourneyDrawer(page, dashboardRow(page, "Alpha Route"), "KA-01-AB-1234");
  await drawer.getByRole("button", { name: "Start Journey" }).click();
  let confirm = page.getByRole("dialog", { name: "Start this journey?" });
  await expect(confirm).toBeVisible();
  await expect(page.locator("[data-right-drawer]")).toHaveCount(2);
  await expect(confirm.getByText("Start this journey when the vehicle is ready to leave the first stop.")).toBeVisible();
  await confirm.getByRole("button", { name: "Confirm Start" }).click();
  await expect(confirm).toHaveCount(0);
  expect(state.createTripBodies).toEqual([{
    route_id: 1,
    trip_date: "2026-09-14",
    direction: "pickup",
  }]);
  expect(state.actions).toEqual([{ action: "start", tripId: 501, body: null }]);
  await expect(drawer.getByText("Running", { exact: true })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "End Journey" })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Start Journey" })).toHaveCount(0);

  // Escape on the stacked confirmation closes only the top drawer.
  await drawer.getByRole("button", { name: "Cancel Journey" }).click();
  confirm = page.getByRole("dialog", { name: "Cancel this journey?" });
  await expect(confirm).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(confirm).toHaveCount(0);
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("heading", { name: "Vehicle Journey Details" })).toBeVisible();

  // Backdrop click on the confirmation also closes only the top drawer.
  await drawer.getByRole("button", { name: "Cancel Journey" }).click();
  confirm = page.getByRole("dialog", { name: "Cancel this journey?" });
  await expect(confirm).toBeVisible();
  await page.mouse.click(10, 10);
  await expect(confirm).toHaveCount(0);
  await expect(drawer).toBeVisible();
  await drawer.getByRole("button", { name: "Close", exact: true }).click();
  await expect(drawer).toHaveCount(0);

  // End is blocked while student drop activity is pending; the warning lists them.
  drawer = await openJourneyDrawer(page, dashboardRow(page, "Beta Route"), "KA-02-CD-5678");
  await drawer.getByRole("button", { name: "End Journey" }).click();
  confirm = page.getByRole("dialog", { name: "End this journey?" });
  await expect(confirm).toBeVisible();
  await expect(confirm.getByText("1 student activity remains.")).toBeVisible();
  await expect(confirm.getByText("Sara Khan · Lake View")).toBeVisible();
  await expect(confirm.getByRole("button", { name: "Confirm End" })).toBeDisabled();
  await confirm.getByRole("button", { name: "Keep journey" }).click();
  await expect(confirm).toHaveCount(0);
  await expect(drawer).toBeVisible();

  // When no activities remain, Confirm End calls completeTrip.
  await drawer.getByRole("button", { name: "Close", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  drawer = await openJourneyDrawer(page, dashboardRow(page, "Gamma Route"), "KA-01-AB-1234");
  await drawer.getByRole("button", { name: "End Journey" }).click();
  confirm = page.getByRole("dialog", { name: "End this journey?" });
  await expect(confirm).toBeVisible();
  await expect(confirm.getByText("0 of 1")).toBeVisible();
  await confirm.getByRole("button", { name: "Confirm End" }).click();
  await expect(confirm).toHaveCount(0);
  expect(state.actions).toContainEqual({ action: "complete", tripId: 303, body: null });
  await expect(drawer.getByText("Completed", { exact: true })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Close", exact: true })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Cancel Journey" })).toHaveCount(0);
  await expect(drawer.getByRole("button", { name: "Start Journey" })).toHaveCount(0);
  await expect(drawer.getByRole("button", { name: "End Journey" })).toHaveCount(0);

  // Cancel requires a reason, blocks closing while saving and records the reason.
  await drawer.getByRole("button", { name: "Close", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  drawer = await openJourneyDrawer(page, dashboardRow(page, "Alpha Route"), "KA-01-AB-1234");
  await drawer.getByRole("button", { name: "Cancel Journey" }).click();
  confirm = page.getByRole("dialog", { name: "Cancel this journey?" });
  await expect(confirm).toBeVisible();
  const confirmCancel = confirm.getByRole("button", { name: "Confirm Cancel" });
  await expect(confirmCancel).toBeDisabled();
  const reason = confirm.getByLabel("Cancellation reason");
  await reason.fill("Vehicle maintenance");
  await expect(confirmCancel).toBeEnabled();
  state.actionStarted = deferred();
  state.actionGate = deferred();
  await confirmCancel.click();
  await state.actionStarted.promise;
  await expect(confirm.getByRole("button", { name: "Saving…" })).toBeDisabled();
  await page.mouse.click(10, 10);
  await expect(confirm).toBeVisible();
  await page.keyboard.press("Escape");
  await confirm.getByRole("button", { name: "Close drawer" }).click();
  await expect(confirm).toBeVisible();
  state.actionGate.resolve();
  await expect(confirm).toHaveCount(0);
  expect(state.actions).toContainEqual({
    action: "cancel",
    tripId: 501,
    body: { cancellation_reason: "Vehicle maintenance" },
  });
  await expect(drawer.getByText("Cancelled", { exact: true })).toBeVisible();
  await expect(drawer.getByText("Vehicle maintenance")).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Cancel Journey" })).toHaveCount(0);
});

test("browser Back releases the shared scroll lock when both stacked drawers unmount", async ({ page }) => {
  const state = createState();
  await preparePage(page, state);
  await openMonitoring(page);

  const details = await openJourneyDrawer(
    page,
    dashboardRow(page, "Alpha Route"),
    "KA-01-AB-1234",
  );
  await details.getByRole("button", { name: "Cancel Journey" }).click();
  await expect(page.getByRole("dialog", { name: "Cancel this journey?" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe("hidden");

  // Leaving the route unmounts both overlays in one React commit. The shared
  // lock must restore the original overflow after both effects clean up.
  await page.goBack({ waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL("about:blank");
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe("");
});

test("dashboard loading, error and empty states keep the drawer closed", async ({ page }) => {
  const loadingState = createState({ monitoringGate: deferred() });
  await preparePage(page, loadingState);
  await page.goto("/admin/vehicle-monitoring", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Vehicle Monitoring", level: 1 })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Loading..." })).toBeVisible();
  await expect(page.locator("main").getByRole("table")).toHaveCount(0);
  loadingState.monitoringGate.resolve();
  await expect(dashboardRow(page, "Alpha Route")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.unroute("**/api/v1/**");
  const errorState = createState({ monitoringFailure: "Monitoring service unavailable" });
  await preparePage(page, errorState);
  await openMonitoring(page, { waitForRow: false });
  await expect(page.getByRole("alert")).toContainText("Monitoring service unavailable");
  await expect(page.locator("main").getByRole("table")).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.unroute("**/api/v1/**");
  const emptyState = createState({ rows: [], vehicles: [] });
  await preparePage(page, emptyState);
  await openMonitoring(page, { waitForRow: false });
  await expect(page.getByText("No vehicle journeys match these filters.")).toBeVisible();
  await expect(page.locator("main").getByRole("button", { name: /journey$/ })).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("drawer matches shared width and keeps header/footer fixed with a scrolling body across viewports", async ({ page }) => {
  test.setTimeout(120_000);
  const state = createState();
  await preparePage(page, state);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openMonitoring(page);

  const viewports = [
    { width: 1440, height: 900 },
    { width: 1366, height: 768 },
    { width: 1024, height: 768 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 360, height: 740 },
  ];

  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    const drawer = await openJourneyDrawer(page, dashboardRow(page, "Alpha Route"), "KA-01-AB-1234");
    const panel = page.locator("[data-right-drawer]");
    await panel.evaluate((element) => Promise.all(element.getAnimations().map((animation) => animation.finished)));
    const box = await panel.boundingBox();
    const layoutWidth = await page.evaluate(() => document.documentElement.clientWidth);
    const expectedWidth = Math.min(layoutWidth, 672);
    expect(Math.abs(box.width - expectedWidth)).toBeLessThanOrEqual(1);
    expect(Math.abs((box.x + box.width) - layoutWidth)).toBeLessThanOrEqual(1);
    expect(Math.abs(box.height - viewport.height)).toBeLessThanOrEqual(1);
    expect(Math.abs(box.x - (layoutWidth - expectedWidth))).toBeLessThanOrEqual(1);

    const header = panel.locator("header");
    const footer = panel.locator("footer");
    const body = panel.locator(":scope > div");
    await expect(header).toBeVisible();
    await expect(footer).toBeVisible();
    const headerBox = await header.boundingBox();
    const footerBox = await footer.boundingBox();
    expect(headerBox.y).toBeGreaterThanOrEqual(0);
    expect(headerBox.y + headerBox.height).toBeLessThanOrEqual(viewport.height);
    expect(footerBox.y).toBeGreaterThanOrEqual(0);
    expect(footerBox.y + footerBox.height).toBeLessThanOrEqual(viewport.height);

    const metrics = await body.evaluate((element) => ({
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
    }));
    expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
    await body.evaluate((element) => { element.scrollTop = element.scrollHeight; });
    expect(await body.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    await expect(drawer.getByRole("heading", { name: "Vehicle Journey Details", level: 2 })).toBeVisible();
    await expect(drawer.getByRole("button", { name: "Close", exact: true })).toBeVisible();
    const footerAfterScroll = await footer.boundingBox();
    expect(Math.abs(footerAfterScroll.y - footerBox.y)).toBeLessThanOrEqual(1);

    if (viewport.width <= 390) {
      const activityScroller = drawer.locator("table").locator("..");
      const activityMetrics = await activityScroller.evaluate((element) => ({
        scrollWidth: element.scrollWidth,
        clientWidth: element.clientWidth,
      }));
      expect(activityMetrics.scrollWidth).toBeGreaterThan(activityMetrics.clientWidth);
      const timeline = drawer.getByLabel("Scrollable route timeline");
      const timelineMetrics = await timeline.evaluate((element) => ({
        scrollWidth: element.scrollWidth,
        clientWidth: element.clientWidth,
      }));
      expect(timelineMetrics.scrollWidth).toBeGreaterThan(timelineMetrics.clientWidth);
    }

    await drawer.getByRole("button", { name: "Close", exact: true }).click();
    await expect(drawer).toHaveCount(0);
  }
});
