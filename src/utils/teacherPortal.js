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

/**
 * Split a timestamp into a short date and 12-hour time for compact table
 * cells. Returns em dashes rather than inventing a date for missing values.
 */
export function formatDateParts(value) {
  if (!value) return { date: "—", time: "" };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { date: String(value), time: "" };
  return {
    date: date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
    time: date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }),
  };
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

// ---------------------------------------------------------------------------
// Marks & Examinations workspace
//
// These helpers only reshape server rows. They never invent a year, period,
// exam type, maximum, pass mark, grade band, or result — absent data stays
// absent so the UI can render an em dash instead of a plausible-looking lie.
// ---------------------------------------------------------------------------

const LOCKED_WORKFLOWS = new Set(["submitted", "published", "locked"]);

export function canEnterSession(session) {
  if (session?.can_enter !== true) return false;
  return !LOCKED_WORKFLOWS.has(String(session.workflow_status || "draft").toLowerCase());
}

export function sessionAction(session) {
  const workflow = String(session?.workflow_status || "draft").toLowerCase();
  if (workflow === "published") return "View Results";
  if (LOCKED_WORKFLOWS.has(workflow)) return "Review Submission";
  if (canEnterSession(session)) {
    return Number(session?.entered) > 0 ? "Continue Draft" : "Enter Marks";
  }
  return "View Results";
}

/** Flatten the teacher-scoped examination payload into one row per session. */
export function examinationRows(payload) {
  const examinations = asArray(payload?.examinations ?? payload);
  return examinations.flatMap((exam) =>
    asArray(exam?.sessions).map((session) => ({
      ...session,
      exam_id: exam.exam_id ?? exam.id,
      examination_name: exam.name || exam.exam_name || "",
      exam_type: exam.exam_type || exam.type_name || "",
      exam_type_id: exam.exam_type_id ?? exam.type_id ?? null,
      academic_year: exam.academic_year || exam.year_name || "",
      academic_year_id: exam.academic_year_id ?? exam.year_id ?? null,
      academic_period: exam.academic_period || exam.period_name || "",
      academic_period_id: exam.academic_period_id ?? exam.period_id ?? null,
      result_format: exam.result_format || session.result_format || "",
      grade_scale_id: session.grade_scale_id ?? exam.grade_scale_id ?? null,
      pending_corrections: session.pending_corrections ?? exam.pending_corrections ?? 0,
      // The session date is authoritative; the examination-level date is only
      // a fallback for payloads that predate the per-session field.
      exam_date: session.exam_date || session.date || exam.exam_date || null,
      exam_status: exam.status || null,
      workflow_status: session.workflow_status || "draft",
      max_marks: session.max_marks ?? null,
      passing_marks: session.passing_marks ?? exam.passing_marks ?? null,
    }))
  );
}

/** Options are derived from real rows (or the academics catalog) only. */
export function uniqueOptions(rows, valueOf, labelOf) {
  const seen = new Set();
  return asArray(rows).reduce((options, row) => {
    const value = valueOf(row);
    const label = labelOf(row);
    if (value == null || label == null || label === "" || seen.has(String(value))) return options;
    seen.add(String(value));
    options.push({ value: String(value), label: String(label) });
    return options;
  }, []);
}

export function catalogOptions(rows, idKey, labelKeys = ["name"]) {
  return uniqueOptions(
    rows,
    (row) => row?.[idKey] ?? row?.id,
    (row) => labelKeys.map((key) => row?.[key]).find((value) => value != null && value !== "")
  );
}

export function filterExaminationRows(rows, filters = {}, search = "") {
  const query = String(search || "").trim().toLocaleLowerCase();
  return asArray(rows).filter((row) => {
    if (filters.year_id != null && filters.year_id !== "" && !sameId(row.academic_year_id, filters.year_id)) return false;
    if (filters.period_id != null && filters.period_id !== "" && !sameId(row.academic_period_id, filters.period_id)) return false;
    if (filters.type_id != null && filters.type_id !== "" && !sameId(row.exam_type_id, filters.type_id)) return false;
    if (filters.class_id != null && filters.class_id !== "" && !sameId(row.class_id, filters.class_id)) return false;
    if (filters.subject_id != null && filters.subject_id !== "" && !sameId(row.subject_id, filters.subject_id)) return false;
    if (filters.status != null && filters.status !== "") {
      // The API `status` filter names the examination status. Older payloads
      // only carry workflow status, so fall back to it rather than dropping
      // every row.
      const examStatus = row.exam_status ?? row.status;
      const compared = examStatus != null && examStatus !== "" ? examStatus : row.workflow_status;
      if (String(compared) !== String(filters.status)) return false;
    }
    if (!query) return true;
    return [
      row.examination_name,
      row.exam_type,
      row.academic_year,
      row.academic_period,
      row.class_name,
      row.subject_name,
    ].some((value) => String(value ?? "").toLocaleLowerCase().includes(query));
  });
}

