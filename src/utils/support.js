/**
 * Pure helpers behind the Contact Support screens.
 *
 * Kept out of the page components so the honour rules — which statuses exist,
 * what "done" means, and what makes a ticket worth raising — can be tested
 * without a browser.
 */

export const SUPPORT_STATUSES = [
  "Open",
  "In progress",
  "Assigned",
  "Completed",
  "Cancelled",
];

/**
 * Allowed status moves, mirrored from the backend repository.
 *
 * A reply never changes status; a status change is a deliberate transition.
 * Completed/Cancelled may be reopened but do not move straight between each
 * other. The server validates this again, so the UI is a convenience, not the
 * guard.
 */
export const ALLOWED_TRANSITIONS = {
  Open: ["In progress", "Assigned", "Completed", "Cancelled"],
  "In progress": ["Open", "Assigned", "Completed", "Cancelled"],
  Assigned: ["Open", "In progress", "Completed", "Cancelled"],
  Completed: ["Open", "In progress"],
  Cancelled: ["Open", "In progress"],
};

/** Statuses the current status may move to, in workflow order. */
export function nextStatuses(status) {
  return ALLOWED_TRANSITIONS[status] || [];
}

/** KPI buckets shown above the inbox, mapped onto the real status values. */
export const STATUS_BUCKETS = [
  { key: "total", label: "Total Tickets", statuses: null, tone: "info" },
  { key: "open", label: "Open", statuses: ["Open"], tone: "warn" },
  { key: "in_progress", label: "In Progress", statuses: ["In progress", "Assigned"], tone: "info" },
  { key: "resolved", label: "Resolved", statuses: ["Completed"], tone: "ok" },
  { key: "closed", label: "Closed", statuses: ["Cancelled"], tone: "mute" },
];

/** Count tickets in each KPI bucket from the authorized queue. */
export function ticketCounts(tickets = []) {
  const list = Array.isArray(tickets) ? tickets : [];
  return STATUS_BUCKETS.reduce((acc, bucket) => {
    acc[bucket.key] = bucket.statuses
      ? list.filter((ticket) => bucket.statuses.includes(ticket.status)).length
      : list.length;
    return acc;
  }, {});
}

/** Pill colour for a status; unknown values fall back to a neutral tone. */
export function statusTone(status) {
  switch (status) {
    case "Open":
      return "warn";
    case "In progress":
      return "info";
    case "Completed":
      return "ok";
    case "Assigned":
    case "Cancelled":
      return "mute";
    default:
      return "mute";
  }
}

/** A ticket the master has closed either way. */
export function isResolved(status) {
  return status === "Completed" || status === "Cancelled";
}

/**
 * Client-side guard for the raise form. Returns the first problem as a
 * sentence, or null when the draft is sendable. The server validates again;
 * this exists so the admin is told before the round trip.
 */
export function validateTicketDraft(draft = {}) {
  const subject = (draft.subject || "").trim();
  const body = (draft.body || "").trim();
  if (!subject) return "Give the issue a short subject";
  if (subject.length > 120) return "Keep the subject under 120 characters";
  if (!body) return "Describe what went wrong";
  return null;
}

/** The backend rejects a reply carrying more attachments than this. */
export const MAX_REPLY_ATTACHMENTS = 10;

/**
 * Free attachment slots on a reply draft.
 *
 * `reserved` counts files inside uploads that are still in flight: their slots
 * are already spoken for even though no URL exists yet, so a second batch
 * started after a tab switch cannot push the combined payload past the limit.
 */
export function remainingAttachmentSlots(
  attachments = [],
  reserved = 0,
  limit = MAX_REPLY_ATTACHMENTS,
) {
  const count = Array.isArray(attachments) ? attachments.length : 0;
  return Math.max(0, limit - count - reserved);
}

/** Human-readable timestamp for a message or a ticket row. */
export function formatTicketTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/* The table's Created column is narrow, so the date and time are rendered on
   two lines instead of one long string that would overflow the cell. */
export function formatTicketTimeParts(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return {
    date: date.toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
    }),
    time: date.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
    }),
  };
}
