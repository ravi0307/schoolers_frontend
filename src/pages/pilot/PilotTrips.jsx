import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { Bus, Check, Clock3, X } from "lucide-react";
import PilotShell from "../../components/layout/PilotShell";
import PageHeader from "../../components/ui/PageHeader";
import { useApi } from "../../hooks/useApi";
import * as tripsApi from "../../api/trips";
import * as transportApi from "../../api/transport";
import { Spinner, ErrorBanner, Empty, Pill } from "../../components/ui/Primitives";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import {
  statusPill,
  statusLabel,
  formatTripDate,
  formatDuration,
  normalizeTripList,
  resolveTripRoster,
} from "../../utils/tripHistory";
import styles from "./PilotTrips.module.css";

/**
 * My Trips: a pilot's own record of what they drove.
 *
 * Trip details are read-only. Selecting a completed trip opens a right-side
 * drawer so a pilot can review the operational record and student outcomes
 * without leaving the trip list.
 */

const RANGES = [
  { key: "week", label: "Last 7 days", days: 7 },
  { key: "month", label: "Last 30 days", days: 30 },
  { key: "term", label: "Last 90 days", days: 90 },
];

function daysAgo(n) {
  const date = new Date();
  date.setDate(date.getDate() - n);
  return date.toISOString().slice(0, 10);
}

function timeParts(value) {
  const text = String(value || "").trim();
  const match = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])?$/);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const suffix = match[3]?.toUpperCase();
  if (suffix === "PM" && hours < 12) hours += 12;
  if (suffix === "AM" && hours === 12) hours = 0;
  if (hours > 23 || minutes > 59) return null;
  return { hours, minutes };
}

