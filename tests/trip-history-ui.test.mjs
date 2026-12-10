import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { normalizeTripList, resolveTripRoster } from "../src/utils/tripHistory.js";
import { buildTripAuditEvents, tripActivityLabels } from "../src/utils/adminTripHistory.js";
import {
  DEFAULT_FILTERS,
  boardingOutcome,
  buildJourneyTimeline,
  buildTripSummary,
  csvRowsForTrips,
  defaultYearId,
  dropOutcome,
  groupTripsByDate,
  matchesTripFilters,
  outcomeMeta,
  rangeBounds,
  sortTrips,
  tripInRange,
  tripInYear,
  yearOptionsFromApi,
} from "../src/utils/parentTripHistory.js";
import { jsPDF } from "jspdf";
import { buildTripHistoryPdfModel, downloadTripHistoryPdf } from "../src/utils/tripHistoryPdf.js";
import { csvCell } from "../src/utils/csv.js";
import { getUnicodeFontFamily, registerUnicodeFont } from "../src/utils/loadUnicodeFont.js";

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
  assert.match(page, /<Pagination \{\.\.\.pager\} label="trips" \/>/);
  assert.doesNotMatch(styles, /\.tripPager/);
  assert.doesNotMatch(page, /Refresh/);
});

test("parent trip history keeps the Transport History contract", () => {
  const page = source("src/pages/parent/ParentTripHistory.jsx");
  const styles = source("src/pages/parent/ParentTripHistory.module.css");
  const leave = source("src/pages/parent/ParentLeave.jsx");
  const leaveStyles = source("src/pages/parent/ParentLeave.module.css");

  assert.ok(page.includes('title="Transport History"'));
  assert.ok(
    page.includes(
      `subtitle="View your child's previous school journeys and pickup/drop records."`
    )
  );

  for (const label of [
    "Total Trips",
    "Completed Trips",
    "Successfully Boarded",
    "Missed / Not Boarded",
  ]) {
    assert.ok(page.includes(`label="${label}"`), `${label} summary card is required`);
  }

  assert.ok(page.includes("Academic Year"));
  assert.ok(page.includes("Last updated"));

  for (const label of ["Last 7 Days", "Last 30 Days", "Last 90 Days", "Custom Range"]) {
    assert.ok(page.includes(`label: "${label}"`), `${label} range is required`);
  }

  for (const label of [
    "Trip Type",
    "Trip Status",
    "Pickup Outcome",
    "Drop Outcome",
    "Apply Filters",
    "Clear Filters",
  ]) {
    assert.ok(page.includes(label), `${label} control is required`);
  }

  assert.ok(page.includes("Newest First"));
  assert.ok(page.includes("Oldest First"));
  assert.ok(page.includes("Export"));
  assert.ok(page.includes("CSV"));
  assert.ok(page.includes("PDF"));
  assert.ok(page.includes("View Details"));
});

