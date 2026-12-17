import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bus,
  CalendarDays,
  Check,
  Clock3,
  Eye,
  Flag,
  Play,
  RefreshCw,
  Search,
  Square,
  X,
} from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import DatePicker from "../../components/ui/DatePicker";
import DescriptionList from "../../components/ui/DescriptionList";
import PageHeader from "../../components/ui/PageHeader";
import RightDrawer from "../../components/ui/RightDrawer";
import { useApi } from "../../hooks/useApi";
import * as transportApi from "../../api/transport";
import * as tripsApi from "../../api/trips";
import { apiErrorMessage } from "../../api/client";
import { useToast } from "../../context/ToastContext";
import { Empty, ErrorBanner, Spinner } from "../../components/ui/Primitives";
import styles from "./AdminVehicleMonitoring.module.css";

const STATUS_LABEL = {
  scheduled: "Scheduled",
  starting_soon: "Starting Soon",
  in_progress: "Running",
  delayed: "Delayed",
  at_stop: "At Stop",
  completed: "Completed",
  cancelled: "Cancelled",
  unassigned: "Unassigned",
};

const ACTIVE_STATUSES = new Set(["starting_soon", "in_progress", "delayed", "at_stop"]);
const EMPTY_ROWS = [];

function localDateKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function timeLabel(value) {
  if (!value) return "—";
  const text = String(value);
  const match = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  const date = match
    ? new Date(2000, 0, 1, Number(match[1]), Number(match[2]))
    : new Date(value);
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

function statusTone(status) {
  if (status === "completed" || status === "in_progress") return styles.statusGreen;
  if (status === "delayed") return styles.statusAmber;
  if (status === "cancelled") return styles.statusRed;
  if (["at_stop", "scheduled", "starting_soon"].includes(status)) return styles.statusPurple;
  return styles.statusGray;
}

function pendingActivities(row) {
  const isPickup = row.direction === "pickup";
  return (row.students || [])
    .filter((student) => (
      isPickup
        ? student.boarding_status === "pending"
        : student.drop_status === "pending"
    ))
    .map((student) => ({
      student_id: student.student_id,
      student_name: student.student_name,
      stop_name: isPickup ? student.pickup_stop_name : student.drop_stop_name,
    }));
}

function JourneyActions({ row, onAction, busy, compact = false }) {
  const active = ACTIVE_STATUSES.has(row.status);
  if (row.status === "completed" || row.status === "cancelled" || row.status === "unassigned") {
    return compact
      ? <button type="button" className={styles.iconButton} onClick={() => onAction("view", row)} aria-label={`View ${row.vehicle} journey`}><Eye size={16} /></button>
      : null;
  }
  return (
    <div className={styles.rowActions}>
      <button
        type="button"
        className={styles.viewButton}
        onClick={() => onAction("view", row)}
        aria-label={`View ${row.vehicle} journey`}
      >
        <Eye size={15} /> <span>View</span>
      </button>
      {row.status === "scheduled" || row.status === "starting_soon" ? (
        <button
          type="button"
          className={`${styles.actionButton} ${styles.primaryButton}`}
          disabled={busy}
          onClick={() => onAction("start", row)}
        >
          <Play size={14} fill="currentColor" /> <span>Start</span>
        </button>
      ) : active ? (
        <button
          type="button"
          className={`${styles.actionButton} ${styles.primaryButton}`}
          disabled={busy}
          onClick={() => onAction("end", row)}
        >
          <Square size={13} fill="currentColor" /> <span>End</span>
        </button>
      ) : null}
      <button
        type="button"
        className={`${styles.actionButton} ${styles.cancelButton}`}
        disabled={busy}
        onClick={() => onAction("cancel", row)}
      >
        <X size={14} /> <span>Cancel</span>
      </button>
    </div>
  );
}

function ConfirmationDialog({ kind, row, reason, onReasonChange, onClose, onConfirm, busy }) {
  if (!kind || kind === "view" || !row) return null;
  const pending = kind === "end" ? pendingActivities(row) : [];
  const title = kind === "start"
    ? "Start this journey?"
    : kind === "end"
      ? "End this journey?"
      : "Cancel this journey?";
  return (
    <RightDrawer
      open
      title={title}
      description={`${row.route_name} · ${row.vehicle || "Vehicle not assigned"} · ${row.pilot_name || "Pilot not assigned"} · ${row.direction}`}
      icon={kind === "start" ? <Play size={20} /> : kind === "end" ? <Square size={18} /> : <X size={20} />}
      onClose={onClose}
      onBeforeClose={() => !busy}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>Keep journey</Button>
          <Button
            variant={kind === "cancel" ? "danger" : "primary"}
            onClick={onConfirm}
            disabled={busy || (kind === "end" && pending.length > 0) || (kind === "cancel" && !reason.trim())}
          >
            {busy ? "Saving…" : kind === "start" ? "Confirm Start" : kind === "end" ? "Confirm End" : "Confirm Cancel"}
          </Button>
        </>
      }
    >
      <div className={styles.dialog}>
        <p>
          {kind === "end"
            ? "Confirm the vehicle has reached its destination and all student activities are recorded. The journey is locked after completion."
            : kind === "cancel"
              ? "Cancelling stops this journey for everyone on the route. Add a reason so the record explains why."
              : "Start this journey when the vehicle is ready to leave the first stop."}
        </p>
        {kind === "end" && (
          <div className={styles.pendingSummary}>
            <strong>Stops completed</strong>
            <span>{row.completed_stops} of {row.total_stops}</span>
            {pending.length > 0 && (
              <div className={styles.pendingWarning} role="alert">
                <b>{pending.length} student {pending.length === 1 ? "activity remains" : "activities remain"}.</b>
                <span>Record all {row.direction} activities before ending the journey.</span>
                <ul>
                  {pending.slice(0, 8).map((item) => (
                    <li key={item.student_id}>
                      {item.student_name}{item.stop_name ? ` · ${item.stop_name}` : ""}
                    </li>
                  ))}
                  {pending.length > 8 && <li>and {pending.length - 8} more</li>}
                </ul>
              </div>
            )}
          </div>
        )}
        {kind === "cancel" && (
          <label className={styles.reasonField}>
            Cancellation reason
            <textarea
              value={reason}
              onChange={(event) => onReasonChange(event.target.value)}
              maxLength={255}
              rows={3}
              required
              autoFocus
            />
          </label>
        )}
      </div>
    </RightDrawer>
  );
}

