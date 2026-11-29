import client from "./client";

export const markAttendance = (class_id, date, entries) =>
  client.post("/attendance/mark", { class_id, date, entries }).then((r) => r.data);

export const getAttendance = (student_id, date_from, date_to) =>
  client.get("/attendance", { params: { student_id, date_from, date_to } }).then((r) => r.data);

export const classSummary = (class_id, date) =>
  client.get(`/attendance/class/${class_id}/summary`, { params: { date } }).then((r) => r.data);

// Staff attendance is admin-only to mark. Always pass a date range: with no
// bounds the endpoint returns every row ever recorded, not just today.
// The upsert key is (staff_id, date), so re-marking a day overwrites in place.
export const getStaffAttendance = (date) =>
  client.get("/attendance/staff", { params: { date_from: date, date_to: date } }).then((r) => r.data);

// Wider window for the staff details drawer so it can show real history
// instead of a single day relabelled as a history table.
export const getStaffAttendanceRange = (dateFrom, dateTo) =>
  client.get("/attendance/staff", { params: { date_from: dateFrom, date_to: dateTo } }).then((r) => r.data);

export const markStaffAttendance = (date, entries) =>
  client.post("/attendance/staff/mark", { date, entries }).then((r) => r.data);

// Teacher Portal attendance workflow. Drafts are editable only by the owning
// Class Teacher; submit locks the sheet; corrections are requested here and
// decided by an admin. Sheets are class-scoped: subject_id is always null so a
// payload can never smuggle in a subject-teacher write grant. The server
// derives the school and actor from the token.
export const saveAttendanceSession = ({ classId, date, entries }) =>
  client.post("/attendance/sessions", {
    class_id: classId,
    date,
    subject_id: null,
    entries,
  }).then((r) => r.data);

export const submitAttendanceSession = (sessionId) =>
  client.post(`/attendance/sessions/${sessionId}/submit`).then((r) => r.data);

export const classAttendanceSheet = (classId, date) =>
  client.get(`/attendance/classes/${classId}/sheet`, { params: { date } }).then((r) => r.data);

// Monthly-style roll-up used by both Class Teacher and Subject Teacher views.
export const classAttendanceRange = (classId, dateFrom, dateTo) =>
  client.get(`/attendance/classes/${classId}/range`, {
    params: { date_from: dateFrom, date_to: dateTo },
  }).then((r) => r.data);

// Append-only audit trail behind the per-student history drawer.
export const attendanceHistory = ({ studentId, classId, dateFrom, dateTo }) =>
  client.get("/attendance/history", {
    params: {
      student_id: studentId,
      ...(classId != null ? { class_id: classId } : {}),
      ...(dateFrom ? { date_from: dateFrom } : {}),
      ...(dateTo ? { date_to: dateTo } : {}),
    },
  }).then((r) => r.data);

export const attendanceCorrections = (status) =>
  client.get("/attendance/corrections", { params: status ? { status } : undefined }).then((r) => r.data);

export const requestAttendanceCorrection = ({ attendanceId, requestedStatus, reason }) =>
  client.post("/attendance/corrections", {
    attendance_id: attendanceId,
    requested_status: requestedStatus,
    reason,
  }).then((r) => r.data);

export const decideAttendanceCorrection = (requestId, { approve, decisionNote }) =>
  client.post(`/attendance/corrections/${requestId}/decide`, {
    approve,
    decision_note: decisionNote ?? null,
  }).then((r) => r.data);

