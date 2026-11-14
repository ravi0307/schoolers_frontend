import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Bus,
  CalendarDays,
  Check,
  Clock3,
  Flag,
  Hourglass,
  MapPin,
  Play,
  RefreshCw,
  Square,
  Users,
  X,
} from "lucide-react";
import PilotShell from "../../components/layout/PilotShell";
import Modal from "../../components/ui/Modal";
import PageHeader from "../../components/ui/PageHeader";
import { useApi } from "../../hooks/useApi";
import * as transportApi from "../../api/transport";
import * as tripsApi from "../../api/trips";
import { apiErrorMessage } from "../../api/client";
import { useToast } from "../../context/ToastContext";
import { Empty, ErrorBanner, Pill, Spinner } from "../../components/ui/Primitives";
import styles from "./VehicleCurrentStatus.module.css";

const ACTIVE_STATUSES = new Set(["Starting Soon", "Running", "Delayed", "At Stop"]);
const STATUS_TONE = {
  Scheduled: "info",
  "Starting Soon": "info",
  Running: "ok",
  Delayed: "warn",
  "At Stop": "info",
  Completed: "ok",
  Cancelled: "mute",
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
    <Modal onClose={onCancel} titleId="journey-confirm-title" panelClassName={styles.confirmPanel}>
      <div className={styles.dialog}>
        <div className={styles.dialogIcon}><Bus size={22} aria-hidden="true" /></div>
        <h2 id="journey-confirm-title">{title}</h2>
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
      </div>
    </Modal>
  );
}

