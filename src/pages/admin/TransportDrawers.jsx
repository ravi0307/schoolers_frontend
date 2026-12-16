import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react";
import RightDrawer from "../../components/ui/RightDrawer";
import Button from "../../components/ui/Button";
import Select from "../../components/ui/Select";
import TimeSelect, { EMPTY_TIME, formatTime, isTimeIncomplete } from "../../components/ui/TimeSelect";
import { Empty, ErrorBanner, Pill, Spinner, initials } from "../../components/ui/Primitives";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import { useApi } from "../../hooks/useApi";
import { apiErrorMessage, resolveMediaUrl } from "../../api/client";
import * as transportApi from "../../api/transport";
import * as peopleApi from "../../api/people";
import { useToast } from "../../context/ToastContext";
import styles from "./AdminRoutes.module.css";
import { routeStatusTone } from "./transportHelpers";

const ROUTE_STATUS_OPTIONS = [
  "Scheduled",
  "Starting Soon",
  "Running",
  "Delayed",
  "At Stop",
  "Completed",
  "Cancelled",
];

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

/** Shared transport drawer shell: RightDrawer plus an inline unsaved-changes guard. */
function GuardDrawer({ title, description, onClose, dirty = false, saving = false, size, footer, children }) {
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);

  useEffect(() => {
    if (!dirty) setConfirmingDiscard(false);
  }, [dirty]);

  function requestClose() {
    if (saving) return;
    if (dirty) {
      setConfirmingDiscard(true);
      return;
    }
    onClose();
  }

  const discardFooter = (
    <div className={`${styles.footerRow} ${styles.footerRowBetween}`}>
      <span className={styles.footerNote}>You have unsaved changes.</span>
      <div className={styles.footerActions}>
        <Button variant="subtle" onClick={() => setConfirmingDiscard(false)}>Keep editing</Button>
        <Button variant="danger" onClick={onClose}>Discard changes</Button>
      </div>
    </div>
  );

  const resolvedFooter = confirmingDiscard
    ? discardFooter
    : (typeof footer === "function" ? footer(requestClose) : footer);

  return (
    <RightDrawer
      open
      title={title}
      description={description}
      onClose={requestClose}
      size={size}
      footer={resolvedFooter}
    >
      {typeof children === "function" ? children({ confirmingDiscard }) : children}
    </RightDrawer>
  );
}

