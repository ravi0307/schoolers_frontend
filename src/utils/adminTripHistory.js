export function tripActivityLabels(trip) {
  const pickup = [
    trip.boarded_count ? `${trip.boarded_count} boarded` : null,
    trip.did_not_board_count ? `${trip.did_not_board_count} not boarded` : null,
    trip.pending_pickup_count ? `${trip.pending_pickup_count} pickup pending` : null,
  ].filter(Boolean);
  const drop = [
    trip.dropped_count ? `${trip.dropped_count} dropped` : null,
    trip.drop_not_recorded_count ? `${trip.drop_not_recorded_count} drop not recorded` : null,
    trip.pending_drop_count ? `${trip.pending_drop_count} drop pending` : null,
  ].filter(Boolean);
  if (trip.direction === "drop") return { pickup: [], drop };
  if (trip.direction === "pickup") return { pickup, drop: [] };
  return { pickup, drop };
}

export function buildTripAuditEvents(details) {
  const events = [];
  const add = (type, timestamp, actor = null, key = type) => {
    if (timestamp) events.push({ type, timestamp: new Date(timestamp), actor, key });
  };
  add("Journey started", details.started_at, null, "started");
  add("Journey completed", details.ended_at, null, "completed");
  add(
    details.status === "cancelled" ? "Journey cancelled" : "Journey cancellation recorded",
    details.cancelled_at,
    details.cancelled_by ? `User #${details.cancelled_by}` : null,
    "cancelled",
  );
  add(
    "Journey reopened",
    details.reopened_at,
    details.reopened_by ? `User #${details.reopened_by}` : null,
    "reopened",
  );
  (details.stop_progress || []).forEach((stop) => {
    add(`Arrived at ${stop.stop_name}`, stop.arrived_at, null, `arrived-${stop.stop_id}`);
    add(`Pickup completed at ${stop.stop_name}`, stop.pickup_completed_at, null, `pickup-${stop.stop_id}`);
    add(`Drop completed at ${stop.stop_name}`, stop.drop_completed_at, null, `drop-${stop.stop_id}`);
  });
  (details.students || []).forEach((student) => {
    if (student.boarding_status === "picked") {
      add(`${student.student_name} boarded`, student.boarding_at, null, `boarded-${student.student_id}`);
    }
    if (student.drop_status === "dropped") {
      add(`${student.student_name} dropped`, student.drop_at, null, `dropped-${student.student_id}`);
    }
  });
  return events.sort((left, right) => {
    if (!left.timestamp) return 1;
    if (!right.timestamp) return -1;
    return left.timestamp - right.timestamp;
  });
}
