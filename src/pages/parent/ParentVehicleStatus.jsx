import { Fragment, useEffect } from "react";
import { Bus, CalendarDays, CheckCircle2, Clock3, Flag, Info, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import PageHeader from "../../components/ui/PageHeader";
import { Empty, ErrorBanner, Pill, Spinner, initials } from "../../components/ui/Primitives";
import { useParentContext } from "../../context/ParentContext";
import { useApi } from "../../hooks/useApi";
import * as transportApi from "../../api/transport";
import * as tripsApi from "../../api/trips";
import { normalizeTripList } from "../../utils/tripHistory";
import styles from "./ParentVehicleStatus.module.css";

const POLL_MS = 30_000;
const STALE_AFTER_MS = 15 * 60_000;
const ACTIVE_STATUSES = new Set(["Starting Soon", "Running", "Delayed", "At Stop"]);
const STATUS_TONE = {
  Scheduled: "mute",
  "Starting Soon": "warn",
  Running: "ok",
  Delayed: "warn",
  "At Stop": "info",
  Completed: "ok",
  Cancelled: "danger",
};
const ACTIVITY_LABEL = {
  pending: "Pending",
  picked_up: "Picked Up",
  dropped: "Dropped",
  missed: "Missed",
  cancelled: "Cancelled",
};

function dayString(daysAgo = 0) {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return date.toISOString().slice(0, 10);
}

function timeLabel(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function dateLabel(value) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
}

function dateTimeLabel(value) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not recorded"
    : date.toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

function activityTone(status) {
  if (status === "picked_up" || status === "dropped") return "success";
  if (status === "missed" || status === "cancelled") return "warning";
  return "pending";
}

function ParentVehicleStatusContent({ child }) {
  const {
    data: journey,
    loading,
    error,
    refetch,
  } = useApi(() => transportApi.getMyChildVehicleStatus(child.student_id), [child.student_id]);
  const { data: historyData, loading: historyLoading, error: historyError } = useApi(
    () => tripsApi.getChildTripHistory(child.student_id, {
      from_date: dayString(90),
      to_date: dayString(),
    }),
    [child.student_id]
  );
  const history = normalizeTripList(historyData).slice(0, 5);

  useEffect(() => {
    const timer = setInterval(refetch, POLL_MS);
    return () => clearInterval(timer);
  }, [refetch]);

  const stale = journey && ACTIVE_STATUSES.has(journey.status) && (
    !journey.last_updated ||
    Date.now() - new Date(journey.last_updated).getTime() > STALE_AFTER_MS
  );
  const routeNodes = journey?.has_transport_assignment
    ? [
        {
          id: "route-start",
          kind: "source",
          completed: !!journey.actual_started_at,
          current: false,
          label: "Route Start",
          detail: journey.route_name || "Journey start",
        },
        ...journey.stops.map((stop) => ({
          ...stop,
          id: stop.stop_id,
          kind: "stop",
          completed: stop.is_completed,
          current: stop.is_current,
          label: stop.stop_name,
          detail: stop.pickup_time || stop.drop_time || "Scheduled time unavailable",
        })),
        {
          id: "school-destination",
          kind: "destination",
          completed: journey.status === "Completed",
          current: false,
          label: "School",
          detail: journey.expected_arrival || "Destination",
        },
      ]
    : [];

  return (
    <>
      <PageHeader
        title="My Child’s Vehicle Status"
        subtitle="Journey progress is based on the Pilot’s latest manual update, not GPS tracking."
      />
      {loading && !journey && <Spinner />}
      {error && <ErrorBanner message={error} />}
      {journey && !journey.has_transport_assignment && (
        <div className={styles.emptyPanel}>
          <Bus aria-hidden="true" />
          <h2>No transport service assigned to this child.</h2>
          <p>Transport details will appear here once a route is assigned.</p>
        </div>
      )}
      {journey?.has_transport_assignment && (
        <>
          <section className={styles.summaryCard} aria-label="Child journey summary">
            <div className={styles.summaryTop}>
              <div className={styles.childIdentity}>
                <span className={styles.avatar} aria-hidden="true">{initials(journey.student_name)}</span>
                <div>
                  <h2>{journey.student_name}</h2>
                  <span>{journey.class_name || (child.class_id ? `Class ${child.class_id}` : "Class not available")}</span>
                </div>
              </div>
              <div className={styles.summaryFact}>
                <span className={styles.factIcon}><MapPin size={19} /></span>
                <div><small>Route</small><b>{journey.route_name || "—"}</b></div>
              </div>
              <div className={styles.summaryFact}>
                <span className={styles.factIcon}><Bus size={19} /></span>
                <div><small>Vehicle</small><b>{journey.vehicle || "—"}</b></div>
              </div>
              <div className={styles.summaryFact}>
                <span className={styles.factIcon}><span className={styles.pilotGlyph}>P</span></span>
                <div><small>Pilot</small><b>{journey.pilot_name || "Not assigned"}</b></div>
              </div>
              <div className={styles.statusBlock}>
                <Pill tone={STATUS_TONE[journey.status] || "mute"}>{journey.status || "Scheduled"}</Pill>
                <small>Updated {dateTimeLabel(journey.last_updated)}</small>
              </div>
            </div>
            <div className={styles.summaryMetrics}>
              <Fact icon={CalendarDays} label="Scheduled Pickup" value={journey.pickup.scheduled_time || "—"} />
              <Fact icon={CheckCircle2} label="Actual Pickup" value={journey.pickup.actual_at ? timeLabel(journey.pickup.actual_at) : "—"} success={!!journey.pickup.actual_at} />
              <Fact icon={Flag} label="Expected School Arrival" value={journey.expected_arrival || "—"} />
              <Fact icon={Bus} label="Journey Started" value={timeLabel(journey.actual_started_at)} />
              <Fact icon={CheckCircle2} label="Journey Completed" value={timeLabel(journey.actual_completed_at)} success={!!journey.actual_completed_at} />
              <div className={styles.progressFact}>
                <small>Journey Progress</small>
                <div className={styles.progressRow}>
                  <b>{journey.progress_percent}%</b>
                  <progress value={journey.progress_percent} max="100" aria-label="Journey progress" />
                </div>
              </div>
            </div>
          </section>

          {stale && (
            <div className={styles.staleNotice} role="status">
              <Info size={18} />
              No recent Pilot update. Vehicle position reflects the latest manually recorded stop.
            </div>
          )}

          <section className={styles.panel} aria-labelledby="route-progress-heading">
            <div className={styles.sectionHeading}>
              <div>
                <h2 id="route-progress-heading">Route Progress</h2>
                <p>{journey.completed_stops} of {journey.total_stops} stops completed</p>
              </div>
              <span className={styles.progressSummary}>{journey.progress_percent}%</span>
            </div>
            {journey.stops.length ? (
              <div className={styles.timelineViewport} tabIndex="0" aria-label="Scrollable route progress">
                <div className={styles.timeline}>
                  {routeNodes.map((node, index) => {
                    const state = node.kind === "destination"
                      ? "destination"
                      : node.completed
                        ? "completed"
                        : node.current
                          ? "current"
                          : "upcoming";
                    return (
                      <Fragment key={node.id}>
                        <div className={`${styles.stopNode} ${styles[state]}`}>
                          <div className={styles.marker}>
                            {node.kind === "destination"
                              ? <Flag size={19} />
                              : node.current
                                ? <Bus size={23} aria-label="Current manually recorded stop" />
                                : node.completed
                                  ? <CheckCircle2 size={21} />
                                  : <MapPin size={19} />}
                          </div>
                          <b>{node.label}</b>
                          <small>{node.detail}</small>
                          {(node.is_child_pickup || node.is_child_drop) && (
                            <span className={styles.childStop}>
                              {node.is_child_pickup && node.is_child_drop ? "Your pickup & drop" : node.is_child_pickup ? "Your pickup stop" : "Your drop stop"}
                            </span>
                          )}
                        </div>
                        {index < routeNodes.length - 1 && (
                          <span
                            className={`${styles.segment} ${node.completed ? styles.segmentDone : node.current ? styles.segmentCurrent : ""}`}
                            aria-hidden="true"
                          />
                        )}
                      </Fragment>
                    );
                  })}
                </div>
              </div>
            ) : (
              <Empty>No stops are configured for this route.</Empty>
            )}
            {journey.current_stop && (
              <div className={styles.routeCaption}>
                <MapPin size={18} />
                <span>Latest recorded stop: <b>{journey.current_stop}</b></span>
                {journey.status !== "Completed" && <span className={styles.nextStop}>Next: {nextStopName(journey.stops)}</span>}
              </div>
            )}
          </section>

          <section className={styles.activityPanel} aria-labelledby="child-activity-heading">
            <div className={styles.panel}>
              <h2 id="child-activity-heading">My Child’s Transport Activity</h2>
              <ActivityRow label="Pickup" activity={journey.pickup} />
              <ActivityRow label="Drop" activity={journey.drop} />
            </div>
            <div className={styles.activityNote}>
              <Info size={20} />
              <p>
                {journey.pickup.status === "picked_up"
                  ? `${journey.student_name} was picked up${journey.pickup.stop_name ? ` from ${journey.pickup.stop_name}` : ""} at ${timeLabel(journey.pickup.actual_at)}.`
                  : "Pickup and drop updates appear here after they are recorded by the Pilot."}
              </p>
              <Bus aria-hidden="true" />
            </div>
          </section>

          <section className={styles.panel} aria-labelledby="journey-history-heading">
            <div className={styles.sectionHeading}>
              <h2 id="journey-history-heading">Journey History</h2>
              <Link to="/parent/trips">View All <span aria-hidden="true">→</span></Link>
            </div>
            {historyLoading && <Spinner />}
            {historyError && <ErrorBanner message={historyError} />}
            {!historyLoading && !historyError && history.length === 0 && <Empty>No previous journeys found for this child.</Empty>}
            {!historyLoading && !historyError && history.length > 0 && (
              <div className={styles.historyList}>
                {history.map((trip) => (
                  <article className={styles.historyRow} key={trip.trip_id}>
                    <b>{dateLabel(trip.trip_date)}</b>
                    <span>{trip.route_name || journey.route_name}</span>
                    <span>{trip.vehicle || journey.vehicle || "—"}</span>
                    <span>{trip.driver_name || journey.pilot_name || "—"}</span>
                    <span>Pickup {timeLabel(trip.boarding_at)} · Drop {timeLabel(trip.drop_at)}</span>
                    <Pill tone={trip.status === "completed" ? "ok" : trip.status === "cancelled" ? "danger" : STATUS_TONE[trip.status] || "mute"}>
                      {trip.status?.replace(/_/g, " ") || "Unknown"}
                    </Pill>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
}

export default function ParentVehicleStatus() {
  const { selectedChild } = useParentContext();
  if (!selectedChild) {
    return (
      <>
        <PageHeader title="My Child’s Vehicle Status" />
        <Empty>No child is selected.</Empty>
      </>
    );
  }
  return <ParentVehicleStatusContent key={selectedChild.student_id} child={selectedChild} />;
}

function Fact({ icon: Icon, label, value, success = false }) {
  return (
    <div className={styles.metric}>
      <span className={`${styles.metricIcon} ${success ? styles.metricSuccess : ""}`}><Icon size={19} /></span>
      <div><small>{label}</small><b>{value}</b></div>
    </div>
  );
}

function ActivityRow({ label, activity }) {
  return (
    <div className={styles.activityRow}>
      <div className={styles.activityLabel}>
        <span className={`${styles.activityIcon} ${styles[activityTone(activity.status)]}`}>
          {activity.status === "picked_up" || activity.status === "dropped" ? <CheckCircle2 size={18} /> : <Clock3 size={18} />}
        </span>
        <b>{label}</b>
      </div>
      <span>{activity.stop_name || "Assigned stop not available"}</span>
      <span><small>Scheduled · {dateLabel(activity.journey_date)}</small><b>{activity.scheduled_time || "—"}</b></span>
      <span><small>Actual</small><b>{timeLabel(activity.actual_at)}</b></span>
      <span className={`${styles.activityBadge} ${styles[activityTone(activity.status)]}`}>
        {ACTIVITY_LABEL[activity.status] || activity.status}
      </span>
    </div>
  );
}

function nextStopName(stops) {
  const currentIndex = stops.findIndex((stop) => stop.is_current);
  return stops.slice(currentIndex + 1).find((stop) => !stop.is_completed)?.stop_name || "School";
}
