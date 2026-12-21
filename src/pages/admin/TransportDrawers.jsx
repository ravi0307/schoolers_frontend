import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Bus, Eye, Play } from "lucide-react";
import RightDrawer from "../../components/ui/RightDrawer";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import DescriptionList from "../../components/ui/DescriptionList";
import Select from "../../components/ui/Select";
import TimeSelect, { EMPTY_TIME, formatTime, isTimeIncomplete } from "../../components/ui/TimeSelect";
import { Empty, ErrorBanner, Pill, Spinner, initials } from "../../components/ui/Primitives";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import { useApi } from "../../hooks/useApi";
import { apiErrorMessage, resolveMediaUrl } from "../../api/client";
import * as transportApi from "../../api/transport";
import * as peopleApi from "../../api/people";
import { useToast } from "../../context/ToastContext";
import { routeStatusColor } from "./transportHelpers";
import styles from "./AdminRoutes.module.css";

const ROUTE_STATUS_BADGE_CLASS = {
  green: styles.statusGreen,
  amber: styles.statusAmber,
  red: styles.statusRed,
  purple: styles.statusPurple,
  gray: styles.statusGray,
};

function routeStatusBadgeClass(status) {
  return ROUTE_STATUS_BADGE_CLASS[routeStatusColor(status)] || styles.statusGray;
}

function parseTime(value) {
  const match = String(value || "").match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  return match
    ? { hour: match[1], minute: match[2], meridiem: match[3].toUpperCase() }
    : EMPTY_TIME;
}

function firstValue(...values) {
  return values.find((value) => value !== null && value !== undefined && String(value).trim() !== "");
}

function studentIdOf(student) {
  return firstValue(student?.student_id, student?.id);
}

function studentNameOf(student) {
  if (!student) return "";
  return firstValue(
    student.student_name,
    student.name,
    student.full_name,
    [student.first_name, student.last_name].filter(Boolean).join(" ")
  );
}

function stopOptionLabel(stop) {
  const legs = [];
  if (stop.pickup_time) legs.push(`Pickup ${stop.pickup_time}`);
  if (stop.drop_time) legs.push(`Drop ${stop.drop_time}`);
  return legs.length ? `${stop.stop_name} — ${legs.join(" · ")}` : stop.stop_name;
}

// The route payload only carries the derived driver_name, so match it back to a
// pilot id for the edit form. A pilot's own route_id is the authoritative link.
function pilotIdOf(route, pilotRecords) {
  if (!route) return "";
  const byRoute = pilotRecords.find((record) => record.routeId === route.route_id);
  if (byRoute) return byRoute.id;
  const name = route.driver_name;
  if (!name) return "";
  const match = pilotRecords.find((record) => record.value === name);
  return match ? match.id : "";
}

// Resolve the displayed driver consistently across the drawer header, details
// and removal summary: prefer the payload's driver_name, then the pilot linked
// to the route.
function routeDriverName(route, pilotRecords) {
  if (!route) return "";
  if (route.driver_name) return route.driver_name;
  const driverId = pilotIdOf(route, pilotRecords);
  return pilotRecords.find((record) => String(record.id) === String(driverId))?.value || "";
}

/** Shared transport drawer shell: RightDrawer plus an inline unsaved-changes guard. */
function GuardDrawer({ title, description, icon, onClose, dirty = false, saving = false, pending = false, size, footer, children }) {
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const [discardAction, setDiscardAction] = useState(null);

  useEffect(() => {
    if (!dirty) {
      setConfirmingDiscard(false);
      setDiscardAction(null);
    }
  }, [dirty]);

  function guardAction(action) {
    if (saving || pending) return;
    if (dirty) {
      setDiscardAction(() => action);
      setConfirmingDiscard(true);
      return;
    }
    action();
  }

  function requestClose() {
    guardAction(onClose);
  }

  function discardChanges() {
    if (saving || pending) return;
    const action = discardAction || onClose;
    setConfirmingDiscard(false);
    setDiscardAction(null);
    action();
  }

  const discardFooter = (
    <div className={`${styles.footerRow} ${styles.footerRowBetween}`}>
      <span className={styles.footerNote}>You have unsaved changes.</span>
      <div className={styles.footerActions}>
        <Button variant="subtle" onClick={() => { setConfirmingDiscard(false); setDiscardAction(null); }}>Keep editing</Button>
        <Button variant="danger" onClick={discardChanges} disabled={saving || pending}>Discard changes</Button>
      </div>
    </div>
  );

  const resolvedFooter = confirmingDiscard
    ? discardFooter
    : (typeof footer === "function" ? footer(requestClose, guardAction) : footer);

  return (
    <RightDrawer
      open
      title={title}
      description={description}
      icon={icon}
      onClose={requestClose}
      size={size}
      footer={resolvedFooter}
    >
      {typeof children === "function" ? children({ confirmingDiscard, guardAction }) : children}
    </RightDrawer>
  );
}