function RouteStopsPanel({ route, stops, loading, error, reloadStops }) {
  const toast = useToast();
  const stopsPager = usePagination(stops);
  const [stopForm, setStopForm] = useState(false);
  const [stopName, setStopName] = useState("");
  const [pickupTime, setPickupTime] = useState(EMPTY_TIME);
  const [dropTime, setDropTime] = useState(EMPTY_TIME);
  const [savingStop, setSavingStop] = useState(false);
  const [removingStopId, setRemovingStopId] = useState(null);
  const [editingStop, setEditingStop] = useState(null);

  function resetStopForm() {
    setStopName("");
    setPickupTime(EMPTY_TIME);
    setDropTime(EMPTY_TIME);
    setEditingStop(null);
    setStopForm(false);
  }

  async function removeStopGroup(stop) {
    const stopIds = [stop.pickup_stop_id, stop.drop_stop_id].filter(Boolean);
    if (!stopIds.length || removingStopId) return;
    setRemovingStopId(stop.stop_id);
    try {
      await Promise.all(stopIds.map((stopId) => transportApi.removeStop(stopId)));
      toast("Stop removed");
      reloadStops();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setRemovingStopId(null);
    }
  }

  function editStop(stop) {
    setEditingStop(stop);
    setStopName(stop.stop_name);
    setPickupTime(parseTime(stop.pickup_time));
    setDropTime(parseTime(stop.drop_time));
    setStopForm(true);
  }

  async function addStop(e) {
    e.preventDefault();
    if (savingStop) return;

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
      reloadStops();
    }
  }

  return (
    <section className={styles.drawerSection} aria-label="Pickup and drop points">
      <div className={styles.subsectionHead}>
        <h3 className={styles.drawerSectionTitle}>Pickup &amp; drop points</h3>
        {!stopForm && (
          <Button variant="outline" size="sm" onClick={() => setStopForm(true)} disabled={loading || Boolean(error)}>
            + Add Pickup / Drop Point
          </Button>
        )}
      </div>

      {loading && !stops ? (
        <Spinner label="Loading stops…" />
      ) : error ? (
        <div className={styles.panelError}>
          <ErrorBanner message={error} />
          <Button variant="outline" size="sm" onClick={reloadStops}>Retry</Button>
        </div>
      ) : stops && stops.length ? (
        <div className={styles.subCard}>
          <div className="table-scroll">
            <table className="data-table">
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
                        <Button variant="ghost" size="sm" onClick={() => editStop(stop)} disabled={savingStop}>Edit</Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => removeStopGroup(stop)}
                          loading={removingStopId === stop.stop_id}
                          disabled={savingStop}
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
          <Pagination {...stopsPager} />
        </div>
      ) : (
        <div className={styles.subCard}><Empty>No stops yet.</Empty></div>
      )}

      {stopForm && (
        <form className={styles.inlineForm} onSubmit={addStop} noValidate>
          <div className="field">
            <label htmlFor={`stop-name-${route.route_id}`}>Stop name</label>
            <input
              id={`stop-name-${route.route_id}`}
              value={stopName}
              onChange={(e) => setStopName(e.target.value)}
              disabled={savingStop}
            />
          </div>
          <div className="grid2">
            <TimeSelect label="Pickup time" value={pickupTime} onChange={setPickupTime} />
            <TimeSelect label="Drop time" value={dropTime} onChange={setDropTime} />
          </div>
          <div className="cta-row">
            <Button type="submit" loading={savingStop}>
              {editingStop ? "Update Point" : "Save Point"}
            </Button>
            <Button variant="outline" onClick={resetStopForm} disabled={savingStop}>Cancel</Button>
          </div>
        </form>
      )}
    </section>
  );
}

function RouteStudentsPanel({ route, stops, stopsLoading }) {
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
    if (savingStudent) return;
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
    if (removingStudentId) return;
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
    <section className={styles.drawerSection} aria-label="Students on this route">
      <div className={styles.subsectionHead}>
        <h3 className={styles.drawerSectionTitle}>Students on this route</h3>
        {!studentForm && (
          <Button variant="outline" size="sm" onClick={() => setStudentForm(true)} disabled={studentsLoading || Boolean(studentsError)}>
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
        <div className={styles.subCard}>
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
              <div key={studentId || rs.id} className={`listitem ${styles.studentItem}`}>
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
                  disabled={Boolean(removingStudentId)}
                >
                  Remove
                </Button>
              </div>
            );
          })}
          <Pagination {...routeStudentsPager} />
        </div>
      ) : (
        <div className={styles.subCard}><Empty>No students assigned.</Empty></div>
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
                disabled={savingStudent}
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
                disabled={savingStudent || stopsLoading || !(stops && stops.length)}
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
            <Button type="submit" loading={savingStudent}>Add Student</Button>
            <Button variant="outline" onClick={resetStudentForm} disabled={savingStudent}>Cancel</Button>
          </div>
        </form>
      )}
    </section>
  );
}

