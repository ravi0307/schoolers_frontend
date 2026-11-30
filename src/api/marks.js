import client from "./client";

export const studentMarks = (studentId) => client.get(`/marks/student/${studentId}`).then((r) => r.data);
export const classMarks = (classId, term) =>
  client.get(`/marks/class/${classId}`, { params: { term } }).then((r) => r.data);
export const upsertMark = (studentId, subjectId, term, score) =>
  client.put(`/marks/${studentId}/${subjectId}`, { term, score }).then((r) => r.data);

// Session marks lifecycle (Phase 4, marks_feature): entries start as
// drafts; submit sends for review; publish is admin-only; corrections go
// through the correction flow. Parents see published, non-withheld rows.
export const createSessionMark = (data) => client.post("/marks/session-marks", data).then((r) => r.data);
export const updateSessionMark = (markId, data) =>
  client.patch(`/marks/${markId}`, data).then((r) => r.data);
export const submitSessionMarks = (sessionId) =>
  client.post(`/marks/sessions/${sessionId}/submit`).then((r) => r.data);
export const publishSessionMarks = (sessionId) =>
  client.post(`/marks/sessions/${sessionId}/publish`).then((r) => r.data);
// Entry-grid roster: every active student in the session's class with their
// mark state plus whole-set summary counts (entered / missing / absent).
export const sessionRoster = (sessionId) =>
  client.get(`/marks/sessions/${sessionId}/roster`).then((r) => r.data);
export const withholdMarks = (markIds, reason) =>
  client.post("/marks/withhold", { mark_ids: markIds, reason }).then((r) => r.data);
export const unwithholdMarks = (markIds) =>
  client.post("/marks/unwithhold", { mark_ids: markIds }).then((r) => r.data);
export const correctMark = (markId, data) =>
  client.post(`/marks/${markId}/correct`, data).then((r) => r.data);

// A teacher proposes a published-mark correction; the mark stays untouched
// until an admin decides the request. The actor comes from the JWT server-side.
export const createMarkCorrectionRequest = (data) =>
  client.post("/marks/correction-requests", data).then((r) => r.data);
export const listMarkCorrectionRequests = (status) =>
  client.get("/marks/correction-requests", { params: status ? { status } : undefined }).then((r) => r.data);
export const decideMarkCorrectionRequest = (requestId, data) =>
  client.post(`/marks/correction-requests/${requestId}/decide`, data).then((r) => r.data);

// Read-only correction audit trail: old/new values, reason, actor names,
// and both timestamps (admin-only, school-scoped server-side).
export const listCorrections = (markId) =>
  client.get(`/marks/${markId}/corrections`).then((r) => r.data);

// Bulk CSV import/export (Phase 4): template download, preview-then-commit
// uploads, and formula-guarded exports. Commits are atomic unless an admin
// explicitly opts into partial application.
export const importTemplate = (sessionId) =>
  client.get("/marks/import/template", { params: { session_id: sessionId } }).then((r) => r.data);
export const previewImport = (sessionId, file) => {
  const form = new FormData();
  form.append("session_id", sessionId);
  form.append("file", file);
  return client.post("/marks/import", form).then((r) => r.data);
};
export const commitImport = (batchId, applyPartial = false) =>
  client.post(`/marks/import/${batchId}/commit`, null, { params: { apply_partial: applyPartial } }).then((r) => r.data);
export const exportSessionMarks = (sessionId) =>
  client.get("/marks/export", { params: { session_id: sessionId } }).then((r) => r.data);

// Results aggregation (Phase 6, marks_feature): published, non-withheld
// rows grouped by examination, plus legacy terms and a year aggregate.
// Grade-wise scopes carry distributions, never invented numbers.
export const studentResults = (studentId, params) =>
  client.get(`/marks/results/student/${studentId}`, { params }).then((r) => r.data);
// view=published (default): parent/result consumers. view=entry: staff
// entry grids — includes drafts, submitted rows, and withheld flags so
// work in progress is visible instead of silently "missing".
// The view is the second argument so legacy callers cannot silently send a
// view string as `school_id`; pass an explicit third schoolId when needed.
export const examinationResults = (examId, view = "published", schoolId) =>
  client
    .get(`/marks/results/examination/${examId}`, {
      params: { school_id: schoolId, view },
    })
    .then((r) => r.data);

// Teacher-scoped examination/session list for the Marks & Examinations
// workspace. The server derives scope from the JWT; only the documented read
// filters are forwarded so a typo can never widen or break a query.
const TEACHER_EXAMINATION_FILTERS = [
  "year_id",
  "period_id",
  "type_id",
  "class_id",
  "subject_id",
  "status",
];

export const teacherExaminations = (filters = {}) => {
  const params = {};
  for (const key of TEACHER_EXAMINATION_FILTERS) {
    const value = filters?.[key];
    if (value != null && value !== "") params[key] = value;
  }
  return client.get("/marks/teacher/examinations", { params }).then((r) => r.data);
};

// Exam Results Dashboard (Phase 7): KPI overview, paginated listing,
// student detail, history, export, and report card.
export const examResultsOverview = (examId, schoolId) =>
  client.get(`/marks/exam-results/overview/${examId}`, { params: { school_id: schoolId } }).then((r) => r.data);

export const examResultsListing = (examId, params) =>
  client.get(`/marks/exam-results/${examId}`, { params }).then((r) => r.data);

export const examResultsStudentDetail = (examId, studentId, schoolId) =>
  client.get(`/marks/exam-results/${examId}/student/${studentId}`, { params: { school_id: schoolId } }).then((r) => r.data);

export const examResultsHistory = (studentId, schoolId) =>
  client.get(`/marks/exam-results/student/${studentId}/history`, { params: { school_id: schoolId } }).then((r) => r.data);

export const exportExamResults = (examId, params) =>
  client.get(`/marks/exam-results/${examId}/export`, { params, responseType: "blob" }).then((r) => r.data);

export const examResultsReportCard = (examId, studentId, schoolId) =>
  client.get(`/marks/exam-results/${examId}/student/${studentId}/report-card`, {
    params: { school_id: schoolId },
    responseType: "blob",
  }).then((r) => r.data);