function RouteStopsPanel({ route, stops, loading, error, reloadStops, onStateChange }) {
  const toast = useToast();
  const stopsPager = usePagination(stops);
  const [stopForm, setStopForm] = useState(false);
  const [stopName, setStopName] = useState("");
  const [pickupTime, setPickupTime] = useState(EMPTY_TIME);
  const [dropTime, setDropTime] = useState(EMPTY_TIME);
  const [savingStop, setSavingStop] = useState(false);
  const [removingStopId, setRemovingStopId] = useState(null);
  const [editingStop, setEditingStop] = useState(null);
  const emptyDraft = { stopName: "", pickupTime: EMPTY_TIME, dropTime: EMPTY_TIME };
  const [draftBaseline, setDraftBaseline] = useState(() => JSON.stringify(emptyDraft));
  const currentDraft = JSON.stringify({ stopName, pickupTime, dropTime });
  const stopDraftDirty = Boolean(stopForm && currentDraft !== draftBaseline);
  const stopMutationPending = savingStop || Boolean(removingStopId);
  const busy = stopMutationPending;

  useEffect(() => {
    onStateChange?.({ dirty: stopDraftDirty, pending: stopMutationPending });
  }, [onStateChange, stopDraftDirty, stopMutationPending]);

  function resetStopForm() {
    setStopName("");
    setPickupTime(EMPTY_TIME);
    setDropTime(EMPTY_TIME);
    setEditingStop(null);
    setStopForm(false);
    setDraftBaseline(JSON.stringify(emptyDraft));
  }

  async function removeStopGroup(stop) {
    const stopIds = [stop.pickup_stop_id, stop.drop_stop_id].filter(Boolean);
    if (!stopIds.length || busy) return;
    setRemovingStopId(stop.stop_id);
    try {
      const results = await Promise.allSettled(
        stopIds.map((stopId) => transportApi.removeStop(stopId))
      );
      const failed = results.find((result) => result.status === "rejected");
      toast(failed ? apiErrorMessage(failed.reason) : "Stop removed");
    } finally {
      await reloadStops().catch(() => {});
      setRemovingStopId(null);
    }
  }

  function editStop(stop) {
    const nextPickupTime = parseTime(stop.pickup_time);
    const nextDropTime = parseTime(stop.drop_time);
    setDraftBaseline(JSON.stringify({
      stopName: stop.stop_name,
      pickupTime: nextPickupTime,
      dropTime: nextDropTime,
    }));
    setEditingStop(stop);
    setStopName(stop.stop_name);
    setPickupTime(nextPickupTime);
    setDropTime(nextDropTime);
    setStopForm(true);
  }

  function openNewStopForm() {
    setDraftBaseline(JSON.stringify(emptyDraft));
    setEditingStop(null);
    setStopName(emptyDraft.stopName);
    setPickupTime(emptyDraft.pickupTime);
    setDropTime(emptyDraft.dropTime);
    setStopForm(true);
  }

  async function addStop(e) {
    e.preventDefault();
    if (busy) return;

    const name = stopName.trim();
    if (!name) {
      toast("Enter a stop name");
      return;
    }
    if (isTimeIncomplete(pickupTime)) {
      toast("Pick both an hour and a minute for the pickup time");
      return;
    }
    if (isTimeIncomplete(dropTime)) {
      toast("Pick both an hour and a minute for the drop time");
      return;
    }

    const pickup = formatTime(pickupTime);
    const drop = formatTime(dropTime);

    setSavingStop(true);
    try {
      if (editingStop) {
        await transportApi.updateStop(editingStop.stop_id, {
          stop_name: name,
          pickup_time: pickup,
          pickup_order: editingStop.pickup_order,
          drop_time: drop,
          drop_order: editingStop.drop_order,
        });
      } else {
        const nextOrder = (stops || []).reduce(
          (max, stop) => Math.max(max, stop.pickup_order || 0, stop.drop_order || 0),
          0
        ) + 1;
        await transportApi.addStop(route.route_id, {
          stop_name: name,
          pickup_time: pickup,
          pickup_order: nextOrder,
          drop_time: drop,
          drop_order: nextOrder,
        });
      }
      toast(editingStop ? "Stop updated" : "Pickup & drop points added");
      resetStopForm();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setSavingStop(false);
      reloadStops().catch(() => {});
    }
  }

  return (
    <Card as="section" aria-label="Pickup and drop points">
      <div className={styles.cardSectionTitle}>
        <h3>Pickup &amp; drop points</h3>
        {!stopForm && (
          <Button variant="outline" size="sm" onClick={openNewStopForm} disabled={loading || Boolean(error) || busy}>
            + Add Pickup / Drop Point
          </Button>
        )}
      </div>

      {loading && !stops ? (
        <Spinner label="Loading stops…" />
      ) : error ? (
        <div className={styles.panelError}>
          <ErrorBanner message={error} />
          <Button variant="outline" size="sm" onClick={() => reloadStops().catch(() => {})}>Retry</Button>
        </div>
      ) : stops && stops.length ? (
        <>
          <div className={styles.tableScroller}>
            <table className={styles.drawerTable}>
              <thead>
                <tr>
                  <th>Stop</th>
                  <th>Pickup time</th>
                  <th>Drop time</th>
                  <th className={styles.tableActionsCell}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {stopsPager.pageItems.map((stop) => (
                  <tr key={stop.stop_id}>
                    <td>{stop.stop_name}</td>
                    <td>{stop.pickup_time || "—"}</td>
                    <td>{stop.drop_time || "—"}</td>
                    <td>
                      <div className="table-actions">
                        <Button variant="ghost" size="sm" onClick={() => editStop(stop)} disabled={busy}>Edit</Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => removeStopGroup(stop)}
                          loading={removingStopId === stop.stop_id}
                          disabled={busy}
                        >
                          Remove
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination {...stopsPager} className={styles.cardPager} />
        </>
      ) : (
        <Empty>No stops yet.</Empty>
      )}

      {stopForm && (
        <form className={styles.inlineForm} onSubmit={addStop} noValidate>
          <div className="field">
            <label htmlFor={`stop-name-${route.route_id}`}>Stop name</label>
            <input
              id={`stop-name-${route.route_id}`}
              value={stopName}
              onChange={(e) => setStopName(e.target.value)}
              disabled={busy}
            />
          </div>
          <div className="grid2">
            <TimeSelect
              label="Pickup time"
              value={pickupTime}
              onChange={setPickupTime}
              disabled={busy}
            />
            <TimeSelect
              label="Drop time"
              value={dropTime}
              onChange={setDropTime}
              disabled={busy}
            />
          </div>
          <div className="cta-row">
            <Button type="submit" loading={savingStop} disabled={busy && !savingStop}>
              {editingStop ? "Update Point" : "Save Point"}
            </Button>
            <Button variant="outline" onClick={resetStopForm} disabled={busy}>Cancel</Button>
          </div>
        </form>
      )}
    </Card>
  );
}

function RouteStudentsPanel({ route, stops, stopsLoading, onStateChange }) {
  const toast = useToast();
  const {
    data: routeStudents,
    loading: studentsLoading,
    error: studentsError,
    refetch: refetchStudents,
  } = useApi(() => transportApi.listRouteStudents(route.route_id), [route.route_id]);
  const {
    data: allStudents,
    error: availableError,
    refetch: refetchAvailableStudents,
  } = useApi(() => peopleApi.listStudents({ unassigned_only: true }), []);

  const routeStudentsPager = usePagination(routeStudents);
  const [studentForm, setStudentForm] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [selectedStopId, setSelectedStopId] = useState("");
  const [savingStudent, setSavingStudent] = useState(false);
  const [removingStudentId, setRemovingStudentId] = useState(null);
  const studentDraftDirty = Boolean(studentForm && (selectedStudentId || selectedStopId));
  const studentMutationPending = savingStudent || Boolean(removingStudentId);
  const busy = studentMutationPending;

  useEffect(() => {
    onStateChange?.({ dirty: studentDraftDirty, pending: studentMutationPending });
  }, [onStateChange, studentDraftDirty, studentMutationPending]);

  const studentById = useMemo(
    () => new Map((allStudents || []).map((student) => [String(studentIdOf(student)), student])),
    [allStudents]
  );
  const assignedStudentIds = new Set(
    (routeStudents || []).map((student) => String(student.student_id ?? student.id))
  );
  const availableStudents = (allStudents || []).filter(
    (student) => !assignedStudentIds.has(String(student.student_id ?? student.id))
  );

  function reloadStudents() {
    refetchStudents().catch(() => {});
  }

  function reloadAvailableStudents() {
    refetchAvailableStudents().catch(() => {});
  }

  function resetStudentForm() {
    setSelectedStudentId("");
    setSelectedStopId("");
    setStudentForm(false);
  }

  async function addRouteStudent(e) {
    e.preventDefault();
    if (busy) return;
    if (!selectedStudentId) {
      toast("Pick a student to add to the route");
      return;
    }
    const stopGroup = (stops || []).find((stop) => String(stop.stop_id) === String(selectedStopId));
    if (!selectedStopId || !stopGroup) {
      toast(stops && stops.length ? "Select a stop point for the student" : "Add a stop point to this route first");
      return;
    }
    setSavingStudent(true);
    try {
      await transportApi.addStudentToRoute(route.route_id, Number(selectedStudentId), {
        pickup_stop_id: stopGroup.pickup_stop_id ?? null,
        drop_stop_id: stopGroup.drop_stop_id ?? null,
      });
      toast("Student added to route");
      resetStudentForm();
      reloadStudents();
      reloadAvailableStudents();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setSavingStudent(false);
    }
  }

  async function removeRouteStudent(studentId) {
    if (busy) return;
    setRemovingStudentId(studentId);
    try {
      await transportApi.removeStudentFromRoute(route.route_id, studentId);
      toast("Student removed from route");
      reloadStudents();
      reloadAvailableStudents();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setRemovingStudentId(null);
    }
  }

  return (
    <Card as="section" aria-label="Students on this route">
      <div className={styles.cardSectionTitle}>
        <h3>Students on this route</h3>
        {!studentForm && (
          <Button variant="outline" size="sm" onClick={() => setStudentForm(true)} disabled={studentsLoading || Boolean(studentsError) || busy}>
            + Add Student on Route
          </Button>
        )}
      </div>

      {studentsLoading && !routeStudents ? (
        <Spinner label="Loading students…" />
      ) : studentsError ? (
        <div className={styles.panelError}>
          <ErrorBanner message={studentsError} />
          <Button variant="outline" size="sm" onClick={reloadStudents}>Retry</Button>
        </div>
      ) : routeStudents && routeStudents.length ? (
        <>
          <div className={styles.studentList}>
            {routeStudentsPager.pageItems.map((rs) => {
            const nestedStudent = typeof rs.student === "object" ? rs.student : null;
            const studentId = firstValue(rs.student_id, nestedStudent?.student_id, nestedStudent?.id);
            const student = nestedStudent || studentById.get(String(studentId));
            const studentName = firstValue(
              studentNameOf(rs),
              studentNameOf(nestedStudent),
              studentNameOf(student)
            );
            const admissionNo = firstValue(
              rs.admission_no,
              rs.admission_number,
              nestedStudent?.admission_no,
              nestedStudent?.admission_number,
              student?.admission_no,
              student?.admission_number
            );
            const photoUrl = firstValue(rs.photo_url, nestedStudent?.photo_url, student?.photo_url);
            const parentName = firstValue(rs.parent_name, nestedStudent?.parent_name, student?.parent_name);
            const grade = firstValue(rs.class_name, nestedStudent?.class_name, student?.class_name);
            const stopName = firstValue(rs.pickup_stop_name, rs.drop_stop_name);
            const identityDetails = [
              grade || "",
              parentName ? `Parent: ${parentName}` : "",
            ].filter(Boolean).join(" · ");
            const assignmentDetails = [
              `Stop: ${stopName || "Not assigned"}`,
              admissionNo ? `Admission no: ${admissionNo}` : "",
            ].filter(Boolean).join(" · ");

            return (
              <div key={studentId || rs.id} className={styles.studentItem}>
                <div className={`avatar ${styles.studentAvatar}`} aria-hidden="true">
                  <span>{initials(studentName || "?")}</span>
                  {photoUrl ? (
                    <img
                      src={resolveMediaUrl(photoUrl)}
                      alt=""
                      className={styles.studentPhoto}
                      onError={(event) => { event.currentTarget.remove(); }}
                    />
                  ) : null}
                </div>
                <div className="meta">
                  <b>{studentName || "Student name unavailable"}</b>
                  {identityDetails ? <span>{identityDetails}</span> : null}
                  <span>{assignmentDetails}</span>
                </div>
                <Pill tone={rs.status === "dropped" ? "ok" : rs.status === "picked" ? "info" : "mute"}>{rs.status}</Pill>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => removeRouteStudent(studentId)}
                  loading={removingStudentId === studentId}
                  disabled={busy}
                >
                  Remove
                </Button>
              </div>
            );
            })}
          </div>
          <Pagination {...routeStudentsPager} className={styles.cardPager} />
        </>
      ) : (
        <Empty>No students assigned.</Empty>
      )}

      {studentForm && (
        <form className={styles.inlineForm} onSubmit={addRouteStudent} noValidate>
          <div className="grid2">
            <div className="field">
              <label>Select student</label>
              <Select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                aria-label="Select student"
                disabled={busy}
              >
                <option value="">Select a student</option>
                {availableStudents.map((student) => (
                  <option key={student.student_id ?? student.id} value={student.student_id ?? student.id}>
                    {student.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="field">
              <label>Stop point</label>
              <Select
                value={selectedStopId}
                onChange={(e) => setSelectedStopId(e.target.value)}
                aria-label="Stop point"
                disabled={busy || stopsLoading || !(stops && stops.length)}
              >
                <option value="">{stops && stops.length ? "Select a stop point" : "No stop points yet"}</option>
                {(stops || []).map((stop) => (
                  <option key={stop.stop_id} value={stop.stop_id}>{stopOptionLabel(stop)}</option>
                ))}
              </Select>
            </div>
          </div>
          {availableError && <ErrorBanner message={availableError} />}
          {!(stops && stops.length) && (
            <div className={styles.formHint}>Add a pickup / drop point above before assigning students to stops.</div>
          )}
          <div className="cta-row">
            <Button type="submit" loading={savingStudent} disabled={busy && !savingStudent}>Add Student</Button>
            <Button variant="outline" onClick={resetStudentForm} disabled={busy}>Cancel</Button>
          </div>
        </form>
      )}
    </Card>
  );
}

function RouteViewDetails({ route, vehicleRecords, pilotRecords, onStopsStateChange, onStudentsStateChange }) {
  const assignedVehicle = vehicleRecords.find((record) => record.number === route.vehicle);
  const driverId = pilotIdOf(route, pilotRecords);
  const driver = pilotRecords.find((record) => String(record.id) === String(driverId));
  const statusBadgeClass = routeStatusBadgeClass(route.status);
  const {
    data: stops,
    loading: stopsLoading,
    error: stopsError,
    refetch: refetchStops,
  } = useApi(() => transportApi.listStops(route.route_id), [route.route_id]);

  function reloadStops() {
    return refetchStops();
  }

  const routeItems = [
    { label: "Route Name", value: route.name },
    { label: "Assigned Vehicle", value: route.vehicle },
    { label: "Vehicle Registration Number", value: assignedVehicle?.registration || "Not available" },
    { label: "Vehicle Type", value: assignedVehicle?.type },
  ];
  const assignmentItems = [
    { label: "Assigned Driver", value: routeDriverName(route, pilotRecords) || "Not assigned" },
    { label: "Driver Phone", value: driver?.phone },
    {
      label: "Route Status",
      value: (
        <span className={`${styles.statusBadge} ${statusBadgeClass}`}>
          {["running", "on route"].includes(String(route.status || "").trim().toLowerCase()) && (
            <Play size={12} fill="currentColor" aria-hidden="true" />
          )}
          {route.status || "—"}
        </span>
      ),
    },
  ];

  return (
    <div className={styles.drawerContent}>
      <Card as="section" aria-labelledby="route-summary-heading">
        <div className={styles.cardSectionTitle}>
          <h3 id="route-summary-heading">Route Summary</h3>
          <span className={styles.readOnly}><Eye size={14} aria-hidden="true" /> Read-only route overview</span>
        </div>
        <div className={styles.summaryDetailGrid}>
          <DescriptionList items={routeItems} emptyLabel="—" />
          <DescriptionList items={assignmentItems} emptyLabel="—" />
        </div>
      </Card>
      <RouteStopsPanel
        route={route}
        stops={stops}
        loading={stopsLoading}
        error={stopsError}
        reloadStops={reloadStops}
        onStateChange={onStopsStateChange}
      />
      <RouteStudentsPanel
        route={route}
        stops={stops}
        stopsLoading={stopsLoading}
        onStateChange={onStudentsStateChange}
      />
    </div>
  );
}

export function RouteDrawer({ initialMode = "add", route = null, vehicles = [], pilots = [], vehiclesError = "", vehiclesLoading = false, pilotsError = "", pilotsLoading = false, onClose, onSaved }) {
  const toast = useToast();
  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState(route?.name || "");
  const [vehicle, setVehicle] = useState(route?.vehicle || "");
  const [driver, setDriver] = useState(() => pilotIdOf(route, []));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [detailsState, setDetailsState] = useState({ stops: { dirty: false, pending: false }, students: { dirty: false, pending: false } });
  const generatedId = useId().replaceAll(":", "");
  const formId = `transport-route-form-${generatedId}`;
  const nameId = `route-name-${generatedId}`;
  const vehicleId = `route-vehicle-${generatedId}`;
  const driverId = `route-driver-${generatedId}`;
  const driverTouched = useRef(false);
  const routeNameInputRef = useRef(null);
  const previousMode = useRef(mode);

  useEffect(() => {
    if (previousMode.current === "view" && mode === "edit") {
      routeNameInputRef.current?.focus();
    }
    previousMode.current = mode;
  }, [mode]);

  const onStopsStateChange = useCallback((next) => {
    setDetailsState((current) => ({ ...current, stops: next }));
  }, []);
  const onStudentsStateChange = useCallback((next) => {
    setDetailsState((current) => ({ ...current, students: next }));
  }, []);
  const detailsDirty = detailsState.stops.dirty || detailsState.students.dirty;
  const detailsPending = detailsState.stops.pending || detailsState.students.pending;

  const vehicleRecords = useMemo(
    () => (vehicles || [])
      .filter((record) => record.is_active !== false)
      .map((record) => ({
        id: record.vehicle_id,
        number: record.vehicle_number,
        type: record.vehicle_type || "Vehicle",
        registration: record.registration_number || "Not provided",
      })),
    [vehicles]
  );

  const pilotRecords = useMemo(
    () => (pilots || [])
      .filter((pilot) => pilot.is_active !== false)
      .map((pilot) => ({
        id: pilot.pilot_id,
        username: pilot.username || "No login",
        value: pilot.full_name || pilot.username || `Pilot ${pilot.pilot_id}`,
        routeId: pilot.route_id ?? null,
        phone: pilot.phone || "",
      })),
    [pilots]
  );

  const currentRouteId = mode === "edit" && route ? route.route_id : null;
  const isPilotBusy = (record) =>
    record.routeId != null &&
    String(record.routeId) !== String(currentRouteId);

  useEffect(() => {
    if (mode === "add" || driverTouched.current) return;
    const nextDriver = pilotIdOf(route, pilotRecords);
    if (nextDriver) setDriver(String(nextDriver));
  }, [mode, route, pilotRecords]);

  function change(setter, value) {
    setter(value);
    setDirty(true);
    if (error) setError("");
  }

  const vehicleOptions = vehicle && !vehicleRecords.some((record) => record.number === vehicle)
    ? [{ id: `current-${vehicle}`, number: vehicle, type: "Unavailable", registration: "" }, ...vehicleRecords]
    : vehicleRecords;

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    if (vehiclesLoading || vehiclesError) {
      setError(vehiclesLoading ? "Vehicles are still loading. Try again in a moment." : "Vehicles could not be loaded. Retry before saving.");
      return;
    }
    if (pilotsLoading || pilotsError) {
      setError(pilotsLoading ? "Drivers are still loading. Try again in a moment." : "Drivers could not be loaded. Retry before saving.");
      return;
    }
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Enter a route name.");
      return;
    }
    if (!vehicle) {
      setError("Select a vehicle.");
      return;
    }
    if (!driver) {
      setError("Select a driver.");
      return;
    }
    const selectedPilot = pilotRecords.find((record) => String(record.id) === String(driver));
    if (!selectedPilot) {
      setError("Selected driver is unavailable.");
      return;
    }
    if (isPilotBusy(selectedPilot)) {
      setError("That driver is already assigned to another route.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      if (mode === "add") {
        await transportApi.createRoute({
          name: trimmedName,
          vehicle,
          driver_pilot_id: Number(driver),
        });
        toast("Route created");
      } else {
        await transportApi.updateRoute(route.route_id, {
          name: trimmedName,
          vehicle,
          driver_pilot_id: Number(driver),
        });
        toast("Route updated");
      }
      onSaved?.();
      onClose?.();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function removeRoute() {
    if (saving || !route) return;
    setError("");
    setSaving(true);
    try {
      await transportApi.deleteRoute(route.route_id);
      toast("Route removed");
      onSaved?.();
      onClose?.();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const title = mode === "add"
    ? "Add Route"
    : mode === "edit"
      ? "Edit Route"
      : mode === "remove"
        ? "Remove Route"
        : "Route Details";
  const description = mode === "add"
    ? "Create a route and assign its vehicle and driver."
    : mode === "edit"
    ? "Update the route details and assignments. Journey status is managed through transport journey actions."
      : mode === "remove"
        ? "This route will be deactivated and removed from the listing."
        : route
          ? `${route.name || "Route"} · ${route.vehicle || "Vehicle not assigned"} · ${routeDriverName(route, pilotRecords) || "Driver not assigned"}`
          : "Route information, pickup and drop points, and assigned students.";

  const footer = (requestClose, guardAction) => {
    if (mode === "view") {
      return (
        <Fragment key="route-footer-view">
          <Button key="close" variant="outline" onClick={requestClose}>Close</Button>
          <Button key="edit" disabled={detailsPending} onClick={() => guardAction(() => {
            setDetailsState({ stops: { dirty: false, pending: false }, students: { dirty: false, pending: false } });
            setMode("edit");
          })}>Edit Route</Button>
        </Fragment>
      );
    }
    if (mode === "remove") {
      return (
        <Fragment key="route-footer-remove">
          <Button key="cancel" variant="outline" onClick={requestClose} disabled={saving}>Cancel</Button>
          <Button key="remove" variant="danger" onClick={removeRoute} loading={saving}>Remove Route</Button>
        </Fragment>
      );
    }
    return (
      <Fragment key="route-footer-form">
        <Button key="cancel" variant="outline" onClick={requestClose} disabled={saving}>Cancel</Button>
        <Button key="submit" type="submit" form={formId} loading={saving}>
          {mode === "add" ? "Create Route" : "Save Changes"}
        </Button>
      </Fragment>
    );
  };

  return (
    <GuardDrawer
      title={title}
      description={description}
      icon={<Bus size={20} />}
      onClose={onClose}
      dirty={mode === "view" ? detailsDirty : dirty}
      saving={saving}
      pending={mode === "view" && detailsPending}
      footer={footer}
    >
      {({ confirmingDiscard }) => {
        if (mode === "view") {
          return <RouteViewDetails
            route={route}
            vehicleRecords={vehicleRecords}
            pilotRecords={pilotRecords}
            onStopsStateChange={onStopsStateChange}
            onStudentsStateChange={onStudentsStateChange}
          />;
        }
        if (mode === "remove") {
          const removeStatusClass = routeStatusBadgeClass(route?.status);
          const removeItems = [
            { label: "Route Name", value: route?.name },
            { label: "Assigned Vehicle", value: route?.vehicle },
            { label: "Assigned Driver", value: routeDriverName(route, pilotRecords) || "Not assigned" },
            {
              label: "Route Status",
              value: route?.status ? (
                <span className={`${styles.statusBadge} ${removeStatusClass}`}>
                  {["running", "on route"].includes(String(route.status || "").trim().toLowerCase()) && (
                    <Play size={12} fill="currentColor" aria-hidden="true" />
                  )}
                  {route.status}
                </span>
              ) : null,
            },
          ];
          return (
            <div className={styles.drawerContent}>
              <Card as="section" aria-labelledby="route-remove-heading">
                <div className={styles.cardSectionTitle}>
                  <h3 id="route-remove-heading">Confirm Removal</h3>
                </div>
                <div className={styles.confirmPanel}>
                  <p>Remove route &ldquo;{route?.name}&rdquo;? This will deactivate it.</p>
                  <DescriptionList items={removeItems} emptyLabel="—" />
                  <div className={styles.confirmWarning}>
                    The route will be removed from the active listing. Pickup and drop points and student assignments on this route will no longer be in use.
                  </div>
                  {error && <ErrorBanner message={error} />}
                </div>
              </Card>
            </div>
          );
        }
        return (
          <form
            id={formId}
            className={`${styles.drawerForm} ${styles.cardForm}`}
            onSubmit={(event) => {
              if (confirmingDiscard) {
                event.preventDefault();
                return;
              }
              submit(event);
            }}
            noValidate
          >
            {error && <ErrorBanner message={error} />}
            <div className={styles.drawerContent}>
              <Card as="section" aria-labelledby={`route-form-details-${generatedId}`}>
                <div className={styles.cardSectionTitle}>
                  <h3 id={`route-form-details-${generatedId}`}>Route Details</h3>
                </div>
                <div className="field">
                  <label htmlFor={nameId}>Route Name</label>
                  <input
                    id={nameId}
                    ref={routeNameInputRef}
                    required
                    maxLength={100}
                    value={name}
                    onChange={(e) => change(setName, e.target.value)}
                    disabled={saving}
                  />
                </div>
              </Card>
              <Card as="section" aria-labelledby={`route-form-assignment-${generatedId}`}>
                <div className={styles.cardSectionTitle}>
                  <h3 id={`route-form-assignment-${generatedId}`}>Vehicle &amp; Driver Assignment</h3>
                </div>
                <div className="grid2">
                  <div className="field">
                    <label htmlFor={vehicleId}>Vehicle</label>
                    <Select
                      id={vehicleId}
                      value={vehicle}
                      onChange={(e) => change(setVehicle, e.target.value)}
                      disabled={saving || vehiclesLoading || !vehicleRecords.length}
                      aria-label="Vehicle"
                    >
                      <option value="">Select vehicle</option>
                      {vehicleOptions.map((record) => (
                        <option key={record.id} value={record.number}>
                          {record.number} · {record.type}
                        </option>
                      ))}
                    </Select>
                    {vehiclesError && <ErrorBanner message={vehiclesError} />}
                  </div>
                  <div className="field">
                    <label htmlFor={driverId}>Driver</label>
                    <Select
                      id={driverId}
                      value={String(driver)}
                      onChange={(e) => {
                        driverTouched.current = true;
                        change(setDriver, e.target.value);
                      }}
                      disabled={saving || pilotsLoading || Boolean(pilotsError) || !pilotRecords.length}
                      aria-label="Driver"
                    >
                      <option value="">Select driver</option>
                      {pilotRecords.map((record) => {
                        const busy = isPilotBusy(record);
                        return (
                          <option key={record.id} value={record.id} disabled={busy}>
                            {record.value} · {record.username}{busy ? " (assigned to another route)" : ""}
                          </option>
                        );
                      })}
                    </Select>
                    {pilotsError && <ErrorBanner message={pilotsError} />}
                  </div>
                </div>
              </Card>
            </div>
          </form>
        );
      }}
    </GuardDrawer>
  );
}

export function VehicleDrawer({ initialMode = "add", vehicle = null, routes = [], routesLoading = false, routesPending = false, routesError = "", onClose, onSaved }) {
  const toast = useToast();
  const [mode, setMode] = useState(initialMode);
  const [vehicleNumber, setVehicleNumber] = useState(vehicle?.vehicle_number || "");
  const [vehicleType, setVehicleType] = useState(vehicle?.vehicle_type || "");
  const [registrationNumber, setRegistrationNumber] = useState(vehicle?.registration_number || "");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const generatedId = useId().replaceAll(":", "");
  const formId = `transport-vehicle-form-${generatedId}`;
  const numberId = `vehicle-number-${generatedId}`;
  const typeId = `vehicle-type-${generatedId}`;
  const registrationId = `vehicle-registration-${generatedId}`;
  const formRef = useRef(null);
  const previousMode = useRef(mode);

  useEffect(() => {
    if (previousMode.current === "view" && mode === "edit") {
      formRef.current
        ?.querySelector("input:not(:disabled), select:not(:disabled), textarea:not(:disabled)")
        ?.focus();
    }
    previousMode.current = mode;
  }, [mode]);

  const assignedRoutes = useMemo(
    () => (routes || []).filter((route) => route.vehicle === vehicle?.vehicle_number),
    [routes, vehicle]
  );
  const routeAssignmentsLoading = routesLoading || routesPending;
  const routeLookupPending = routeAssignmentsLoading;
  const existingNumber = vehicle?.vehicle_number || "";
  const numberLocked = mode === "edit" && (
    routeAssignmentsLoading || Boolean(routesError) || assignedRoutes.length > 0
  );
  const assignedRouteText = routeLookupPending
    ? "Loading routes…"
    : routesError
      ? "Routes unavailable"
      : assignedRoutes.length
        ? assignedRoutes.map((route) => route.name).join(", ")
        : "Not assigned";

  function change(setter, value) {
    setter(value);
    setDirty(true);
    if (error) setError("");
  }

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const number = vehicleNumber.trim();
    const registration = registrationNumber.trim();
    if (!number) {
      setError("Enter a vehicle number.");
      return;
    }
    if (mode === "edit" && numberLocked && number !== existingNumber) {
      setError("Vehicle number cannot be changed while it is assigned to a route or route assignments are loading or unavailable.");
      return;
    }
    if (mode === "add" && !registration) {
      setError("Enter a registration number.");
      return;
    }

    setError("");
    setSaving(true);
    try {
      const payload = {
        vehicle_number: number,
        vehicle_type: vehicleType.trim(),
        registration_number: registration,
      };
      if (mode === "add") {
        await transportApi.createVehicle(payload);
        toast("Vehicle added");
      } else {
        await transportApi.updateVehicle(vehicle.vehicle_id, payload);
        toast("Vehicle updated");
      }
      onSaved?.();
      onClose?.();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function removeVehicle() {
    if (saving || !vehicle) return;
    setError("");
    setSaving(true);
    try {
      await transportApi.deactivateVehicle(vehicle.vehicle_id);
      toast("Vehicle removed");
      onSaved?.();
      onClose?.();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const title = mode === "add"
    ? "Add Vehicle"
    : mode === "edit"
      ? "Edit Vehicle"
      : mode === "remove"
        ? "Remove Vehicle"
        : "Vehicle Details";
  const description = mode === "add"
    ? "Add a vehicle to the school transport fleet."
    : mode === "edit"
      ? "Update the vehicle details."
      : mode === "remove"
        ? "This vehicle will be deactivated and removed from the listing."
        : `${vehicle?.vehicle_number || "Vehicle"} · ${vehicle?.vehicle_type || "Vehicle type not set"}`;

  const footer = (requestClose) => {
    if (mode === "view") {
      return (
        <Fragment key="vehicle-footer-view">
          <Button key="close" variant="outline" onClick={requestClose}>Close</Button>
          <Button key="edit" onClick={() => setMode("edit")}>Edit Vehicle</Button>
        </Fragment>
      );
    }
    if (mode === "remove") {
      return (
        <Fragment key="vehicle-footer-remove">
          <Button key="cancel" variant="outline" onClick={requestClose} disabled={saving}>Cancel</Button>
          <Button key="remove" variant="danger" onClick={removeVehicle} loading={saving}>Remove Vehicle</Button>
        </Fragment>
      );
    }
    return (
      <Fragment key="vehicle-footer-form">
        <Button key="cancel" variant="outline" onClick={requestClose} disabled={saving}>Cancel</Button>
        <Button key="submit" type="submit" form={formId} loading={saving}>
          {mode === "add" ? "Create Vehicle" : "Save Changes"}
        </Button>
      </Fragment>
    );
  };

  return (
    <GuardDrawer
      title={title}
      description={description}
      icon={<Bus size={20} />}
      onClose={onClose}
      dirty={dirty}
      saving={saving}
      footer={footer}
    >
      {({ confirmingDiscard }) => {
        const active = vehicle?.is_active !== false;
        const statusBadge = (
          <span className={`${styles.statusBadge} ${active ? styles.statusGreen : styles.statusGray}`}>
            {active ? "Active" : "Inactive"}
          </span>
        );
        if (mode === "view") {
          const vehicleItems = [
            { label: "Vehicle Number", value: vehicle?.vehicle_number },
            { label: "Vehicle Type", value: vehicle?.vehicle_type },
            { label: "Registration Number", value: vehicle?.registration_number },
          ];
          const assignmentItems = [
            { label: "Assigned Route", value: assignedRouteText },
            { label: "Status", value: statusBadge },
          ];
          return (
            <div className={styles.drawerContent}>
              <Card as="section" aria-labelledby="vehicle-summary-heading">
                <div className={styles.cardSectionTitle}>
                  <h3 id="vehicle-summary-heading">Vehicle Summary</h3>
                  <span className={styles.readOnly}><Eye size={14} aria-hidden="true" /> Read-only vehicle overview</span>
                </div>
                <div className={styles.summaryDetailGrid}>
                  <DescriptionList items={vehicleItems} emptyLabel="—" />
                  <DescriptionList items={assignmentItems} emptyLabel="—" />
                </div>
              </Card>
            </div>
          );
        }
        if (mode === "remove") {
          const removeItems = [
            { label: "Vehicle Number", value: vehicle?.vehicle_number },
            { label: "Vehicle Type", value: vehicle?.vehicle_type },
            { label: "Registration Number", value: vehicle?.registration_number },
            { label: "Assigned Route", value: assignedRouteText },
            { label: "Status", value: statusBadge },
          ];
          return (
            <div className={styles.drawerContent}>
              <Card as="section" aria-labelledby="vehicle-remove-heading">
                <div className={styles.cardSectionTitle}>
                  <h3 id="vehicle-remove-heading">Confirm Removal</h3>
                </div>
                <div className={styles.confirmPanel}>
                  <p>Remove vehicle &ldquo;{vehicle?.vehicle_number}&rdquo;? This will deactivate it.</p>
                  <DescriptionList items={removeItems} emptyLabel="—" />
                  {assignedRoutes.length > 0 ? (
                    <p className={styles.confirmWarning}>
                      This vehicle is currently assigned to {assignedRoutes.map((route) => route.name).join(", ")}.
                    </p>
                  ) : routeLookupPending ? (
                    <p className={styles.confirmWarning}>
                      Checking whether this vehicle is assigned to a route…
                    </p>
                  ) : routesError ? (
                    <p className={styles.confirmWarning}>
                      Assigned routes could not be loaded. Verify route assignments before removing this vehicle.
                    </p>
                  ) : null}
                  {error && <ErrorBanner message={error} />}
                </div>
              </Card>
            </div>
          );
        }
        return (
          <form
            ref={formRef}
            id={formId}
            className={`${styles.drawerForm} ${styles.cardForm}`}
            onSubmit={(event) => {
              if (confirmingDiscard) {
                event.preventDefault();
                return;
              }
              submit(event);
            }}
            noValidate
          >
            {error && <ErrorBanner message={error} />}
            <div className={styles.drawerContent}>
              <Card as="section" aria-labelledby={`vehicle-form-details-${generatedId}`}>
                <div className={styles.cardSectionTitle}>
                  <h3 id={`vehicle-form-details-${generatedId}`}>Vehicle Details</h3>
                </div>
                <div className={styles.formStack}>
                  <div className="grid2">
                    <div className="field">
                      <label htmlFor={numberId}>Vehicle Number</label>
                      <input
                        id={numberId}
                        required
                        maxLength={30}
                        value={vehicleNumber}
                        onChange={(e) => change(setVehicleNumber, e.target.value)}
                        disabled={saving || numberLocked}
                      />
                      {numberLocked && (
                        <p className={styles.formHint}>
                          {assignedRoutes.length > 0
                            ? "Unassign this vehicle from its routes before renaming it."
                            : routeAssignmentsLoading
                              ? "Waiting for route assignments to load before renaming."
                              : "Route assignments are unavailable, so the vehicle number is locked."}
                        </p>
                      )}
                    </div>
                    <div className="field">
                      <label htmlFor={typeId}>Vehicle Type</label>
                      <input
                        id={typeId}
                        maxLength={40}
                        placeholder="Bus"
                        value={vehicleType}
                        onChange={(e) => change(setVehicleType, e.target.value)}
                        disabled={saving}
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor={registrationId}>Registration Number</label>
                    <input
                      id={registrationId}
                      required={mode === "add"}
                      maxLength={40}
                      value={registrationNumber}
                      onChange={(e) => change(setRegistrationNumber, e.target.value)}
                      disabled={saving}
                    />
                  </div>
                </div>
              </Card>
            </div>
          </form>
        );
      }}
    </GuardDrawer>
  );
}
