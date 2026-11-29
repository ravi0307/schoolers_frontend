export const asArray = (value) => (Array.isArray(value) ? value : []);

// The teacher dashboard only lists subjects the signed-in teacher actually
// teaches in a class. A class-teacher-only class has an empty list, while a
// teacher with both roles keeps their subjects here.
export function hasTeachingAssignment(item) {
  return asArray(item?.subjects).length > 0;
}

export function todayIso() {
  const now = new Date();
  const pad = (part) => String(part).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function formatDateTime(value) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

/** Date-only formatter that avoids the UTC-shift bug of `new Date("YYYY-MM-DD")`. */
export function formatDate(value) {
  if (!value) return "Date unavailable";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function classLabel(classId, classes = []) {
  const match = asArray(classes).find(
    (item) => String(item.class_id ?? item.id) === String(classId)
  );
  return match?.name || match?.class_name || `Class #${classId}`;
}

export function subjectLabel(subjectId, subjects = []) {
  const match = asArray(subjects).find(
    (item) => String(item.subject_id ?? item.id) === String(subjectId)
  );
  return match?.name || match?.subject_name || `Subject #${subjectId}`;
}

export function sameId(left, right) {
  return left != null && right != null && String(left) === String(right);
}

const pad = (value) => String(value).padStart(2, "0");

/** Bounds for a `YYYY-MM` selector, clamped to today so reads never ask the
 *  backend for a future date (which it correctly rejects). */
export function monthBounds(monthIso) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(monthIso || ""));
  const now = new Date();
  const year = match ? Number(match[1]) : now.getFullYear();
  const month = match ? Number(match[2]) : now.getMonth() + 1;
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    return { dateFrom: todayIso(), dateTo: todayIso() };
  }
  const key = `${year}-${pad(month)}`;
  const lastDay = new Date(year, month, 0).getDate();
  const dateTo = `${key}-${pad(lastDay)}`;
  return { dateFrom: `${key}-01`, dateTo: dateTo > todayIso() ? todayIso() : dateTo };
}

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function monthTitle(monthKey) {
  const [year, month] = String(monthKey || "").split("-");
  const date = new Date(Number(year), Number(month) - 1, 1);
  if (Number.isNaN(date.getTime())) return "Selected month";
  return `${date.toLocaleString("en", { month: "long" })} ${year}`;
}

/** Oldest-to-newest months for the attendance trend panel. */
export function previousMonths(monthIso, count = 6) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(monthIso || ""));
  const now = new Date();
  let year = match ? Number(match[1]) : now.getFullYear();
  let month = match ? Number(match[2]) : now.getMonth() + 1;
  const months = [];
  for (let index = count - 1; index >= 0; index -= 1) {
    const cursor = new Date(year, month - 1 - index, 1);
    const key = `${cursor.getFullYear()}-${pad(cursor.getMonth() + 1)}`;
    months.push({
      key,
      label: MONTH_LABELS[cursor.getMonth()],
      ...monthBounds(key),
    });
  }
  return months;
}

/** Classes the teacher may open, with a write flag that is true only for the
 *  classes they coordinate. It mirrors the backend's split read/write scope. */
export function attendanceClassOptions({ load, responsibilities, classTeacherClassIds }) {
  const owned = asArray(classTeacherClassIds);
  const rows = [
    ...asArray(load),
    ...asArray(responsibilities?.subject_assignments),
    ...owned.map((classId) => ({ class_id: classId })),
  ];
  const seen = new Set();
  return rows.reduce((options, row) => {
    const classId = row?.class_id;
    const key = String(classId);
    if (classId == null || seen.has(key)) return options;
    seen.add(key);
    options.push({
      class_id: classId,
      owns: owned.some((id) => sameId(id, classId)),
    });
    return options;
  }, []);
}

export function attendancePercentage(range) {
  const marked = Number(range?.marked_days) || 0;
  const present = Number(range?.present) || 0;
  return marked ? Math.round((100 * present) / marked) : 0;
}
