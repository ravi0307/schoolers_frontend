import { useMemo, useState } from "react";
import AdminShell from "../../components/layout/AdminShell";
import PageHeader from "../../components/ui/PageHeader";
import Button from "../../components/ui/Button";
import { Empty, ErrorBanner, Pill, Spinner } from "../../components/ui/Primitives";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import { useApi } from "../../hooks/useApi";
import * as transportApi from "../../api/transport";
import { RouteDrawer, VehicleDrawer } from "./TransportDrawers";
import { routeStatusTone } from "./transportHelpers";
import styles from "./AdminRoutes.module.css";

export default function AdminRoutes() {
  const {
    data: routes,
    loading: routesLoading,
    error: routesError,
    refetch: refetchRoutes,
  } = useApi(() => transportApi.listRoutes(), []);
  const {
    data: vehicles,
    loading: vehiclesLoading,
    error: vehiclesError,
    refetch: refetchVehicles,
  } = useApi(() => transportApi.listVehicles(), []);
  const {
    data: pilots,
    loading: pilotsLoading,
    error: pilotsError,
    refetch: refetchPilots,
  } = useApi(() => transportApi.listPilots(), []);

  const [routeDrawer, setRouteDrawer] = useState(null);
  const [vehicleDrawer, setVehicleDrawer] = useState(null);

  const routesPending = routesLoading;
  const routesUnavailable = Boolean(routesError);

  const vehicleRows = useMemo(
    () => (vehicles || []).map((vehicle) => ({
      ...vehicle,
      assignedRoutes: (routes || []).filter((route) => route.vehicle === vehicle.vehicle_number),
    })),
    [vehicles, routes]
  );

  const routePager = usePagination(routes);
  const vehiclePager = usePagination(vehicleRows);

  function reloadRoutes() {
    refetchRoutes().catch(() => {});
  }

  function reloadVehicles() {
    refetchVehicles().catch(() => {});
  }

  function reloadPilots() {
    refetchPilots().catch(() => {});
  }

  function handleRouteSaved() {
    reloadRoutes();
    reloadPilots();
  }

  function handleVehicleSaved() {
    reloadVehicles();
    reloadRoutes();
  }

  const routeDrawerKey = routeDrawer
    ? `${routeDrawer.mode}-${routeDrawer.route?.route_id ?? "new"}`
    : "route-closed";
  const vehicleDrawerKey = vehicleDrawer
    ? `${vehicleDrawer.mode}-${vehicleDrawer.vehicle?.vehicle_id ?? "new"}`
    : "vehicle-closed";

  return (
    <AdminShell>
      <main className={styles.page}>
        <PageHeader
          title="Commute Management"
          subtitle="Manage school routes, vehicles, assigned drivers and students."
        />

        <section className={`card ${styles.section}`} data-ui-surface="light" aria-labelledby="routes-section-title">
          <div className={styles.sectionHead}>
            <div>
              <h2 id="routes-section-title" className={styles.sectionTitle}>Routes</h2>
              <p className={styles.sectionDescription}>
                Manage school transportation routes, assigned vehicles and drivers.
              </p>
            </div>
            <Button onClick={() => setRouteDrawer({ mode: "add" })}>+ Add Route</Button>
          </div>

          {routesLoading && !routes ? (
            <div className={styles.statePad}><Spinner label="Loading routes…" /></div>
          ) : routesError ? (
            <div className={styles.statePad}>
              <ErrorBanner message={routesError} />
              <Button variant="outline" size="sm" onClick={reloadRoutes}>Retry</Button>
            </div>
          ) : routes && routes.length ? (
            <>
              <div className="table-scroll">
                <table className="data-table">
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
                    {routePager.pageItems.map((route) => (
                      <tr key={route.route_id}>
                        <td>{route.name}</td>
                        <td>{route.vehicle || "—"}</td>
                        <td>{route.driver_name || "Not assigned"}</td>
                        <td>
                          <Pill tone={routeStatusTone(route.status)}>{route.status || "—"}</Pill>
                        </td>
                        <td>
                          <div className={`table-actions ${styles.tableActions}`}>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setRouteDrawer({ mode: "view", route })}
                            >
                              View Details
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setRouteDrawer({ mode: "edit", route })}
                            >
                              Edit
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => setRouteDrawer({ mode: "remove", route })}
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
              <div className={styles.pagerWrap}>
                <Pagination {...routePager} />
              </div>
            </>
          ) : (
            <div className={styles.statePad}><Empty>No routes yet.</Empty></div>
          )}
        </section>

        <section className={`card ${styles.section}`} data-ui-surface="light" aria-labelledby="vehicles-section-title">
          <div className={styles.sectionHead}>
            <div>
              <h2 id="vehicles-section-title" className={styles.sectionTitle}>Vehicles</h2>
              <p className={styles.sectionDescription}>
                Manage school vehicles and their availability.
              </p>
            </div>
            <Button onClick={() => setVehicleDrawer({ mode: "add" })}>+ Add Vehicle</Button>
          </div>

          {vehiclesLoading && !vehicles ? (
            <div className={styles.statePad}><Spinner label="Loading vehicles…" /></div>
          ) : vehiclesError ? (
            <div className={styles.statePad}>
              <ErrorBanner message={vehiclesError} />
              <Button variant="outline" size="sm" onClick={reloadVehicles}>Retry</Button>
            </div>
          ) : vehicleRows.length ? (
            <>
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Vehicle Number</th>
                      <th>Vehicle Type</th>
                      <th>Registration Number</th>
                      <th>Assigned Route</th>
                      <th>Status</th>
                      <th className={styles.actionsHeader}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vehiclePager.pageItems.map((vehicle) => (
                      <tr key={vehicle.vehicle_id}>
                        <td>{vehicle.vehicle_number}</td>
                        <td>{vehicle.vehicle_type || "—"}</td>
                        <td>{vehicle.registration_number || "—"}</td>
                        <td>{routesPending
                          ? "Loading routes…"
                          : routesUnavailable
                            ? "Routes unavailable"
                            : vehicle.assignedRoutes.length
                              ? vehicle.assignedRoutes.map((route) => route.name).join(", ")
                              : "Not assigned"}</td>
                        <td>
                          <Pill tone={vehicle.is_active === false ? "mute" : "ok"}>
                            {vehicle.is_active === false ? "Inactive" : "Active"}
                          </Pill>
                        </td>
                        <td>
                          <div className={`table-actions ${styles.tableActions}`}>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setVehicleDrawer({ mode: "view", vehicle })}
                            >
                              View Details
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setVehicleDrawer({ mode: "edit", vehicle })}
                            >
                              Edit
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => setVehicleDrawer({ mode: "remove", vehicle })}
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
              <div className={styles.pagerWrap}>
                <Pagination {...vehiclePager} />
              </div>
            </>
          ) : (
            <div className={styles.statePad}><Empty>No vehicle records yet.</Empty></div>
          )}
        </section>
      </main>

      {routeDrawer && (
        <RouteDrawer
          key={routeDrawerKey}
          initialMode={routeDrawer.mode}
          route={routeDrawer.route || null}
          routes={routes || []}
          vehicles={vehicles || []}
          pilots={pilots || []}
          vehiclesLoading={vehiclesLoading}
          pilotsLoading={pilotsLoading}
          vehiclesError={vehiclesError || ""}
          pilotsError={pilotsError || ""}
          onClose={() => setRouteDrawer(null)}
          onSaved={handleRouteSaved}
        />
      )}

      {vehicleDrawer && (
        <VehicleDrawer
          key={vehicleDrawerKey}
          initialMode={vehicleDrawer.mode}
          vehicle={vehicleDrawer.vehicle || null}
          routes={routes || []}
          routesLoading={routesLoading}
          routesPending={routesPending}
          routesError={routesUnavailable ? routesError : ""}
          onClose={() => setVehicleDrawer(null)}
          onSaved={handleVehicleSaved}
        />
      )}
    </AdminShell>
  );
}
