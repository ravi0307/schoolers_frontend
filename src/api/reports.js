import client from "./client";

/**
 * Reports API.
 *
 * Every call here is read-only: the endpoints aggregate rows owned by the
 * people, academics, attendance and accounts modules and return them as
 * report-shaped data. There is no reporting store and no new record type, so
 * the numbers a report shows are the same ones the source modules own.
 */

/** Query params shared by the dashboard and the list endpoints. */
function reportParams(params = {}) {
  const out = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === "" || value === null || value === undefined) continue;
    out[key] = value;
  }
  return out;
}

export const schoolOverview = (schoolId) =>
  client.get(`/reports/school/${schoolId}/overview`).then((r) => r.data);
export const classAttendanceTrend = (classId) =>
  client.get(`/reports/class/${classId}/attendance-trend`).then((r) => r.data);

/** One student's details, marks, examinations and attendance. */
export const studentReport = (studentId, params = {}) =>
  client
    .get(`/reports/student/${studentId}`, { params: reportParams(params) })
    .then((r) => r.data);

/** One staff member's details, salary and attendance. */
export const staffReport = (staffId, params = {}) =>
  client
    .get(`/reports/staff/${staffId}`, { params: reportParams(params) })
    .then((r) => r.data);

/**
 * The signed-in staff member's own salary and attendance, for the profile page.
 *
 * There is deliberately no staff id: the server resolves the record from the
 * session, so a staff member cannot read a colleague's pay by editing the URL.
 * `attendanceMonth` narrows the register to one month, `salaryEnd` anchors the
 * pay window, `months` sets how many months the window spans, and `salaryAll`
 * asks for every payment on record instead of a window. Omitted values let the
 * server use its defaults.
 */
export const myStaffSummary = ({
  attendanceMonth,
  salaryEnd,
  months,
  salaryAll,
} = {}) =>
  client
    .get("/reports/staff/me", {
      params: {
        ...(attendanceMonth ? { attendance_month: attendanceMonth } : {}),
        ...(salaryEnd ? { salary_end: salaryEnd } : {}),
        ...(months ? { months } : {}),
        ...(salaryAll ? { salary_all: true } : {}),
      },
    })
    .then((r) => r.data);

/**
 * The school-wide reporting dashboard: summary cards, analytics and the
 * filter options the page renders as dropdowns.
 */
export const dashboard = (params = {}) =>
  client
    .get("/reports/dashboard", { params: reportParams(params) })
    .then((r) => r.data);

/** Searchable, sortable, paginated student report table. */
export const studentReports = (params = {}) =>
  client
    .get("/reports/students", { params: reportParams(params) })
    .then((r) => r.data);

/** Searchable, sortable, paginated staff report table. */
export const staffReports = (params = {}) =>
  client
    .get("/reports/staff", { params: reportParams(params) })
    .then((r) => r.data);

/**
 * The signed-in teacher's dashboard snapshot.
 *
 * There are deliberately no ids here: the server resolves the teacher, school
 * and responsibilities from the session, so a teacher cannot point the page at
 * another teacher's classes by editing a query string.
 */
export const teacherDashboard = () =>
  client.get("/reports/teachers/me/dashboard").then((r) => r.data);

/**
 * My Reports: the signed-in teacher's personal reports.
 *
 * No ids are accepted -- the server resolves the teacher from the session, so
 * filters can only narrow that teacher's own records.
 */
export const myReportDashboard = () =>
  client.get("/reports/teacher/dashboard").then((r) => r.data);

export const myReportAttendance = (params = {}) =>
  client
    .get("/reports/teacher/attendance", { params: reportParams(params) })
    .then((r) => r.data);

export const myReportSalaryHistory = (params = {}) =>
  client
    .get("/reports/teacher/salary/history", { params: reportParams(params) })
    .then((r) => r.data);

export const myReportLeave = (params = {}) =>
  client
    .get("/reports/teacher/leave", { params: reportParams(params) })
    .then((r) => r.data);

export const myReportTeaching = (params = {}) =>
  client
    .get("/reports/teacher/teaching", { params: reportParams(params) })
    .then((r) => r.data);