function clockTime(value) {
  if (!value) return "—";
  const parts = timeParts(value);
  if (parts) {
    const suffix = parts.hours >= 12 ? "PM" : "AM";
    const hour12 = parts.hours % 12 === 0 ? 12 : parts.hours % 12;
    return `${hour12}:${String(parts.minutes).padStart(2, "0")} ${suffix}`;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function elapsedMinutes(start, end) {
  if (!start || !end) return null;
  const duration = Math.max(0, Math.round((new Date(end) - new Date(start)) / 60000));
  return Number.isFinite(duration) ? duration : null;
}

function minutesOf(value) {
  const parts = timeParts(value);
  if (parts) return parts.hours * 60 + parts.minutes;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.getHours() * 60 + date.getMinutes();
}

function variance(scheduled, actual) {
  if (!scheduled || !actual) return "—";
  const planned = minutesOf(scheduled);
  const arrived = minutesOf(actual);
  if (planned === null || arrived === null) return "—";
  const delta = arrived - planned;
  if (!delta) return "On time";
  return `${Math.abs(delta)} min ${delta > 0 ? "late" : "early"}`;
}

function boardingLabel(status) {
  return {
    picked: "Boarded",
    did_not_board: "Absent",
    pending: "Not recorded",
  }[status] || status?.replace(/_/g, " ") || "Not recorded";
}

function dropLabel(status) {
  return {
    dropped: "Dropped",
    drop_not_recorded: "Not recorded",
    pending: "Not recorded",
  }[status] || status?.replace(/_/g, " ") || "Not recorded";
}

function outcomeTone(status, kind) {
  if (kind === "boarding") {
    if (status === "picked") return styles.outcomeSuccess;
    if (status === "did_not_board") return styles.outcomeMissed;
    return styles.outcomePending;
  }
  if (status === "dropped") return styles.outcomeSuccess;
  if (status === "drop_not_recorded") return styles.outcomeMissed;
  return styles.outcomePending;
}

function stopTone(state) {
  if (state === "done") return styles.stopDone;
  if (state === "current") return styles.stopCurrent;
  return styles.stopPending;
}

/**
 * Right-side drawer shell. The panel slides in from the right, closes on
 * Escape or a backdrop click, and locks background scroll while open.
 */
function TripDetailsDrawer({ onClose, children }) {
  const closeRef = useRef(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, [onClose]);

  return (
    <>
      <div className={styles.drawerBackdrop} onClick={onClose} aria-hidden="true" />
      <aside
        className={styles.drawerPanel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pilot-trip-drawer-title"
      >
        <div className={styles.drawerTop}>
          <h2 id="pilot-trip-drawer-title" className={styles.drawerTitle}>Trip Details</h2>
          <button
            type="button"
            ref={closeRef}
            className={styles.drawerClose}
            onClick={onClose}
            aria-label="Close trip details"
          >
            <X size={20} />
          </button>
        </div>
        <div className={`${styles.drawerScroll} ${styles.expandedDetails}`}>{children}</div>
      </aside>
    </>
  );
}

function PilotTripDetails({ trip }) {
  const [tab, setTab] = useState("stops");

  const { data, loading, error } = useApi(
    async () => {
      const [details, stops] = await Promise.all([
        tripsApi.getMyTripDetails(trip.trip_id),
        trip.route_id ? transportApi.listStops(trip.route_id) : Promise.resolve([]),
      ]);
      const tripStudents = Array.isArray(details.students) ? details.students : [];
      const routeStudents = !tripStudents.length && trip.route_id
        ? await transportApi.listRouteStudents(trip.route_id)
        : [];
      const roster = resolveTripRoster(tripStudents, routeStudents);
      return {
        details: { ...details, students: roster.students },
        stops,
        isCurrentRouteRoster: roster.isCurrentRouteRoster,
      };
    },
    [trip.trip_id, trip.route_id]
  );

  if (loading) return <div className={styles.detailsLoading}><Spinner /></div>;
  if (error) return <div className={styles.detailsLoading}><ErrorBanner message={error} /></div>;
  if (!data) return null;

  const { details, stops, isCurrentRouteRoster } = data;
  const students = Array.isArray(details.students) ? details.students : [];
  const direction = details.direction || trip.direction;
  const isDrop = direction === "drop";
  const scheduledTimeKey = isDrop ? "drop_time" : "pickup_time";
  const scheduledOrderKey = isDrop ? "drop_order" : "pickup_order";
  const configuredStopIdKey = isDrop ? "drop_stop_id" : "pickup_stop_id";
  const actualStopIdKey = isDrop ? "drop_stop_id" : "boarding_stop_id";
  const actualTimeKey = isDrop ? "drop_at" : "boarding_at";
  const actualStatusKey = isDrop ? "drop_status" : "boarding_status";
  const routeStops = (Array.isArray(stops) ? stops : [])
    .filter((stop) => stop[scheduledTimeKey])
    .sort((left, right) => (left[scheduledOrderKey] || 0) - (right[scheduledOrderKey] || 0));
  const boarded = students.filter((student) => student.boarding_status === "picked").length;
  const absentOrMissing = students.filter((student) => student.boarding_status !== "picked").length;
  const duration = elapsedMinutes(details.started_at, details.ended_at);

  const stopRows = routeStops.map((stop, index) => {
    const stopId = stop[configuredStopIdKey] ?? stop.stop_id;
    const matchingStudents = students.filter(
      (student) =>
        student[actualStopIdKey] === stopId &&
        student[actualStatusKey] &&
        student[actualStatusKey] !== "pending"
    );
    const visits = matchingStudents
      .map((student) => student[actualTimeKey])
      .filter(Boolean)
      .sort((left, right) => new Date(left) - new Date(right));
    return {
      key: `${stopId}-${index}`,
      name: stop.stop_name || "—",
      scheduled: stop[scheduledTimeKey],
      actual: visits[0],
      logged: matchingStudents.length > 0,
      index,
    };
  });
  const currentIndex = stopRows.findIndex((row) => !row.logged);
  const allStopsLogged = stopRows.length > 0 && currentIndex === -1;
  const destinationDone = allStopsLogged && Boolean(details.ended_at);
  const destinationTime = details.ended_at ? clockTime(details.ended_at) : null;

  // The route itself has an origin and a destination, so the stepper frames the
  // scheduled stops with synthetic endpoints instead of starting mid-route.
  const stepperNodes = [
    {
      key: "route-origin",
      name: isDrop ? "School (Origin)" : "Route Origin",
      meta: "—",
      state: details.started_at ? "done" : "pending",
    },
    ...stopRows.map((row) => {
      const state = row.logged
        ? "done"
        : row.index === currentIndex
          ? "current"
          : "pending";
      const delta = row.logged ? variance(row.scheduled, row.actual) : "";
      return {
        key: row.key,
        name: row.name,
        meta: row.logged
          ? `${clockTime(row.actual) || clockTime(row.scheduled)}${delta && delta !== "—" ? ` (${delta})` : ""}`
          : `${clockTime(row.scheduled)} (${state === "current" ? "On time" : "Pending"})`,
        state,
      };
    }),
    {
      key: "route-destination",
      name: isDrop ? "Route End" : "School (Destination)",
      meta: destinationTime
        ? `${destinationTime}${destinationDone ? "" : " (Pending)"}`
        : "—",
      state: destinationDone ? "done" : "pending",
    },
  ];

  return (
    <div className={styles.detail}>
      <div className={styles.tripIdentity}>
        <span className={styles.tripIdentityIcon} aria-hidden="true">
          <Bus size={20} />
        </span>
        <div className={styles.tripIdentityText}>
          <b>{trip.route_name || `Route ${trip.route_id}`}</b>
          <span>
            {formatTripDate(trip.trip_date)} • {details.vehicle || trip.vehicle || "School Bus"}
          </span>
        </div>
        <Pill tone={statusPill(trip.status)}>{statusLabel(trip.status)}</Pill>
      </div>

      <div className={styles.timingRow}>
        <div className={styles.timingCell}>
          <span className={styles.timingIcon} aria-hidden="true"><Clock3 size={15} /></span>
          <span className={styles.timingText}>
            <span className={styles.timingLabel}>Start</span>
            <b className={styles.timingValue}>{clockTime(details.started_at)}</b>
          </span>
        </div>
        <div className={styles.timingCell}>
          <span className={styles.timingIcon} aria-hidden="true"><Clock3 size={15} /></span>
          <span className={styles.timingText}>
            <span className={styles.timingLabel}>End</span>
            <b className={styles.timingValue}>{clockTime(details.ended_at)}</b>
          </span>
        </div>
        <div className={styles.timingCell}>
          <span className={styles.timingIcon} aria-hidden="true"><Clock3 size={15} /></span>
          <span className={styles.timingText}>
            <span className={styles.timingLabel}>Duration</span>
            <b className={styles.timingValue}>{duration === null ? "—" : formatDuration(duration) || "—"}</b>
          </span>
        </div>
      </div>

      <div className={styles.drawerTabs} role="tablist" aria-label="Trip details sections">
        <button
          type="button"
          role="tab"
          id="trip-stops-tab"
          aria-selected={tab === "stops"}
          aria-controls="trip-stops-panel"
          className={`${styles.drawerTab} ${tab === "stops" ? styles.drawerTabActive : ""}`}
          onClick={() => setTab("stops")}
        >
          Stops &amp; Timing
        </button>
        <button
          type="button"
          role="tab"
          id="trip-students-tab"
          aria-selected={tab === "students"}
          aria-controls="trip-students-panel"
          className={`${styles.drawerTab} ${tab === "students" ? styles.drawerTabActive : ""}`}
          onClick={() => setTab("students")}
        >
          Student Activity
        </button>
      </div>

      {tab === "stops" ? (
        <section
          id="trip-stops-panel"
          role="tabpanel"
          aria-labelledby="trip-stops-tab"
          className={styles.tabSection}
        >
          {stopRows.length ? (
            <ol className={styles.stopStepper}>
              {stepperNodes.map((node) => (
                <li key={node.key} className={`${styles.stopStep} ${stopTone(node.state)}`}>
                  {node.state === "done" ? (
                    <span className={styles.stopMarker} role="img" aria-label="Stop logged">
                      <Check size={12} strokeWidth={3} />
                    </span>
                  ) : (
                    <span className={styles.stopMarker} aria-hidden="true">
                      {node.state === "current" ? <span className={styles.stopDot} /> : null}
                    </span>
                  )}
                  <span className={styles.stopBody}>
                    <b className={styles.stopName}>{node.name}</b>
                    <span className={styles.stopMeta}>{node.meta}</span>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className={styles.emptyDetails}>No scheduled stops are recorded for this route.</p>
          )}
        </section>
      ) : (
        <section
          id="trip-students-panel"
          role="tabpanel"
          aria-labelledby="trip-students-tab"
          className={styles.tabSection}
        >
          {isCurrentRouteRoster && (
            <p className={styles.rosterNotice} role="note">
              Trip-level child outcomes were not saved for this older trip. This is the route’s current roster and status, not a historical snapshot.
            </p>
          )}
          <h3 className={styles.sectionLabel}>
            STUDENTS ({students.length} EXPECTED · {boarded} BOARDED · {absentOrMissing} ABSENT/MISSING)
          </h3>
          <div className={styles.detailsTableWrap}>
            <ul className={styles.studentList}>
              {students.map((student) => (
                <li key={student.student_id} className={styles.studentRow}>
                  <div className={styles.studentIdentity}>
                    <b>{student.student_name || `Student #${student.student_id}`}</b>
                    <span>{student.class_name || student.grade_level || student.class || "—"}</span>
                  </div>
                  <div className={styles.studentOutcomes}>
                    <span className={`${styles.outcomeBadge} ${outcomeTone(student.boarding_status, "boarding")}`}>
                      {boardingLabel(student.boarding_status)}
                    </span>
                    {student.boarding_at && <span className={styles.outcomeTime}>{clockTime(student.boarding_at)}</span>}
                    <span className={styles.outcomeSep} aria-hidden="true">→</span>
                    <span className={`${styles.outcomeBadge} ${outcomeTone(student.drop_status, "drop")}`}>
                      {dropLabel(student.drop_status)}
                    </span>
                    {student.drop_at && <span className={styles.outcomeTime}>{clockTime(student.drop_at)}</span>}
                  </div>
                </li>
              ))}
              {!students.length && (
                <li className={styles.emptyDetails}>No student outcomes are recorded for this trip.</li>
              )}
            </ul>
          </div>
        </section>
      )}
    </div>
  );
}

export default function PilotTrips() {
  const [rangeKey, setRangeKey] = useState("week");
  const range = RANGES.find((item) => item.key === rangeKey) || RANGES[0];
  const [openId, setOpenId] = useState(null);

  const { data: listData, loading, error, refetch } = useApi(
    () =>
      tripsApi.listMyTrips({
        from_date: daysAgo(range.days),
        to_date: new Date().toISOString().slice(0, 10),
      }),
    [rangeKey]
  );

  const items = normalizeTripList(listData);
  const totalTrips = Array.isArray(listData)
    ? items.length
    : listData?.total ?? items.length;
  const pager = usePagination(items);

  function toggleTrip(trip) {
    if (trip.status !== "completed") return;
    setOpenId((current) => current === trip.trip_id ? null : trip.trip_id);
  }

  const closeTrip = useCallback(() => setOpenId(null), []);

  function handleCardKeyDown(event, trip) {
    if (trip.status !== "completed" || (event.key !== "Enter" && event.key !== " ")) return;
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    toggleTrip(trip);
  }

  return (
    <PilotShell>
      <PageHeader
        title="My Trips"
        subtitle={listData ? `${totalTrips} trip${totalTrips === 1 ? "" : "s"} · ${range.label.toLowerCase()}` : range.label}
      />

      <div className={styles.ranges} role="group" aria-label="Date range">
        {RANGES.map((item) => (
          <button
            key={item.key}
            type="button"
            className={styles.rangeChip}
            aria-pressed={item.key === rangeKey}
            onClick={() => {
              setOpenId(null);
              setRangeKey(item.key);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading && <Spinner />}
      <ErrorBanner message={error} />

      {!loading && !error && (
        <>
          {items.length === 0 ? (
            <Empty>No trips in this range.</Empty>
          ) : (
            <>
              <ul className={styles.list}>
                {pager.pageItems.map((trip) => {
                  const completed = trip.status === "completed";
                  const expanded = openId === trip.trip_id;
                  const directionLabel = trip.direction
                    ? trip.direction[0].toUpperCase() + trip.direction.slice(1)
                    : trip.trip_type || "Trip";
                  return (
                    <Fragment key={trip.trip_id}>
                      <li className={styles.row}>
                        <article
                          className={`${styles.tripCard} ${completed ? styles.tripCardInteractive : ""}`}
                          role={completed ? "button" : undefined}
                          tabIndex={completed ? 0 : undefined}
                          aria-expanded={completed ? expanded : undefined}
                          aria-haspopup={completed ? "dialog" : undefined}
                          onClick={() => toggleTrip(trip)}
                          onKeyDown={(event) => handleCardKeyDown(event, trip)}
                        >
                          <div className={styles.rowHead}>
                            <span className={styles.rowTitle}>
                              <b>{trip.route_name || `Route ${trip.route_id}`}</b>
                              <span>
                                {formatTripDate(trip.trip_date)} · {directionLabel}
                                {trip.started_at && trip.ended_at
                                  ? ` · ${clockTime(trip.started_at)} – ${clockTime(trip.ended_at)}`
                                  : ""}
                              </span>
                            </span>
                            <span className={styles.rowActions}>
                              <Pill tone={statusPill(trip.status)}>{statusLabel(trip.status)}</Pill>
                              {completed && (
                                <span className={styles.detailsLink}>
                                  {expanded ? "Hide Details" : "View Details"}
                                </span>
                              )}
                            </span>
                          </div>
                        </article>
                        {expanded && (
                          <TripDetailsDrawer onClose={closeTrip}>
                            <PilotTripDetails trip={trip} />
                          </TripDetailsDrawer>
                        )}
                      </li>
                    </Fragment>
                  );
                })}
              </ul>
              <Pagination {...pager} />
            </>
          )}
          <div className={styles.refreshRow}>
            <button type="button" className="btn ghost block" onClick={refetch}>
              Refresh
            </button>
          </div>
        </>
      )}
    </PilotShell>
  );
}
