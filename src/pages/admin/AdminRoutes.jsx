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

function FormField({ label, htmlFor, required = false, children }) {
  return (
    <div className="field">
      <label htmlFor={htmlFor}>
        {label}
        {required && <span className="required-mark" aria-hidden="true"> *</span>}
      </label>
      {children}
    </div>
  );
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

  const openRouteEdit = (route) => {
    setRouteName(route.name);
    setRouteVehicle(route.vehicle || "");
    setRouteDriver(findPilotId(route.driver_name) || "");
    setRouteDirty(false);
    setRouteError("");
    setSelectedRoute(route);
    setDrawerMode("edit-route");
  };

  const handleRouteClose = () => {
    if (routeDirty) {
      if (!window.confirm("You have unsaved route changes. Discard them?")) return;
      resetRouteForm();
    }
    closeDrawer();
  };

  const validateRouteForm = () => {
    const valid = Boolean(routeName.trim() && routeVehicle && routeDriver);
    setRouteError(valid ? "" : "Fill in required fields");
    return valid;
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

  const openVehicleEdit = (vehicle) => {
    setVehicleNumber(vehicle.vehicle_number);
    setVehicleType(vehicle.vehicle_type || "");
    setVehicleRegistration(vehicle.registration_number || "");
    setVehicleDirty(false);
    setVehicleError("");
    setSelectedVehicle(vehicle);
    setDrawerMode("edit-vehicle");
  };

  const handleVehicleClose = () => {
    if (vehicleDirty) {
      if (!window.confirm("You have unsaved vehicle changes. Discard them?")) return;
      resetVehicleForm();
    }
    closeDrawer();
  };

  const validateVehicleForm = () => {
    const valid = Boolean(vehicleNumber.trim() && vehicleRegistration.trim());
    setVehicleError(valid ? "" : "Fill in required fields");
    return valid;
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

  // ---------- Drawer helper renderers ----------
  const isRouteFormMode = drawerMode === "add-route" || drawerMode === "edit-route";
  const isVehicleFormMode = drawerMode === "add-vehicle" || drawerMode === "edit-vehicle";
  const handleDrawerClose = isRouteFormMode
    ? handleRouteClose
    : isVehicleFormMode
    ? handleVehicleClose
    : closeDrawer;

  const routeForm = (
    <form id="route-form" onSubmit={handleRouteSave} className={styles.drawerForm}>
      {routeError && <div className={styles.formError} role="alert">{routeError}</div>}
      <FormField label="Route name" htmlFor="route-name" required>
        <input
          id="route-name"
          value={routeName}
          onChange={(e) => {
            setRouteName(e.target.value);
            setRouteDirty(true);
          }}
          placeholder="e.g. Route 1 - North"
          aria-label="Route name"
        />
      </FormField>
      <div className="grid2 form-grid">
        <FormField label="Vehicle" required>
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
        </FormField>
        <FormField label="Driver" required>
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
        </FormField>
      </div>
      <p className={styles.formHint}>
        The selected vehicle and driver will be assigned to this route.
      </p>
    </form>
  );

  const vehicleForm = (
    <form id="vehicle-form" onSubmit={handleVehicleSave} className={styles.drawerForm}>
      {vehicleError && <div className={styles.formError} role="alert">{vehicleError}</div>}
      <FormField label="Vehicle number" htmlFor="vehicle-number" required>
        <input
          id="vehicle-number"
          value={vehicleNumber}
          onChange={(e) => {
            setVehicleNumber(e.target.value);
            setVehicleDirty(true);
          }}
          placeholder="e.g. BUS-01"
          aria-label="Vehicle number"
        />
      </FormField>
      <FormField label="Vehicle type" htmlFor="vehicle-type">
        <input
          id="vehicle-type"
          value={vehicleType}
          onChange={(e) => {
            setVehicleType(e.target.value);
            setVehicleDirty(true);
          }}
          placeholder="e.g. Bus"
          aria-label="Vehicle type"
        />
      </FormField>
      <FormField label="Registration number" htmlFor="vehicle-registration" required>
        <input
          id="vehicle-registration"
          value={vehicleRegistration}
          onChange={(e) => {
            setVehicleRegistration(e.target.value);
            setVehicleDirty(true);
          }}
          placeholder="e.g. MH-12-AB-1001"
          aria-label="Registration number"
        />
      </FormField>
    </form>
  );

  const routeDrawerBody = () => {
    if (isRouteFormMode) return routeForm;
    if (drawerMode === "view-route" && selectedRoute) {
      const route = selectedRoute;
      const vehicleRecord = findVehicleRecord(route.vehicle);
      const pilotRecord = pilotRecords.find((p) => p.id === findPilotId(route.driver_name));
      return (
        <dl className={styles.detailsList}>
          <div>
            <dt>Route Name</dt>
            <dd>{route.name}</dd>
          </div>
          <div>
            <dt>Assigned Vehicle</dt>
            <dd>{vehicleRecord ? formatVehicleLabel(vehicleRecord) : route.vehicle || "—"}</dd>
          </div>
          {vehicleRecord && vehicleRecord.registration && (
            <div>
              <dt>Vehicle Registration No.</dt>
              <dd>{vehicleRecord.registration}</dd>
            </div>
          )}
          <div>
            <dt>Assigned Driver</dt>
            <dd>{pilotRecord ? formatPilotLabel(pilotRecord) : route.driver_name || "Not assigned"}</dd>
          </div>
          <div>
            <dt>Route Status</dt>
            <dd>
              <Pill
                tone={
                  route.status === "Scheduled" || route.status === "On route" ? "ok" : "mute"
                }
              >
                {route.status}
              </Pill>
            </dd>
          </div>
        </dl>
      );
    }
    return null;
  };

  const vehicleDrawerBody = () => {
    if (isVehicleFormMode) return vehicleForm;
    if (drawerMode === "view-vehicle" && selectedVehicle) {
      const v = selectedVehicle;
      return (
        <dl className={styles.detailsList}>
          <div>
            <dt>Vehicle Number</dt>
            <dd>{v.vehicle_number}</dd>
          </div>
          <div>
            <dt>Vehicle Type</dt>
            <dd>{v.vehicle_type || "—"}</dd>
          </div>
          <div>
            <dt>Registration Number</dt>
            <dd>{v.registration_number || "—"}</dd>
          </div>
          <div>
            <dt>Capacity</dt>
            <dd>&mdash;</dd>
          </div>
          <div>
            <dt>Assigned Route</dt>
            <dd>&mdash;</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>
              <Pill tone={v.is_active === false ? "mute" : "ok"}>
                {v.is_active === false ? "Inactive" : "Active"}
              </Pill>
            </dd>
          </div>
        </dl>
      );
    }
    return null;
  };

  const drawerFooter = () => {
    if (isRouteFormMode) {
      const editing = drawerMode === "edit-route";
      return (
        <>
          <Button key="route-cancel" variant="outline" onClick={handleRouteClose} disabled={routeSaving}>
            Cancel
          </Button>
          <Button
            key="route-submit"
            type="submit"
            form="route-form"
            loading={routeSaving}
            disabled={routeSaving || !vehicleRecords.length || !pilotRecords.length}
          >
            {routeSaving
              ? editing
                ? "Saving…"
                : "Creating…"
              : editing
              ? "Save Changes"
              : "Create Route"}
          </Button>
        </>
      );
    }
    if (drawerMode === "view-route" && selectedRoute) {
      return (
        <>
          <Button key="route-close" variant="outline" onClick={closeDrawer}>
            Close
          </Button>
          <Button key="route-edit" onClick={() => openRouteEdit(selectedRoute)}>Edit Route</Button>
        </>
      );
    }
    if (isVehicleFormMode) {
      const editing = drawerMode === "edit-vehicle";
      return (
        <>
          <Button key="vehicle-cancel" variant="outline" onClick={handleVehicleClose} disabled={vehicleSaving}>
            Cancel
          </Button>
          <Button key="vehicle-submit" type="submit" form="vehicle-form" loading={vehicleSaving} disabled={vehicleSaving}>
            {vehicleSaving
              ? editing
                ? "Saving…"
                : "Creating…"
              : editing
              ? "Save Changes"
              : "Create Vehicle"}
          </Button>
        </>
      );
    }
    if (drawerMode === "view-vehicle" && selectedVehicle) {
      return (
        <>
          <Button key="vehicle-close" variant="outline" onClick={closeDrawer}>
            Close
          </Button>
          <Button key="vehicle-edit" onClick={() => openVehicleEdit(selectedVehicle)}>Edit Vehicle</Button>
        </>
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
        <section className={`${styles.sectionCard} ${styles.routeSection}`} data-ui-surface="light">
          <div className={styles.sectionHead}>
            <div>
              <h2 className={styles.sectionTitle}>Routes</h2>
              <p className={styles.sectionDesc}>Manage school transportation routes, assigned vehicles and drivers.</p>
            </div>
            <div className={styles.sectionActions}>
              <Button variant="outline" size="sm" type="button" onClick={() => setDrawerMode("add-route")}>
                + Add Route
              </Button>
            </div>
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
                    <th className={styles.actionsHeader}>Actions</th>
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
                      <td>
                        <div className={styles.tableActions}>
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
                              openRouteEdit(r);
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
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className={styles.emptyWrap}>
                <Empty>
                  No routes yet. Add your first route using the + Add Route button.
                </Empty>
              </div>
            )}
          </div>
          <div className={styles.pagerWrap}>
            <Pagination {...routePager} />
          </div>
        </section>

        {/* ==================== VEHICLES SECTION ==================== */}
        <section className={`${styles.sectionCard} ${styles.vehicleSection}`} data-ui-surface="light">
          <div className={styles.sectionHead}>
            <div>
              <h2 className={styles.sectionTitle}>Vehicles</h2>
              <p className={styles.sectionDesc}>Manage school vehicles and their availability.</p>
            </div>
            <div className={styles.sectionActions}>
              <Button variant="outline" size="sm" type="button" onClick={() => setDrawerMode("add-vehicle")}>
                + Add Vehicle
              </Button>
            </div>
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
                    <th className={styles.actionsHeader}>Actions</th>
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
                        <td>
                          <div className={styles.tableActions}>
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
                                openVehicleEdit(v);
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
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <div className={styles.emptyWrap}>
                <Empty>
                  No vehicles yet. Add your first vehicle using the + Add Vehicle button.
                </Empty>
              </div>
            )}
          </div>
          <div className={styles.pagerWrap}>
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
          onClose={handleDrawerClose}
          size="wide"
          footer={drawerFooter()}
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
