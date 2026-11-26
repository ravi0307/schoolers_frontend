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
  assert.match(page, /<Pagination \{\.\.\.pager\} className=\{styles\.tripPager\} label="trips" \/>/);
  assert.match(styles, /\.tripPager\s*\{/);
  assert.match(styles, /\.tripPager :global\(\.pager-num\.is-active\)/);
  assert.doesNotMatch(page, /Refresh/);
});

test("parent trip history shows scoped records, summaries, filters and a Leave-style drawer", () => {
  const page = source("src/pages/parent/ParentTripHistory.jsx");
  const styles = source("src/pages/parent/ParentTripHistory.module.css");
  const leave = source("src/pages/parent/ParentLeave.jsx");
  const leaveStyles = source("src/pages/parent/ParentLeave.module.css");

  assert.match(page, /title="Transport History"/);
  assert.match(page, /subtitle="View your child's previous school journeys and pickup\/drop records\."/);
  assert.match(page, /Selected Child/);
  assert.match(page, /Academic Year/);
  assert.match(page, /Last Updated/);

  for (const label of [
    "Total Trips", "Completed Trips", "Successfully Boarded", "Missed / Not Boarded",
  ]) {
    assert.ok(page.includes(label), `${label} summary card is required`);
  }

  for (const token of [
    'aria-label="Date Range"',
    'aria-label="Trip Type"',
    'aria-label="Trip Status"',
    'aria-label="Pickup Outcome"',
    'aria-label="Drop Outcome"',
    'placeholder="Search by route, vehicle or driver"',
    "Apply Filters",
    "Clear Filters",
    "Newest First",
    "Oldest First",
    "pageSizeOptions={PAGE_SIZE_OPTIONS}",
    "onPageSizeChange={setPageSize}",
    "Export CSV",
    "Export PDF",
    "No transport history available.",
    "No trips match your selected filters.",
    "Couldn't load trip history.",
  ]) {
    assert.ok(page.includes(token), `${token} is required on the Trip History screen`);
  }

  assert.match(page, /tripsApi\.getChildTripHistory\(selectedChild\.student_id, fetchParams\)/);
  assert.match(page, /const UNSET_YEAR = "__unset__"/);
  assert.match(page, /const scopeKey = activeScopeKey/);
  assert.match(page, /scopeKey, trips: tripsForScope/);
  assert.match(page, /scopeMatches \? normalizeTripList\(data\.trips\) : EMPTY_LIST/);
  assert.match(page, /disabled=\{!dataReady \|\| !sortedTrips\.length\}/);
  assert.match(page, /No trips in this date range\./);
  assert.match(page, /Use academic year dates/);
  assert.match(page, /scheduledRange\(trip, direction\)/);
  assert.match(page, /from "\.\/parentDrawerStyles"/);
  assert.equal((page.match(/role="dialog"/g) || []).length, 0, "Trip History must not implement a second drawer");
  assert.match(page, /<ParentDrawer[\s\S]*?footer=\{<Button variant="outline" onClick=\{closeDrawer\}>Close<\/Button>\}/s);
  assert.match(page, /closeLabel="Close trip details drawer"/);
  for (const section of [
    "Student Information", "Transport Information", "Journey Timeline", "Journey Outcome", "Remarks",
  ]) {
    assert.ok(page.includes(section), `${section} drawer section is required`);
  }
  assert.match(page, /Only recorded events are shown/);
  assert.match(page, /A completed vehicle journey does not mean the child boarded or was dropped\./);
  assert.doesNotMatch(page, /\bmock\b/i);

  assert.match(styles, /\.summaryGrid\s*\{[^}]*grid-template-columns:\s*repeat\(4/s);
  assert.match(styles, /\.filterForm\s*\{[^}]*grid-template-columns:/s);
  assert.match(styles, /\.recordGrid\s*\{[^}]*grid-template-columns:/s);
  assert.match(styles, /\.journeyTimeline\s*\{/);
  assert.match(styles, /@media \(max-width:\s*48rem\)[\s\S]*?\.outcomeGrid\s*\{[^}]*minmax\(0,\s*1fr\)/s);
  assert.match(styles, /@media \(max-width:\s*40rem\)[\s\S]*?\.recordGrid\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s);

  // Trip History uses the Leave drawer itself, including the shared focus
  // trap, Escape handling and sticky footer, rather than a second drawer.
  assert.match(leave, /function LeaveDrawer\(/);
  assert.match(leave, /export \{ LeaveDrawer as ParentDrawer \}/);
  assert.match(leaveStyles, /\.drawerPanel\s*\{[^}]*border-radius:\s*var\(--radius-lg\) 0 0 var\(--radius-lg\)/s);
});

test("parent trip filters distinguish missing outcomes from confirmed misses", () => {
  const recorded = {
    trip_date: "2026-11-20",
    status: "completed",
    direction: "pickup",
    boarding_status: "picked",
    drop_status: "pending",
    route_name: "Route A",
    vehicle: "BUS-1",
    driver_name: "Ravi",
  };
  const missed = {
    trip_date: "2026-11-18",
    status: "completed",
    direction: "drop",
    boarding_status: "did_not_board",
    drop_status: "drop_not_recorded",
  };
  const missing = { trip_date: "2026-11-10", status: "cancelled", direction: "pickup" };
  const now = new Date(2026, 10, 20, 12, 0);
  const bounds = rangeBounds({ ...DEFAULT_FILTERS, rangeKey: "7" }, now);

  assert.deepEqual(bounds, { from: "2026-11-14", to: "2026-11-20" });
  assert.equal(tripInRange({ trip_date: "2026-11-13" }, bounds), false);
  assert.equal(tripInRange({ trip_date: "2026-11-14" }, bounds), true);
  assert.equal(tripInRange(recorded, bounds), true);
  assert.equal(tripInRange(missing, bounds), false);
  assert.equal(matchesTripFilters(recorded, { ...DEFAULT_FILTERS, search: "bus-1" }, { from: "", to: "" }), true);
  assert.equal(matchesTripFilters(missed, { ...DEFAULT_FILTERS, boarding: "did_not_board" }, { from: "", to: "" }), true);
  assert.equal(matchesTripFilters(missing, { ...DEFAULT_FILTERS, boarding: "did_not_board" }, { from: "", to: "" }), false);
  assert.equal(matchesTripFilters(missing, { ...DEFAULT_FILTERS, boarding: "not_recorded" }, { from: "", to: "" }), true);

  assert.equal(boardingOutcome(missing), null);
  assert.equal(dropOutcome(missing), null);
  assert.deepEqual(outcomeMeta("pickup", boardingOutcome(missing)), {
    label: "Not Recorded", tone: "muted", filterKey: "not_recorded",
  });
  assert.deepEqual(buildTripSummary([recorded, missed, missing]), {
    total: 3,
    completed: 2,
    boarded: 1,
    missed: 1,
    completedPercent: 67,
    boardedPercent: 33,
    missedPercent: 33,
  });
});

test("parent trip groups and sorts by persisted dates without inventing times", () => {
  // Reverse API order so a passing test cannot rely on the input order.
  const trips = [
    { trip_id: 3, trip_date: "2026-11-20", scheduled_start_at: "08:00" },
    { trip_id: 1, trip_date: "2026-11-20", scheduled_start_at: "07:30" },
    { trip_id: 2, trip_date: "2026-11-18" },
  ];

  assert.deepEqual(sortTrips(trips, "desc").map((trip) => trip.trip_id), [3, 1, 2]);
  assert.deepEqual(sortTrips(trips, "asc").map((trip) => trip.trip_id), [2, 1, 3]);
  assert.deepEqual(groupTripsByDate(trips, "desc").map((group) => group.date), ["2026-11-20", "2026-11-18"]);
  assert.deepEqual(groupTripsByDate(trips, "asc").map((group) => group.date), ["2026-11-18", "2026-11-20"]);

  const drops = [
    { trip_id: 1, trip_date: "2026-11-20", direction: "drop", boarding_at: "2026-11-20T07:35:00", drop_at: "2026-11-20T15:52:00" },
    { trip_id: 2, trip_date: "2026-11-20", direction: "drop", boarding_at: "2026-11-20T07:30:00", drop_at: "2026-11-20T16:10:00" },
  ];
  assert.deepEqual(sortTrips(drops, "desc").map((trip) => trip.trip_id), [2, 1]);
});

test("parent journey timeline only renders recorded events and stops", () => {
  const trip = {
    trip_date: "2026-11-20",
    scheduled_start_at: "07:30",
    scheduled_drop_at: "16:00",
    started_at: "2026-11-20T07:31:00",
    boarding_status: "picked",
    boarding_at: "2026-11-20T07:45:00",
    boarding_stop_name: "Gate A",
    stop_progress: [
      { stop_name: "Unvisited stop" },
      { stop_name: "Library", arrived_at: "2026-11-20T08:00:00" },
    ],
    drop_status: "drop_not_recorded",
    ended_at: "2026-11-20T09:00:00",
  };
  const timeline = buildJourneyTimeline(trip);

  assert.deepEqual(timeline.map((event) => event.key), [
    "scheduled", "started", "pickup", "stop-0", "drop", "completed",
  ]);
  assert.equal(timeline[2].tone, "success");
  assert.ok(!timeline.some((event) => String(event.location || "").includes("Unvisited stop")));
  assert.deepEqual(
    timeline.find((event) => event.key === "drop"),
    {
      key: "drop",
      title: "Child Drop",
      scheduled: "16:00",
      actual: null,
      location: null,
      label: "Not Dropped",
      tone: "danger",
    },
  );
  assert.deepEqual(buildJourneyTimeline({ trip_date: "2026-11-20" }), []);
});

test("parent journey timeline orders recorded events by time and omits pending placeholders", () => {
  const trip = {
    trip_date: "2026-11-20",
    scheduled_start_at: "07:30",
    scheduled_drop_at: "16:00",
    started_at: "2026-11-20T07:31:00",
    stop_progress: [
      { stop_name: "Library", arrived_at: "2026-11-20T07:35:00" },
      { stop_name: "Post-drop stop", arrived_at: "2026-11-20T16:10:00" },
      { stop_name: "Unvisited stop" },
    ],
    boarding_status: "picked",
    boarding_at: "2026-11-20T07:45:00",
    drop_status: "dropped",
    drop_at: "2026-11-20T15:52:00",
    ended_at: "2026-11-20T16:20:00",
  };

  assert.deepEqual(buildJourneyTimeline(trip).map((event) => event.key), [
    "scheduled", "started", "stop-0", "pickup", "drop", "stop-1", "completed",
  ]);

  const pending = buildJourneyTimeline({
    trip_date: "2026-11-20",
    scheduled_start_at: "07:30",
    boarding_status: "pending",
    drop_status: "pending",
    boarding_at: null,
    drop_at: null,
  });
  assert.deepEqual(pending.map((event) => event.key), ["scheduled"]);
  assert.ok(!pending.some((event) => event.label === "Pending"));
});

test("CSV cells neutralize spreadsheet formulas instead of only quoting them", () => {
  assert.equal(csvCell("Route 1"), "Route 1");
  assert.equal(csvCell(-12), "-12");
  assert.equal(csvCell(12), "12");
  assert.equal(csvCell("-12"), "'-12");
  assert.equal(csvCell("=1+1"), "'=1+1");
  assert.equal(csvCell("+CMD"), "'+CMD");
  assert.equal(csvCell("-CMD"), "'-CMD");
  assert.equal(csvCell("@SUM(A1,A2)"), "\"'@SUM(A1,A2)\"");
  assert.equal(csvCell("=SUM(1,2)"), "\"'=SUM(1,2)\"");
  assert.equal(csvCell("=HYPERLINK(\"http://x\")"), "\"'=HYPERLINK(\"\"http://x\"\")\"");

  const rows = csvRowsForTrips([{ trip_id: 1, trip_date: "2026-11-20", route_name: "=1+1" }]);
  assert.equal(csvCell(rows[1][3]), "'=1+1");
});

test("parent exports and academic years stay scoped to the selected view", () => {
  const trip = { trip_id: 11, trip_date: "2026-11-20", status: "completed", boarding_status: "picked", direction: "pickup" };
  const rows = csvRowsForTrips([trip]);
  const generatedAt = new Date(2026, 10, 20, 10, 0).toISOString();
  const model = buildTripHistoryPdfModel({
    trips: [trip],
    child: { name: "Aarav Rao" },
    periodLabel: "Last 7 Days",
    yearLabel: "2026 – 2027",
    generatedAt,
  });

  assert.deepEqual(rows[0].slice(0, 3), ["Date", "Trip ID", "Type"]);
  assert.equal(rows[1][10], "Boarded");
  assert.equal(model.body.length, 1);
  assert.deepEqual(model.head, rows[0]);
  assert.equal(model.head.at(-1), "Journey Completed");
  assert.match(model.title, /Aarav Rao/);
  assert.match(model.subtitle, /Last 7 Days/);
  assert.match(model.filename, /^transport-history-aarav-rao-2026-11-20\.pdf$/);

  const unicodeModel = buildTripHistoryPdfModel({
    trips: [{ trip_id: 12, trip_date: "2026-11-20", route_name: "李明路" }],
    child: { name: "李明" },
  });
  assert.match(unicodeModel.title, /李明/);
  assert.equal(unicodeModel.body[0][3], "李明路");

  const pdfSource = source("src/utils/tripHistoryPdf.js");
  assert.match(pdfSource, /head: \[model\.head\]/);
  assert.match(pdfSource, /await registerUnicodeFont\(doc\)/);
  assert.match(pdfSource, /getUnicodeFontFamily\(\)/);

  const years = yearOptionsFromApi([
    { year_id: 7, name: "2026-27", start_date: "2026-04-01", end_date: "2027-03-31" },
    { year_id: 6, name: "2025-26", start_date: "2025-04-01", end_date: "2026-03-31" },
  ]);
  assert.deepEqual(years.map((year) => year.id), ["7", "6"]);
  assert.equal(defaultYearId(years, new Date(2026, 0, 15)), "6");
  assert.equal(defaultYearId(years, new Date(2026, 10, 15)), "7");
  assert.equal(tripInYear({ trip_date: "2026-03-31" }, years[1]), true);
  assert.equal(tripInYear({ trip_date: "2026-04-01" }, years[1]), false);
});

test("generated trip history PDF keeps every header and its matching data cell", async () => {
  const originalFetch = globalThis.fetch;
  const originalWarn = console.warn;
  let captured = null;

  globalThis.fetch = async () => ({ ok: false, status: 500 });
  console.warn = () => {};

  try {
    const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape" });
    doc.save = function captureSave(filename) {
      captured = { filename, table: doc.lastAutoTable };
      return doc;
    };
    const model = buildTripHistoryPdfModel({
      trips: [{
        trip_id: 12,
        trip_date: "2026-11-20",
        status: "completed",
        direction: "drop",
        route_name: "Route 9",
        drop_status: "dropped",
        drop_at: "2026-11-20T15:52:00",
        ended_at: "2026-11-20T16:02:00",
      }],
      child: { name: "Aarav Rao" },
      generatedAt: new Date(2026, 10, 20, 10, 0).toISOString(),
    });

    assert.equal(await downloadTripHistoryPdf(model, () => doc), true);
    assert.ok(captured, "the PDF should be saved");
    assert.equal(captured.filename, model.filename);
    assert.equal(captured.table.columns.length, 17);
    assert.equal(captured.table.head[0].raw.at(-1), "Journey Completed");
    assert.equal(captured.table.body[0].raw.at(-1), "2026-11-20T16:02:00");
    assert.equal(captured.table.body[0].raw[13], "Dropped");
  } finally {
    globalThis.fetch = originalFetch;
    console.warn = originalWarn;
  }
});

test("Unicode font registration rejects a font jsPDF cannot parse", async () => {
  const originalError = console.error;
  console.error = () => {};
  try {
    const doc = new jsPDF();
    assert.equal(await registerUnicodeFont(doc, new Uint8Array([0, 1, 2, 3]).buffer), false);
    // jsPDF still lists the font after the parser error; metadata proves usability.
    assert.ok(doc.getFontList()[getUnicodeFontFamily()]);
  } finally {
    console.error = originalError;
  }
});

test("Unicode PDF font registration parses and registers both styles", async () => {
  const fontPath = path.resolve("node_modules/playwright-core/lib/vite/recorder/assets/codicon-DCmgc-ay.ttf");
  const fontBytes = new Uint8Array(fs.readFileSync(fontPath));
  const doc = new jsPDF();

  assert.equal(await registerUnicodeFont(doc, fontBytes.buffer), true);
  assert.equal(getUnicodeFontFamily(), "NotoSansSC");
  const styles = doc.getFontList()[getUnicodeFontFamily()];
  assert.ok(styles.includes("normal") && styles.includes("bold"));
  doc.setFont(getUnicodeFontFamily(), "normal");
  assert.equal(doc.getFont().fontName, getUnicodeFontFamily());
  assert.ok(doc.getFont().metadata.Unicode.widths);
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
