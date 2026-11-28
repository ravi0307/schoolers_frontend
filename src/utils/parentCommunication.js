/**
 * Presentation helpers for the Parent Portal Communication section.
 *
 * These functions only format server data. They never invent records or
 * counts: every list and number shown in the UI comes from the parent API.
 */

export const CATEGORY_LABELS = {
  general: "General",
  academic: "Academic",
  events: "Events",
  holidays: "Holidays",
  transport: "Transport",
  administration: "Administration",
  attendance: "Attendance",
  academics: "Academics",
  leave: "Leave",
  gallery: "Gallery",
  fees: "Fees",
  announcement: "Announcement",
};

export const CHANNEL_LABELS = {
  in_app: "In-App",
  email: "Email",
  sms: "SMS",
  push: "Push",
};

export const CHANNEL_ORDER = ["in_app", "email", "sms", "push"];

export const PREFERENCE_CATEGORIES = [
  "attendance",
  "transport",
  "academics",
  "leave",
  "announcement",
  "gallery",
  "events",
  "fees",
  "general",
];

export const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];

export function labelFor(map, value, fallback) {
  if (!value) return fallback;
  return map[value] || value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function categoryLabel(value) {
  return labelFor(CATEGORY_LABELS, value, "General");
}

export function channelLabel(value) {
  return labelFor(CHANNEL_LABELS, value, value || "Channel");
}

/** Global Pill tones: urgent is red (warn), important is blue (info). */
export function priorityTone(priority) {
  if (priority === "urgent") return "warn";
  if (priority === "important") return "info";
  return "mute";
}

export function itemTone(item = {}) {
  if (item.type === "notification" && !item.read && item.priority === "normal") {
    return "info";
  }
  return priorityTone(item.priority);
}

/**
 * Build a query string for a parent endpoint. Empty filters are dropped so
 * the server isn't asked to match an empty string, and the selected child is
 * passed as `student_id` when the parent has one selected.
 */
export function buildParentQuery(filters = {}, studentId = null) {
  const query = {};
  if (studentId != null && studentId !== "") query.student_id = studentId;
  for (const [key, value] of Object.entries(filters)) {
    if (value == null || value === "") continue;
    query[key] = value;
  }
  return query;
}

export function formatDateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDay(value) {
  if (!value) return "";
  const text = String(value);
  // Date-only values are calendar days, not UTC instants. Parsing them with
  // `new Date("2026-09-25")` shifts the day west of UTC.
  const calendarDay = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const date = calendarDay
    ? new Date(Number(calendarDay[1]), Number(calendarDay[2]) - 1, Number(calendarDay[3]))
    : new Date(value);
  if (Number.isNaN(date.getTime())) return text;
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatDateRange(start, end) {
  const first = formatDay(start);
  const last = formatDay(end);
  if (!first || !last) return first || last;
  return first === last ? first : `${first} – ${last}`;
}

export function plainText(value = "") {
  return String(value)
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function attachmentSize(bytes) {
  const size = Number(bytes) || 0;
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Compute the "Showing x–y of z" values from a server-paginated response.
 * The server owns page/page_size/total; this only derives display bounds.
 */
export function pageBounds(response, fallbackPageSize = 10) {
  const page = Math.max(1, Number(response?.page) || 1);
  const pageSize = Math.max(1, Number(response?.page_size) || fallbackPageSize);
  const total = Math.max(0, Number(response?.total) || 0);
  const start = Math.min(total, (page - 1) * pageSize);
  const end = Math.min(total, start + pageSize);
  return { page, pageSize, total, start, end };
}

function readableToken(value) {
  return String(value || "")
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/**
 * Turn the identifiers already stored on a notification into display rows.
 * The structured source records stay in their own module APIs; this helper
 * only formats source_type/source_event_key so the drawer shows real context
 * without inventing records or duplicating module business logic.
 */
export function notificationContext(notification = {}) {
  const parts = String(notification.source_event_key || "").split(":").filter(Boolean);
  const [prefix] = parts;
  const rows = [];

  if (prefix === "attendance") {
    if (parts[2]) rows.push({ label: "Attendance date", value: formatDay(parts[2]) });
    if (parts[3]) rows.push({ label: "Status", value: readableToken(parts[3]) });
  } else if (prefix === "transport") {
    if (parts[1]) rows.push({ label: "Route", value: `#${parts[1]}` });
    if (parts[3]) rows.push({ label: "Outcome", value: readableToken(parts[3]) });
    if (parts[4]) rows.push({ label: "Recorded", value: formatDay(parts[4]) });
  } else if (prefix === "trip") {
    if (parts[1]) rows.push({ label: "Trip", value: `#${parts[1]}` });
    if (parts[3]) rows.push({ label: "Journey", value: readableToken(parts[3]) });
    if (parts[4]) rows.push({ label: "Outcome", value: readableToken(parts[4]) });
  } else if (prefix === "exam") {
    if (parts[1]) rows.push({ label: "Examination", value: `#${parts[1]}` });
    for (let index = 2; index < parts.length - 1; index += 2) {
      const field = parts[index];
      if (field === "student" || field === "session") {
        if (field === "session" && parts[index + 1]) {
          rows.push({ label: "Academic session", value: `#${parts[index + 1]}` });
        }
        continue;
      }
      rows.push({ label: readableToken(field), value: readableToken(parts[index + 1]) });
    }
    if (parts[parts.length - 1] === "published") {
      rows.push({ label: "Publication", value: "Published" });
    }
  } else if (prefix === "leave") {
    if (parts[1]) rows.push({ label: "Leave request", value: `#${parts[1]}` });
    if (parts[2]) rows.push({ label: "Decision", value: readableToken(parts[2]) });
  } else if (prefix === "media") {
    if (parts[1]) rows.push({ label: "Album", value: `#${parts[1]}` });
    if (parts[2]) rows.push({ label: "Status", value: readableToken(parts[2]) });
  } else if (prefix === "broadcast") {
    if (parts[1]) rows.push({ label: "Announcement", value: `#${parts[1]}` });
    if (parts[2]) rows.push({ label: "Action", value: readableToken(parts[2]) });
  } else if (parts.length > 1) {
    rows.push({ label: "Reference", value: parts.slice(1).join(":") });
  }

  if (rows.length === 0 && notification.source_type) {
    rows.push({ label: "Event", value: readableToken(notification.source_type) });
  }
  return rows;
}
