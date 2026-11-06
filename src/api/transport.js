import client from "./client";

export const listRoutes = () => client.get("/routes").then((r) => r.data);
export const createRoute = (data) => client.post("/routes", data).then((r) => r.data);
export const updateRoute = (id, data) => client.patch(`/routes/${id}`, data).then((r) => r.data);
export const deleteRoute = (id) => client.delete(`/routes/${id}`);
export const listVehicles = () => client.get("/vehicles").then((r) => r.data);
export const createVehicle = (data) => client.post("/vehicles", data).then((r) => r.data);
export const updateVehicle = (id, data) => client.patch(`/vehicles/${id}`, data).then((r) => r.data);
export const deactivateVehicle = (id) => client.patch(`/vehicles/${id}`, { is_active: false }).then((r) => r.data);
export const listPilots = () => client.get("/pilots").then((r) => r.data);
export const createPilot = (data) => client.post("/pilots", data).then((r) => r.data);
export const updatePilot = (id, data) => client.patch(`/pilots/${id}`, data).then((r) => r.data);
export const deactivatePilot = (id) => client.patch(`/pilots/${id}`, { is_active: false }).then((r) => r.data);

export const listStops = (routeId) => client.get(`/routes/${routeId}/stops`).then((r) => r.data);
export const addStop = (routeId, data) => client.post(`/routes/${routeId}/stops`, data).then((r) => r.data);
export const updateStop = (stopId, data) => client.patch(`/routes/stops/${stopId}`, data).then((r) => r.data);
export const removeStop = (stopId) => client.delete(`/routes/stops/${stopId}`);

export const listRouteStudents = (routeId) =>
  client.get(`/routes/${routeId}/students`).then((r) => r.data);
export const addStudentToRoute = (routeId, studentId, data) =>
  client.post(`/routes/${routeId}/students/${studentId}`, data).then((r) => r.data);
export const removeStudentFromRoute = (routeId, studentId) =>
  client.delete(`/routes/${routeId}/students/${studentId}`);
export const updatePickupStatus = (routeId, studentId, status, stopId) =>
  client.patch(`/routes/${routeId}/students/${studentId}/status`, {
    status,
    ...(stopId != null ? { stop_id: stopId } : {}),
  }).then((r) => r.data);

export const getMyPickdropStatus = () => client.get("/routes/mine").then((r) => r.data);
export const getMyChildVehicleStatus = (studentId) =>
  client.get(`/routes/mine/${studentId}/vehicle-status`).then((r) => r.data);

// Pilot journey status and stop-based progress (not GPS/live location).
export const getRouteJourney = (routeId) =>
  client.get(`/routes/${routeId}/journey`).then((r) => r.data);
export const startRoute = (routeId, mode = "running") =>
  client.post(`/routes/${routeId}/start`, { mode }).then((r) => r.data);
export const markArrivedAtStop = (routeId, stopId) =>
  client.post(`/routes/${routeId}/arrived`, { stop_id: stopId }).then((r) => r.data);
export const markPickupCompleted = (routeId, stopId) =>
  client.post(`/routes/${routeId}/pickup-completed`, { stop_id: stopId }).then((r) => r.data);
export const markDropCompleted = (routeId, stopId) =>
  client.post(`/routes/${routeId}/drop-completed`, { stop_id: stopId }).then((r) => r.data);
export const moveToNextStop = (routeId, stopId) =>
  client.post(`/routes/${routeId}/next-stop`, { stop_id: stopId }).then((r) => r.data);
export const markRouteDelayed = (routeId, reason) =>
  client.post(`/routes/${routeId}/delayed`, { reason }).then((r) => r.data);
export const completeRoute = (routeId) =>
  client.post(`/routes/${routeId}/complete`, { confirm: true }).then((r) => r.data);

// Admin Trip History APIs
export const listAdminTrips = (params) => client.get("/trips", { params }).then((r) => r.data);
export const getTripDetails = (tripId) => client.get(`/trips/${tripId}`).then((r) => r.data);
export const reopenAdminTrip = (tripId, reopenReason) =>
  client.post(`/trips/${tripId}/reopen`, { reopen_reason: reopenReason }).then((r) => r.data);