function vehicleTypeFor(vehicle, vehicles = []) {
  const key = String(vehicle || "").trim().toLowerCase();
  if (!key) return null;
  const record = vehicles.find((item) => (
    [item.vehicle_number, item.registration_number]
      .filter(Boolean)
      .some((value) => String(value).trim().toLowerCase() === key)
  ));
  return record?.vehicle_type || null;
}

function VehicleJourneyDetailsDrawer({ row, vehicles, onClose, onAction, busy }) {
  if (!row) return null;
  const directionKey = row.direction === "pickup" ? "boarding_status" : "drop_status";
  const timeKey = row.direction === "pickup" ? "boarding_at" : "drop_at";
  const students = row.students || [];
  const stops = row.stops || [];
  const statusText = (student) => {
    const status = student[directionKey];
    if (status === "picked") return "Picked Up";
    if (status === "did_not_board") return "Absent";
    if (status === "dropped") return "Dropped";
    if (status === "drop_not_recorded") return "Not Recorded";
    return "Pending";
  };
  const stale = ACTIVE_STATUSES.has(row.status)
    && row.last_updated
    && Date.now() - new Date(row.last_updated).getTime() > 5 * 60_000;
  const terminal = ["completed", "cancelled", "unassigned"].includes(row.status);
  const canStart = row.status === "scheduled" || row.status === "starting_soon";
  const canEnd = !canStart && ACTIVE_STATUSES.has(row.status);
  const currentStop = row.current_stop || (row.status === "scheduled" ? "Not started" : "Destination");
  const pendingStops = Math.max(0, Number(row.total_stops || 0) - Number(row.completed_stops || 0));
  const summaryItems = [
    { label: "Route Name", value: row.route_name },
    { label: "Vehicle Number", value: row.vehicle },
    { label: "Vehicle Type", value: vehicleTypeFor(row.vehicle, vehicles) },
    { label: "Pilot / Driver", value: row.pilot_name },
    { label: "Journey Type", value: row.direction === "pickup" ? "Pickup" : "Drop" },
    { label: "Journey Date", value: row.trip_date },
  ];
  const timingItems = [
    {
      label: "Journey Status",
      value: (
        <span className={`${styles.statusBadge} ${statusTone(row.status)}`}>
          {row.status === "in_progress" && <Play size={12} fill="currentColor" />}
          {STATUS_LABEL[row.status] || row.status}
        </span>
      ),
    },
    { label: "Scheduled Departure", value: timeLabel(row.scheduled_departure) },
    { label: "Expected Arrival", value: timeLabel(row.expected_arrival) },
    { label: "Actual Departure", value: timeLabel(row.started_at) },
    { label: "Actual Arrival", value: timeLabel(row.ended_at) },
  ];

  return (
    <RightDrawer
      open
      title="Vehicle Journey Details"
      description={`${row.route_name} · ${row.direction === "pickup" ? "Pickup" : "Drop"} · ${row.vehicle || "Vehicle not assigned"}`}
      icon={<Bus size={20} />}
      onClose={onClose}
      onBeforeClose={() => !busy}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>Close</Button>
          {!terminal && (
            <>
              {canStart && (
                <Button onClick={() => onAction("start", row)} disabled={busy}>
                  <Play size={15} fill="currentColor" /> Start Journey
                </Button>
              )}
              {canEnd && (
                <Button onClick={() => onAction("end", row)} disabled={busy}>
                  <Square size={14} fill="currentColor" /> End Journey
                </Button>
              )}
              <Button variant="danger" onClick={() => onAction("cancel", row)} disabled={busy}>
                <X size={15} /> Cancel Journey
              </Button>
            </>
          )}
        </>
      }
    >
      <div className={styles.drawerContent}>
        <Card aria-labelledby="monitor-summary-heading">
          <div className={styles.sectionTitle}>
            <h3 id="monitor-summary-heading">Journey Summary</h3>
            <span className={styles.readOnly}><Eye size={14} /> Read-only student activity</span>
          </div>
          <div className={styles.summaryDetailGrid}>
            <DescriptionList items={summaryItems} emptyLabel="—" />
            <DescriptionList items={timingItems} emptyLabel="—" />
          </div>
          {row.status === "cancelled" && row.cancellation_reason && (
            <div className={styles.cancellationNotice}>
              <b>Cancelled {dateTimeLabel(row.cancelled_at)}</b>
              <span>{row.cancellation_reason}</span>
            </div>
          )}
        </Card>

        <Card aria-labelledby="monitor-progress-heading">
          <div className={styles.sectionTitle}>
            <h3 id="monitor-progress-heading">Journey Progress</h3>
          </div>
          <div className={styles.progressBlock}>
            <div className={styles.progressHead}>
              <b>{row.progress_percent}% complete</b>
              <small>{row.completed_stops} / {row.total_stops} stops</small>
            </div>
            <div className={styles.progressTrack}><span style={{ width: `${row.progress_percent}%` }} /></div>
          </div>
          <div className={styles.routeStats}>
            <span><b>{row.progress_percent}%</b> Progress</span>
            <span><b>{row.completed_stops}</b> Completed Stops</span>
            <span><b>{row.total_stops}</b> Total Stops</span>
            <span><b>{currentStop}</b> Current Stop</span>
            <span><b>{pendingStops}</b> Pending Stops</span>
            <span><b>{dateTimeLabel(row.last_updated)}</b> Last Updated</span>
          </div>
        </Card>

        <Card aria-labelledby="monitor-route-heading">
          <div className={styles.sectionTitle}>
            <h3 id="monitor-route-heading">Route Progress</h3>
            <button type="button" className={styles.iconButton} onClick={() => onAction("refresh", row)} aria-label="Refresh journey"><RefreshCw size={16} /></button>
          </div>
          {stale && <div className={styles.staleNotice} role="status">No journey updates in over five minutes. This is manual status, not GPS tracking.</div>}
          <div className={styles.timelineScroller} tabIndex={0} aria-label="Scrollable route timeline">
            <div className={styles.timeline}>
              <div className={`${styles.node} ${row.status !== "scheduled" ? styles.nodeDone : ""}`}>
                <span className={styles.marker}><Bus size={18} /></span>
                <b>A</b><span>Route Origin</span>
              </div>
              {stops.map((stop, index) => (
                <div className={styles.stopNode} key={stop.stop_id}>
                  <span className={`${styles.connector} ${stop.status === "completed" ? styles.connectorDone : stop.status === "current" ? styles.connectorCurrent : ""}`}>
                    <i /><ArrowRight size={14} />
                  </span>
                  <div className={`${styles.node} ${stop.status === "completed" ? styles.nodeDone : stop.status === "current" ? styles.nodeCurrent : ""}`}>
                    <span className={styles.marker}>
                      {stop.status === "completed" ? <Check size={16} /> : stop.status === "current" ? <Bus size={17} /> : <span />}
                    </span>
                    <b>Stop {index + 1}</b>
                    <span>{stop.stop_name}</span>
                    {stop.address && <span>{stop.address}</span>}
                    <small>{timeLabel(stop.scheduled_time)}</small>
                    {stop.actual_at && <small>Actual {timeLabel(stop.actual_at)}</small>}
                  </div>
                </div>
              ))}
              <span className={`${styles.connector} ${row.status === "completed" ? styles.connectorDone : ""}`}><i /><ArrowRight size={14} /></span>
              <div className={`${styles.node} ${row.status === "completed" ? styles.nodeDone : styles.nodeDestination}`}>
                <span className={styles.marker}><Flag size={17} /></span>
                <b>B</b><span>{row.destination_name || "School"}</span>
              </div>
            </div>
          </div>
        </Card>

        <Card aria-labelledby="monitor-activity-heading">
          <div className={styles.sectionTitle}>
            <div>
              <h3 id="monitor-activity-heading">Stop-wise Student Activity</h3>
              <p>{row.direction === "pickup" ? "Pickup activity" : "Drop activity"} is read-only for Admin and Subadmin.</p>
            </div>
            <span className={styles.directionLabel}>{row.direction === "pickup" ? "Pickup Journey" : "Drop Journey"}</span>
          </div>
          <div className={styles.activityTableScroller}>
            <table className={styles.activityTable}>
              <thead>
                <tr>
                  <th>Stop</th><th>Schedule</th><th>Actual</th><th>Students</th>
                  <th>{row.direction === "pickup" ? "Picked Up" : "Dropped"}</th><th>Pending</th>
                </tr>
              </thead>
              <tbody>
                {stops.map((stop) => {
                  const stopStudents = students.filter((student) => (
                    row.direction === "pickup"
                      ? student.pickup_route_stop_id === stop.stop_id
                      : student.drop_route_stop_id === stop.stop_id
                  ));
                  const completed = stopStudents.filter((student) => (
                    row.direction === "pickup"
                      ? ["picked", "did_not_board"].includes(student.boarding_status)
                      : ["dropped", "drop_not_recorded"].includes(student.drop_status)
                  )).length;
                  const actual = stopStudents.map((student) => student[timeKey]).filter(Boolean).sort()[0];
                  return (
                    <tr key={stop.stop_id} className={stop.status === "current" ? styles.currentRow : ""}>
                      <td><span className={`${styles.stopState} ${stop.status === "completed" ? styles.stopStateDone : stop.status === "current" ? styles.stopStateCurrent : ""}`}>{stop.status === "completed" ? <Check size={13} /> : null}</span>{stop.stop_name}</td>
                      <td>{timeLabel(stop.scheduled_time)}</td>
                      <td>{timeLabel(actual || stop.actual_at)}</td>
                      <td>{stopStudents.length}</td>
                      <td>{completed}</td>
                      <td><span className={stop.pending_count ? styles.pendingCount : styles.completeCount}>{stop.pending_count}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className={styles.studentRoster}>
            <h4>Student Activity</h4>
            {students.length ? (
              <div className={styles.rosterGrid}>
                {students.map((student) => (
                  <div className={styles.studentRow} key={student.student_id}>
                    <span className={`${styles.activityDot} ${student[directionKey] === "pending" ? styles.activityDotPending : styles.activityDotDone}`}>
                      {student[directionKey] === "pending" ? <Clock3 size={13} /> : <Check size={13} />}
                    </span>
                    <b>{student.student_name}</b>
                    <span>{row.direction === "pickup" ? student.pickup_stop_name : student.drop_stop_name}</span>
                    <span className={styles.studentOutcome}>{statusText(student)}</span>
                    <time>{timeLabel(student[timeKey])}</time>
                  </div>
                ))}
              </div>
            ) : <Empty>No students are scheduled for this journey.</Empty>}
          </div>
        </Card>
      </div>
    </RightDrawer>
  );
}

export default function AdminVehicleMonitoring() {
  const toast = useToast();
  const [tripDate, setTripDate] = useState(localDateKey);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [routeFilter, setRouteFilter] = useState("");
  const [vehicleFilter, setVehicleFilter] = useState("");
  const [pilotFilter, setPilotFilter] = useState("");
  const [selectedKey, setSelectedKey] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [cancelReason, setCancelReason] = useState("");
  const [busy, setBusy] = useState(false);
  const { data, loading, error, refetch } = useApi(
    async () => {
      const [vehicles, rows] = await Promise.all([
        transportApi.listVehicles(),
        tripsApi.getVehicleMonitoring(tripDate),
      ]);
      return { vehicles, rows };
    },
    [tripDate],
  );

  useEffect(() => {
    if (tripDate !== localDateKey()) return undefined;
    const timer = window.setInterval(refetch, 30_000);
    return () => window.clearInterval(timer);
  }, [tripDate, refetch]);

  const rows = data?.rows || EMPTY_ROWS;
  const selected = rows.find((row) => `${row.route_id}-${row.direction}` === selectedKey) || null;
  const routes = useMemo(() => [...new Map(rows.map((row) => [row.route_id, row.route_name])).entries()], [rows]);
  const vehicles = useMemo(() => [...new Set([
    ...rows.map((row) => row.vehicle).filter(Boolean),
    ...(data?.vehicles || []).flatMap((vehicle) => [vehicle.registration_number, vehicle.vehicle_number]).filter(Boolean),
  ])], [data?.vehicles, rows]);
  const pilots = useMemo(() => [...new Set(rows.map((row) => row.pilot_name).filter(Boolean))], [rows]);
  const filteredRows = useMemo(() => rows.filter((row) => {
    const text = query.trim().toLowerCase();
    return (!text || [row.vehicle, row.route_name, row.pilot_name].some((value) => value?.toLowerCase().includes(text)))
      && (!statusFilter || row.status === statusFilter)
      && (!routeFilter || String(row.route_id) === routeFilter)
      && (!vehicleFilter || row.vehicle === vehicleFilter)
      && (!pilotFilter || row.pilot_name === pilotFilter);
  }), [rows, query, statusFilter, routeFilter, vehicleFilter, pilotFilter]);

  const summary = useMemo(() => ({
    vehicles: data?.vehicles?.length || 0,
    running: rows.filter((row) => ["in_progress", "at_stop"].includes(row.status)).length,
    scheduled: rows.filter((row) => ["scheduled", "starting_soon"].includes(row.status)).length,
    delayed: rows.filter((row) => row.status === "delayed").length,
    completed: rows.filter((row) => row.status === "completed").length,
    cancelled: rows.filter((row) => row.status === "cancelled").length,
  }), [data?.vehicles, rows]);

  async function performAction() {
    if (!dialog?.row || busy) return;
    const { kind, row } = dialog;
    setBusy(true);
    try {
      if (kind === "start") {
        let tripId = row.trip_id;
        if (tripId == null) {
          const created = await tripsApi.createTrip({
            route_id: row.route_id,
            trip_date: row.trip_date,
            direction: row.direction,
          });
          tripId = created.trip_id;
        }
        await tripsApi.startTrip(tripId);
        toast("Journey started");
      } else if (kind === "end") {
        if (pendingActivities(row).length) return;
        await tripsApi.completeTrip(row.trip_id);
        toast("Journey completed");
      } else if (kind === "cancel") {
        if (!cancelReason.trim()) return;
        let tripId = row.trip_id;
        if (tripId == null) {
          const created = await tripsApi.createTrip({
            route_id: row.route_id,
            trip_date: row.trip_date,
            direction: row.direction,
          });
          tripId = created.trip_id;
        }
        await tripsApi.cancelTrip(tripId, cancelReason.trim());
        toast("Journey cancelled");
      }
      setDialog(null);
      setCancelReason("");
      await refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
      await refetch();
    } finally {
      setBusy(false);
    }
  }

  function onAction(kind, row) {
    if (kind === "view") {
      setSelectedKey(`${row.route_id}-${row.direction}`);
      return;
    }
    if (kind === "refresh") {
      refetch();
      return;
    }
    if (kind === "cancel") setCancelReason("");
    setDialog({ kind, row });
  }

  const unassignedVehicles = useMemo(() => {
    const assigned = new Set(rows.map((row) => String(row.vehicle || "").toLowerCase()));
    return (data?.vehicles || []).filter((vehicle) => (
      !assigned.has(String(vehicle.registration_number || "").toLowerCase())
      && !assigned.has(String(vehicle.vehicle_number || "").toLowerCase())
    ));
  }, [data?.vehicles, rows]);
  const visibleUnassignedVehicles = useMemo(() => {
    if ((statusFilter && statusFilter !== "unassigned") || routeFilter || pilotFilter) return [];
    const text = query.trim().toLowerCase();
    return unassignedVehicles.filter((vehicle) => {
      const registration = vehicle.registration_number || "";
      const number = vehicle.vehicle_number || "";
      return (!text || `${registration} ${number}`.toLowerCase().includes(text))
        && (!vehicleFilter || [registration, number].includes(vehicleFilter));
    });
  }, [unassignedVehicles, statusFilter, routeFilter, pilotFilter, query, vehicleFilter]);

  return (
    <AdminShell>
      <main className={styles.page}>
        <PageHeader
          title="Vehicle Monitoring"
          subtitle="Track and manage school vehicles and their journeys. Status reflects persisted Pilot updates, not GPS."
        />
        <section className={styles.summaryGrid} aria-label="Vehicle and journey summary">
          <SummaryCard icon={<Bus />} value={summary.vehicles} label="Total Vehicles" tone="purple" />
          <SummaryCard icon={<Play fill="currentColor" />} value={summary.running} label="Running" tone="green" />
          <SummaryCard icon={<CalendarDays />} value={summary.scheduled} label="Scheduled" tone="purple" />
          <SummaryCard icon={<AlertTriangle />} value={summary.delayed} label="Delayed" tone="amber" />
          <SummaryCard icon={<Check />} value={summary.completed} label="Completed" tone="green" />
          <SummaryCard icon={<X />} value={summary.cancelled} label="Cancelled" tone="red" />
        </section>

        <section className={styles.monitorPanel} aria-label="School vehicle journeys">
          <div className={styles.filters}>
            <label className={styles.searchField}>
              <Search size={18} />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search vehicle, route or pilot…" aria-label="Search vehicle, route or pilot" />
            </label>
            <label>
              <span className={styles.srOnly}>Route filter</span>
              <select value={routeFilter} onChange={(event) => setRouteFilter(event.target.value)} aria-label="Filter by route">
                <option value="">All Routes</option>
                {routes.map(([id, name]) => <option value={id} key={id}>{name}</option>)}
              </select>
            </label>
            <label>
              <span className={styles.srOnly}>Status filter</span>
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by journey status">
                <option value="">All Status</option>
                {Object.entries(STATUS_LABEL).map(([status, label]) => <option value={status} key={status}>{label}</option>)}
              </select>
            </label>
            <label>
              <span className={styles.srOnly}>Vehicle filter</span>
              <select value={vehicleFilter} onChange={(event) => setVehicleFilter(event.target.value)} aria-label="Filter by vehicle">
                <option value="">All Vehicles</option>
                {vehicles.map((vehicle) => <option value={vehicle} key={vehicle}>{vehicle}</option>)}
              </select>
            </label>
            <label>
              <span className={styles.srOnly}>Pilot filter</span>
              <select value={pilotFilter} onChange={(event) => setPilotFilter(event.target.value)} aria-label="Filter by Pilot">
                <option value="">All Pilots</option>
                {pilots.map((pilot) => <option value={pilot} key={pilot}>{pilot}</option>)}
              </select>
            </label>
            <label className={styles.dateFilter}>
              <DatePicker type="date" value={tripDate} onChange={(event) => setTripDate(event.target.value)} aria-label="Scheduled date" />
            </label>
            <button type="button" className={styles.refreshButton} onClick={refetch} disabled={loading} aria-label="Refresh vehicles"><RefreshCw size={17} /></button>
          </div>
          {error && <ErrorBanner message={error} />}
          {loading && !data ? <Spinner /> : (
            <>
              {data && (
                <div className={styles.tableScroller}>
                  <table className={styles.vehicleTable}>
                    <thead>
                      <tr>
                        <th>Vehicle</th><th>Route / Trip</th><th>Pilot</th><th>Status</th>
                        <th>Current Stop</th><th>Progress</th><th>Departure</th><th>Expected Arrival</th><th>Last Updated</th><th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRows.map((row) => (
                        <tr key={`${row.route_id}-${row.direction}`}>
                          <td><span className={styles.vehicleCell}><Bus size={17} /><b>{row.vehicle || "—"}</b></span></td>
                          <td><b>{row.route_name}</b><small>{row.direction === "pickup" ? "Pickup" : "Drop"}</small></td>
                          <td>{row.pilot_name || "—"}</td>
                          <td><span className={`${styles.statusBadge} ${statusTone(row.status)}`}>{row.status === "in_progress" && <Play size={12} fill="currentColor" />}{STATUS_LABEL[row.status] || row.status}</span></td>
                          <td>{row.current_stop || "—"}</td>
                          <td className={styles.progressCell}>
                            <span>{row.completed_stops} / {row.total_stops} ({row.progress_percent}%)</span>
                            <span className={styles.progressTrack}><span style={{ width: `${row.progress_percent}%` }} /></span>
                          </td>
                          <td>{timeLabel(row.started_at || row.scheduled_departure)}</td>
                          <td>{timeLabel(row.expected_arrival)}</td>
                          <td>{dateTimeLabel(row.last_updated)}</td>
                          <td><JourneyActions row={row} onAction={onAction} busy={busy} /></td>
                        </tr>
                      ))}
                      {visibleUnassignedVehicles.map((vehicle) => (
                        <tr key={`vehicle-${vehicle.vehicle_id}`}>
                          <td><span className={styles.vehicleCell}><Bus size={17} /><b>{vehicle.registration_number || vehicle.vehicle_number}</b></span></td>
                          <td>Not assigned</td><td>—</td><td><span className={`${styles.statusBadge} ${styles.statusGray}`}>Unassigned</span></td>
                          <td>—</td><td>—</td><td>—</td><td>—</td><td>—</td><td>—</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!filteredRows.length && !visibleUnassignedVehicles.length && <Empty>No vehicle journeys match these filters.</Empty>}
                </div>
              )}
            </>
          )}
        </section>

        <VehicleJourneyDetailsDrawer
          row={selected}
          vehicles={data?.vehicles || EMPTY_ROWS}
          onClose={() => setSelectedKey(null)}
          onAction={onAction}
          busy={busy}
        />
        <ConfirmationDialog
          kind={dialog?.kind}
          row={dialog?.row}
          reason={cancelReason}
          onReasonChange={setCancelReason}
          onClose={() => setDialog(null)}
          onConfirm={performAction}
          busy={busy}
        />
      </main>
    </AdminShell>
  );
}

function SummaryCard({ icon, value, label, tone }) {
  return (
    <div className={styles.summaryCard}>
      <span className={`${styles.summaryIcon} ${styles[`tone_${tone}`]}`}>{icon}</span>
      <span><b>{value}</b><small>{label}</small></span>
    </div>
  );
}
