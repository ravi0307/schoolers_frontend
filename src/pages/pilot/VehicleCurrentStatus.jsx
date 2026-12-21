import { Fragment, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  Bus,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  ClipboardList,
  Flag,
  Hourglass,
  Info,
  Map as MapIcon,
  MapPin,
  Pause,
  Phone,
  Play,
  RefreshCw,
  Users,
  X,
} from "lucide-react";
import PilotShell from "../../components/layout/PilotShell";
import RightDrawer from "../../components/ui/RightDrawer";
import PageHeader from "../../components/ui/PageHeader";
import { useApi } from "../../hooks/useApi";
import * as transportApi from "../../api/transport";
import * as tripsApi from "../../api/trips";
import { apiErrorMessage } from "../../api/client";
import { useToast } from "../../context/ToastContext";
import { Empty, ErrorBanner, Spinner, initials } from "../../components/ui/Primitives";
import styles from "./VehicleCurrentStatus.module.css";

const ACTIVE_STATUSES = new Set(["Starting Soon", "Running", "Delayed", "At Stop"]);
const STATUS_LABEL = {
  Scheduled: "Scheduled",
  "Starting Soon": "Starting Soon",
  Running: "In Progress",
  Delayed: "Delayed",
  "At Stop": "At Stop",
  Completed: "Completed",
  Cancelled: "Cancelled",
};