test("parent trip history reads real records from the parent endpoints", () => {
  const page = source("src/pages/parent/ParentTripHistory.jsx");

  assert.match(page, /tripsApi\.getChildTripHistory\(activeStudentId, \{/);
  assert.match(page, /studentId: activeStudentId, trips: normalizeTripList\(result\)/);
  assert.match(
    page,
    /historyData\?\.studentId === activeStudentId \? historyData\.trips : \[\]/
  );
  assert.match(page, /include_active: true/);
  assert.match(page, /tripsApi\.getChildTripDetails\(student\.student_id, trip\.trip_id\)/);
  assert.match(page, /trip\.boarding_stop_name/);
  assert.match(page, /boardingOutcome\(trip\)/);
  assert.match(page, /trip\.drop_stop_name/);
  assert.match(page, /dropOutcome\(trip\)/);
  assert.match(page, /scheduledStartValue\(trip\)/);
  assert.match(page, /scheduledEndValue\(trip\)/);
  assert.match(page, /buildJourneyTimeline\(detail\)/);
});

test("parent trip history fixes review findings without inventing data", () => {
  const page = source("src/pages/parent/ParentTripHistory.jsx");
  const scheduleUtils = source("src/utils/parentTripHistory.js");

  // Schedules use whichever keys the transport API actually returned.
  assert.match(page, /tripScheduleRange\(trip\)/);
  assert.match(page, /formatClock\(tripScheduledMoment\(trip\)\)/);
  assert.match(scheduleUtils, /trip\?\.scheduled_pickup_at/);
  assert.match(scheduleUtils, /trip\?\.scheduled_drop_at/);
  // A drop row reports the scheduled drop, not the journey start.
  assert.match(
    page,
    /return trip\?\.direction === "drop" \? end \|\| start : start \|\| end;/
  );

  // An unrecorded outcome matches "Not Recorded", regardless of key name.
  assert.match(page, /const expected = filter === "pending" \? "not_recorded" : filter;/);
  assert.match(page, /outcomeMeta\("pickup", boardingOutcome\(trip\)\)\.filterKey/);
  assert.match(page, /outcomeMeta\("drop", dropOutcome\(trip\)\)\.filterKey/);

  // The shared range helper counts both endpoints inclusively.
  assert.match(page, /resolveRangeBounds\(filters\)/);
  assert.match(scheduleUtils, /daysAgoIso\(preset\.days - 1, now\)/);

  // "All years" clears the previous academic year's automatic dates.
  assert.match(page, /from: fetchFrom,\s*to: todayIso\(\),/);

  // Timeline order comes from recorded timestamps, not a fixed stop block.
  assert.doesNotMatch(page, /for \(const stop of detail\.stop_progress \|\| \[\]\)/);
  assert.match(page, /return buildJourneyTimeline\(detail\)\.map\(/);
  assert.match(scheduleUtils, /orderJourneyEvents\(events, parseCalendarDate\(tripDateIso\(trip\)\)\)/);

  // Changing children clears both date states without touching other filters.
  assert.match(page, /year: EMPTY_FILTERS\.year,\s*rangeKey: EMPTY_FILTERS\.rangeKey,\s*from: "",\s*to: "",/);
  assert.match(page, /setDraft\(resetDates\);\s*setFilters\(resetDates\);/);
  assert.match(page, /\}, \[selectedChild\?\.student_id\]\);/);

  // Display, summary, detail cards and exports use the same alias-aware reads.
  assert.match(page, /const status = dropOutcome\(trip\);/);
  assert.match(page, /label: dropLabel\(status\)/);
  assert.match(page, /pickupLabel: boardingLabel\(boardingOutcome\(trip\)\)/);
  assert.match(page, /dropLabel: dropLabel\(dropOutcome\(trip\)\)/);
  assert.match(page, /boardingOutcome\(trip\) === "picked"/);
  assert.match(page, /dropOutcome\(trip\) === "drop_not_recorded"/);
  assert.match(page, /label={boardingLabel\(boardingOutcome\(detail\)\)}/);
  assert.match(page, /label={dropLabel\(dropOutcome\(detail\)\)}/);
  assert.doesNotMatch(page, /trip\.boarding_status/);
  assert.doesNotMatch(page, /trip\.drop_status/);
  assert.doesNotMatch(page, /detail\.boarding_status/);
  assert.doesNotMatch(page, /detail\.drop_status/);
});

test("parent trip outcomes distinguish success, explicit misses and unrecorded data", () => {
  const page = source("src/pages/parent/ParentTripHistory.jsx");

  // Success is green, an explicit miss is red, and a missing outcome is grey -
  // never red. A pending outcome means "not recorded", not "failed".
  assert.match(page, /function boardingTone\(status\) \{\s*if \(status === "picked"\) return "success";\s*if \(status === "did_not_board"\) return "danger";\s*return "muted";/s);
  assert.match(page, /function dropTone\(status\) \{\s*if \(status === "dropped"\) return "success";\s*if \(status === "drop_not_recorded"\) return "danger";\s*return "muted";/s);
  assert.match(page, /function statusTone\(status\) \{\s*if \(status === "completed"\) return "success";\s*if \(status === "in_progress"\) return "warning";\s*return "muted";/s);
  assert.match(page, /picked: "Boarded"/);
  assert.match(page, /pending: "Not Recorded"/);
});

test("parent trip drawer is honest about data the transport service does not store", () => {
  const page = source("src/pages/parent/ParentTripHistory.jsx");

  for (const section of [
    "Student Information",
    "Transport Information",
    "Journey Timeline",
    "Pickup / Drop Outcome",
    "Remarks",
  ]) {
    assert.ok(page.includes(section), `${section} section is required`);
  }

  assert.ok(page.includes("No pilot remarks recorded."));
  assert.ok(page.includes("No administrator remarks recorded."));
  assert.ok(page.includes("No transport incident recorded."));
  assert.ok(page.includes("detail.cancellation_reason"));
  assert.ok(page.includes('title="Trip Details"'));
  assert.ok(page.includes("Detailed information about this journey."));
});

test("parent trip history reuses the shared drawer and responsive layout", () => {
  const page = source("src/pages/parent/ParentTripHistory.jsx");
  const styles = source("src/pages/parent/ParentTripHistory.module.css");

  assert.ok(page.includes('import SideDrawer from "../../components/ui/SideDrawer"'));
  assert.ok(page.includes("<SideDrawer"));
  assert.doesNotMatch(page, /role="dialog"/);

  assert.match(styles, /\.summaryGrid\s*\{[^}]*grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/s);
  assert.match(styles, /@media \(max-width:\s*64rem\)[\s\S]*?\.summaryGrid\s*\{[^}]*repeat\(2,/s);
  assert.match(styles, /@media \(max-width:\s*40rem\)[\s\S]*?\.summaryGrid\s*\{[^}]*minmax\(0,\s*1fr\)/s);
  assert.match(styles, /@media \(max-width:\s*40rem\)[\s\S]*?\.tripRecord\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s);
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
  assert.ok(page.includes('import SideDrawer from "../../components/ui/SideDrawer"'));
  assert.match(page, /<SideDrawer[\s\S]*?title="Trip Details"/s);
  assert.match(page, /panelClassName=\{styles\.detailDrawerTheme\}/);
  assert.match(styles, /\.detailDrawerTheme \.detailFacts\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s);
  assert.match(styles, /\.detailTab\[aria-selected="true"\]/);
  assert.doesNotMatch(styles, /\.drawerOverlay/);
  assert.doesNotMatch(styles, /\.detailDrawer\s*\{/);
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