function RouteViewDetails({ route, vehicleRecords, pilotRecords }) {
  const assignedVehicle = vehicleRecords.find((record) => record.number === route.vehicle);
  const driverId = pilotIdOf(route, pilotRecords);
  const driver = pilotRecords.find((record) => String(record.id) === String(driverId));
  const {
    data: stops,
    loading: stopsLoading,
    error: stopsError,
    refetch: refetchStops,
  } = useApi(() => transportApi.listStops(route.route_id), [route.route_id]);

  function reloadStops() {
    refetchStops().catch(() => {});
  }

  return (
    <>
      <dl className={styles.detailGrid}>
        <div className={styles.detailItem}>
          <dt>Route Name</dt>
          <dd>{route.name || "—"}</dd>
        </div>
        <div className={styles.detailItem}>
          <dt>Assigned Vehicle</dt>
          <dd>{route.vehicle || "—"}</dd>
        </div>
        <div className={styles.detailItem}>
          <dt>Vehicle Registration Number</dt>
          <dd>{assignedVehicle?.registration || "Not available"}</dd>
        </div>
        <div className={styles.detailItem}>
          <dt>Vehicle Type</dt>
          <dd>{assignedVehicle?.type || "—"}</dd>
        </div>
        <div className={styles.detailItem}>
          <dt>Assigned Driver</dt>
          <dd>{route.driver_name || driver?.value || "Not assigned"}</dd>
        </div>
        <div className={styles.detailItem}>
          <dt>Driver Phone</dt>
          <dd>{driver?.phone || "—"}</dd>
        </div>
        <div className={styles.detailItem}>
          <dt>Route Status</dt>
          <dd><Pill tone={routeStatusTone(route.status)}>{route.status || "—"}</Pill></dd>
        </div>
      </dl>
      <RouteStopsPanel
        route={route}
        stops={stops}
        loading={stopsLoading}
        error={stopsError}
        reloadStops={reloadStops}
      />
      <RouteStudentsPanel
        route={route}
        stops={stops}
        stopsLoading={stopsLoading}
      />
    </>
  );
}