function timeLabel(value) {
  if (!value) return "—";
  const text = String(value);
  const timeOnly = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (timeOnly) {
    const date = new Date();
    date.setHours(Number(timeOnly[1]), Number(timeOnly[2]), 0, 0);
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? text
    : date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function dateTimeLabel(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

function todayLabel() {
  return new Date().toLocaleDateString([], {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

// Parse a clock time such as "7:15 AM", "07:15" or an ISO timestamp.
function parseTimeOfDay(value) {
  if (!value) return null;
  const text = String(value).trim();
  const clock = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([APap][Mm])?$/);
  if (clock) {
    let hours = Number(clock[1]);
    const minutes = Number(clock[2]);
    const meridiem = clock[3]?.toUpperCase();
    if (meridiem === "PM" && hours < 12) hours += 12;
    if (meridiem === "AM" && hours === 12) hours = 0;
    const target = new Date();
    target.setHours(hours, minutes, 0, 0);
    return target;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

// Minutes until a clock time, used for the next-stop ETA.
function minutesUntil(value) {
  const target = parseTimeOfDay(value);
  if (!target) return null;
  return Math.round((target.getTime() - Date.now()) / 60000);
}

function statusClassKey(status) {
  return `status${String(status || "").replace(/\s+/g, "")}`;
}

function minutesBetween(start, end) {
  if (!start || !end) return null;
  const minutes = Math.max(0, Math.round((new Date(end) - new Date(start)) / 60000));
  return Number.isFinite(minutes) ? minutes : null;
}

function latestJourneyTimes(journey) {
  const history = [...(journey?.history || [])].sort(
    (left, right) => new Date(left.changed_at) - new Date(right.changed_at),
  );
  const lastReset = history.findLastIndex((item) => item.to_status === "Scheduled");
  const currentRun = history.slice(lastReset + 1);
  return {
    startedAt: journey?.actual_started_at || currentRun.find(
      (item) => item.to_status === "Running",
    )?.changed_at || null,
    endedAt: journey?.actual_completed_at || (
      journey?.status === "Completed"
        ? currentRun.findLast((item) => item.to_status === "Completed")?.changed_at
        : null
    ),
  };
}

// Route status history is a route-scoped audit trail with no direction or run
// column, so it spans both pickup and drop runs. Slice it at the last
// "Scheduled" administrative restart so the log only shows the current run;
// without this boundary a delay recorded during a pickup run leaks into the
// drop log.
function currentRunHistory(journey) {
  const history = [...(journey?.history || [])].sort(
    (left, right) => new Date(left.changed_at) - new Date(right.changed_at),
  );
  const lastReset = history.findLastIndex((item) => item.to_status === "Scheduled");
  return history.slice(lastReset + 1);
}

function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function tripJourneyStatus(trip) {
  if (!trip) return "Scheduled";
  return {
    scheduled: "Scheduled",
    in_progress: "Running",
    completed: "Completed",
    cancelled: "Cancelled",
  }[trip.status] || "Scheduled";
}

function stopActivityFor(stop, students, mode) {
  const pickupStudents = stop.pickup_stop_id == null
    ? []
    : mode === "pickup"
      ? students.filter((student) => student.pickup_stop_id === stop.pickup_stop_id)
      : [];
  const dropStudents = stop.drop_stop_id == null
    ? []
    : mode === "drop"
      ? students.filter((student) => student.drop_stop_id === stop.drop_stop_id)
      : [];
  const legs = [];
  if (pickupStudents.length) {
    legs.push({
      type: "pickup",
      stopId: stop.pickup_stop_id,
      complete: pickupStudents.every((student) => ["picked", "did_not_board"].includes(student.tripStudent?.boarding_status)),
    });
  }
  if (dropStudents.length) {
    legs.push({
      type: "drop",
      stopId: stop.drop_stop_id,
      complete: dropStudents.every((student) => ["dropped", "drop_not_recorded"].includes(student.tripStudent?.drop_status)),
    });
  }
  return legs;
}

function progressFor(stop, journey, students = [], mode = "pickup") {
  const ids = [stop.pickup_stop_id, stop.drop_stop_id].filter((id) => id != null);
  const entries = (journey?.stops || []).filter((item) => ids.includes(item.stop_id));
  const legs = stopActivityFor(stop, students, mode);
  const activeLegId = mode === "pickup"
    ? stop.pickup_stop_id ?? stop.stop_id
    : stop.drop_stop_id ?? stop.stop_id;
  const activeLeg = entries.find((item) => item.stop_id === activeLegId);
  return {
    entries,
    complete: legs.length
      ? legs.every((leg) => leg.complete)
      : activeLeg?.is_completed === true || !students.some((student) =>
        student[`${mode}_stop_id`] === activeLegId,
      ),
    arrivedAt: entries.find((item) => item.arrived_at)?.arrived_at || null,
  };
}

function studentStatusForStop(student, stop) {
  const pickup = student.pickup_stop_id != null &&
    [stop.pickup_stop_id, stop.stop_id].includes(student.pickup_stop_id);
  const drop = student.drop_stop_id != null &&
    [stop.drop_stop_id, stop.stop_id].includes(student.drop_stop_id);
  return { pickup, drop };
}

function RouteConnector({ complete = false, current = false }) {
  return (
    <span className={`${styles.connector} ${complete ? styles.connectorDone : ""} ${current ? styles.connectorCurrent : ""}`} aria-hidden="true">
      <span />
      <ArrowRight size={17} />
    </span>
  );
}

function ConfirmationDialog({ kind, route, journey, stops, students, pendingItems, activityMode, busy, onCancel, onConfirm }) {
  if (!kind || kind === "delay") return null;
  const isEnd = kind === "end";
  const completed = stops.filter((stop) => progressFor(stop, journey, students, activityMode).complete).length;
  const title = isEnd ? "End this journey?" : "Start this journey?";

  return (
    <RightDrawer open
      title={title}
      description={route?.name ? `${route.name} · #${route.route_id}` : undefined}
      onClose={onCancel}
      closeDisabled={busy}
      icon={<Bus size={20} aria-hidden="true" />}
      footer={
        <div className={styles.dialogActions}>
          <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>Cancel</button>
          <button
            type="button"
            className="btn primary"
            onClick={onConfirm}
            disabled={busy || (isEnd && pendingItems.length > 0)}
          >
            {busy ? "Saving…" : isEnd ? "Confirm End Journey" : "Confirm Start Journey"}
          </button>
        </div>
      }
    >
      <div className={styles.dialog}>
        <p>
          {isEnd
            ? "Confirm the vehicle has reached its destination. This journey will be locked after completion."
            : "Confirm you are ready to begin the assigned route."}
        </p>
        <dl className={styles.dialogFacts}>
          <div><dt>Route</dt><dd>{route?.name} · #{route?.route_id}</dd></div>
          <div><dt>Vehicle</dt><dd>{route?.vehicle || "Not assigned"}</dd></div>
          {isEnd && <div><dt>Stops completed</dt><dd>{completed} of {stops.length}</dd></div>}
          {isEnd && <div><dt>{activityMode === "pickup" ? "Pickups" : "Drops"} pending</dt><dd>{pendingItems.length}</dd></div>}
        </dl>
        {isEnd && pendingItems.length > 0 && (
          <div className={styles.pendingWarning} role="alert">
            <strong>Complete these {activityMode} activities before ending this journey:</strong>
            <ul>
              {pendingItems.map((item) => <li key={`${item.student_id}-${item.activity}`}>{item.label}</li>)}
            </ul>
          </div>
        )}
      </div>
    </RightDrawer>
  );
}

export default function VehicleCurrentStatus() {
  const toast = useToast();
  const [dialog, setDialog] = useState(null);
  const [delayReason, setDelayReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [studentFilter, setStudentFilter] = useState("all");
  const [activityMode, setActivityMode] = useState("pickup");
  const [expandedStudentId, setExpandedStudentId] = useState(null);
  const [logExpanded, setLogExpanded] = useState(false);
  const tripDate = localDateKey();
  const { data: routes, loading: routesLoading, error: routesError } = useApi(
    () => transportApi.listRoutes(),
    [],
  );
  const route = Array.isArray(routes) ? routes[0] : null;
  const {
    data,
    loading,
    error,
    refetch,
  } = useApi(async () => {
    if (!route) return null;
    const [journey, stops, students, trips] = await Promise.all([
      transportApi.getRouteJourney(route.route_id),
      transportApi.listStops(route.route_id),
      transportApi.listRouteStudents(route.route_id),
      tripsApi.listMyTrips({ from_date: tripDate, to_date: tripDate }),
    ]);
    const tripSummary = trips.find(
      (item) => item.route_id === route.route_id && item.direction === activityMode,
    );
    const trip = tripSummary
      ? await tripsApi.getMyTripDetails(tripSummary.trip_id)
      : null;
    return { journey, stops, students, trip };
  }, [route?.route_id, activityMode, tripDate]);

  const routeJourney = data?.journey || route;
  const trip = data?.trip;
  const tripStatus = tripJourneyStatus(trip);
  const journey = useMemo(() => ({
    ...routeJourney,
    status: tripStatus,
    current_stop_id: null,
    actual_started_at: trip?.started_at || null,
    actual_completed_at: trip?.ended_at || null,
    stops: [],
    history: [],
  }), [routeJourney, trip, tripStatus]);
  const stops = useMemo(
    () => [...(data?.stops || [])].sort(
      (left, right) =>
        (left.pickup_order ?? left.drop_order ?? 0) -
        (right.pickup_order ?? right.drop_order ?? 0),
    ),
    [data?.stops],
  );
  const tripStudentsById = useMemo(
    () => new Map((trip?.students || []).map((student) => [student.student_id, student])),
    [trip?.students],
  );
  const students = useMemo(
    () => (data?.students || [])
      .filter((student) => student[`${activityMode}_stop_id`] != null)
      .map((student) => {
        const tripStudent = tripStudentsById.get(student.student_id) || null;
        const status = activityMode === "pickup"
          ? tripStudent?.boarding_status === "picked"
            ? "picked"
            : tripStudent?.boarding_status === "did_not_board"
              ? "did_not_board"
              : "pending"
          : tripStudent?.drop_status === "dropped"
            ? "dropped"
            : tripStudent?.drop_status === "drop_not_recorded"
              ? "drop_not_recorded"
              : "pending";
        return { ...student, tripStudent, status };
      }),
    [activityMode, data?.students, tripStudentsById],
  );
  const { startedAt, endedAt } = latestJourneyTimes(journey);
  const completedStops = stops.filter((stop) => progressFor(stop, journey, students, activityMode).complete).length;
  const progress = stops.length ? Math.round((completedStops / stops.length) * 100) : 0;
  const currentStopIndex = useMemo(() => {
    if (!stops.length) return -1;
    const firstPending = stops.findIndex((stop) => !progressFor(stop, journey, students, activityMode).complete);
    return firstPending >= 0 ? firstPending : stops.length - 1;
  }, [journey, stops, students, activityMode]);
  const nextStopIndex = currentStopIndex < 0
    ? 0
    : currentStopIndex >= 0 && !progressFor(stops[currentStopIndex], journey, students, activityMode).complete
      ? currentStopIndex
      : currentStopIndex + 1;
  const currentStop = stops[currentStopIndex] || null;
  const nextStop = stops[nextStopIndex] || null;
  const pendingItems = students.flatMap((student) => {
    const assignedStops = [student.pickup_stop_id, student.drop_stop_id]
      .filter((id) => id != null)
      .map((id) => stops.find((stop) => [stop.pickup_stop_id, stop.drop_stop_id].includes(id))?.stop_name)
      .filter(Boolean);
    const studentName = student.student_name || `Student #${student.student_id}`;
    const pending = [];
    if (activityMode === "pickup" && student.status === "pending") {
      pending.push({
        student_id: student.student_id,
        activity: "pickup",
        label: `Pickup · ${studentName}${assignedStops[0] ? ` · ${assignedStops[0]}` : ""}`,
      });
    }
    if (activityMode === "drop" && !["dropped", "drop_not_recorded"].includes(student.status)) {
      pending.push({
        student_id: student.student_id,
        activity: "drop",
        label: `Drop · ${studentName}${assignedStops.at(-1) ? ` · ${assignedStops.at(-1)}` : ""}`,
      });
    }
    return pending;
  });
  useEffect(() => {
    if (trip?.status !== "in_progress") return undefined;
    const timer = window.setInterval(refetch, 30_000);
    return () => window.clearInterval(timer);
  }, [trip?.status, refetch]);

  async function perform(action, message) {
    if (!route || busy) return;
    setBusy(true);
    try {
      await action();
      await refetch();
      if (message) toast(message);
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function confirmJourneyAction() {
    if (dialog === "start") {
      await perform(async () => {
        const tripSession = trip || await tripsApi.createTrip({
          route_id: route.route_id,
          trip_date: tripDate,
          direction: activityMode,
        });
        await tripsApi.startTrip(tripSession.trip_id);
      }, `${activityMode === "pickup" ? "Pickup" : "Drop"} journey started`);
    } else if (dialog === "end" && trip) {
      await perform(() => tripsApi.completeTrip(trip.trip_id), `${activityMode === "pickup" ? "Pickup" : "Drop"} journey completed`);
    }
    setDialog(null);
  }

  async function updateStudent(student, status) {
    if (!route || !trip || busy) return;
    const stopId = activityMode === "pickup" ? student.pickup_stop_id : student.drop_stop_id;
    const update = activityMode === "pickup"
      ? {
        boarding_status: status === "picked" ? "picked" : "did_not_board",
        ...(stopId != null ? { boarding_stop_id: stopId } : {}),
      }
      : {
        drop_status: status === "dropped" ? "dropped" : "drop_not_recorded",
        ...(stopId != null ? { drop_stop_id: stopId } : {}),
      };
    setBusy(true);
    try {
      await tripsApi.updateTripStudent(trip.trip_id, student.student_id, update);
      toast(`${student.student_name || "Student"} status updated`);
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
      refetch();
    } finally {
      setBusy(false);
    }
  }

  if (routesLoading) return <PilotShell><Spinner /></PilotShell>;
  if (routesError) return <PilotShell><ErrorBanner message={routesError} /></PilotShell>;
  if (!route) {
    return (
      <PilotShell>
        <div className={styles.page}>
          <div className="scr-title">Vehicle Journey</div>
          <Empty>No route is assigned to your Pilot account.</Empty>
        </div>
      </PilotShell>
    );
  }

  const firstScheduled = stops.map((stop) => stop.pickup_time || stop.drop_time).find(Boolean);
  const lastScheduled = [...stops].reverse().map((stop) => stop.drop_time || stop.pickup_time).find(Boolean);
  const duration = minutesBetween(startedAt, endedAt);
  const status = tripJourneyStatus(trip) === "Running" && routeJourney?.status === "Delayed"
    ? "Delayed"
    : tripJourneyStatus(trip);
  const lastUpdated = trip?.updated_at || trip?.ended_at || trip?.started_at || routeJourney?.last_status_update || routeJourney?.history?.at(-1)?.changed_at;
  const stale = lastUpdated && Date.now() - new Date(lastUpdated).getTime() > 5 * 60_000;
  const activeStop = currentStop || nextStop;
  const activeProgress = activeStop ? progressFor(activeStop, journey, students, activityMode) : { entries: [], complete: true };
  const isAtStop = trip?.status === "in_progress" && !!activeStop;
  const currentStopStudents = activeStop
    ? students.filter((student) =>
      activityMode === "pickup"
        ? studentStatusForStop(student, activeStop).pickup
        : studentStatusForStop(student, activeStop).drop,
    )
    : [];
  const hasPendingActivity = (student, stop = null, mode = activityMode) => {
    const assigned = stop
      ? studentStatusForStop(student, stop)[mode]
      : student[`${mode}_stop_id`] != null;
    return assigned && (
      mode === "pickup"
        ? student.status === "pending"
        : !["dropped", "drop_not_recorded"].includes(student.status)
    );
  };
  const modeStudents = students;
  const visibleStudents = (studentFilter === "current"
    ? currentStopStudents
    : studentFilter === "pending"
      ? modeStudents.filter((student) => hasPendingActivity(student, null, activityMode))
      : modeStudents
  );
  const originName = route.start_location || route.origin || route.from_location || "Route origin";
  const destinationName = route.school_name || route.destination || route.end_location || "School";
  const endJourneyAvailable = trip?.status === "in_progress" && pendingItems.length === 0;
  const expectedCount = students.length;
  const boardedCount = students.filter((student) => (
    activityMode === "pickup" ? student.status === "picked" : student.status === "dropped"
  )).length;
  const pendingCount = students.filter((student) => hasPendingActivity(student, null, activityMode)).length;
  const absentCount = students.filter((student) => (
    ["did_not_board", "drop_not_recorded"].includes(student.status)
  )).length;
  const nextStopTime = nextStop
    ? (activityMode === "pickup" ? nextStop.pickup_time : nextStop.drop_time) ||
      nextStop.pickup_time ||
      nextStop.drop_time
    : null;
  const etaMinutes = minutesUntil(nextStopTime);
  const etaLabel = etaMinutes == null ? "—" : etaMinutes <= 0 ? "Due" : `${etaMinutes} min`;
  const mapQuery = [nextStop?.stop_name, route.school_name].filter(Boolean).join(", ") || route.name;
  const mapHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`;
  const journeyLog = [];
  if (startedAt) journeyLog.push({ key: "start", at: startedAt, label: "Journey started" });
  stops.forEach((stop, index) => {
    const ids = [stop.stop_id, stop.pickup_stop_id, stop.drop_stop_id].filter((id) => id != null);
    const arrival = (routeJourney?.stops || []).find(
      (item) => ids.includes(item.stop_id) && item.arrived_at,
    );
    if (arrival?.arrived_at) {
      journeyLog.push({
        key: `stop-${stop.stop_id}`,
        at: arrival.arrived_at,
        label: `Reached Stop ${index + 1} – ${stop.stop_name}`,
      });
    }
  });
  // Route history has no direction or run column, so scope it to the current
  // run (the last "Scheduled" reset). Delays recorded during a pickup run
  // must not leak into the drop log.
  if (startedAt) {
    currentRunHistory(routeJourney).forEach((item) => {
      if (item.to_status === "Delayed") {
        journeyLog.push({
          key: `history-${item.history_id}`,
          at: item.changed_at,
          label: item.reason ? `Marked delayed · ${item.reason}` : "Marked delayed",
        });
      }
    });
  }
  if (endedAt) journeyLog.push({ key: "end", at: endedAt, label: "Journey completed" });
  journeyLog.sort((left, right) => new Date(left.at) - new Date(right.at));
  const visibleLog = logExpanded ? journeyLog : journeyLog.slice(-4);

  return (
    <PilotShell>
      <main className={styles.page}>
        <PageHeader
          title="Vehicle Status"
          subtitle="Track and manage your vehicle journey, stops and student pickup/drop."
          action={(
            <div className={styles.headerActions}>
              <span
                className={`${styles.livePill} ${ACTIVE_STATUSES.has(status) ? "" : styles.livePillIdle}`}
              >
                <span className={styles.liveDot} aria-hidden="true" />
                Live Journey
              </span>
              <button
                type="button"
                className={styles.refreshButton}
                onClick={refetch}
                disabled={loading}
                aria-label="Refresh journey status"
              >
                <RefreshCw size={18} aria-hidden="true" />
              </button>
            </div>
          )}
        />

        <div className={styles.activityModeTabs} role="tablist" aria-label="Student activity">
          <button
            type="button"
            role="tab"
            id="pickup-activity-tab"
            aria-selected={activityMode === "pickup"}
            aria-controls="student-activity-panel"
            className={activityMode === "pickup" ? styles.activityModeActive : ""}
            onClick={() => {
              setActivityMode("pickup");
              setStudentFilter("all");
            }}
          >
            Pickup
          </button>
          <button
            type="button"
            role="tab"
            id="drop-activity-tab"
            aria-selected={activityMode === "drop"}
            aria-controls="student-activity-panel"
            className={activityMode === "drop" ? styles.activityModeActive : ""}
            onClick={() => {
              setActivityMode("drop");
              setStudentFilter("all");
            }}
          >
            Drop
          </button>
        </div>

        <ErrorBanner message={error} />
        {loading && !data ? <Spinner /> : (
          <>
            <div className={styles.contentGrid}>
              <div className={styles.mainColumn}>
                <section className={styles.hero} aria-label="Assigned journey">
                  <div className={styles.heroTop}>
                    <div className={styles.routeIdentity}>
                      <span className={styles.routeIcon}><Bus size={26} /></span>
                      <div className={styles.routeText}>
                        <h2>{route.name}</h2>
                        <p className={styles.vehicle}>
                          Vehicle: <strong>{route.vehicle || "Not assigned"}</strong>
                          <span className={styles.metaDivider} aria-hidden="true" />
                          Reg: <strong>{route.registration_no || route.registration || route.plate_number || "—"}</strong>
                        </p>
                      </div>
                    </div>
                    <span className={`${styles.statusPill} ${styles[statusClassKey(status)] || ""}`}>
                      {STATUS_LABEL[status] || status}
                    </span>
                    <div className={styles.heroProgress}>
                      <strong>Journey Progress: {progress}%</strong>
                      <div
                        className={styles.progressTrack}
                        role="progressbar"
                        aria-valuenow={progress}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <span style={{ width: `${progress}%` }} />
                      </div>
                    </div>
                  </div>

                  {journey?.delay_reason && status === "Delayed" && (
                    <div className={styles.delayNote}><Clock3 size={16} /> {journey.delay_reason}</div>
                  )}

                  <div className={styles.heroBottom}>
                    <dl className={styles.scheduleRow}>
                      <div className={styles.scheduleItem}>
                        <span className={`${styles.scheduleIcon} ${styles.scheduleIconInfo}`}>
                          <CalendarDays size={20} />
                        </span>
                        <div>
                          <dt>Today</dt>
                          <dd>{todayLabel()}</dd>
                        </div>
                      </div>
                      <div className={styles.scheduleItem}>
                        <span className={`${styles.scheduleIcon} ${styles.scheduleIconInfo}`}>
                          <Clock3 size={20} />
                        </span>
                        <div>
                          <dt>Scheduled Start</dt>
                          <dd>{timeLabel(firstScheduled)}</dd>
                        </div>
                      </div>
                      <div className={styles.scheduleItem}>
                        <span className={`${styles.scheduleIcon} ${styles.scheduleIconAccent}`}>
                          <Play size={19} />
                        </span>
                        <div>
                          <dt>Actual Start</dt>
                          <dd>{timeLabel(startedAt)}</dd>
                        </div>
                      </div>
                      <div className={styles.scheduleItem}>
                        <span className={`${styles.scheduleIcon} ${styles.scheduleIconInfo}`}>
                          <Flag size={19} />
                        </span>
                        <div>
                          <dt>Expected Arrival</dt>
                          <dd>{timeLabel(lastScheduled)}</dd>
                        </div>
                      </div>
                      {endedAt && (
                        <div className={styles.scheduleItem}>
                          <span className={`${styles.scheduleIcon} ${styles.scheduleIconDone}`}>
                            <Check size={19} />
                          </span>
                          <div>
                            <dt>Actual End</dt>
                            <dd>{timeLabel(endedAt)}</dd>
                          </div>
                        </div>
                      )}
                    </dl>

                    <div className={styles.actionBar} aria-label="Journey actions">
                      {status === "Scheduled" && (
                        <button
                          type="button"
                          className={styles.completeAction}
                          disabled={busy}
                          onClick={() => setDialog("start")}
                        >
                          <Play size={16} fill="currentColor" /> Start Journey
                        </button>
                      )}
                      {status === "Delayed" && (
                        <button
                          type="button"
                          className={styles.completeAction}
                          disabled={busy}
                          onClick={() => perform(() => transportApi.startRoute(route.route_id), "Journey resumed")}
                        >
                          <Play size={16} fill="currentColor" /> Resume Journey
                        </button>
                      )}
                      {["Starting Soon", "Running", "At Stop"].includes(status) && (
                        <button
                          type="button"
                          className={styles.secondaryAction}
                          aria-label="Mark Delayed"
                          disabled={busy}
                          onClick={() => setDialog("delay")}
                        >
                          <Pause size={16} /> Pause
                        </button>
                      )}
                      {trip?.status === "in_progress" && (
                        <button
                          type="button"
                          className={styles.completeAction}
                          disabled={busy || !endJourneyAvailable}
                          title={endJourneyAvailable
                            ? "Complete this journey"
                            : "Record every pending student activity before completing the journey."}
                          onClick={() => setDialog("end")}
                        >
                          <CheckCircle2 size={16} /> Complete Journey
                        </button>
                      )}
                      {status === "Completed" && (
                        <span className={styles.terminalAction}><CheckCircle2 size={17} /> Journey Completed</span>
                      )}
                      {status === "Cancelled" && (
                        <span className={styles.terminalAction}>Journey Cancelled</span>
                      )}
                    </div>
                  </div>

                  {ACTIVE_STATUSES.has(status) && (
                    <p className={styles.manualStatus}>Manual Pilot updates · no GPS tracking</p>
                  )}
                </section>

                <section className={styles.routePanel} aria-labelledby="route-progress-heading">
                  <div className={styles.sectionHeading}>
                    <h2 id="route-progress-heading">
                      Route Progress <span className={styles.headingCount}>({stops.length} Stops)</span>
                    </h2>
                    <div className={styles.etaBox}>
                      <Clock3 size={16} aria-hidden="true" />
                      ETA to next stop: <strong>{etaLabel}</strong>
                    </div>
                  </div>
                  {stale && ACTIVE_STATUSES.has(status) && (
                    <div className={styles.staleNotice} role="status">
                      This status was last updated over five minutes ago. Refresh before acting.
                    </div>
                  )}
                  <div className={styles.routeBody}>
                    <div className={styles.routeScroller} tabIndex={0} aria-label="Scrollable route timeline">
                      <div className={styles.routeTrack}>
                        <div className={`${styles.node} ${status !== "Scheduled" ? styles.done : styles.upcoming}`}>
                          <span className={styles.marker}><Check size={18} /></span>
                          <span className={styles.nodeName}>A</span>
                          <small>{originName}</small>
                        </div>
                        <RouteConnector complete={status !== "Scheduled" && currentStopIndex > 0} current={currentStopIndex === 0} />
                        {stops.map((stop, index) => {
                          const state = progressFor(stop, journey, students, activityMode);
                          const scheduledTime = (activityMode === "pickup" ? stop.pickup_time : stop.drop_time) ||
                            stop.pickup_time || stop.drop_time;
                          const current = index === currentStopIndex && ACTIVE_STATUSES.has(status) && !state.complete;
                          const tone = current ? styles.current : state.complete ? styles.done : styles.upcoming;
                          return (
                            <div className={styles.nodeWrap} key={stop.stop_id}>
                              <div className={`${styles.node} ${tone}`}>
                                <span className={styles.marker}>
                                  {current ? <MapPin size={18} /> : state.complete ? <Check size={17} /> : <MapPin size={16} />}
                                </span>
                                <span className={styles.nodeName}>Stop {index + 1}</span>
                                <small>{stop.stop_name}</small>
                                {current && <span className={styles.currentTag}>(Current)</span>}
                                {scheduledTime && (
                                  <span className={styles.nodeTime}>{timeLabel(scheduledTime)}</span>
                                )}
                              </div>
                              <RouteConnector
                                complete={state.complete}
                                current={currentStopIndex === index + 1 && ACTIVE_STATUSES.has(status)}
                              />
                            </div>
                          );
                        })}
                        <div className={`${styles.node} ${status === "Completed" ? styles.done : styles.destination}`}>
                          <span className={styles.marker}><Flag size={18} /></span>
                          <span className={styles.nodeName}>B</span>
                          <small>{destinationName}</small>
                          <span className={styles.nodeTime}>{timeLabel(lastScheduled)}</span>
                        </div>
                      </div>
                    </div>

                    <div className={styles.mapPreview}>
                      <svg className={styles.mapCanvas} viewBox="0 0 220 130" aria-hidden="true" focusable="false">
                        <rect width="220" height="130" fill="#eef2ef" />
                        <path d="M0 38 H220" stroke="#dfe6e2" strokeWidth="11" />
                        <path d="M0 98 H220" stroke="#dfe6e2" strokeWidth="7" />
                        <path d="M72 0 V130" stroke="#e6ebe8" strokeWidth="9" />
                        <path d="M154 0 V130" stroke="#e6ebe8" strokeWidth="6" />
                        <path
                          d="M14 102 C56 98, 62 58, 108 56 S172 34, 206 30"
                          fill="none"
                          stroke="#1e88e5"
                          strokeWidth="4"
                          strokeLinecap="round"
                        />
                        <circle cx="14" cy="102" r="5" fill="#1e88e5" />
                        <circle cx="108" cy="56" r="6" fill="#1e88e5" stroke="#fff" strokeWidth="2" />
                        <circle cx="206" cy="30" r="6" fill="#e53935" stroke="#fff" strokeWidth="2" />
                      </svg>
                      <a
                        className={styles.mapLink}
                        href={mapHref}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <MapIcon size={15} aria-hidden="true" /> View Map
                      </a>
                    </div>
                  </div>

                  <div className={styles.routeStats}>
                    <span>Total stops <strong>{stops.length}</strong></span>
                    <span>Completed <strong>{completedStops}</strong></span>
                    <span>Upcoming <strong>{Math.max(0, stops.length - completedStops - (isAtStop ? 1 : 0))}</strong></span>
                    <span>Current stop <strong>{currentStop?.stop_name || (status === "Scheduled" ? "Not started" : "—")}</strong></span>
                    <span>Next stop <strong>{nextStop?.stop_name || "Destination"}</strong></span>
                    <span className={styles.updated}>
                      <Clock3 size={13} aria-hidden="true" /> Updated: {dateTimeLabel(lastUpdated)}
                    </span>
                  </div>
                </section>

                <section
                  className={styles.stopsSection}
                  id="student-activity-panel"
                  role="tabpanel"
                  aria-labelledby={`${activityMode}-activity-tab`}
                >
                  <div className={styles.sectionHeading}>
                    <div>
                      <h2 id="student-activity-heading">
                        Student Activity{activeStop ? ` – ${activeStop.stop_name} (Stop ${currentStopIndex + 1})` : ""}
                      </h2>
                      <p className={styles.sectionMeta}>
                        {activityMode === "pickup" ? "Pickup Student Activity" : "Drop Student Activity"}
                        {activeStop && (
                          <> · Scheduled {timeLabel(activityMode === "pickup" ? activeStop.pickup_time : activeStop.drop_time)} · Arrived {timeLabel(activeProgress.arrivedAt)}</>
                        )}
                      </p>
                    </div>
                    <div className={styles.studentFilters}>
                      <select
                        value={studentFilter}
                        onChange={(event) => setStudentFilter(event.target.value)}
                        aria-label="Filter student activity"
                      >
                        <option value="current">Current Stop{activeStop ? ` (Stop ${currentStopIndex + 1})` : ""}</option>
                        <option value="all">All Stops</option>
                        <option value="pending">Pending ({students.filter((student) => hasPendingActivity(student)).length})</option>
                      </select>
                      <ChevronDown size={15} aria-hidden="true" />
                    </div>
                  </div>

                  <div className={styles.statGrid}>
                    <div className={`${styles.statTile} ${styles.statExpected}`}>
                      <span className={styles.statIcon}><Users size={18} /></span>
                      <div><strong>{expectedCount}</strong><span>Expected</span></div>
                    </div>
                    <div className={`${styles.statTile} ${styles.statBoarded}`}>
                      <span className={styles.statIcon}><Check size={18} /></span>
                      <div><strong>{boardedCount}</strong><span>{activityMode === "pickup" ? "Boarded" : "Dropped"}</span></div>
                    </div>
                    <div className={`${styles.statTile} ${styles.statPending}`}>
                      <span className={styles.statIcon}><Hourglass size={17} /></span>
                      <div><strong>{pendingCount}</strong><span>Pending</span></div>
                    </div>
                    <div className={`${styles.statTile} ${styles.statAbsent}`}>
                      <span className={styles.statIcon}><X size={18} /></span>
                      <div><strong>{absentCount}</strong><span>Absent</span></div>
                    </div>
                  </div>

                  {stops.length ? (
                    visibleStudents.length ? (
                      <div className={styles.studentTableScroller}>
                        <table className={styles.studentTable}>
                          <thead>
                            <tr>
                              <th scope="col">Student</th>
                              <th scope="col">Class</th>
                              <th scope="col">Status</th>
                              <th scope="col">{activityMode === "pickup" ? "Boarded At" : "Dropped At"}</th>
                              <th scope="col">Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {visibleStudents.map((student) => {
                              const activityStopId = student[`${activityMode}_stop_id`];
                              const activityStop = stops.find((stop) =>
                                [stop.pickup_stop_id, stop.drop_stop_id].includes(activityStopId),
                              );
                              const currentActivity = activeStop ? studentStatusForStop(student, activeStop) : { pickup: false, drop: false };
                              const pickupDone = ["picked", "did_not_board"].includes(student.status);
                              const dropDone = ["dropped", "drop_not_recorded"].includes(student.status);
                              const canPickUp = student.status === "pending" && currentActivity.pickup && isAtStop;
                              const canDropOff = currentActivity.drop && isAtStop && student.status === "pending";
                              const activityDone = activityMode === "pickup" ? pickupDone : dropDone;
                              const activityPending = activityMode === "pickup"
                                ? student.status === "pending"
                                : !["dropped", "drop_not_recorded"].includes(student.status);
                              const absent = activityMode === "pickup"
                                ? student.status === "did_not_board"
                                : student.status === "drop_not_recorded";
                              const scheduledTime = activityMode === "pickup"
                                ? activityStop?.pickup_time
                                : activityStop?.drop_time;
                              const actualTime = activityMode === "pickup"
                                ? student.tripStudent?.boarding_at || student.picked_at || student.pickup_recorded_at || student.boarding_at
                                : student.tripStudent?.drop_at || student.dropped_at || student.drop_recorded_at || student.drop_at;
                              const contact = student.guardian_phone || student.parent_phone || student.phone || student.contact_no;
                              const studentName = student.student_name || `Student #${student.student_id}`;
                              const expanded = expandedStudentId === student.student_id;
                              return (
                                <Fragment key={student.student_id}>
                                  <tr>
                                    <td data-label="Student">
                                      <div className={styles.studentCell}>
                                        <span className={styles.avatar} aria-hidden="true">{initials(studentName)}</span>
                                        <strong>{studentName}</strong>
                                      </div>
                                    </td>
                                    <td data-label="Class">{student.class_name || student.grade_level || student.class || "—"}</td>
                                    <td data-label="Status">
                                      <span className={`${styles.activityStatus} ${["did_not_board", "drop_not_recorded"].includes(student.status) ? styles.activityAbsent : activityDone ? styles.activityDone : styles.activityPending}`}>
                                        {["did_not_board", "drop_not_recorded"].includes(student.status) ? <X size={14} /> : activityDone ? <Check size={14} /> : <Hourglass size={13} />}
                                        {activityDone
                                          ? ["did_not_board", "drop_not_recorded"].includes(student.status)
                                            ? "Absent"
                                            : activityMode === "pickup" ? "Picked" : "Dropped"
                                          : "Pending"}
                                      </span>
                                    </td>
                                    <td data-label={activityMode === "pickup" ? "Boarded At" : "Dropped At"}>
                                      {activityDone && !absent ? timeLabel(actualTime) : "—"}
                                    </td>
                                    <td data-label="Action">
                                      <div className={styles.rowActions}>
                                        {contact && (
                                          <a className={styles.iconAction} href={`tel:${contact}`} aria-label={`Call ${studentName}`}>
                                            <Phone size={15} aria-hidden="true" />
                                          </a>
                                        )}
                                        <button
                                          type="button"
                                          className={styles.iconAction}
                                          aria-label={`Show details for ${studentName}`}
                                          aria-expanded={expanded}
                                          onClick={() => setExpandedStudentId(expanded ? null : student.student_id)}
                                        >
                                          <Info size={15} aria-hidden="true" />
                                        </button>
                                        {activityPending && activityMode === "pickup" && canPickUp && (
                                          <div className={styles.studentActions}>
                                            <button type="button" className={styles.studentAction} disabled={busy} onClick={() => updateStudent(student, "picked")}>
                                              <Check size={14} /> Mark Picked Up
                                            </button>
                                            <button type="button" className={`${styles.studentAction} ${styles.absentAction}`} disabled={busy} onClick={() => updateStudent(student, "did_not_board")}>
                                              <X size={14} /> Mark Absent
                                            </button>
                                          </div>
                                        )}
                                        {activityPending && activityMode === "drop" && canDropOff && (
                                          <div className={styles.studentActions}>
                                            <button type="button" className={styles.studentAction} disabled={busy} onClick={() => updateStudent(student, "dropped")}>
                                              <Check size={14} /> Mark Dropped
                                            </button>
                                            <button type="button" className={`${styles.studentAction} ${styles.absentAction}`} disabled={busy} onClick={() => updateStudent(student, "absent")}>
                                              <X size={14} /> Mark Absent
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                  {expanded && (
                                    <tr className={styles.detailRow}>
                                      <td colSpan={5}>
                                        <dl>
                                          <div><dt>Stop</dt><dd>{activityStop?.stop_name || "—"}</dd></div>
                                          <div><dt>Scheduled</dt><dd>{timeLabel(scheduledTime)}</dd></div>
                                          <div><dt>Recorded</dt><dd>{actualTime ? timeLabel(actualTime) : "—"}</dd></div>
                                          <div><dt>Guardian</dt><dd>{contact || "Not on file"}</dd></div>
                                        </dl>
                                      </td>
                                    </tr>
                                  )}
                                </Fragment>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <Empty>{studentFilter === "current" ? "No students are assigned to this stop." : "No students match this filter."}</Empty>
                    )
                  ) : (
                    <Empty>No stops are configured for this route.</Empty>
                  )}
                </section>
              </div>

              <aside className={styles.sideColumn}>
                <section className={styles.summaryPanel} aria-label="Journey summary">
                  <div className={styles.panelHeading}>
                    <span className={styles.panelIcon}><BarChart3 size={17} /></span>
                    <h3>Journey Summary</h3>
                  </div>
                  <dl className={styles.summaryList}>
                    <div><dt>Total Students</dt><dd>{expectedCount}</dd></div>
                    <div className={styles.summaryBoarded}><dt>Boarded</dt><dd>{boardedCount}</dd></div>
                    <div className={styles.summaryPending}><dt>Pending</dt><dd>{pendingCount}</dd></div>
                    <div className={styles.summaryAbsent}><dt>Absent</dt><dd>{absentCount}</dd></div>
                    <div><dt>Completed Stops</dt><dd>{completedStops} / {stops.length}</dd></div>
                    <div className={styles.summaryCurrentStop}><dt>Current Stop</dt><dd>{currentStop?.stop_name || (status === "Scheduled" ? "Not started" : "—")}</dd></div>
                    {duration != null && <div><dt>Duration</dt><dd>{duration} min</dd></div>}
                  </dl>
                </section>

                <section className={styles.history} aria-label="Journey history">
                  <div className={styles.panelHeading}>
                    <span className={styles.panelIcon}><ClipboardList size={17} /></span>
                    <h3 id="journey-log-title">Journey Log</h3>
                    {journeyLog.length > 4 && (
                      <button
                        type="button"
                        className={styles.viewAll}
                        aria-expanded={logExpanded}
                        onClick={() => setLogExpanded((value) => !value)}
                      >
                        {logExpanded ? "Show less" : "View All"}
                      </button>
                    )}
                  </div>
                  {visibleLog.length ? (
                    <ol className={styles.logList}>
                      {visibleLog.map((item) => {
                        const current = ACTIVE_STATUSES.has(status) && item.key === journeyLog.at(-1)?.key;
                        return (
                          <li key={item.key} className={current ? styles.logCurrent : ""}>
                            <span className={styles.logMarker} aria-hidden="true">
                              {current ? <MapPin size={13} /> : <Check size={13} />}
                            </span>
                            <span className={styles.logTime}>{timeLabel(item.at)}</span>
                            <span className={styles.logLabel}>
                              {item.label}
                              {current && <em> (Current)</em>}
                            </span>
                          </li>
                        );
                      })}
                    </ol>
                  ) : (
                    <p className={styles.logEmpty}>Journey events will appear here once the journey starts.</p>
                  )}
                </section>
              </aside>
            </div>

            <ConfirmationDialog
              kind={dialog}
              route={route}
              journey={journey}
              stops={stops}
              students={students}
              pendingItems={pendingItems}
              activityMode={activityMode}
              busy={busy}
              onCancel={() => setDialog(null)}
              onConfirm={confirmJourneyAction}
            />
            {dialog === "delay" && (
              <RightDrawer open
                title="Mark journey delayed"
                description="Add a reason so the journey history explains the delay."
                onClose={() => setDialog(null)}
                closeDisabled={busy}
                footer={
                  <div className={styles.dialogActions}>
                    <button type="button" className="btn ghost" onClick={() => setDialog(null)} disabled={busy}>Cancel</button>
                    <button type="submit" form="delay-reason-form" className="btn primary" disabled={busy || !delayReason.trim()}>Save delay</button>
                  </div>
                }
              >
                <form
                  id="delay-reason-form"
                  className={styles.dialog}
                  onSubmit={(event) => {
                    event.preventDefault();
                    const reason = delayReason.trim();
                    if (!reason) return;
                    perform(
                      () => transportApi.markRouteDelayed(route.route_id, reason),
                      "Journey marked delayed",
                    );
                    setDialog(null);
                    setDelayReason("");
                  }}
                >
                  <label className={styles.reasonLabel} htmlFor="delay-reason">Reason</label>
                  <textarea
                    id="delay-reason"
                    rows="3"
                    maxLength="255"
                    value={delayReason}
                    onChange={(event) => setDelayReason(event.target.value)}
                    required
                  />
                </form>
              </RightDrawer>
            )}
          </>
        )}
      </main>
    </PilotShell>
  );
}