export default function VehicleCurrentStatus() {
  const toast = useToast();
  const [dialog, setDialog] = useState(null);
  const [delayReason, setDelayReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [studentFilter, setStudentFilter] = useState("current");
  const [activityMode, setActivityMode] = useState("pickup");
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
  const pickedActivityCount = currentStopStudents.filter((student) => student.status === "picked").length;
  const absentActivityCount = currentStopStudents.filter((student) => (
    activityMode === "pickup"
      ? student.status === "did_not_board"
      : student.status === "drop_not_recorded"
  )).length;
  const droppedActivityCount = currentStopStudents.filter((student) => student.status === "dropped").length;
  const pendingActivityCount = currentStopStudents.filter(
    (student) => hasPendingActivity(student, activeStop, activityMode),
  ).length;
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
  const journeyAction = status === "Scheduled"
    ? (
      <button type="button" className="btn primary" disabled={busy} onClick={() => setDialog("start")}>
        <Play size={17} fill="currentColor" /> Start Journey
      </button>
    )
    : status === "Delayed"
      ? (
        <button type="button" className="btn primary" disabled={busy} onClick={() => perform(() => transportApi.startRoute(route.route_id), "Journey resumed")}>
          Resume Journey
        </button>
      )
      : status === "Completed"
        ? <button type="button" className="btn ghost" disabled>Completed</button>
        : status === "Cancelled"
          ? <button type="button" className="btn ghost" disabled>Cancelled</button>
          : null;

  return (
    <PilotShell>
      <main className={styles.page}>
        <PageHeader
          title="Vehicle Status"
          subtitle="Track and manage your vehicle journey, stops and student pickup/drop."
          icon={<Bus size={23} />}
          action={journeyAction}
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
              setStudentFilter("current");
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
              setStudentFilter("current");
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
                      <span className={styles.routeIcon}><Bus size={23} /></span>
                      <div>
                        <h2>{route.name}</h2>
                        <span className={styles.vehicle}>Vehicle: <strong>{route.vehicle || "Not assigned"}</strong></span>
                      </div>
                    </div>
                    <Pill tone={STATUS_TONE[status] || "mute"}><span className={styles.statusIcon}>{status === "Running" ? <Play size={14} fill="currentColor" /> : null}</span>{status}</Pill>
                    <div className={styles.heroProgress}>
                      <strong>Progress: {progress}%</strong>
                      <div className={styles.progressTrack} role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
                        <span style={{ width: `${progress}%` }} />
                      </div>
                    </div>
                  </div>

                  {journey?.delay_reason && status === "Delayed" && (
                    <div className={styles.delayNote}><Clock3 size={16} /> {journey.delay_reason}</div>
                  )}

                  <div className={styles.scheduleRow}>
                    <div className={styles.scheduleItem}>
                      <span className={styles.scheduleIcon}><CalendarDays size={20} /></span>
                      <span>Scheduled</span><strong>{timeLabel(firstScheduled)}</strong>
                    </div>
                    <div className={styles.scheduleItem}>
                      <span className={styles.scheduleIcon}><Flag size={20} /></span>
                      <span>Expected Arrival</span><strong>{timeLabel(lastScheduled)}</strong>
                    </div>
                    <div className={styles.scheduleItem}>
                      <span className={styles.scheduleIcon}><Play size={19} /></span>
                      <span>Actual Start</span><strong>{timeLabel(startedAt)}</strong>
                    </div>
                    {endedAt && (
                      <div className={styles.scheduleItem}>
                        <span className={styles.scheduleIcon}><Check size={19} /></span>
                        <span>Actual End</span><strong>{timeLabel(endedAt)}</strong>
                      </div>
                    )}
                    {status === "Scheduled" && (
                      <button type="button" className={`${styles.primaryAction} btn primary`} disabled={busy} onClick={() => setDialog("start")}>
                        <Play size={17} fill="currentColor" /> Start Journey
                      </button>
                    )}
                    {endJourneyAvailable && (
                      <button type="button" className={`${styles.primaryAction} btn primary`} disabled={busy} onClick={() => setDialog("end")}>
                        <Square size={16} fill="currentColor" /> End Journey
                      </button>
                    )}
                  </div>

                  <div className={styles.heroMeta}>
                    <div className={styles.metaChip}>
                      <span>Vehicle</span>
                      <strong>{route.vehicle || "Not assigned"}</strong>
                    </div>
                    <div className={styles.metaChip}>
                      <span>Reg</span>
                      <strong>{route.registration_no || route.registration || route.plate_number || "—"}</strong>
                    </div>
                    <div className={styles.metaChip}>
                      <span>Scheduled Start</span>
                      <strong>{timeLabel(startedAt || firstScheduled)}</strong>
                    </div>
                    <div className={styles.metaChip}>
                      <span>Expected Arrival</span>
                      <strong>{timeLabel(lastScheduled)}</strong>
                    </div>
                  </div>
                </section>

                <section className={styles.routePanel} aria-labelledby="route-progress-heading">
                  <div className={styles.sectionHeading}>
                    <div>
                      <h2 id="route-progress-heading">Route Progress</h2>
                    </div>
                    <div className={styles.updated}>
                      <span><Clock3 size={14} /> Updated: {dateTimeLabel(lastUpdated)}</span>
                      <button type="button" className={styles.refreshButton} onClick={refetch} disabled={loading} aria-label="Refresh journey status">
                        <RefreshCw size={17} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  {stale && ACTIVE_STATUSES.has(status) && (
                    <div className={styles.staleNotice} role="status">
                      This status was last updated over five minutes ago. Refresh before acting.
                    </div>
                  )}
                  <div className={styles.routeScroller} tabIndex={0} aria-label="Scrollable route timeline">
                    <div className={styles.routeTrack}>
                      <div className={`${styles.node} ${status !== "Scheduled" ? styles.done : styles.upcoming}`}>
                        <span className={styles.marker}><MapPin size={21} /></span>
                        <span className={styles.nodeName}>A</span>
                        <small>{originName}</small>
                      </div>
                      <RouteConnector complete={status !== "Scheduled" && currentStopIndex > 0} current={currentStopIndex === 0} />
                      {stops.map((stop, index) => {
                        const state = progressFor(stop, journey, students, activityMode);
                        const current = index === currentStopIndex && ACTIVE_STATUSES.has(status) && !state.complete;
                        const tone = current ? styles.current : state.complete ? styles.done : styles.upcoming;
                        return (
                          <div className={styles.nodeWrap} key={stop.stop_id}>
                            <div className={`${styles.node} ${tone}`}>
                              <span className={styles.marker}>
                                {current ? <Bus size={20} /> : state.complete ? <Check size={17} /> : <MapPin size={16} />}
                              </span>
                              {current && <span className={styles.busLabel}><Bus size={18} /></span>}
                              <span className={styles.nodeName}>Stop {index + 1}</span>
                              <small>
                                {stop.stop_name}
                              </small>
                              {(stop.pickup_time || stop.drop_time) && (
                                <span className={styles.nodeTime}>{timeLabel(stop.pickup_time || stop.drop_time)}</span>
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
                        <span className={styles.marker}><Flag size={20} /></span>
                        <span className={styles.nodeName}>B</span>
                        <small>{destinationName}</small>
                        <span className={styles.nodeTime}>{route.school_address || "Destination"}</span>
                      </div>
                    </div>
                  </div>
                  <div className={styles.routeStats}>
                    <span><strong>{stops.length}</strong> Total stops</span>
                    <span><strong>{completedStops}</strong> Completed</span>
                    <span><strong>{Math.max(0, stops.length - completedStops - (isAtStop ? 1 : 0))}</strong> Upcoming</span>
                    <span><strong>{currentStop?.stop_name || (status === "Scheduled" ? "Not started" : "—")}</strong> Current stop</span>
                    <span><strong>{nextStop?.stop_name || "Destination"}</strong> Next stop</span>
                    <span><strong>{timeLabel(lastScheduled)}</strong> Expected arrival</span>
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
                      <h2 id="student-activity-heading">{activityMode === "pickup" ? "Pickup Student Activity" : "Drop Student Activity"}</h2>
                      {activeStop && (
                        <p>
                          {activeStop.stop_name} · Scheduled {timeLabel(activityMode === "pickup" ? activeStop.pickup_time : activeStop.drop_time)} · Arrived {timeLabel(activeProgress.arrivedAt)}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className={styles.activityToolbar}>
                    <div className={styles.studentFilters} role="group" aria-label="Filter student activity">
                      <button type="button" className={studentFilter === "current" ? styles.filterActive : ""} aria-pressed={studentFilter === "current"} onClick={() => setStudentFilter("current")}>
                        Current Stop{activeStop ? ` (Stop ${currentStopIndex + 1})` : ""}
                      </button>
                      <button type="button" className={studentFilter === "all" ? styles.filterActive : ""} aria-pressed={studentFilter === "all"} onClick={() => setStudentFilter("all")}>
                        All Stops
                      </button>
                      <button type="button" className={studentFilter === "pending" ? styles.filterActive : ""} aria-pressed={studentFilter === "pending"} onClick={() => setStudentFilter("pending")}>
                        Pending ({students.filter((student) => hasPendingActivity(student)).length})
                      </button>
                    </div>
                    <div className={styles.activityCounts} aria-label="Current stop student activity summary">
                      <span><Users size={17} /> {currentStopStudents.length} Students</span>
                      <span className={styles.countDivider} />
                      {activityMode === "pickup" ? (
                        <>
                          <span className={styles.countDone}><Check size={17} /> {pickedActivityCount} Picked</span>
                          <span className={styles.countAbsent}><X size={15} /> {absentActivityCount} Absent</span>
                        </>
                      ) : (
                        <>
                          <span className={styles.countDone}><Check size={17} /> {droppedActivityCount} Dropped</span>
                          <span className={styles.countAbsent}><X size={15} /> {absentActivityCount} Absent</span>
                        </>
                      )}
                      <span className={styles.countPending}><Hourglass size={16} /> {pendingActivityCount} Pending</span>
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
                              {activityMode === "pickup" ? (
                                <>
                                  <th scope="col">Pickup</th>
                                  <th scope="col">Pickup Time</th>
                                </>
                              ) : (
                                <>
                                  <th scope="col">Drop</th>
                                  <th scope="col">Drop Time</th>
                                </>
                              )}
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
                              const scheduledTime = activityMode === "pickup"
                                ? activityStop?.pickup_time
                                : activityStop?.drop_time;
                              const actualTime = activityMode === "pickup"
                                ? student.tripStudent?.boarding_at || student.picked_at || student.pickup_recorded_at || student.boarding_at
                                : student.tripStudent?.drop_at || student.dropped_at || student.drop_recorded_at || student.drop_at;
                              return (
                                <tr key={student.student_id}>
                                  <td data-label="Student"><strong>{student.student_name || `Student #${student.student_id}`}</strong></td>
                                  <td data-label="Class">{student.class_name || student.grade_level || student.class || "—"}</td>
                                  <td data-label={activityMode === "pickup" ? "Pickup" : "Drop"}>
                                    <span className={`${styles.activityStatus} ${["did_not_board", "drop_not_recorded"].includes(student.status) ? styles.activityAbsent : activityDone ? styles.activityDone : styles.activityPending}`}>
                                      {["did_not_board", "drop_not_recorded"].includes(student.status) ? <X size={15} /> : activityDone ? <Check size={15} /> : <Hourglass size={14} />}
                                        {activityDone
                                          ? ["did_not_board", "drop_not_recorded"].includes(student.status)
                                            ? "Absent"
                                            : activityMode === "pickup" ? "Picked" : "Dropped"
                                          : "Pending"}
                                    </span>
                                  </td>
                                  <td data-label={activityMode === "pickup" ? "Pickup Time" : "Drop Time"}>
                                    {activityDone ? timeLabel(actualTime || scheduledTime) : timeLabel(scheduledTime)}
                                  </td>
                                  <td data-label="Action">
                                    {activityPending && activityMode === "pickup" && canPickUp ? (
                                      <div className={styles.studentActions}>
                                        <button type="button" className={styles.studentAction} disabled={busy} onClick={() => updateStudent(student, "picked")}>
                                          <Check size={15} /> Mark Picked Up
                                        </button>
                                        <button type="button" className={`${styles.studentAction} ${styles.absentAction}`} disabled={busy} onClick={() => updateStudent(student, "did_not_board")}>
                                          <X size={15} /> Mark Absent
                                        </button>
                                      </div>
                                    ) : activityPending && activityMode === "drop" && canDropOff ? (
                                      <div className={styles.studentActions}>
                                        <button type="button" className={styles.studentAction} disabled={busy} onClick={() => updateStudent(student, "dropped")}>
                                          <Check size={15} /> Mark Dropped
                                        </button>
                                        <button type="button" className={`${styles.studentAction} ${styles.absentAction}`} disabled={busy} onClick={() => updateStudent(student, "absent")}>
                                          <X size={15} /> Mark Absent
                                        </button>
                                      </div>
                                    ) : "—"}
                                  </td>
                                </tr>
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
                  <h3>Journey Summary</h3>
                  <div className={styles.summaryGrid}>
                    <div className={styles.summaryMetric}>
                      <span>Expected</span>
                      <strong>{students.length}</strong>
                    </div>
                    <div className={styles.summaryMetric}>
                      <span>{activityMode === "pickup" ? "Boarded" : "Dropped"}</span>
                      <strong>{students.filter((student) => student.status === "picked" || student.status === "dropped").length}</strong>
                    </div>
                    <div className={styles.summaryMetric}>
                      <span>Pending</span>
                      <strong>{students.filter((student) => student.status === "pending").length}</strong>
                    </div>
                    <div className={styles.summaryMetric}>
                      <span>Absent</span>
                      <strong>{students.filter((student) => ["did_not_board", "drop_not_recorded"].includes(student.status)).length}</strong>
                    </div>
                  </div>
                  <div className={styles.currentStopCard}>
                    <span>Current stop</span>
                    <strong>{currentStop?.stop_name || (status === "Scheduled" ? "Not started" : "—")}</strong>
                  </div>
                </section>

                {journey?.history?.length > 0 && (
                  <section className={styles.history} aria-label="Recent journey events">
                    <h3>Journey history</h3>
                    <ol>
                      {[...journey.history].reverse().map((item) => (
                        <li key={item.history_id}>
                          <strong>{item.action || `${item.from_status || "Created"} → ${item.to_status}`}</strong>
                          <span>
                            {dateTimeLabel(item.changed_at)}
                            {item.changed_by_name ? ` · ${item.changed_by_name}` : item.changed_by ? ` · User #${item.changed_by}` : ""}
                            {item.reason ? ` · ${item.reason}` : ""}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </section>
                )}
              </aside>
            </div>

            <section className={styles.actionBar} aria-label="Journey actions">
              {status === "Scheduled" && (
                <button type="button" className={`${styles.primaryAction} btn primary`} disabled={busy} onClick={() => setDialog("start")}>
                  <Bus size={18} /> Start Journey
                </button>
              )}
              {status === "Delayed" && (
                <button type="button" className={`${styles.primaryAction} btn primary`} disabled={busy} onClick={() => perform(() => transportApi.startRoute(route.route_id), "Journey resumed")}>
                  Resume Journey
                </button>
              )}
              {["Running", "At Stop"].includes(status) && (
                <button type="button" className={`btn ghost ${styles.delayAction}`} disabled={busy} onClick={() => setDialog("delay")}>
                  Mark Delayed
                </button>
              )}
              {endJourneyAvailable && (
                <button type="button" className={`${styles.primaryAction} btn primary`} disabled={busy} onClick={() => setDialog("end")}>
                  End Journey
                </button>
              )}
              {status === "Completed" && <span className={styles.terminalAction}><Check size={17} /> Journey Completed</span>}
              {status === "Cancelled" && <span className={styles.terminalAction}>Journey Cancelled</span>}
              {ACTIVE_STATUSES.has(status) && (
                <span className={styles.manualStatus}>Manual Pilot updates · no GPS tracking</span>
              )}
            </section>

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
              <Modal onClose={() => setDialog(null)} titleId="journey-delay-title" panelClassName={styles.confirmPanel}>
                <form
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
                  <h2 id="journey-delay-title">Mark journey delayed</h2>
                  <p>Add a reason so the journey history explains the delay.</p>
                  <label className={styles.reasonLabel} htmlFor="delay-reason">Reason</label>
                  <textarea
                    id="delay-reason"
                    rows="3"
                    maxLength="255"
                    value={delayReason}
                    onChange={(event) => setDelayReason(event.target.value)}
                    required
                  />
                  <div className={styles.dialogActions}>
                    <button type="button" className="btn ghost" onClick={() => setDialog(null)} disabled={busy}>Cancel</button>
                    <button type="submit" className="btn primary" disabled={busy || !delayReason.trim()}>Save delay</button>
                  </div>
                </form>
              </Modal>
            )}
          </>
        )}
      </main>
    </PilotShell>
  );
}