const finite = (value) => {
  const number = Number(value);
  return value == null || value === "" || !Number.isFinite(number) ? null : number;
};

const round1 = (value) => Math.round(value * 10) / 10;

function explicitResult(row) {
  const result = String(row?.result ?? row?.result_status ?? "").toLowerCase();
  if (result === "pass" || result === "passed") return "passed";
  if (result === "fail" || result === "failed") return "failed";
  if (row?.is_passed === true) return "passed";
  if (row?.is_passed === false) return "failed";
  return null;
}

function hasEntry(row) {
  if (String(row?.status ?? row?.assessment_status ?? "missing").toLowerCase() === "missing") return false;
  return row?.score != null || row?.grade != null || row?.grade_label != null || row?.mark_id != null;
}

/**
 * Whole-grid counters. Roster `summary` wins; otherwise each value comes from
 * an explicit server field. Pass/fail is never derived from a grade label or a
 * locally chosen cutoff, and a missing row is never counted as a zero score.
 */
export function rosterCounters(roster) {
  const rows = asArray(roster?.students);
  const summary = roster?.summary || {};
  const statuses = rows.map((row) => String(row?.status ?? row?.assessment_status ?? "").toLowerCase());
  const results = rows.map(explicitResult).filter(Boolean);
  const max = finite(roster?.max_marks);
  let percentages = rows.map((row) => finite(row?.percentage)).filter((value) => value != null);
  if (!percentages.length) {
    percentages = rows
      .map((row) => {
        const score = finite(row?.score);
        const rowMax = finite(row?.max_marks) ?? max;
        return score != null && rowMax > 0 ? (100 * score) / rowMax : null;
      })
      .filter((value) => value != null);
  }
  const average = percentages.length
    ? round1(percentages.reduce((sum, value) => sum + value, 0) / percentages.length)
    : null;

  return {
    total: finite(summary.total) ?? rows.length,
    entered: finite(summary.entered) ?? rows.filter(hasEntry).length,
    missing: finite(summary.missing) ?? statuses.filter((status) => status === "missing").length,
    passed: results.length ? results.filter((result) => result === "passed").length : null,
    failed: results.length ? results.filter((result) => result === "failed").length : null,
    average,
    highest: percentages.length ? round1(Math.max(...percentages)) : null,
    lowest: percentages.length ? round1(Math.min(...percentages)) : null,
  };
}

const ASSESSMENT_LABELS = {
  present: "Present",
  absent: "Absent",
  missing: "Missing",
  exempt: "Exempt",
};

export function assessmentLabel(status) {
  const key = String(status || "").toLowerCase();
  return ASSESSMENT_LABELS[key] || (status ? String(status) : "—");
}

/** CSS bars need counts from real rows; `null` fields are skipped, not zeroed. */
export function distributionFromRows(rows, field) {
  const counts = new Map();
  for (const row of asArray(rows)) {
    const value = row?.[field];
    if (value == null || value === "") continue;
    const label = String(value);
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
  return [...counts.entries()].map(([label, count]) => ({
    label,
    count,
    pct: total ? Math.round((100 * count) / total) : 0,
  }));
}

export function correctionAuditTrail(request) {
  return asArray(request?.audit_trail ?? request?.audits ?? request?.history ?? request?.corrections);
}

export function correctionCounts(requests) {
  const rows = asArray(requests);
  return {
    total: rows.length,
    pending: rows.filter((row) => String(row.status).toLowerCase() === "pending").length,
    approved: rows.filter((row) => String(row.status).toLowerCase() === "approved").length,
    rejected: rows.filter((row) => String(row.status).toLowerCase() === "rejected").length,
  };
}

export function downloadText(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function downloadResultBlob(name, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
