import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowDownRight,
  ArrowUp,
  ArrowUpRight,
  Bus,
  CalendarDays,
  Check,
  ChevronDown,
  CircleCheck,
  CircleX,
  Clock3,
  Filter,
  RefreshCw,
  Route as RouteIcon,
  Search,
  X,
} from "lucide-react";
import { useApi } from "../../hooks/useApi";
import * as transportApi from "../../api/transport";
import PageHeader from "../../components/ui/PageHeader";
import RightDrawer from "../../components/ui/RightDrawer";
import Select from "../../components/ui/Select";
import Button from "../../components/ui/Button";
import DatePicker from "../../components/ui/DatePicker";
import Pagination from "../../components/ui/Pagination";
import { Spinner, ErrorBanner, Empty } from "../../components/ui/Primitives";
import * as peopleApi from "../../api/people";
import * as academicsApi from "../../api/academics";
import { resolveTripRoster } from "../../utils/tripHistory";
import { buildTripAuditEvents, tripActivityLabels } from "../../utils/adminTripHistory";
import styles from "./AdminTripHistory.module.css";

const EMPTY_LIST = [];
const STATUS_LABELS = {
  scheduled: "Scheduled",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
  incomplete: "Incomplete activity",
};
const DEFAULT_FILTERS = {
  route_id: "",
  vehicle: "",
  pilot_id: "",
  status: "",
  direction: "",
  from_date: "",
  to_date: "",
  search: "",
};

function displayDate(value, options = {}) {
  if (!value) return "—";
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? String(value).slice(0, 10)
    : date.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: options.year ? "numeric" : undefined,
      });
}

function formatDateTime(value) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
}

