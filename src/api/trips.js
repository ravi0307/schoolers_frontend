import client from "./client";

/** GET /trips/mine ?from_date & ?to_date (API base URL includes /api/v1) */
export const listMyTrips = (params) =>
  client.get("/trips/mine", { params }).then((r) => r.data);

export const getVehicleMonitoring = (tripDate) =>
  client.get("/trips/monitoring", { params: { trip_date: tripDate } }).then((r) => r.data);

/** GET /trips/mine/{trip_id} */
export const getMyTripDetails = (tripId) =>
  client.get(`/trips/mine/${tripId}`).then((r) => r.data);

export const createTrip = (data) =>
  client.post("/trips", data).then((r) => r.data);

export const startTrip = (tripId) =>
  client.post(`/trips/${tripId}/start`).then((r) => r.data);

export const completeTrip = (tripId) =>
  client.post(`/trips/${tripId}/complete`).then((r) => r.data);

export const cancelTrip = (tripId, cancellationReason) =>
  client.post(`/trips/${tripId}/cancel`, { cancellation_reason: cancellationReason }).then((r) => r.data);

export const updateTripStudent = (tripId, studentId, data) =>
  client.patch(`/trips/${tripId}/students/${studentId}`, data).then((r) => r.data);

/** GET /trips/children/{student_id} */
export const getChildTripHistory = (studentId, params) =>
  client.get(`/trips/children/${studentId}`, { params }).then((r) => r.data);

/** GET /trips/children/{student_id}/{trip_id} */
export const getChildTripDetails = (studentId, tripId) =>
  client.get(`/trips/children/${studentId}/${tripId}`).then((r) => r.data);
