import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bus,
  CalendarDays,
  Check,
  Clock3,
  ClipboardCheck,
  Navigation,
  Search,
  Users,
  X,
} from "lucide-react";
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
 * The page mirrors the pilot portal design: range chips, a summary strip,
 * search and filters, then a table of trips. Selecting a trip opens a
 * right-side drawer with the operational record and student outcomes.
 */

const TRIPS_PER_PAGE = 5;

const RANGES = [
  { key: "7", label: "Last 7 days", days: 7 },
  { key: "30", label: "Last 30 days", days: 30 },
  { key: "90", label: "Last 90 days", days: 90 },
];

const TYPE_OPTIONS = [
  { value: "all", label: "All Types" },
  { value: "pickup", label: "Pickup" },
  { value: "drop", label: "Drop" },
];

const STATUS_OPTIONS = [
  { value: "all", label: "All Statuses" },
  { value: "completed", label: "Completed" },
  { value: "in_progress", label: "Incomplete" },
  { value: "cancelled", label: "Cancelled" },
];

const STAT_CARDS = [
  { key: "total", label: "Total trips", Icon: Users, tone: "blue" },
  { key: "pickup", label: "Pickup", Icon: ClipboardCheck, tone: "green" },
  { key: "drop", label: "Drop", Icon: Navigation, tone: "violet" },
  { key: "completed", label: "Completed", Icon: Check, tone: "green" },
  { key: "incomplete", label: "Incomplete", Icon: X, tone: "red" },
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

/**
 * Scheduled times come from the route plan while actual times come from the
 * trip log, so a large gap usually means the trip ran off its plan rather than
 * "the pilot was four hours late". Only report a variance we can trust.
 */
const MAX_REPORTED_VARIANCE = 60;

function variance(scheduled, actual) {
  if (!scheduled || !actual) return "—";
  const planned = minutesOf(scheduled);
  const arrived = minutesOf(actual);
  if (planned === null || arrived === null) return "—";
  const delta = arrived - planned;
  if (!delta) return "On time";
  if (Math.abs(delta) > MAX_REPORTED_VARIANCE) return "";
  return `${Math.abs(delta)} min ${delta > 0 ? "late" : "early"}`;
}

function directionLabel(trip) {
  if (trip.direction) return trip.direction[0].toUpperCase() + trip.direction.slice(1);
  return trip.trip_type || "Trip";
}

function tripWindow(trip) {
  if (!trip.started_at && !trip.ended_at) return "—";
  if (!trip.ended_at) return clockTime(trip.started_at);
  if (!trip.started_at) return clockTime(trip.ended_at);
  return `${clockTime(trip.started_at)} – ${clockTime(trip.ended_at)}`;
}

function tripDuration(trip) {
  const minutes = elapsedMinutes(trip.started_at, trip.ended_at);
  return minutes === null ? "—" : formatDuration(minutes) || "—";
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
 * Escape or a backdrop click, locks background scroll while open, and traps
 * keyboard focus within the panel.
 */
function TripDetailsDrawer({ onClose, children }) {
  const closeRef = useRef(null);
  const panelRef = useRef(null);
  const firstFocusableRef = useRef(null);
  const lastFocusableRef = useRef(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement;
    document.body.style.overflow = "hidden";

    // Find first and last focusable elements in the drawer
    const panel = panelRef.current;
    if (panel) {
      const focusable = panel.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length) {
        firstFocusableRef.current = focusable[0];
        lastFocusableRef.current = focusable[focusable.length - 1];
      }
    }

    closeRef.current?.focus();

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key === "Tab") {
        const focusable = panel?.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (!focusable?.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey) {
          if (document.activeElement === first) {
            event.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }
      }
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
        ref={panelRef}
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
  const dropped = students.filter((student) => student.drop_status === "dropped").length;
  const duration = elapsedMinutes(details.started_at, details.ended_at);
  const driver = details.driver_name || trip.driver_name;
  const vehicle = details.vehicle || trip.vehicle || "School Bus";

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
      count: matchingStudents.length,
      index,
    };
  });
  const currentIndex = stopRows.findIndex((row) => !row.logged);
  // A route with no scheduled stops still has a destination — the trip ends
  // when the pilot marks it finished, so don't leave it pending forever.
  const allStopsLogged = stopRows.length === 0 || currentIndex === -1;
  const destinationDone = allStopsLogged && Boolean(details.ended_at);
  const destinationTime = details.ended_at ? clockTime(details.ended_at) : null;

  // The route itself has an origin and a destination, so the stepper frames the
  // scheduled stops with synthetic endpoints instead of starting mid-route.
  const stepperNodes = [
    {
      key: "route-origin",
      name: isDrop ? "School (Origin)" : "Route Origin",
      meta: details.started_at ? `Departed ${clockTime(details.started_at)}` : "—",
      state: details.started_at ? "done" : "pending",
      count: boarded,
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
          : `${clockTime(row.scheduled)} (${state === "current" ? "Pending" : "Pending"})`,
        state,
        count: row.count,
      };
    }),
    {
      key: "route-destination",
      name: isDrop ? "Route End" : "School (Destination)",
      meta: destinationTime
        ? `${destinationTime}${destinationDone ? "" : " (Pending)"}`
        : "—",
      state: destinationDone ? "done" : "pending",
      count: dropped,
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
            {formatTripDate(trip.trip_date)} • {vehicle}
          </span>
          {driver && <span className={styles.tripIdentityDriver}>Driver · {driver}</span>}
        </div>
        <Pill tone={statusPill(trip.status)}>{statusLabel(trip.status)}</Pill>
      </div>

      {details.cancellation_reason && (
        <p className={`${styles.notice} ${styles.noticeWarn}`} role="note">
          Cancelled: {details.cancellation_reason}
        </p>
      )}
      {details.reopen_reason && (
        <p className={styles.notice} role="note">
          Reopened: {details.reopen_reason}
        </p>
      )}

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

      <div className={styles.tabBar} role="tablist" aria-label="Trip details sections">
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
            <>
              <p className={styles.helperNote}>
                {stopRows.length} scheduled stops · {stopRows.filter((row) => row.logged).length} recorded by the pilot
              </p>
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
                    {node.count > 0 && (
                      <span
                        className={styles.stopCount}
                        aria-label={`${node.count} student${node.count === 1 ? "" : "s"} recorded`}
                      >
                        {node.count}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
              {currentIndex !== -1 && details.ended_at && (
                <p className={styles.rosterNotice} role="note">
                  Stop outcomes stop at {stopRows[currentIndex].name}. Later stops show the scheduled plan because the pilot did not mark anyone there.
                </p>
              )}
            </>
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
            {isDrop
              ? <>STUDENTS ({students.length} EXPECTED · {dropped} DROPPED · {students.length - dropped} NOT RECORDED)</>
              : <>STUDENTS ({students.length} EXPECTED · {boarded} BOARDED · {absentOrMissing} ABSENT/MISSING)</>}
          </h3>
          <div className={styles.detailsTableWrap}>
            <ul className={styles.studentList}>
              {students.map((student) => {
                const stopLine = [
                  student.boarding_stop_name ? `Boarded at ${student.boarding_stop_name}` : null,
                  student.drop_stop_name ? `Drop at ${student.drop_stop_name}` : null,
                ].filter(Boolean).join(" · ");
                const outcomes = isDrop
                  ? [{ kind: "drop", status: student.drop_status, at: student.drop_at }]
                  : [
                      { kind: "boarding", status: student.boarding_status, at: student.boarding_at },
                      ...(student.drop_status && student.drop_status !== "pending"
                        ? [{ kind: "drop", status: student.drop_status, at: student.drop_at }]
                        : []),
                    ];
                return (
                  <li key={student.student_id} className={styles.studentRow}>
                    <div className={styles.studentIdentity}>
                      <b>{student.student_name || `Student #${student.student_id}`}</b>
                      {stopLine && <span className={styles.studentStops}>{stopLine}</span>}
                    </div>
                    <div className={styles.studentOutcomes}>
                      {outcomes.map((outcome, index) => (
                        <Fragment key={outcome.kind}>
                          {index > 0 && <span className={styles.outcomeSep} aria-hidden="true">→</span>}
                          <span className={`${styles.outcomeBadge} ${outcomeTone(outcome.status, outcome.kind)}`}>
                            {outcome.kind === "boarding"
                              ? boardingLabel(outcome.status)
                              : dropLabel(outcome.status)}
                          </span>
                          {outcome.at && <span className={styles.outcomeTime}>{clockTime(outcome.at)}</span>}
                        </Fragment>
                      ))}
                    </div>
                  </li>
                );
              })}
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
  const [rangeKey, setRangeKey] = useState("30");
  const [customFrom, setCustomFrom] = useState(daysAgo(30));
  const [customTo, setCustomTo] = useState(daysAgo(0));
  const [query, setQuery] = useState("");
  const [routeFilter, setRouteFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [openId, setOpenId] = useState(null);

  const range = RANGES.find((item) => item.key === rangeKey);
  const fromDate = rangeKey === "custom" ? customFrom : daysAgo(range.days);
  const toDate = rangeKey === "custom" ? customTo : daysAgo(0);

  const { data: listData, loading, error } = useApi(
    () => tripsApi.listMyTrips({ from_date: fromDate, to_date: toDate }),
    [fromDate, toDate]
  );

  const items = normalizeTripList(listData);
  const totalTrips = Array.isArray(listData)
    ? items.length
    : listData?.total ?? items.length;

  const stats = useMemo(() => {
    const completed = items.filter((trip) => trip.status === "completed").length;
    const incomplete = items.filter((trip) => trip.status === "in_progress").length;
    return {
      total: totalTrips,
      pickup: items.filter((trip) => trip.direction === "pickup").length,
      drop: items.filter((trip) => trip.direction === "drop").length,
      completed,
      incomplete,
    };
  }, [items, totalTrips]);

  const routeOptions = useMemo(
    () => [...new Set(items.map((trip) => trip.route_name).filter(Boolean))].sort(),
    [items]
  );

  // Reset route filter when the available routes change (e.g., range change)
  // so a stale selection never hides all trips.
  useEffect(() => {
    if (routeFilter !== "all" && !routeOptions.includes(routeFilter)) {
      setRouteFilter("all");
    }
  }, [routeOptions, routeFilter]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return items.filter((trip) => {
      if (term) {
        const haystack = `${trip.route_name || ""} ${trip.vehicle || ""}`.toLowerCase();
        if (!haystack.includes(term)) return false;
      }
      if (routeFilter !== "all" && trip.route_name !== routeFilter) return false;
      if (typeFilter !== "all" && trip.direction !== typeFilter) return false;
      if (statusFilter !== "all" && trip.status !== statusFilter) return false;
      return true;
    });
  }, [items, query, routeFilter, typeFilter, statusFilter]);

  const pager = usePagination(filtered, TRIPS_PER_PAGE);
  const openTrip = items.find((trip) => trip.trip_id === openId) || null;
  const closeTrip = useCallback(() => setOpenId(null), []);

  return (
    <PilotShell>
      <PageHeader title="My Trips" subtitle="View your past journeys and trip details." />

      <div className={styles.panel}>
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
          <button
            type="button"
            className={`${styles.rangeChip} ${styles.rangeChipIcon}`}
            aria-pressed={rangeKey === "custom"}
            onClick={() => {
              setOpenId(null);
              setRangeKey("custom");
            }}
          >
            <CalendarDays size={15} aria-hidden="true" />
            Custom range
          </button>
        </div>

        {rangeKey === "custom" && (
          <div className={styles.customRange}>
            <label className={styles.customField}>
              <span>From</span>
              <input
                type="date"
                value={customFrom}
                max={customTo}
                onChange={(event) => {
                  setOpenId(null);
                  setCustomFrom(event.target.value);
                }}
              />
            </label>
            <label className={styles.customField}>
              <span>To</span>
              <input
                type="date"
                value={customTo}
                min={customFrom}
                onChange={(event) => {
                  setOpenId(null);
                  setCustomTo(event.target.value);
                }}
              />
            </label>
          </div>
        )}

        <div className={styles.stats}>
          {STAT_CARDS.map(({ key, label, Icon, tone }) => (
            <div key={key} className={`${styles.statCard} ${styles[`stat${tone[0].toUpperCase()}${tone.slice(1)}`]}`}>
              <span className={styles.statIcon} aria-hidden="true"><Icon size={18} /></span>
              <span className={styles.statText}>
                <b>{stats[key]}</b>
                <span>{label}</span>
              </span>
            </div>
          ))}
        </div>

        <div className={styles.filters}>
          <label className={styles.searchBox}>
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={query}
              placeholder="Search by route or vehicle..."
              aria-label="Search by route or vehicle"
              onChange={(event) => {
                setOpenId(null);
                setQuery(event.target.value);
              }}
            />
          </label>
          <label className={styles.selectField}>
            <span className={styles.srOnly}>Route</span>
            <select
              value={routeFilter}
              aria-label="Filter by route"
              onChange={(event) => {
                setOpenId(null);
                setRouteFilter(event.target.value);
              }}
            >
              <option value="all">All Routes</option>
              {routeOptions.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </label>
          <label className={styles.selectField}>
            <span className={styles.srOnly}>Type</span>
            <select
              value={typeFilter}
              aria-label="Filter by type"
              onChange={(event) => {
                setOpenId(null);
                setTypeFilter(event.target.value);
              }}
            >
              {TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          <label className={styles.selectField}>
            <span className={styles.srOnly}>Status</span>
            <select
              value={statusFilter}
              aria-label="Filter by status"
              onChange={(event) => {
                setOpenId(null);
                setStatusFilter(event.target.value);
              }}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
        </div>

        {loading && <div className={styles.loadingRow}><Spinner /></div>}
        <ErrorBanner message={error} />

        {!loading && !error && (
          <>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Route</th>
                    <th scope="col">Type</th>
                    <th scope="col">Start – End</th>
                    <th scope="col">Duration</th>
                    <th scope="col">Status</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pager.pageItems.map((trip) => (
                    <tr
                      key={trip.trip_id}
                      className={styles.tableRow}
                      onClick={() => setOpenId(trip.trip_id)}
                    >
                      <td className={styles.dateCell}>{formatTripDate(trip.trip_date)}</td>
                      <td className={styles.routeCell}>
                        <b>{trip.route_name || `Route ${trip.route_id}`}</b>
                      </td>
                      <td>{directionLabel(trip)}</td>
                      <td className={styles.timeCell}>{tripWindow(trip)}</td>
                      <td>{tripDuration(trip)}</td>
                      <td>
                        <Pill tone={statusPill(trip.status)}>{statusLabel(trip.status)}</Pill>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={styles.viewButton}
                          onClick={(event) => {
                            event.stopPropagation();
                            setOpenId(trip.trip_id);
                          }}
                          aria-label={`View details for ${trip.route_name || `route ${trip.route_id}`} on ${formatTripDate(trip.trip_date)}`}
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {filtered.length === 0 ? (
              <Empty>No trips match these filters.</Empty>
            ) : (
              <Pagination {...pager} className={styles.tripPager} label="trips" />
            )}
          </>
        )}
      </div>

      {openTrip && (
        <TripDetailsDrawer onClose={closeTrip}>
          <PilotTripDetails trip={openTrip} />
        </TripDetailsDrawer>
      )}
    </PilotShell>
  );
}