function formatTime(value) {
  if (!value) return "Not recorded";
  const text = String(value);
  const timeOnly = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (timeOnly) return `${timeOnly[1].padStart(2, "0")}:${timeOnly[2]}`;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? text
    : date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function StatusBadge({ status }) {
  const label = STATUS_LABELS[status] || status?.replace(/_/g, " ") || "Unknown";
  const className = {
    completed: styles.statusCompleted,
    cancelled: styles.statusCancelled,
    in_progress: styles.statusRunning,
    scheduled: styles.statusScheduled,
  }[status] || styles.statusScheduled;
  return <span className={`${styles.statusBadge} ${className}`}>{label}</span>;
}

function ActivityBadge({ value, kind }) {
  const labels = kind === "pickup"
    ? { picked: "Boarded", did_not_board: "Not boarded", pending: "Pending" }
    : { dropped: "Dropped", drop_not_recorded: "Not recorded", pending: "Pending" };
  const tone = value === "picked" || value === "dropped"
    ? styles.activitySuccess
    : value === "did_not_board" || value === "drop_not_recorded"
      ? styles.activityWarning
      : styles.activityPending;
  return <span className={`${styles.activityBadge} ${tone}`}>{labels[value] || "Not recorded"}</span>;
}

function TripDetails({ trip, onReopen }) {
  const { data, loading, error } = useApi(
    async () => {
      const [details, stops] = await Promise.all([
        transportApi.getTripDetails(trip.trip_id),
        trip.route_id ? transportApi.listStops(trip.route_id) : Promise.resolve([]),
      ]);
      const tripStudents = Array.isArray(details.students) ? details.students : [];
      const routeStudents = !tripStudents.length && trip.route_id
        ? await transportApi.listRouteStudents(trip.route_id)
        : [];
      const roster = resolveTripRoster(tripStudents, routeStudents);
      return {
        details: { ...details, students: roster.students },
        stops: Array.isArray(stops) ? stops : [],
        isCurrentRouteRoster: roster.isCurrentRouteRoster,
      };
    },
    [trip.trip_id, trip.route_id],
  );
  const { data: studentRecords, error: studentsError } = useApi(
    () => peopleApi.listStudents(),
    [],
  );
  const { data: classRecords, error: classesError } = useApi(
    () => academicsApi.listClasses(),
    [],
  );
  const [activeTab, setActiveTab] = useState("students");

  if (loading) return <div className={styles.detailLoading}><Spinner /></div>;
  if (error) return <div className={styles.detailLoading}><ErrorBanner message={error} /></div>;
  if (!data) return null;

  const { details, stops, isCurrentRouteRoster } = data;
  const direction = details.direction || trip.direction;
  const isDrop = direction === "drop";
  const scheduleTimeKey = isDrop ? "drop_time" : "pickup_time";
  const orderKey = isDrop ? "drop_order" : "pickup_order";
  const stopIdKey = isDrop ? "drop_stop_id" : "pickup_stop_id";
  const scheduledStops = stops
    .filter((stop) => stop[scheduleTimeKey])
    .sort((left, right) => (left[orderKey] || 0) - (right[orderKey] || 0));
  const progressByStop = new Map((details.stop_progress || []).map((stop) => [stop.stop_id, stop]));
  const students = details.students || [];
  const allStudents = Array.isArray(studentRecords) ? studentRecords : [];
  const classes = Array.isArray(classRecords) ? classRecords : [];
  const boarded = students.filter((student) => student.boarding_status === "picked").length;
  const dropped = students.filter((student) => student.drop_status === "dropped").length;
  const pending = students.filter((student) =>
    student.boarding_status === "pending" ||
    (student.boarding_status === "picked" && student.drop_status !== "dropped"),
  ).length;
  const durationMinutes = details.started_at && details.ended_at
    ? Math.max(0, Math.round((new Date(details.ended_at) - new Date(details.started_at)) / 60000))
    : null;
  const events = buildTripAuditEvents(details);

  return (
    <div className={styles.detailContent}>
      <section className={styles.detailHero} aria-label="Trip information">
        <div className={styles.detailHeroTop}>
          <span className={styles.detailBusIcon}><Bus size={22} aria-hidden="true" /></span>
          <div className={styles.detailRouteTitle}>
            <strong>{details.route_name || trip.route_name || "Trip"}</strong>
            <span>{direction === "drop" ? "Drop trip" : "Pickup trip"} · {displayDate(details.trip_date || trip.trip_date, { year: true })}</span>
          </div>
          <StatusBadge status={details.status || trip.status} />
        </div>
        <div className={styles.detailFacts}>
          <div><span>Vehicle</span><strong>{details.vehicle || trip.vehicle || "—"}</strong></div>
          <div><span>Scheduled start</span><strong>{formatTime(scheduledStops[0]?.[scheduleTimeKey])}</strong></div>
          <div><span>Pilot</span><strong>{details.driver_name || trip.driver_name || "—"}</strong></div>
          <div><span>Actual start</span><strong>{formatTime(details.started_at)}</strong></div>
          <div><span>Direction</span><strong>{direction === "drop" ? "Drop (School → Stops)" : "Pickup (Stops → School)"}</strong></div>
          <div><span>Completed at</span><strong>{formatTime(details.ended_at)}</strong></div>
        </div>
        <div className={styles.durationLine}>
          Journey duration <strong>{durationMinutes === null ? "Not recorded" : `${durationMinutes} min`}</strong>
        </div>
      </section>

      <section className={styles.detailSection}>
        <div className={styles.sectionHeading}>
          <h3>Route progress</h3>
          <span>{details.stop_progress?.filter((stop) => stop.is_completed).length || 0} / {scheduledStops.length} stops</span>
        </div>
        {scheduledStops.length ? (
          <ol className={styles.routeTimeline}>
            {scheduledStops.map((stop, index) => {
              const stopId = stop[stopIdKey] ?? stop.stop_id;
              const progress = progressByStop.get(stopId);
              const completeAt = isDrop ? progress?.drop_completed_at : progress?.pickup_completed_at;
              const current = Boolean(progress?.arrived_at && !completeAt);
              const complete = Boolean(completeAt || progress?.is_completed);
              const stateClass = [
                complete ? styles.stopDone : current ? styles.stopCurrent : styles.stopUpcoming,
                index === scheduledStops.length - 1 ? styles.stopDestination : "",
              ].filter(Boolean).join(" ");
              return (
                <li className={stateClass} key={stopId || index}>
                  <span className={styles.stopMarker} aria-hidden="true">
                    {complete ? <Check size={14} /> : current ? <Bus size={14} /> : index + 1}
                  </span>
                  <strong>{stop.stop_name || "Stop"}</strong>
                  <small>{formatTime(stop[scheduleTimeKey])}</small>
                </li>
              );
            })}
          </ol>
        ) : <p className={styles.emptyInline}>No scheduled stops are available for this direction.</p>}
        <p className={styles.timelineNote}>Recorded stop events only. Scheduled times reflect the current route setup.</p>
      </section>

      <section className={styles.detailSection}>
        <div className={styles.detailTabs} role="tablist" aria-label="Trip detail sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "students"}
            className={styles.detailTab}
            onClick={() => setActiveTab("students")}
          >
            Student Activity ({students.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "events"}
            className={styles.detailTab}
            onClick={() => setActiveTab("events")}
          >
            Journey Events ({events.length})
          </button>
        </div>
        {activeTab === "students" ? (
          <div className={styles.activityPanel} role="tabpanel">
            <div className={styles.activitySummaryLine}>
              <span>{students.length} students</span><span>{boarded} boarded</span><span>{dropped} dropped</span><span>{pending} pending or missing</span>
            </div>
            {isCurrentRouteRoster && (
              <p className={styles.rosterNotice}>
                Trip-level student outcomes were not saved for this older trip. The roster is current, not a historical snapshot.
              </p>
            )}
            {studentsError && <ErrorBanner message={`Could not load student details: ${studentsError}`} />}
            {classesError && <ErrorBanner message={`Could not load class names: ${classesError}`} />}
            {students.length ? (
              <div className={styles.studentTableWrap}>
                <table className={styles.studentTable}>
                  <thead><tr><th>Student</th><th>Class</th><th>Pickup</th><th>Drop</th></tr></thead>
                  <tbody>
                    {students.map((student) => {
                      const record = allStudents.find((item) => item.student_id === student.student_id);
                      const className = record?.class_name ||
                        record?.grade_level ||
                        classes.find((item) => item.class_id === record?.class_id)?.name ||
                        (record?.class_id ? `Class ${record.class_id}` : "—");
                      return (
                        <tr
                          key={student.student_id}
                          className={
                            student.boarding_status === "pending" ||
                            student.drop_status === "drop_not_recorded" ||
                            (student.boarding_status === "picked" && student.drop_status !== "dropped")
                              ? styles.incompleteRow
                              : ""
                          }
                        >
                          <td>{student.student_name || `Student #${student.student_id}`}</td>
                          <td>{className}</td>
                          <td>
                            <ActivityBadge value={student.boarding_status} kind="pickup" />
                            <small className={styles.activityTime}>{formatTime(student.boarding_at)}</small>
                          </td>
                          <td>
                            <ActivityBadge value={student.drop_status} kind="drop" />
                            <small className={styles.activityTime}>{formatTime(student.drop_at)}</small>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : <p className={styles.emptyInline}>No student activity was recorded.</p>}
          </div>
        ) : (
          <div className={styles.activityPanel} role="tabpanel">
            {events.length ? (
              <ol className={styles.eventList}>
                {events.map((event) => (
                  <li key={event.key}>
                    <span className={styles.eventMarker} aria-hidden="true" />
                    <div><strong>{event.type}</strong><small>{formatDateTime(event.timestamp)}{event.actor ? ` · ${event.actor}` : ""}</small></div>
                  </li>
                ))}
              </ol>
            ) : <p className={styles.emptyInline}>No timestamped journey events were recorded.</p>}
          </div>
        )}
      </section>

      {(details.cancellation_reason || details.cancelled_at || details.reopen_reason) && (
        <section className={styles.auditNotes} aria-label="Cancellation and correction history">
          <h3>Cancellation and corrections</h3>
          {details.cancellation_reason && <p><strong>Cancellation reason:</strong> {details.cancellation_reason}</p>}
          {details.cancelled_by && <p><strong>Cancelled by:</strong> User #{details.cancelled_by}</p>}
          {details.cancelled_at && <p><strong>Cancelled at:</strong> {formatDateTime(details.cancelled_at)}</p>}
          {details.reopen_reason && <p><strong>Reopen reason:</strong> {details.reopen_reason}</p>}
          {details.reopened_by && <p><strong>Reopened by:</strong> User #{details.reopened_by}</p>}
          {details.reopened_at && <p><strong>Reopened at:</strong> {formatDateTime(details.reopened_at)}</p>}
        </section>
      )}
      {details.status === "cancelled" && (
        <button type="button" className={styles.reopenAction} onClick={() => onReopen(details)}>
          Reopen cancelled trip
        </button>
      )}
    </div>
  );
}

export default function AdminTripHistory() {
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(DEFAULT_FILTERS);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [sortBy, setSortBy] = useState("date");
  const [sortOrder, setSortOrder] = useState("desc");
  const [selectedTrip, setSelectedTrip] = useState(null);
  const [reopenTrip, setReopenTrip] = useState(null);
  const [reopenReason, setReopenReason] = useState("");
  const [reopenLoading, setReopenLoading] = useState(false);
  const [reopenError, setReopenError] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filterError, setFilterError] = useState("");

  const params = useMemo(() => ({
    page,
    page_size: pageSize,
    sort_by: sortBy,
    sort_order: sortOrder,
    ...(appliedFilters.route_id ? { route_id: Number(appliedFilters.route_id) } : {}),
    ...(appliedFilters.vehicle ? { vehicle: appliedFilters.vehicle } : {}),
    ...(appliedFilters.pilot_id ? { pilot_id: Number(appliedFilters.pilot_id) } : {}),
    ...(appliedFilters.status ? { status: appliedFilters.status } : {}),
    ...(appliedFilters.direction ? { direction: appliedFilters.direction } : {}),
    ...(appliedFilters.from_date ? { from_date: appliedFilters.from_date } : {}),
    ...(appliedFilters.to_date ? { to_date: appliedFilters.to_date } : {}),
    ...(appliedFilters.search.trim() ? { search: appliedFilters.search.trim() } : {}),
  }), [page, pageSize, sortBy, sortOrder, appliedFilters]);
  const { data, loading, error, refetch } = useApi(
    () => transportApi.listAdminTrips(params),
    [page, pageSize, sortBy, sortOrder, appliedFilters],
  );
  const { data: routes, error: routesError } = useApi(() => transportApi.listRoutes(), []);
  const { data: pilots, error: pilotsError } = useApi(() => transportApi.listPilots(), []);
  const [updatedAt, setUpdatedAt] = useState(null);
  useEffect(() => {
    if (data) setUpdatedAt(new Date());
  }, [data]);

  const pageData = data && !Array.isArray(data) ? data : { items: [], summary: {}, total: 0 };
  const trips = Array.isArray(pageData.items) ? pageData.items : EMPTY_LIST;
  const routeOptions = Array.isArray(routes) ? routes : EMPTY_LIST;
  const pilotOptions = Array.isArray(pilots) ? pilots : EMPTY_LIST;
  const vehicleOptions = Array.isArray(pageData.vehicle_options) ? pageData.vehicle_options : EMPTY_LIST;
  const summary = pageData.summary || {};
  const totalPages = pageData.total_pages || 0;
  const activeFilterCount = Object.values(appliedFilters).filter(Boolean).length;
  const selectedRange = appliedFilters.from_date || appliedFilters.to_date
    ? `${appliedFilters.from_date ? displayDate(appliedFilters.from_date) : "Any date"} – ${appliedFilters.to_date ? displayDate(appliedFilters.to_date) : "Any date"}`
    : "All dates";

  // Cancelling the reopen confirmation returns to the trip details drawer the
  // admin opened it from, instead of dropping them back on the list and losing
  // the trip they were reviewing.
  function closeReopen() {
    if (reopenLoading) return;
    const trip = reopenTrip;
    setReopenTrip(null);
    setReopenError("");
    if (trip) setSelectedTrip((current) => current ?? trip);
  }

  async function handleReopen(event) {
    event.preventDefault();
    if (!reopenTrip) return;
    setReopenLoading(true);
    setReopenError("");
    try {
      await transportApi.reopenAdminTrip(
        reopenTrip.trip_id,
        reopenReason.trim() || "Reopened by admin",
      );
      setReopenTrip(null);
      setSelectedTrip(null);
      setReopenReason("");
      refetch();
    } catch (requestError) {
      setReopenError(
        requestError?.response?.data?.detail ||
        requestError?.message ||
        "Could not reopen this trip.",
      );
    } finally {
      setReopenLoading(false);
    }
  }

  function applyFilters(event) {
    event.preventDefault();
    if (filters.from_date && filters.to_date && filters.from_date > filters.to_date) {
      setFilterError("The start date must be on or before the end date.");
      return;
    }
    setFilterError("");
    setPage(1);
    setAppliedFilters({ ...filters });
  }

  function clearFilters() {
    setFilterError("");
    setFilters(DEFAULT_FILTERS);
    setAppliedFilters(DEFAULT_FILTERS);
    setPage(1);
  }

  function sort(field) {
    setPage(1);
    if (field === sortBy) {
      setSortOrder((order) => order === "asc" ? "desc" : "asc");
    } else {
      setSortBy(field);
      setSortOrder(field === "date" ? "desc" : "asc");
    }
  }

  function setFilter(name, value) {
    setFilters((current) => ({ ...current, [name]: value }));
  }

  const currentRangeStart = pageData.total ? (page - 1) * pageSize + 1 : 0;
  const currentRangeEnd = Math.min(page * pageSize, pageData.total || 0);

  return (
    <div className={styles.page}>
      <PageHeader
        className={styles.pageHeader}
        title="Trip History"
        subtitle="Review recorded vehicle journeys, student pickup/drop activities, and trip completion details."
        action={(
          <button type="button" className={styles.refreshButton} onClick={refetch} disabled={loading}>
            <RefreshCw size={16} aria-hidden="true" /> Refresh
          </button>
        )}
      />

      <div className={styles.metaRow}>
        <span><CalendarDays size={15} aria-hidden="true" /> {selectedRange}</span>
        <span><Clock3 size={15} aria-hidden="true" /> Updated {updatedAt ? formatDateTime(updatedAt) : "—"}</span>
        <span><RouteIcon size={15} aria-hidden="true" /> {pageData.total || 0} recorded trips</span>
      </div>

      <section className={styles.summaryGrid} aria-label="Trip summary">
        {[
          ["Total trips", summary.total, styles.totalMetric, Bus],
          ["Completed", summary.completed, styles.completedMetric, CircleCheck],
          ["Incomplete activity", summary.incomplete, styles.incompleteMetric, AlertCircle],
          ["Cancelled", summary.cancelled, styles.cancelledMetric, CircleX],
          ["Pickup trips", summary.pickup, styles.directionMetric, ArrowDownRight],
          ["Drop trips", summary.drop, styles.directionMetric, ArrowUpRight],
        ].map(([label, count, metricClass, MetricIcon]) => (
          <article className={styles.summaryCard} key={label}>
            <span className={`${styles.metricIcon} ${metricClass}`} aria-hidden="true">
              <MetricIcon size={17} />
            </span>
            <div><span>{label}</span><strong>{count ?? "—"}</strong></div>
          </article>
        ))}
      </section>

      <section className={styles.filtersCard} aria-label="Trip filters">
        <div className={styles.filterHeading}>
          <div>
            <h2><Filter size={17} aria-hidden="true" /> Filters</h2>
            {activeFilterCount > 0 && <span className={styles.activeFilters}>{activeFilterCount} active</span>}
          </div>
          <button
            type="button"
            className={styles.mobileFilterToggle}
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((open) => !open)}
          >
            {filtersOpen ? "Hide filters" : "Show filters"} <ChevronDown size={16} aria-hidden="true" />
          </button>
        </div>
        <form className={`${styles.filterForm} ${filtersOpen ? styles.filtersExpanded : ""}`} onSubmit={applyFilters}>
          <label>
            Route
            <Select className={styles.filterSelect} value={filters.route_id} onChange={(event) => setFilter("route_id", event.target.value)} aria-label="Route">
              <option value="">All routes</option>
              {routeOptions.map((route) => <option key={route.route_id} value={route.route_id}>{route.name}</option>)}
            </Select>
          </label>
          <label>
            Vehicle
            <Select className={styles.filterSelect} value={filters.vehicle} onChange={(event) => setFilter("vehicle", event.target.value)} aria-label="Vehicle">
              <option value="">All vehicles</option>
              {vehicleOptions.map((vehicle) => <option key={vehicle} value={vehicle}>{vehicle}</option>)}
            </Select>
          </label>
          <label>
            Pilot
            <Select className={styles.filterSelect} value={filters.pilot_id} onChange={(event) => setFilter("pilot_id", event.target.value)} aria-label="Pilot">
              <option value="">All pilots</option>
              {pilotOptions.map((pilot) => <option key={pilot.pilot_id} value={pilot.pilot_id}>{pilot.full_name}</option>)}
            </Select>
          </label>
          <label>
            Status
            <Select className={styles.filterSelect} value={filters.status} onChange={(event) => setFilter("status", event.target.value)} aria-label="Status">
              <option value="">All statuses</option>
              {Object.entries(STATUS_LABELS).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
            </Select>
          </label>
          <label>
            Direction
            <Select className={styles.filterSelect} value={filters.direction} onChange={(event) => setFilter("direction", event.target.value)} aria-label="Direction">
              <option value="">Pickup and drop</option><option value="pickup">Pickup</option><option value="drop">Drop</option>
            </Select>
          </label>
          <label>
            From date
            <DatePicker className={styles.filterInput} value={filters.from_date} onChange={(event) => setFilter("from_date", event.target.value)} max={filters.to_date || undefined} aria-label="From date" />
          </label>
          <label>
            To date
            <DatePicker className={styles.filterInput} value={filters.to_date} onChange={(event) => setFilter("to_date", event.target.value)} min={filters.from_date || undefined} aria-label="To date" />
          </label>
          <label className={styles.searchField}>
            Search route, vehicle, or Pilot
            <span className={styles.searchInputWrap}>
              <Search size={16} aria-hidden="true" />
              <input className={styles.filterInput} type="search" value={filters.search} onChange={(event) => setFilter("search", event.target.value)} placeholder="Enter a name or vehicle" aria-label="Search route, vehicle, or Pilot" />
            </span>
          </label>
          <div className={styles.filterActions}>
            <button type="submit" className={styles.applyButton}>Apply filters</button>
            <button type="button" className={styles.clearButton} onClick={clearFilters}><X size={15} aria-hidden="true" /> Clear</button>
          </div>
          {filterError && <p className={styles.filterError} role="alert">{filterError}</p>}
        </form>
        {routesError && <ErrorBanner message={`Could not load route filter options: ${routesError}`} />}
        {pilotsError && <ErrorBanner message={`Could not load Pilot filter options: ${pilotsError}`} />}
      </section>

      {loading && <div className={styles.messageCard}><Spinner /></div>}
      {error && <div className={styles.messageCard}><ErrorBanner message={error} /></div>}
      {!loading && !error && !trips.length && (
        <div className={styles.messageCard}><Empty>No trips match these filters.</Empty></div>
      )}
      {!loading && !error && trips.length > 0 && (
        <section className={styles.tripTable} aria-label="Trip history">
          <div className={styles.tableToolbar}>
            <div><h2>Recorded journeys</h2><p>{currentRangeStart}–{currentRangeEnd} of {pageData.total} trips · student records are separate from trip status</p></div>
            <label className={styles.pageSizeLabel}>Rows
              <Select className={styles.pageSizeSelect} value={String(pageSize)} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }} aria-label="Rows per page">
                {[10, 20, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}
              </Select>
            </label>
          </div>
          <div className={styles.tableScroll} role="region" aria-label="Trip history table" tabIndex="0">
            <table>
              <thead>
                <tr>
                  {[
                    ["Date", "date"],
                    ["Route", "route"],
                    ["Direction", null],
                    ["Vehicle", null],
                    ["Pilot", "pilot"],
                    ["Student activity", null],
                    ["Status", "status"],
                    ["", null],
                  ].map(([label, field]) => (
                    <th key={label || "actions"} scope="col">
                      {field ? (
                        <button type="button" className={styles.sortButton} onClick={() => sort(field)} aria-label={`Sort by ${label}`}>
                          {label}{sortBy === field && (sortOrder === "asc" ? <ArrowUp size={13} /> : <ArrowDown size={13} />)}
                        </button>
                      ) : label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {trips.map((trip) => {
                  const { pickup: pickupText, drop: dropText } = tripActivityLabels(trip);
                  return (
                    <tr className={styles.tripRow} key={trip.trip_id}>
                      <td><strong>{displayDate(trip.trip_date)}</strong><small>{trip.started_at ? formatTime(trip.started_at) : "Time not recorded"}</small></td>
                      <td><strong className={styles.routeName}>{trip.route_name || "—"}</strong></td>
                      <td><span className={styles.directionPill} data-direction={trip.direction}>{trip.direction === "drop" ? "Drop" : "Pickup"}</span></td>
                      <td>{trip.vehicle || "—"}</td>
                      <td>{trip.driver_name || "—"}</td>
                      <td className={styles.activitySummary}>
                        {pickupText.length || dropText.length ? (
                          <>
                            {pickupText.length > 0 && <span>{pickupText.join(" · ")}</span>}
                            {dropText.length > 0 && <span>{dropText.join(" · ")}</span>}
                          </>
                        ) : <span className={styles.mutedText}>No student activity recorded</span>}
                      </td>
                      <td><StatusBadge status={trip.status} /></td>
                      <td><button type="button" className={styles.detailsButton} onClick={() => setSelectedTrip(trip)}>Details</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            setPage={setPage}
            pageCount={Math.max(totalPages, 1)}
            total={pageData.total}
            start={pageData.total ? (page - 1) * pageSize : 0}
            end={currentRangeEnd}
            pageSize={pageSize}
            disabled={loading}
            label="trips"
            summary={`Showing ${currentRangeStart}–${currentRangeEnd} of ${pageData.total} trips · Page ${page} of ${totalPages || 1}`}
            alwaysShow
          />
        </section>
      )}

      <RightDrawer
        open={Boolean(selectedTrip)}
        title="Trip Details"
        description={selectedTrip
          ? `${selectedTrip.route_name || "Trip"} · ${selectedTrip.direction === "drop" ? "Drop" : "Pickup"} · ${displayDate(selectedTrip.trip_date)}`
          : undefined}
        icon={<Bus size={20} />}
        size="wide"
        onClose={() => setSelectedTrip(null)}
      >
        {selectedTrip && (
          <TripDetails
            trip={selectedTrip}
            onReopen={(details) => {
              setSelectedTrip(null);
              setReopenTrip(details);
              setReopenReason("");
              setReopenError("");
            }}
          />
        )}
      </RightDrawer>

      <RightDrawer
        open={Boolean(reopenTrip)}
        title="Reopen cancelled trip"
        description={reopenTrip
          ? `${reopenTrip.route_name || "Trip"} · ${reopenTrip.direction === "drop" ? "Drop" : "Pickup"} · ${displayDate(reopenTrip.trip_date)}`
          : undefined}
        icon={<RefreshCw size={20} />}
        size="narrow"
        onClose={closeReopen}
        onBeforeClose={() => !reopenLoading}
        footer={
          <div className={styles.modalActions}>
            <Button variant="outline" onClick={closeReopen} disabled={reopenLoading}>Cancel</Button>
            <Button variant="primary" type="submit" form="reopen-trip-form" disabled={reopenLoading}>{reopenLoading ? "Reopening…" : "Reopen"}</Button>
          </div>
        }
      >
        {reopenTrip && (
          <form id="reopen-trip-form" onSubmit={handleReopen}>
            <p className={styles.reopenDescription}>
              Reopen the {reopenTrip.direction || "trip"} trip on {displayDate(reopenTrip.trip_date)} for {reopenTrip.route_name || "this route"}? This correction is recorded on the existing trip.
            </p>
            <label className={styles.reasonLabel} htmlFor="reopen-reason">Reason (optional)</label>
            <input id="reopen-reason" className={styles.reasonInput} type="text" value={reopenReason} onChange={(event) => setReopenReason(event.target.value)} placeholder="Add a note for the trip record" />
            {reopenError && <p className={styles.reopenError} role="alert">{reopenError}</p>}
          </form>
        )}
      </RightDrawer>
    </div>
  );
}
