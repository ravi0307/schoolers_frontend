import { useMemo, useState } from "react";
import AdminShell from "../../components/layout/AdminShell";
import { useApi } from "../../hooks/useApi";
import * as transportApi from "../../api/transport";
import { useToast } from "../../context/ToastContext";
import { Spinner, ErrorBanner, Empty, Pill } from "../../components/ui/Primitives";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import Select from "../../components/ui/Select";
import Button from "../../components/ui/Button";
import { apiErrorMessage } from "../../api/client";
import PageHeader from "../../components/ui/PageHeader";
import RightDrawer from "../../components/ui/RightDrawer";
import styles from "./AdminRoutes.module.css";

// ============================================================================
// Transport Management page – all Route/Vehicle Add/View/Edit operations run
// inside the shared RightDrawer. The listing page stays visible behind the
// dimmed backdrop; nothing navigates away or replaces the listing.
// ============================================================================

function formatVehicleLabel(record) {
  return `${record.number} · ${record.type}`;
}

function formatPilotLabel(record) {
  return `${record.value} · ${record.username}`;
}

export default function AdminRoutes() {
  const { data, loading, error, refetch } = useApi(() => transportApi.listRoutes(), []);
  const { data: vehicles, refetch: refetchVehicles } = useApi(() => transportApi.listVehicles(), []);
  const { data: pilots } = useApi(() => transportApi.listPilots(), []);
  const toast = useToast();

  // Drawer state
  const [drawerMode, setDrawerMode] = useState(null);
  const [selectedRoute, setSelectedRoute] = useState(null);
  const [selectedVehicle, setSelectedVehicle] = useState(null);

  // Route form state
  const [routeName, setRouteName] = useState("");
  const [routeVehicle, setRouteVehicle] = useState("");
  const [routeDriver, setRouteDriver] = useState("");
  const [routeError, setRouteError] = useState("");
  const [routeDirty, setRouteDirty] = useState(false);
  const [routeSaving, setRouteSaving] = useState(false);

  // Vehicle form state
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [vehicleType, setVehicleType] = useState("");
  const [vehicleRegistration, setVehicleRegistration] = useState("");
  const [vehicleError, setVehicleError] = useState("");
  const [vehicleDirty, setVehicleDirty] = useState(false);
  const [vehicleSaving, setVehicleSaving] = useState(false);

  // Delete confirmation
  const [deletingRouteId, setDeletingRouteId] = useState(null);
  const [deletingVehicleId, setDeletingVehicleId] = useState(null);

  const vehicleRecords = useMemo(
    () =>
      (vehicles || [])
        .filter((v) => v.is_active !== false)
        .map((v) => ({
          id: v.vehicle_id,
          number: v.vehicle_number,
          type: v.vehicle_type || "Vehicle",
          registration: v.registration_number || "Not provided",
        })),
    [vehicles]
  );
  const pilotRecords = useMemo(
    () =>
      (pilots || [])
        .filter((p) => p.is_active !== false)
        .map((p) => ({
          id: p.pilot_id,
          username: p.username || "No login",
          value: p.full_name || p.username || `Pilot ${p.pilot_id}`,
        })),
    [pilots]
  );

  const routePager = usePagination(data);
  const vehiclePager = usePagination(vehicleRecords);

  // ---------- Shared drawer close helpers ----------
  const closeDrawer = () => setDrawerMode(null);

  // ---------- Route helpers ----------
  const findVehicleRecord = (number) =>
    vehicleRecords.find((v) => v.number === number) || null;
  const findPilotId = (name) => {
    if (!name) return "";
    const match = pilotRecords.find((p) => p.value === name);
    return match ? match.id : "";
  };

  const resetRouteForm = () => {
    setRouteName("");
    setRouteVehicle("");
    setRouteDriver("");
    setRouteError("");
    setRouteDirty(false);
  };

  const handleRouteClose = () => {
    if (routeDirty) {
      if (!window.confirm("You have unsaved route changes. Discard them?")) return;
      resetRouteForm();
    }
    closeDrawer();
  };

  const validateRouteForm = () => {
    const errors = {};
    if (!routeName.trim()) errors.name = "Route name is required";
    if (!routeVehicle) errors.vehicle = "Select a vehicle";
    if (!routeDriver) errors.driver = "Select a driver";
    setRouteError(errors.name || errors.vehicle || errors.driver ? "Fill in required fields" : "");
    return Object.keys(errors).length === 0;
  };

  const handleRouteSave = async (e) => {
    e.preventDefault();
    if (!validateRouteForm()) return;
    setRouteSaving(true);
    try {
      if (drawerMode === "add-route") {
        await transportApi.createRoute({
          name: routeName.trim(),
          vehicle: routeVehicle,
          driver_pilot_id: Number(routeDriver),
        });
        toast("Route created");
      } else if (drawerMode === "edit-route" && selectedRoute) {
        await transportApi.updateRoute(selectedRoute.route_id, {
          name: routeName.trim(),
          vehicle: routeVehicle,
          driver_pilot_id: Number(routeDriver),
        });
        toast("Route updated");
      }
      resetRouteForm();
      refetch();
      refetchVehicles();
      closeDrawer();
    } catch (err) {
      setRouteError(apiErrorMessage(err));
    } finally {
      setRouteSaving(false);
    }
  };

  const removeRoute = async (route) => {
    if (!window.confirm(`Remove route "${route.name}"? This will deactivate it.`)) return;
    setDeletingRouteId(route.route_id);
    try {
      await transportApi.deleteRoute(route.route_id);
      toast("Route removed");
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setDeletingRouteId(null);
    }
  };

  // ---------- Vehicle helpers ----------
  const resetVehicleForm = () => {
    setVehicleNumber("");
    setVehicleType("");
    setVehicleRegistration("");
    setVehicleError("");
    setVehicleDirty(false);
  };

  const handleVehicleClose = () => {
    if (vehicleDirty) {
      if (!window.confirm("You have unsaved vehicle changes. Discard them?")) return;
      resetVehicleForm();
    }
    closeDrawer();
  };

  const validateVehicleForm = () => {
    const errors = {};
    if (!vehicleNumber.trim()) errors.number = "Vehicle number is required";
    if (!vehicleRegistration.trim()) errors.registration = "Registration number is required";
    setVehicleError(
      errors.number || errors.registration ? "Fill in required fields" : ""
    );
    return Object.keys(errors).length === 0;
  };

  const handleVehicleSave = async (e) => {
    e.preventDefault();
    if (!validateVehicleForm()) return;
    setVehicleSaving(true);
    try {
      if (drawerMode === "add-vehicle") {
        await transportApi.createVehicle({
          vehicle_number: vehicleNumber.trim(),
          vehicle_type: vehicleType.trim() || null,
          registration_number: vehicleRegistration.trim(),
        });
        toast("Vehicle added");
      } else if (drawerMode === "edit-vehicle" && selectedVehicle) {
        await transportApi.updateVehicle(selectedVehicle.vehicle_id, {
          vehicle_number: vehicleNumber.trim(),
          vehicle_type: vehicleType.trim() || null,
          registration_number: vehicleRegistration.trim(),
        });
        toast("Vehicle updated");
      }
      resetVehicleForm();
      refetchVehicles();
      refetch();
      closeDrawer();
    } catch (err) {
      setVehicleError(apiErrorMessage(err));
    } finally {
      setVehicleSaving(false);
    }
  };

  const deactivateVehicle = async (vehicle) => {
    if (!window.confirm(`Remove vehicle "${vehicle.vehicle_number}"?`)) return;
    setDeletingVehicleId(vehicle.vehicle_id);
    try {
      await transportApi.deactivateVehicle(vehicle.vehicle_id);
      toast("Vehicle removed");
      refetchVehicles();
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setDeletingVehicleId(null);
    }
  };

  // ---------- Drawer content renderers ----------
  const routeDrawerBody = () => {
    if (drawerMode === "add-route") {
      return (
        <form onSubmit={handleRouteSave} className={styles.drawerForm}>
          {routeError && <div className={styles.errorText} role="alert">{routeError}</div>}
          <div className={styles.field}>
            <label>Route Name <span className={styles.req}>*</span></label>
            <input
              value={routeName}
              onChange={(e) => {
                setRouteName(e.target.value);
                setRouteDirty(true);
              }}
              placeholder="e.g. Route 1 - North"
              aria-label="Route name"
            />
          </div>
          <div className="grid2">
            <div className={styles.field}>
              <label>Vehicle <span className={styles.req}>*</span></label>
              <Select
                value={routeVehicle}
                onChange={(e) => {
                  setRouteVehicle(e.target.value);
                  setRouteDirty(true);
                }}
                disabled={!vehicleRecords.length}
                aria-label="Vehicle"
              >
                <option value="">Select vehicle</option>
                {vehicleRecords.map((r) => (
                  <option key={r.id} value={r.number}>
                    {formatVehicleLabel(r)}
                  </option>
                ))}
              </Select>
            </div>
            <div className={styles.field}>
              <label>Driver <span className={styles.req}>*</span></label>
              <Select
                value={routeDriver}
                onChange={(e) => {
                  setRouteDriver(e.target.value);
                  setRouteDirty(true);
                }}
                disabled={!pilotRecords.length}
                aria-label="Driver"
              >
                <option value="">Select driver</option>
                {pilotRecords.map((p) => (
                  <option key={p.id} value={p.id}>
                    {formatPilotLabel(p)}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <p className={styles.hint}>
            The selected vehicle and driver will be assigned to this route.
          </p>
          <div className={styles.drawerFooter}>
            <Button variant="ghost" size="sm" onClick={handleRouteClose} disabled={routeSaving}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={routeSaving || !vehicleRecords.length || !pilotRecords.length}
            >
              {routeSaving ? "Creating…" : "Create Route"}
            </Button>
          </div>
        </form>
      );
    }

    if (drawerMode === "view-route" && selectedRoute) {
      const route = selectedRoute;
      const vehicleRecord = findVehicleRecord(route.vehicle);
      const pilotRecord = pilotRecords.find((p) => p.id === findPilotId(route.driver_name));
      return (
        <div className={styles.drawerDetail}>
          <div className={styles.detailRow}>
            <span className={styles.label}>Route Name</span>
            <span className={styles.value}>{route.name}</span>
          </div>
          <div className={styles.detailRow}>
            <span className={styles.label}>Assigned Vehicle</span>
            <span className={styles.value}>
              {vehicleRecord ? formatVehicleLabel(vehicleRecord) : route.vehicle || "—"}
            </span>
          </div>
          {vehicleRecord && vehicleRecord.registration && (
            <div className={styles.detailRow}>
              <span className={styles.label}>Vehicle Registration No.</span>
              <span className={styles.value}>{vehicleRecord.registration}</span>
            </div>
          )}
          <div className={styles.detailRow}>
            <span className={styles.label}>Assigned Driver</span>
            <span className={styles.value}>
              {pilotRecord ? formatPilotLabel(pilotRecord) : route.driver_name || "Not assigned"}
            </span>
          </div>
          <div className={styles.detailRow}>
            <span className={styles.label}>Route Status</span>
            <Pill
              tone={
                route.status === "Scheduled" || route.status === "On route" ? "ok" : "mute"
              }
            >
              {route.status}
            </Pill>
          </div>
          <div className={styles.drawerFooter}>
            <Button variant="ghost" size="sm" onClick={handleRouteClose}>
              Close
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setRouteName(route.name);
                setRouteVehicle(route.vehicle || "");
                setRouteDriver(findPilotId(route.driver_name) || "");
                setRouteDirty(false);
                setRouteError("");
                setDrawerMode("edit-route");
              }}
            >
              Edit Route
            </Button>
          </div>
        </div>
      );
    }

    if (drawerMode === "edit-route" && selectedRoute) {
      return (
        <form onSubmit={handleRouteSave} className={styles.drawerForm}>
          {routeError && <div className={styles.errorText} role="alert">{routeError}</div>}
          <div className={styles.field}>
            <label>Route Name <span className={styles.req}>*</span></label>
            <input
              value={routeName}
              onChange={(e) => {
                setRouteName(e.target.value);
                setRouteDirty(true);
              }}
              placeholder="e.g. Route 1 - North"
              aria-label="Route name"
            />
          </div>
          <div className="grid2">
            <div className={styles.field}>
              <label>Vehicle <span className={styles.req}>*</span></label>
              <Select
                value={routeVehicle}
                onChange={(e) => {
                  setRouteVehicle(e.target.value);
                  setRouteDirty(true);
                }}
                disabled={!vehicleRecords.length}
                aria-label="Vehicle"
              >
                <option value="">Select vehicle</option>
                {vehicleRecords.map((r) => (
                  <option key={r.id} value={r.number}>
                    {formatVehicleLabel(r)}
                  </option>
                ))}
              </Select>
            </div>
            <div className={styles.field}>
              <label>Driver <span className={styles.req}>*</span></label>
              <Select
                value={routeDriver}
                onChange={(e) => {
                  setRouteDriver(e.target.value);
                  setRouteDirty(true);
                }}
                disabled={!pilotRecords.length}
                aria-label="Driver"
              >
                <option value="">Select driver</option>
                {pilotRecords.map((p) => (
                  <option key={p.id} value={p.id}>
                    {formatPilotLabel(p)}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className={styles.drawerFooter}>
            <Button variant="ghost" size="sm" onClick={handleRouteClose} disabled={routeSaving}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={routeSaving || !vehicleRecords.length || !pilotRecords.length}
            >
              {routeSaving ? "Saving…" : "Save Changes"}
            </Button>
          </div>
        </form>
      );
    }

    return null;
  };

  const vehicleDrawerBody = () => {
    if (drawerMode === "add-vehicle") {
      return (
        <form onSubmit={handleVehicleSave} className={styles.drawerForm}>
          {vehicleError && <div className={styles.errorText} role="alert">{vehicleError}</div>}
          <div className={styles.field}>
            <label>Vehicle Number <span className={styles.req}>*</span></label>
            <input
              value={vehicleNumber}
              onChange={(e) => {
                setVehicleNumber(e.target.value);
                setVehicleDirty(true);
              }}
              placeholder="e.g. BUS-01"
              aria-label="Vehicle number"
            />
          </div>
          <div className={styles.field}>
            <label>Vehicle Type</label>
            <input
              value={vehicleType}
              onChange={(e) => {
                setVehicleType(e.target.value);
                setVehicleDirty(true);
              }}
              placeholder="e.g. Bus"
              aria-label="Vehicle type"
            />
          </div>
          <div className={styles.field}>
            <label>Registration Number <span className={styles.req}>*</span></label>
            <input
              value={vehicleRegistration}
              onChange={(e) => {
                setVehicleRegistration(e.target.value);
                setVehicleDirty(true);
              }}
              placeholder="e.g. MH-12-AB-1001"
              aria-label="Registration number"
            />
          </div>
          <div className={styles.drawerFooter}>
            <Button variant="ghost" size="sm" onClick={handleVehicleClose} disabled={vehicleSaving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={vehicleSaving}>
              {vehicleSaving ? "Creating…" : "Create Vehicle"}
            </Button>
          </div>
        </form>
      );
    }

    if (drawerMode === "view-vehicle" && selectedVehicle) {
      const v = selectedVehicle;
      return (
        <div className={styles.drawerDetail}>
          <div className={styles.detailRow}>
            <span className={styles.label}>Vehicle Number</span>
            <span className={styles.value}>{v.vehicle_number}</span>
          </div>
          <div className={styles.detailRow}>
            <span className={styles.label}>Vehicle Type</span>
            <span className={styles.value}>{v.vehicle_type || "—"}</span>
          </div>
          <div className={styles.detailRow}>
            <span className={styles.label}>Registration Number</span>
            <span className={styles.value}>{v.registration_number || "—"}</span>
          </div>
          <div className={styles.detailRow}>
            <span className={styles.label}>Capacity</span>
            <span className={styles.value}>&mdash;</span>
          </div>
          <div className={styles.detailRow}>
            <span className={styles.label}>Assigned Route</span>
            <span className={styles.value}>&mdash;</span>
          </div>
          <div className={styles.detailRow}>
            <span className={styles.label}>Status</span>
            <Pill tone={v.is_active === false ? "mute" : "ok"}>
              {v.is_active === false ? "Inactive" : "Active"}
            </Pill>
          </div>
          <div className={styles.drawerFooter}>
            <Button variant="ghost" size="sm" onClick={handleVehicleClose}>
              Close
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setVehicleNumber(v.vehicle_number);
                setVehicleType(v.vehicle_type || "");
                setVehicleRegistration(v.registration_number || "");
                setVehicleDirty(false);
                setVehicleError("");
                setDrawerMode("edit-vehicle");
              }}
            >
              Edit Vehicle
            </Button>
          </div>
        </div>
      );
    }

    if (drawerMode === "edit-vehicle" && selectedVehicle) {
      return (
        <form onSubmit={handleVehicleSave} className={styles.drawerForm}>
          {vehicleError && <div className={styles.errorText} role="alert">{vehicleError}</div>}
          <div className={styles.field}>
            <label>Vehicle Number <span className={styles.req}>*</span></label>
            <input
              value={vehicleNumber}
              onChange={(e) => {
                setVehicleNumber(e.target.value);
                setVehicleDirty(true);
              }}
              placeholder="e.g. BUS-01"
              aria-label="Vehicle number"
            />
          </div>
          <div className={styles.field}>
            <label>Vehicle Type</label>
            <input
              value={vehicleType}
              onChange={(e) => {
                setVehicleType(e.target.value);
                setVehicleDirty(true);
              }}
              placeholder="e.g. Bus"
              aria-label="Vehicle type"
            />
          </div>
          <div className={styles.field}>
            <label>Registration Number <span className={styles.req}>*</span></label>
            <input
              value={vehicleRegistration}
              onChange={(e) => {
                setVehicleRegistration(e.target.value);
                setVehicleDirty(true);
              }}
              placeholder="e.g. MH-12-AB-1001"
              aria-label="Registration number"
            />
          </div>
          <div className={styles.drawerFooter}>
            <Button variant="ghost" size="sm" onClick={handleVehicleClose} disabled={vehicleSaving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={vehicleSaving}>
              {vehicleSaving ? "Saving…" : "Save Changes"}
            </Button>
          </div>
        </form>
      );
    }

    return null;
  };

  // ---------- Main listing ----------
  if (loading) return <Spinner />;
  if (error) return <ErrorBanner message={error} />;

  return (
    <AdminShell>
      <main className={styles.page}>
        <PageHeader
          title="Transport Management"
          subtitle="Manage school transportation routes, vehicles and driver assignments."
          action={
            <Button variant="ghost" size="sm" type="button" onClick={() => setDrawerMode("add-route")}>
              + Add Route
            </Button>
          }
        />

        {/* ==================== ROUTES SECTION ==================== */}
        <section className={styles.routeSection}>
          <div className={styles.sectionHead}>
            <div>
              <h2 className={styles.sectionTitle}>Routes</h2>
              <p className={styles.sectionDesc}>Manage school transportation routes, assigned vehicles and drivers.</p>
            </div>
          </div>
          <div className={styles.sectionActions}>
            <Button variant="ghost" size="sm" type="button" onClick={() => setDrawerMode("add-route")}>
              + Add Route
            </Button>
          </div>
          <div className={styles.routeTableWrap}>
            {data && data.length ? (
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>Route Name</th>
                    <th>Assigned Vehicle</th>
                    <th>Driver</th>
                    <th>Status</th>
                    <th className={styles.tableActions}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {routePager.pageItems.map((r) => (
                    <tr key={r.route_id} className={styles.routeRow}>
                      <td>
                        <b>{r.name}</b>
                      </td>
                      <td>{r.vehicle || "—"}</td>
                      <td>{r.driver_name || "Not assigned"}</td>
                      <td>
                        <Pill
                          tone={
                            r.status === "Scheduled" || r.status === "On route" ? "ok" : "mute"
                          }
                        >
                          {r.status}
                        </Pill>
                      </td>
                      <td className={styles.tableActions}>
                        <Button
                          variant="ghost"
                          size="sm"
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedRoute(r);
                            setDrawerMode("view-route");
                          }}
                        >
                          View Details
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setRouteName(r.name);
                            setRouteVehicle(r.vehicle || "");
                            setRouteDriver(findPilotId(r.driver_name) || "");
                            setRouteDirty(false);
                            setRouteError("");
                            setSelectedRoute(r);
                            setDrawerMode("edit-route");
                          }}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          type="button"
                          disabled={deletingRouteId === r.route_id}
                          onClick={(e) => {
                            e.stopPropagation();
                            removeRoute(r);
                          }}
                        >
                          {deletingRouteId === r.route_id ? "Removing…" : "Remove"}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty>
                No routes yet. Add your first route using the + Add Route button.
              </Empty>
            )}
            <Pagination {...routePager} />
          </div>
        </section>

        {/* ==================== VEHICLES SECTION ==================== */}
        <section className={styles.vehicleSection}>
          <div className={styles.sectionHead}>
            <div>
              <h2 className={styles.sectionTitle}>Vehicles</h2>
              <p className={styles.sectionDesc}>Manage school vehicles and their availability.</p>
            </div>
          </div>
          <div className={styles.sectionActions}>
            <Button variant="ghost" size="sm" type="button" onClick={() => setDrawerMode("add-vehicle")}>
              + Add Vehicle
            </Button>
          </div>
          <div className={styles.routeTableWrap}>
            {vehicleRecords.length ? (
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>Vehicle Number</th>
                    <th>Vehicle Type</th>
                    <th>Registration Number</th>
                    <th>Capacity</th>
                    <th>Assigned Route</th>
                    <th>Status</th>
                    <th className={styles.tableActions}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {vehiclePager.pageItems.map((record) => {
                    const v = vehicles.find((x) => x.vehicle_id === record.id);
                    return (
                      <tr key={record.id} className={styles.routeRow}>
                        <td>
                          <b>{record.number}</b>
                        </td>
                        <td>{record.type}</td>
                        <td>{record.registration || "—"}</td>
                        <td>&mdash;</td>
                        <td>&mdash;</td>
                        <td>
                          <Pill tone={v && v.is_active === false ? "mute" : "ok"}>
                            {v && v.is_active === false ? "Inactive" : "Active"}
                          </Pill>
                        </td>
                        <td className={styles.tableActions}>
                          <Button
                            variant="ghost"
                            size="sm"
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedVehicle(v);
                              setDrawerMode("view-vehicle");
                            }}
                          >
                            View Details
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setVehicleNumber(v.vehicle_number);
                              setVehicleType(v.vehicle_type || "");
                              setVehicleRegistration(v.registration_number || "");
                              setVehicleDirty(false);
                              setVehicleError("");
                              setSelectedVehicle(v);
                              setDrawerMode("edit-vehicle");
                            }}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            type="button"
                            disabled={deletingVehicleId === v.vehicle_id}
                            onClick={(e) => {
                              e.stopPropagation();
                              deactivateVehicle(v);
                            }}
                          >
                            {deletingVehicleId === v.vehicle_id ? "Removing…" : "Remove"}
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <Empty>
                No vehicles yet. Add your first vehicle using the + Add Vehicle button.
              </Empty>
            )}
            <Pagination {...vehiclePager} />
          </div>
        </section>

        {/* ==================== SHARED RIGHT DRAWER ==================== */}
        <RightDrawer
          open={drawerMode !== null}
          title={
            drawerMode === "add-route"
              ? "Add Route"
              : drawerMode === "view-route"
              ? "Route Details"
              : drawerMode === "edit-route"
              ? "Edit Route"
              : drawerMode === "add-vehicle"
              ? "Add Vehicle"
              : drawerMode === "view-vehicle"
              ? "Vehicle Details"
              : "Edit Vehicle"
          }
          description={
            drawerMode === "add-route"
              ? "Create a new transportation route."
              : drawerMode === "add-vehicle"
              ? "Add a new vehicle to the fleet."
              : undefined
          }
          onClose={
            drawerMode === "add-route" || drawerMode === "edit-route"
              ? handleRouteClose
              : drawerMode === "add-vehicle" || drawerMode === "edit-vehicle" || drawerMode === "view-vehicle"
              ? handleVehicleClose
              : closeDrawer
          }
          size="wide"
        >
          {drawerMode === "add-route" ||
          drawerMode === "view-route" ||
          drawerMode === "edit-route"
            ? routeDrawerBody()
            : vehicleDrawerBody()}
        </RightDrawer>
      </main>
    </AdminShell>
  );
}