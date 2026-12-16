/** Maps a route's journey status onto a shared Pill tone. */
export function routeStatusTone(status) {
  const value = String(status || "");
  if (["Running", "On route", "Completed"].includes(value)) return "ok";
  if (["Delayed", "Cancelled"].includes(value)) return "warn";
  if (["Starting Soon", "At Stop"].includes(value)) return "info";
  return "mute";
}
