import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { normalizeTripList, resolveTripRoster } from "../src/utils/tripHistory.js";
import { buildTripAuditEvents, tripActivityLabels } from "../src/utils/adminTripHistory.js";

const source = (file) => fs.readFileSync(path.resolve(file), "utf8");

test("trip list normalization accepts arrays and supported paginated response shapes", () => {
  const trips = [{ trip_id: 1 }, { trip_id: 2 }];

  assert.deepEqual(normalizeTripList(trips), trips);
  assert.deepEqual(normalizeTripList({ items: trips, total: 2 }), trips);
  assert.deepEqual(normalizeTripList({ data: trips }), trips);
  assert.deepEqual(normalizeTripList(null), []);
  assert.deepEqual(normalizeTripList({ items: null }), []);
});

test("trip detail prefers historical snapshots and explicitly maps legacy route roster", () => {
  const snapshot = {
    student_id: 4,
    student_name: "Aarav Rao",
    boarding_status: "did_not_board",
    drop_status: "pending",
  };
  const routeStudents = [
    { student_id: 1, student_name: "Anika Rao", status: "picked" },
    { student_id: 2, student_name: "Dev Rao", status: "dropped" },
    { student_id: 3, student_name: "Mira Rao", status: "pending" },
  ];

  assert.deepEqual(resolveTripRoster([snapshot], routeStudents), {
    students: [snapshot],
    isCurrentRouteRoster: false,
  });
  assert.deepEqual(resolveTripRoster([], routeStudents), {
    students: [
      {
        student_id: 1,
        student_name: "Anika Rao",
        boarding_status: "picked",
        drop_status: "pending",
        boarding_at: null,
        drop_at: null,
        boarding_stop_id: null,
        drop_stop_id: null,
      },
      {
        student_id: 2,
        student_name: "Dev Rao",
        boarding_status: "picked",
        drop_status: "dropped",
        boarding_at: null,
        drop_at: null,
        boarding_stop_id: null,
        drop_stop_id: null,
      },
      {
        student_id: 3,
        student_name: "Mira Rao",
        boarding_status: "pending",
        drop_status: "pending",
        boarding_at: null,
        drop_at: null,
        boarding_stop_id: null,
        drop_stop_id: null,
      },
    ],
    isCurrentRouteRoster: true,
  });
  assert.deepEqual(resolveTripRoster([], []), {
    students: [],
    isCurrentRouteRoster: false,
  });
});

