import { displayTime, toTimeInput } from "./timetableFlow.js";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const TRANSPORT_LABEL = {
  pending: "Pickup pending",
  picked: "On board",
  dropped: "Dropped home",
  not_assigned: "No route assigned",
};

const TRANSPORT_TONE = {
  pending: "warn",
  picked: "ok",
  dropped: "ok",
  not_assigned: "mute",
};

const SCOPE_LABEL = {
  school: "School-wide",
  class: "Class",
  route: "Transport",
  pilot: "Pilot",
};

const SCOPE_TONE = {
  school: "info",
  class: "ok",
  route: "warn",
  pilot: "mute",
};

/** Parse a date or a date-only string as a local calendar date. */
export function toLocalDate(value) {
  if (value instanceof Date) return value;
  if (typeof value === "string") {
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (match) {
      return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    }
  }
  return new Date(value);
}

/** YYYY-MM-DD in the parent's own timezone, never UTC. */
export function localDateKey(date = new Date()) {
  const value = toLocalDate(date);
  if (Number.isNaN(value.getTime())) return "";
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${value.getFullYear()}-${month}-${day}`;
}

export function greetingFor(date = new Date()) {
  const value = toLocalDate(date);
  const hour = Number.isNaN(value.getTime()) ? 12 : value.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/** "Mon, 23 Nov 2026" without depending on the runtime's locale data. */
export function formatDashboardDate(date = new Date()) {
  const value = toLocalDate(date);
  if (Number.isNaN(value.getTime())) return "";
  return `${WEEKDAYS[value.getDay()]}, ${value.getDate()} ${MONTHS[value.getMonth()]} ${value.getFullYear()}`;
}

/** "20 Nov" — the compact stamp used by announcements and notifications. */
export function formatShortDate(value) {
  const date = toLocalDate(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

export function formatRelativeTime(value, now = new Date()) {
  const date = toLocalDate(value);
  const current = toLocalDate(now);
  if (Number.isNaN(date.getTime()) || Number.isNaN(current.getTime())) return "";
  const minutes = Math.floor((current.getTime() - date.getTime()) / 60_000);
  if (minutes < 0) return formatShortDate(value);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "1 day ago";
  if (days < 7) return `${days} days ago`;
  return formatShortDate(value);
}

function minutesOf(value) {
  if (!value) return null;
  const [hours, minutes] = String(value).split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  return hours * 60 + minutes;
}

/**
 * A timetable entry inherits its times from either its own SQL columns or the
 * legacy shared period row. Both are normalized to "HH:MM" so they sort and
 * render the same way.
 */
export function entryTimeRange(entry, periodById) {
  if (entry?.period_start_time && entry?.period_end_time) {
    return {
      start: toTimeInput(String(entry.period_start_time)),
      end: toTimeInput(String(entry.period_end_time)),
    };
  }
  const period = periodById?.get?.(String(entry?.period_id));
  const legacy = period?.period_time;
  if (legacy?.includes(" - ")) {
    const [start, end] = legacy.split(" - ");
    return { start: toTimeInput(start), end: toTimeInput(end) };
  }
  return { start: "", end: "" };
}

/** The day's effective periods, ordered by start time and labelled for display. */
export function todaySchedule(day, subjectNames, periodById) {
  const entries = Array.isArray(day?.active_entries) ? day.active_entries : [];
  const rows = entries.map((entry, index) => {
    const { start, end } = entryTimeRange(entry, periodById);
    const subject = entry.subject_id
      ? subjectNames?.get?.(String(entry.subject_id)) || `Subject #${entry.subject_id}`
      : "Free period";
    return {
      id: entry.entry_id ?? `entry-${index}`,
      subject,
      start,
      end,
      timeLabel: start && end ? `${start} – ${end}` : "",
      startLabel: start ? displayTime(start) : "",
    };
  });
  rows.sort((a, b) => {
    const left = minutesOf(a.start);
    const right = minutesOf(b.start);
    if (left == null && right == null) return 0;
    if (left == null) return 1;
    if (right == null) return -1;
    return left - right;
  });
  return rows.map((row, index) => ({ ...row, number: index + 1 }));
}

