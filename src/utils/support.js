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

/** The backend caps a ticket message at ten attachments. */
export const MAX_MESSAGE_ATTACHMENTS = 10;

/** KPI buckets shown above the inbox, using only real ticket statuses. */
export const STATUS_BUCKETS = [
  { key: "total", label: "Total Tickets", status: null, tone: "info" },
  { key: "open", label: "Open", status: "Open", tone: "warn" },
  { key: "in_progress", label: "In progress", status: "In progress", tone: "info" },
  { key: "assigned", label: "Assigned", status: "Assigned", tone: "info" },
  { key: "completed", label: "Completed", status: "Completed", tone: "ok" },
  { key: "cancelled", label: "Cancelled", status: "Cancelled", tone: "mute" },
];

/** Count tickets in each KPI bucket from the authorized queue. */
export function ticketCounts(tickets = []) {
  const list = Array.isArray(tickets) ? tickets : [];
  return STATUS_BUCKETS.reduce((counts, bucket) => {
    counts[bucket.key] = bucket.status
      ? list.filter((ticket) => ticket.status === bucket.status).length
      : list.length;
    return counts;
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

/** Shared Badge variant for a ticket status. */
export function statusBadgeVariant(status) {
  switch (status) {
    case "Open":
      return "warning";
    case "In progress":
      return "info";
    case "Completed":
      return "success";
    default:
      return "secondary";
  }
}

/** A ticket the master has closed either way. */
export function isResolved(status) {
  return status === "Completed" || status === "Cancelled";
}

const SUPPORT_ROLES = new Set(["master", "submaster"]);

/** Master-like authors are the support side of the conversation. */
export function isSupportRole(role) {
  return SUPPORT_ROLES.has(role);
}

/** Human-readable role label for a support message author. */
export function supportRoleLabel(role) {
  if (isSupportRole(role)) return "Support Team";
  if (role === "admin" || role === "subadmin") return "School Admin";
  if (!role) return "User";
  return role.charAt(0).toUpperCase() + role.slice(1);
}

/**
 * Free attachment slots on a draft message.
 *
 * `reserved` counts files inside uploads that are still in flight: their slots
 * are already spoken for even though no URL exists yet.
 */
export function remainingAttachmentSlots(
  attachments = [],
  reserved = 0,
  limit = MAX_MESSAGE_ATTACHMENTS,
) {
  const count = Array.isArray(attachments) ? attachments.length : 0;
  return Math.max(0, limit - count - reserved);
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
  if (subject.length > 200) return "Keep the subject under 200 characters";
  if (!body) return "Describe what went wrong";
  return null;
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