test("pilot trips page renders summary tiles, filters, and a trip table that opens a drawer", () => {
  const page = source("src/pages/pilot/PilotTrips.jsx");
  const styles = source("src/pages/pilot/PilotTrips.module.css");

  assert.match(page, /const items = normalizeTripList\(listData\)/);
  assert.match(page, /const filtered = useMemo\(/);
  assert.match(page, /const stats = useMemo\(/);
  assert.match(page, /Search by route or vehicle/);
  assert.match(page, /All Routes/);
  assert.match(page, /All Types/);
  assert.match(page, /All Statuses/);
  assert.match(page, /Custom range/);
  assert.match(page, /<th scope="col">Start – End<\/th>/);
  assert.match(page, /<th scope="col">Duration<\/th>/);
  assert.match(page, /<th scope="col">Status<\/th>/);
  assert.match(page, /<th scope="col">Action<\/th>/);
  assert.match(page, /\{openTrip && \([\s\S]*?<PilotTripDetails trip=\{openTrip\} \/>/);
  assert.match(page, /tripsApi\.getMyTripDetails\(trip\.trip_id\)/);
  assert.match(page, /transportApi\.listStops\(trip\.route_id\)/);
  assert.match(page, /transportApi\.listRouteStudents\(trip\.route_id\)/);
  assert.match(page, /isCurrentRouteRoster/);
  assert.match(page, /not a historical snapshot/);
  assert.match(page, /Stops &amp; Timing/);
  assert.match(page, /Student Activity/);
  assert.match(page, /STUDENTS \(\{students\.length\} EXPECTED · \{boarded\} BOARDED · \{absentOrMissing\} ABSENT\/MISSING\)/);
  assert.match(page, /aria-label="Stop logged"/);
  assert.match(page, /student\.boarding_at/);
  assert.match(page, /student\.drop_at/);
  assert.match(page, /student\.boarding_stop_name/);
  assert.match(page, /student\.drop_stop_name/);
  assert.match(page, /details\.driver_name/);
  assert.match(page, /stopCount/);
  assert.match(styles, /\.expandedDetails\s*\{[^}]*background:\s*#f8fbfc/s);
  assert.match(styles, /\.detailsTableWrap\s*\{[^}]*overflow-x:\s*auto/s);
  assert.match(styles, /\.drawerPanel\s*\{[^}]*position:\s*fixed/s);
  assert.match(styles, /\.stopStepper\s*\{/);
  assert.match(styles, /\.stats\s*\{[^}]*grid/s);
  assert.match(styles, /\.table\s*\{/);
  assert.match(page, /<Pagination \{\.\.\.pager\} className=\{styles\.tripPager\} label="trips" \/>/);
  assert.match(styles, /\.tripPager\s*\{/);
  assert.match(styles, /\.tripPager :global\(\.pager-num\.is-active\)/);
  assert.doesNotMatch(page, /Refresh/);
});

test("parent trip history renders normalized records and pickup/drop details", () => {
  const page = source("src/pages/parent/ParentTripHistory.jsx");
  const styles = source("src/pages/parent/ParentTripHistory.module.css");

  assert.match(page, /const trips = normalizeTripList\(data\)/);
  assert.match(page, /tripsApi\.getChildTripHistory\(selectedChild\.student_id/);
  assert.match(page, /trip\.boarding_stop_name/);
  assert.match(page, /trip\.boarding_status/);
  assert.match(page, /trip\.drop_stop_name/);
  assert.match(page, /trip\.drop_status/);
  assert.match(page, /outcomeTone\(trip\.boarding_status\)/);
  assert.match(page, /outcomeTone\(trip\.drop_status\)/);
  assert.match(page, /value === "picked" \|\| value === "dropped"/);
  assert.match(page, /value === "did_not_board" \|\| value === "drop_not_recorded"/);
  assert.match(styles, /\.tripItem\s*\{[^}]*background:\s*var\(--color-surface\)/s);
  assert.match(styles, /\.detailPanel\s*\{[^}]*background:\s*var\(--color-neutral-0\)/s);
  assert.match(styles, /\.rangeChip\[data-selected="true"\]\s*\{[^}]*background:\s*var\(--color-primary\)[^}]*color:\s*var\(--color-text-on-dark\)/s);
  assert.match(styles, /\.outcomeSuccess\s*\{[^}]*color:\s*var\(--color-success\)/s);
  assert.match(styles, /\.outcomeMissed\s*\{[^}]*color:\s*var\(--color-danger-strong\)/s);
  assert.match(styles, /@media \(max-width:\s*40rem\)[\s\S]*?\.tripRow\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s*auto/s);
});

test("admin trip history exposes paginated summaries and detailed recorded activity", () => {
  const page = source("src/pages/admin/AdminTripHistory.jsx");
  const styles = source("src/pages/admin/AdminTripHistory.module.css");

  assert.match(page, /<TripDetails[\s\S]*?trip=\{selectedTrip\}/);
  assert.match(page, /<h3>Route progress<\/h3>/);
  assert.match(page, /academicsApi\.listClasses\(\)/);
  assert.match(page, /isCurrentRouteRoster/);
  assert.match(page, /not a historical snapshot/);
  assert.match(page, /student_name \|\| `Student #/);
  assert.match(page, /transportApi\.listAdminTrips\(params\)/);
  assert.match(page, /page_size:\s*pageSize/);
  assert.match(page, /transportApi\.listRouteStudents\(trip\.route_id\)/);
  assert.match(page, /buildTripAuditEvents\(details\)/);
  assert.match(page, /stop_progress/);
  assert.match(page, /Apply filters/);
  assert.match(page, /aria-label="Rows per page"/);
  assert.match(page, /aria-label="Trip summary"/);
  assert.match(page, /Student Activity \(\{students\.length\}\)/);
  assert.match(page, /Journey Events \(\{events\.length\}\)/);
  assert.match(styles, /\.drawerOverlay \.detailDrawer\s*\{[^}]*width:\s*min\(26rem,\s*100vw\)/s);
  assert.match(styles, /\.drawerOverlay \.detailDrawer\s*\{[^}]*height:\s*100dvh/s);
  assert.match(styles, /\.detailTab\[aria-selected="true"\]/);
  assert.match(styles, /\.drawerOverlay\.drawerOverlay\s*\{[^}]*position:\s*fixed/s);
  assert.match(styles, /\.routeTimeline\s*\{[^}]*overflow-x:\s*auto/s);
  assert.match(styles, /\.studentTableWrap\s*\{[^}]*overflow-x:\s*auto/s);
  assert.match(styles, /@media \(max-width:\s*40rem\)[\s\S]*?\.filterForm\s*\{[^}]*display:\s*none/s);
});

test("admin trip activity keeps missing pickup and drop outcomes distinct", () => {
  assert.deepEqual(tripActivityLabels({
    direction: "pickup",
    boarded_count: 2,
    did_not_board_count: 1,
    pending_pickup_count: 1,
    dropped_count: 1,
    drop_not_recorded_count: 1,
    pending_drop_count: 2,
  }), {
    pickup: ["2 boarded", "1 not boarded", "1 pickup pending"],
    drop: [],
  });
  assert.deepEqual(tripActivityLabels({
    direction: "drop",
    dropped_count: 1,
    drop_not_recorded_count: 1,
    pending_drop_count: 2,
  }), {
    pickup: [],
    drop: ["1 dropped", "1 drop not recorded", "2 drop pending"],
  });
});

test("admin trip audit events use persisted timestamps and leave absent times unspecified", () => {
  const events = buildTripAuditEvents({
    status: "cancelled",
    started_at: "2026-09-01T07:30:00",
    cancelled_at: "2026-09-01T08:00:00",
    cancelled_by: 10,
    students: [
      { student_id: 1, student_name: "Aarav", boarding_status: "picked", boarding_at: "2026-09-01T07:40:00", drop_status: "pending" },
      { student_id: 2, student_name: "Anika", boarding_status: "did_not_board", drop_status: "pending" },
    ],
  });

  assert.deepEqual(events.map(({ type }) => type), [
    "Journey started",
    "Aarav boarded",
    "Journey cancelled",
  ]);
  assert.equal(events[2].actor, "User #10");
  assert.ok(events.every((event) => event.timestamp instanceof Date));
});