/**
 * The class in progress now, or the next one still to start. Returns null once
 * the day's lessons are over so the card can say so instead of showing stale
 * data.
 */
export function nextClass(schedule, now = new Date()) {
  const current = toLocalDate(now);
  if (Number.isNaN(current.getTime())) return null;
  const nowMinutes = current.getHours() * 60 + current.getMinutes();
  const timed = (schedule || []).filter((row) => minutesOf(row.start) != null);
  const inProgress = timed.find((row) => {
    const end = minutesOf(row.end);
    return end != null && end > nowMinutes;
  });
  if (inProgress) return inProgress;
  return timed.find((row) => minutesOf(row.start) >= nowMinutes) || null;
}

function normalizeAttendance(status) {
  const value = String(status || "").toLowerCase();
  if (value === "present") return "Present";
  if (value === "absent") return "Absent";
  return null;
}

/**
 * Attendance totals plus today's status. The child list already carries the
 * server-computed today status, so a parent whose register has not loaded yet
 * still sees the truth rather than a guess.
 */
export function attendanceOverview(rows, child, now = new Date()) {
  const list = Array.isArray(rows) ? rows : [];
  const present = list.filter((row) => normalizeAttendance(row.status) === "Present").length;
  const absent = list.filter((row) => normalizeAttendance(row.status) === "Absent").length;
  const total = list.length;
  const todayKey = localDateKey(now);
  const todayRow = list.find((row) => String(row.date).slice(0, 10) === todayKey);
  const today = normalizeAttendance(todayRow?.status) || normalizeAttendance(child?.attendance_status);
  return {
    present,
    absent,
    total,
    percent: total ? Math.round((present / total) * 100) : null,
    today,
  };
}

/**
 * Latest published term, averaged per subject. Rows without a numeric score
 * (grade-only, absent or withheld) are never counted as zero.
 */
export function academicPerformance(marks, subjectNames) {
  const list = Array.isArray(marks) ? marks : [];
  if (!list.length) return { overall: null, term: null, subjects: [], scored: 0 };
  const terms = [...new Set(list.map((mark) => mark.term).filter(Boolean))].sort();
  const term = terms[terms.length - 1] ?? null;
  const latest = list.filter((mark) => mark.term === term);
  const grouped = new Map();
  for (const mark of latest) {
    if (typeof mark.score !== "number" || typeof mark.max_marks !== "number" || mark.max_marks <= 0) {
      continue;
    }
    const key = String(mark.subject_id);
    const name = subjectNames?.get?.(key) || mark.subject_name || `Subject #${mark.subject_id}`;
    const bucket = grouped.get(key) || { name, total: 0, count: 0 };
    bucket.total += (mark.score / mark.max_marks) * 100;
    bucket.count += 1;
    grouped.set(key, bucket);
  }
  const subjects = [...grouped.values()]
    .map((bucket) => ({ name: bucket.name, percent: Math.round(bucket.total / bucket.count) }))
    .sort((a, b) => b.percent - a.percent);
  const overall = subjects.length
    ? Math.round(subjects.reduce((sum, subject) => sum + subject.percent, 0) / subjects.length)
    : null;
  return { overall, term, subjects, scored: subjects.length };
}

export function leaveOverview(leaves, childName) {
  const mine = (Array.isArray(leaves) ? leaves : []).filter(
    (leave) => !childName || leave.requester_name === childName
  );
  const pending = mine.filter((leave) => leave.status === "Pending");
  const ordered = mine
    .slice()
    .sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
  return { items: ordered, pending, pendingCount: pending.length, total: mine.length };
}

