/**
 * Single source of truth for route status colours. Returns the semantic colour
 * family used by both the listing pill and the drawer status badge.
 */
export function routeStatusColor(status) {
  const value = String(status || "").trim().toLowerCase();
  if (["running", "on route", "completed", "in_progress"].includes(value)) return "green";
  if (value === "delayed") return "amber";
  if (value === "cancelled") return "red";
  if (["at stop", "at_stop", "scheduled", "starting soon", "starting_soon"].includes(value)) return "purple";
  return "gray";
}

const PILL_TONE_BY_COLOR = {
  green: "ok",
  amber: "warn",
  red: "warn",
  purple: "info",
  gray: "mute",
};

/** Maps a route's journey status onto a shared Pill tone. */
export function routeStatusTone(status) {
  return PILL_TONE_BY_COLOR[routeStatusColor(status)] || "mute";
}