export function RouteDrawer({ initialMode = "add", route = null, routes = [], vehicles = [], pilots = [], vehiclesError = "", pilotsError = "", onClose, onSaved }) {
  const toast = useToast();
  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState(route?.name || "");
  const [vehicle, setVehicle] = useState(route?.vehicle || "");
  const [driver, setDriver] = useState(() => pilotIdOf(route, []));
  const [status, setStatus] = useState(route?.status || "Scheduled");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const generatedId = useId().replaceAll(":", "");
  const formId = `transport-route-form-${generatedId}`;
  const nameId = `route-name-${generatedId}`;
  const vehicleId = `route-vehicle-${generatedId}`;
  const driverId = `route-driver-${generatedId}`;
  const statusId = `route-status-${generatedId}`;
  const driverTouched = useRef(false);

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

  const activeRouteIds = useMemo(
    () => new Set((routes || []).map((record) => record.route_id)),
    [routes]
  );

  const currentRouteId = mode === "edit" && route ? route.route_id : null;
  const isPilotBusy = (record) =>
    record.routeId != null &&
    record.routeId !== currentRouteId &&
    activeRouteIds.has(record.routeId);

  useEffect(() => {
    if (mode === "add" || dirty || driverTouched.current) return;
    const nextDriver = pilotIdOf(route, pilotRecords);
    if (nextDriver) setDriver(String(nextDriver));
  }, [mode, dirty, route, pilotRecords]);

  function change(setter, value) {
    setter(value);
    setDirty(true);
    if (error) setError("");
  }

  const statusOptions = status && !ROUTE_STATUS_OPTIONS.includes(status)
    ? [status, ...ROUTE_STATUS_OPTIONS]
    : ROUTE_STATUS_OPTIONS;
  const vehicleOptions = vehicle && !vehicleRecords.some((record) => record.number === vehicle)
    ? [{ id: `current-${vehicle}`, number: vehicle, type: "Unavailable", registration: "" }, ...vehicleRecords]
    : vehicleRecords;

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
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
    if (selectedPilot && isPilotBusy(selectedPilot)) {
      setError("That driver is already assigned to another route.");
      return;
    }
    if (mode === "edit" && !status) {
      setError("Select a route status.");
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
          status,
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
      ? "Update the route details, status and assignments."
      : mode === "remove"
        ? "This route will be deactivated and removed from the listing."
        : "Route information, pickup and drop points, and assigned students.";

  const footer = (requestClose) => {
    if (mode === "view") {
      return (
        <Fragment key="route-footer-view">
          <Button key="close" variant="outline" onClick={requestClose}>Close</Button>
          <Button key="edit" onClick={() => setMode("edit")}>Edit Route</Button>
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
      onClose={onClose}
      dirty={dirty}
      saving={saving}
      size="wide"
      footer={footer}
    >
      {({ confirmingDiscard }) => {
        if (mode === "view") {
          return <RouteViewDetails route={route} vehicleRecords={vehicleRecords} pilotRecords={pilotRecords} />;
        }
        if (mode === "remove") {
          return (
            <div className={styles.confirmPanel}>
              <p>Remove route &ldquo;{route?.name}&rdquo;? This will deactivate it.</p>
              {error && <ErrorBanner message={error} />}
            </div>
          );
        }
        return (
          <form
            id={formId}
            className={styles.drawerForm}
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
            <div className="field">
              <label htmlFor={nameId}>Route Name</label>
              <input
                id={nameId}
                required
                maxLength={100}
                value={name}
                onChange={(e) => change(setName, e.target.value)}
                disabled={saving}
              />
            </div>
            <div className="grid2">
              <div className="field">
                <label htmlFor={vehicleId}>Vehicle</label>
                <Select
                  id={vehicleId}
                  value={vehicle}
                  onChange={(e) => change(setVehicle, e.target.value)}
                  disabled={saving || !vehicleRecords.length}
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
                  disabled={saving || !pilotRecords.length}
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
            {mode === "edit" && (
              <div className="field">
                <label htmlFor={statusId}>Route Status</label>
                <Select
                  id={statusId}
                  value={status}
                  onChange={(e) => change(setStatus, e.target.value)}
                  disabled={saving}
                  aria-label="Route Status"
                >
                  {statusOptions.map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </Select>
              </div>
            )}
          </form>
        );
      }}
    </GuardDrawer>
  );
}

export function VehicleDrawer({ initialMode = "add", vehicle = null, routes = [], onClose, onSaved }) {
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

  const assignedRoutes = useMemo(
    () => (routes || []).filter((route) => route.vehicle === vehicle?.vehicle_number),
    [routes, vehicle]
  );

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
    if (!registration) {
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
        : "Vehicle information and assigned route.";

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
      onClose={onClose}
      dirty={dirty}
      saving={saving}
      footer={footer}
    >
      {({ confirmingDiscard }) => {
        if (mode === "view") {
          const active = vehicle?.is_active !== false;
          return (
            <dl className={styles.detailGrid}>
              <div className={styles.detailItem}>
                <dt>Vehicle Number</dt>
                <dd>{vehicle?.vehicle_number || "—"}</dd>
              </div>
              <div className={styles.detailItem}>
                <dt>Vehicle Type</dt>
                <dd>{vehicle?.vehicle_type || "—"}</dd>
              </div>
              <div className={styles.detailItem}>
                <dt>Registration Number</dt>
                <dd>{vehicle?.registration_number || "—"}</dd>
              </div>
              <div className={styles.detailItem}>
                <dt>Assigned Route</dt>
                <dd>
                  {assignedRoutes.length
                    ? assignedRoutes.map((route) => route.name).join(", ")
                    : "Not assigned"}
                </dd>
              </div>
              <div className={styles.detailItem}>
                <dt>Status</dt>
                <dd><Pill tone={active ? "ok" : "mute"}>{active ? "Active" : "Inactive"}</Pill></dd>
              </div>
            </dl>
          );
        }
        if (mode === "remove") {
          return (
            <div className={styles.confirmPanel}>
              <p>Remove vehicle &ldquo;{vehicle?.vehicle_number}&rdquo;? This will deactivate it.</p>
              {assignedRoutes.length > 0 && (
                <p className={styles.confirmWarning}>
                  This vehicle is currently assigned to {assignedRoutes.map((route) => route.name).join(", ")}.
                </p>
              )}
              {error && <ErrorBanner message={error} />}
            </div>
          );
        }
        return (
          <form
            id={formId}
            className={styles.drawerForm}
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
            <div className="grid2">
              <div className="field">
                <label htmlFor={numberId}>Vehicle Number</label>
                <input
                  id={numberId}
                  required
                  maxLength={30}
                  value={vehicleNumber}
                  onChange={(e) => change(setVehicleNumber, e.target.value)}
                  disabled={saving}
                />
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
                required
                maxLength={40}
                value={registrationNumber}
                onChange={(e) => change(setRegistrationNumber, e.target.value)}
                disabled={saving}
              />
            </div>
          </form>
        );
      }}
    </GuardDrawer>
  );
}