function plainText(value = "") {
  return String(value).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function splitSentence(text) {
  const match = text.match(/^(.+?[.!?])\s+(.+)$/s);
  if (!match) return { title: text, body: "" };
  return { title: match[1], body: match[2] };
}

/**
 * Backend feeds supply the title and description separately; legacy broadcasts
 * only carry a message, so the first sentence becomes the headline and the
 * rest the description. The scope is the honest category — no product-specific
 * type is invented.
 */
export function announcementView(item) {
  const text = plainText(item?.message);
  const derived = splitSentence(text);
  // Backend feeds provide title and description separately. Fall back to the
  // legacy message-only shape used by broadcast lists.
  const title = plainText(item?.title) || derived.title || "School announcement";
  const body = plainText(item?.description) || derived.body;
  const scope = item?.scope || "school";
  return {
    id: item?.broadcast_id ?? `${item?.created_at || ""}-${title}`,
    title,
    body,
    author: item?.sender_name || item?.role_name || "School",
    category: SCOPE_LABEL[scope] || "General",
    tone: SCOPE_TONE[scope] || "mute",
    date: item?.created_at || null,
    dateLabel: item?.created_at ? formatShortDate(item.created_at) : "",
  };
}

/**
 * Notifications are derived from records the parent already owns: reviewed
 * leave decisions, absences and new gallery uploads. There is no per-parent
 * notifications feed, so nothing here is invented beyond a readable label.
 */
export function derivedNotifications({
  leaves = [],
  attendance = [],
  gallery = [],
  childName,
  now = new Date(),
  limit = 6,
} = {}) {
  const events = [];

  for (const leave of Array.isArray(leaves) ? leaves : []) {
    if (childName && leave.requester_name !== childName) continue;
    if (!leave.status || leave.status === "Pending") continue;
    const at = leave.reviewed_at || leave.created_at;
    if (!at) continue;
    const approved = leave.status === "Approved";
    events.push({
      id: `leave-${leave.leave_id}`,
      title: `Leave request ${String(leave.status).toLowerCase()}`,
      detail: `${formatShortDate(leave.from_date)} – ${formatShortDate(leave.to_date)}`,
      at,
      tone: approved ? "ok" : "danger",
      icon: approved ? "check" : "alert",
      to: "/parent/leave",
    });
  }

  const absences = (Array.isArray(attendance) ? attendance : [])
    .filter((row) => normalizeAttendance(row.status) === "Absent")
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .slice(0, 3);
  for (const row of absences) {
    events.push({
      id: `absence-${row.attendance_id ?? row.date}`,
      title: `Attendance marked absent on ${formatShortDate(row.date)}`,
      detail: "",
      at: row.date,
      tone: "danger",
      icon: "alert",
      to: "/parent/attendance",
    });
  }

  const uploads = (Array.isArray(gallery) ? gallery : [])
    .filter((item) => item?.created_at)
    .slice()
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  if (uploads.length) {
    events.push({
      id: `gallery-${uploads[0].media_id}`,
      title: "New photos uploaded in Gallery",
      detail: uploads[0].title || "",
      at: uploads[0].created_at,
      tone: "info",
      icon: "image",
      to: "/parent/gallery",
    });
  }

  return events
    .filter((event) => !Number.isNaN(toLocalDate(event.at).getTime()))
    .sort((a, b) => toLocalDate(b.at).getTime() - toLocalDate(a.at).getTime())
    .slice(0, limit)
    .map((event) => ({ ...event, timeLabel: formatRelativeTime(event.at, now) }));
}

export function pickdropStopText(row, now = new Date()) {
  const stops = row?.stops || [];
  if (!stops.length) return "";
  const current = toLocalDate(now);
  const nowMinutes = current.getHours() * 60 + current.getMinutes();
  // Stops are in boarding order; the first one still ahead of the clock is next.
  const next = stops.find((stop) => {
    const at = minutesOf(stop.pickup_time);
    return at == null || at > nowMinutes;
  });
  const stop = next || stops[stops.length - 1];
  const when = next
    ? `next ${stop.pickup_time || "—"}`
    : `last pickup ${stop.pickup_time || "—"}`;
  return `${stop.stop_name} · ${when}`;
}

export function transportStatus(row) {
  if (!row) return { label: "Not linked", tone: "mute" };
  return {
    label: TRANSPORT_LABEL[row.status] || row.status || "Not linked",
    tone: TRANSPORT_TONE[row.status] || "mute",
  };
}
