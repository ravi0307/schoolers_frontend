import { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  LayoutGrid,
  Search,
  UserCheck,
  Users,
} from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import { useAuth } from "../../context/AuthContext";
import { useApi } from "../../hooks/useApi";
import { Spinner, ErrorBanner, Empty, Pill, Avatar } from "../../components/ui/Primitives";
import { StudentReportDialog } from "../../components/reports/StudentReportDialog";
import { StaffReportDialog } from "../../components/reports/StaffReportDialog";
import * as reportsApi from "../../api/reports";
import { listAcademicYears, listClasses } from "../../api/academics";
import Select from "../../components/ui/Select";
import Tabs from "../../components/ui/Tabs";
import { formatCount, formatAmount, formatMonth, percentage, defaultYearOption, defaultDateRange, listQuery, hasValue, capitalize } from "../../utils/reporting";
import SummaryCard from "../../components/reports/SummaryCard";
import AttendanceTrendChart from "../../components/reports/AttendanceTrendChart";
import ClassStrengthChart from "../../components/reports/ClassStrengthChart";
import AcademicPerformanceDonut from "../../components/reports/AcademicPerformanceDonut";
import ReportShortcuts from "../../components/reports/ReportShortcuts";
import RecentReports from "../../components/reports/RecentReports";
import { downloadStudentReport } from "../../utils/studentReportPdf";
import { downloadStaffReport } from "../../utils/staffReportPdf";
import styles from "./AdminReports.module.css";

const EMPTY_LIST = [];

/** A student's attendance percentage, from the flat or nested API shape. */
function studentAttendance(student) {
  const flat = percentage(student.attendance_present, student.attendance_marked);
  if (flat !== null) return flat;
  const nested = student.attendance;
  if (!nested) return null;
  if (nested.percentage !== null && nested.percentage !== undefined) {
    return Number(nested.percentage);
  }
  return percentage(nested.present, nested.marked_days);
}

function studentPerformance(student) {
  const value = student.academic_average ?? student.academic?.percentage;
  if (value === null || value === undefined || value === "") return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function toneForAttendance(value) {
  if (value === null || value === undefined) return "mute";
  if (value >= 90) return "ok";
  if (value >= 80) return "info";
  return "warn";
}

function toneForPerformance(value) {
  if (value === null || value === undefined) return "mute";
  if (value >= 80) return "ok";
  if (value >= 50) return "info";
  return "warn";
}

function staffAttendance(staff) {
  const nested = staff.attendance;
  if (!nested) return null;
  if (nested.percentage !== null && nested.percentage !== undefined) {
    return Number(nested.percentage);
  }
  return percentage(nested.present, nested.marked_days);
}

function salaryStatus(staff) {
  if (staff.salary_status) {
    const map = { paid: "ok", partial: "info", unpaid: "warn" };
    return { label: capitalize(staff.salary_status), tone: map[staff.salary_status] || "mute" };
  }
  const salary = staff.salary;
  if (!salary || !salary.months_paid) return null;
  if (!salary.months_without_record) return { label: "Paid", tone: "ok" };
  return { label: "Partial", tone: "info" };
}

/**
 * The donut shows how many *classes* fall into each performance band, not how
 * many students. The dashboard only has class-level aggregates -- a class
 * average cannot reveal how many individual students scored in each band, and
 * inventing a per-student distribution from it would be a lie dressed as a
 * chart. So the bands count classes and the centre says so.
 */
function classBands(rows) {
  const bands = { excellent: 0, good: 0, average: 0, below: 0 };
  for (const row of rows || EMPTY_LIST) {
    const value = row?.percentage;
    if (value === null || value === undefined) continue;
    if (value >= 90) bands.excellent += 1;
    else if (value >= 75) bands.good += 1;
    else if (value >= 50) bands.average += 1;
    else bands.below += 1;
  }
  return bands;
}

/** "Grade 10" sorts after "Grade 9", not before "Grade 2". */
function classRank(name) {
  const match = /\d+/.exec(String(name || ""));
  return match ? Number(match[0]) : Number.MAX_SAFE_INTEGER;
}

function sortedClasses(rows) {
  return [...(rows || EMPTY_LIST)].sort((a, b) => {
    const byRank = classRank(a.class_name) - classRank(b.class_name);
    if (byRank !== 0) return byRank;
    return String(a.class_name || "").localeCompare(String(b.class_name || ""));
  });
}

function pageWindow(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  const wanted = new Set([1, total, current, current - 1, current + 1]);
  if (current <= 3) [2, 3, 4].forEach((page) => wanted.add(page));
  if (current >= total - 2) [total - 1, total - 2, total - 3].forEach((page) => wanted.add(page));
  const pages = [...wanted].filter((page) => page >= 1 && page <= total).sort((a, b) => a - b);
  const output = [];
  let previous = 0;
  for (const page of pages) {
    if (page - previous > 1) output.push(`gap-${page}`);
    output.push(page);
    previous = page;
  }
  return output;
}

function StudentTableRow({ student, onOpen, onDownload, selected, onToggle }) {
  const attendance = studentAttendance(student);
  const performance = studentPerformance(student);

  return (
    <tr
      className={[styles.tableRow, selected ? styles.selectedRow : ""].join(" ")}
      onClick={() => onOpen(student.student_id)}
    >
      <td className={styles.checkCell} onClick={(event) => event.stopPropagation()}>
        <input
          type="checkbox"
          className={styles.checkbox}
          checked={selected}
          onChange={() => onToggle(student.student_id)}
          aria-label={`Select ${student.name}`}
        />
      </td>
      <td>
        <div className={styles.personCell}>
          <Avatar name={student.name} size={32} />
          <span className={styles.personName}>{student.name}</span>
        </div>
      </td>
      <td>{student.admission_no || "—"}</td>
      <td>{student.class_name || "—"}</td>
      <td>{capitalize(student.gender) || "—"}</td>
      <td>
        {attendance !== null ? (
          <Pill tone={toneForAttendance(attendance)}>{attendance}%</Pill>
        ) : (
          <span className={styles.noRecords}>No records</span>
        )}
      </td>
      <td>
        {performance !== null ? (
          <Pill tone={toneForPerformance(performance)}>{performance.toFixed(1)}%</Pill>
        ) : (
          <span className={styles.noRecords}>No records</span>
        )}
      </td>
      <td className={styles.actionCell} onClick={(event) => event.stopPropagation()}>
        <button
          type="button"
          className={styles.iconButton}
          onClick={() => onOpen(student.student_id)}
          aria-label={`View report for ${student.name}`}
          title="View report"
        >
          <Eye aria-hidden="true" />
        </button>
        <button
          type="button"
          className={styles.iconButton}
          onClick={() => onDownload(student)}
          aria-label={`Download report for ${student.name}`}
          title="Download PDF"
        >
          <Download aria-hidden="true" />
        </button>
      </td>
    </tr>
  );
}

function StaffTableRow({ staff, onOpen, onDownload, selected, onToggle }) {
  const attendance = staffAttendance(staff);
  const status = salaryStatus(staff);

  return (
    <tr
      className={[styles.tableRow, selected ? styles.selectedRow : ""].join(" ")}
      onClick={() => onOpen(staff.staff_id)}
    >
      <td className={styles.checkCell} onClick={(event) => event.stopPropagation()}>
        <input
          type="checkbox"
          className={styles.checkbox}
          checked={selected}
          onChange={() => onToggle(staff.staff_id)}
          aria-label={`Select ${staff.name}`}
        />
      </td>
      <td>
        <div className={styles.personCell}>
          <Avatar name={staff.name} size={32} />
          <span className={styles.personName}>{staff.name}</span>
        </div>
      </td>
      <td>{staff.designation || "—"}</td>
      <td>
        <div className={styles.contactCell}>
          {staff.phone ? <span>{staff.phone}</span> : null}
          {staff.email ? <span className={styles.contactEmail}>{staff.email}</span> : null}
          {!staff.phone && !staff.email ? <span className={styles.noRecords}>—</span> : null}
        </div>
      </td>
      <td>
        {attendance !== null ? (
          <Pill tone={toneForAttendance(attendance)}>{attendance}%</Pill>
        ) : (
          <span className={styles.noRecords}>No records</span>
        )}
      </td>
      <td>
        {status ? (
          <Pill tone={status.tone}>{status.label}</Pill>
        ) : (
          <span className={styles.noRecords}>No records</span>
        )}
      </td>
      <td className={styles.actionCell} onClick={(event) => event.stopPropagation()}>
        <button
          type="button"
          className={styles.iconButton}
          onClick={() => onOpen(staff.staff_id)}
          aria-label={`View report for ${staff.name}`}
          title="View report"
        >
          <Eye aria-hidden="true" />
        </button>
        <button
          type="button"
          className={styles.iconButton}
          onClick={() => onDownload(staff)}
          aria-label={`Download report for ${staff.name}`}
          title="Download PDF"
        >
          <Download aria-hidden="true" />
        </button>
      </td>
    </tr>
  );
}

function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  label = "students",
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div className={styles.pagination} aria-label="Pagination">
      <span className={styles.paginationSummary} aria-live="polite">
        Showing {formatCount(from)} – {formatCount(to)} of {formatCount(total)} {label}
      </span>

      <div className={styles.pageButtons}>
        <button
          type="button"
          className={styles.pageArrow}
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
        >
          <ChevronLeft aria-hidden="true" />
        </button>
        {pageWindow(page, totalPages).map((entry) =>
          typeof entry === "number" ? (
            <button
              key={entry}
              type="button"
              className={[styles.pageButton, entry === page ? styles.currentPage : ""].join(" ")}
              onClick={() => onPageChange(entry)}
              aria-label={`Page ${entry}`}
              aria-current={entry === page ? "page" : undefined}
            >
              {entry}
            </button>
          ) : (
            <span key={entry} className={styles.pageEllipsis} aria-hidden="true">…</span>
          )
        )}
        <button
          type="button"
          className={styles.pageArrow}
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
          aria-label="Next page"
        >
          <ChevronRight aria-hidden="true" />
        </button>
      </div>

      <label className={styles.rowsControl}>
        <span>Rows per page</span>
        <select
          value={pageSize}
          onChange={(event) => onPageSizeChange(Number(event.target.value))}
          className={styles.rowsSelect}
          aria-label="Rows per page"
        >
          {[5, 10, 20, 50].map((size) => (
            <option key={size} value={size}>{size}</option>
          ))}
        </select>
      </label>
    </div>
  );
}

export default function AdminReports() {
  const { user } = useAuth();
  const schoolName = user?.schoolName || "School";
  const schoolLogoUrl = user?.schoolLogoUrl || null;

  // Filter state
  const [academicYearId, setAcademicYearId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [classId, setClassId] = useState("");
  const [examId, setExamId] = useState("");

  // Track if initial defaults have been applied
  const [initialized, setInitialized] = useState(false);

  // Student table state
  const [studentPage, setStudentPage] = useState(1);
  const [studentPageSize, setStudentPageSize] = useState(10);
  const [studentSort, setStudentSort] = useState("name");
  const [studentOrder, setStudentOrder] = useState("asc");
  const [studentSearch, setStudentSearch] = useState("");
  const [selectedStudents, setSelectedStudents] = useState(EMPTY_LIST);

  // Staff table state
  const [staffPage, setStaffPage] = useState(1);
  const [staffPageSize, setStaffPageSize] = useState(10);
  const [staffSort, setStaffSort] = useState("name");
  const [staffOrder, setStaffOrder] = useState("asc");
  const [staffSearch, setStaffSearch] = useState("");
  const [staffDesignation, setStaffDesignation] = useState("");
  const [selectedStaff, setSelectedStaff] = useState(EMPTY_LIST);

  // Detail dialogs
  const [openStudentId, setOpenStudentId] = useState(null);
  const [openStaffId, setOpenStaffId] = useState(null);
  const [downloadError, setDownloadError] = useState("");

  // Active tab
  const [activeTab, setActiveTab] = useState("overview");

  // Fetch reference data
  const academicYears = useApi(() => listAcademicYears(), []);
  const classes = useApi(() => listClasses(), []);

  // Build filter params for API calls
  const filterParams = useMemo(() => ({
    academic_year_id: academicYearId === "all" ? undefined : academicYearId || undefined,
    year_id: academicYearId === "all" ? undefined : academicYearId || undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    class_id: classId || undefined,
    exam_id: examId || undefined,
  }), [academicYearId, dateFrom, dateTo, classId, examId]);

  // Dashboard data
  const dashboard = useApi(
    () => reportsApi.dashboard(filterParams),
    [academicYearId, dateFrom, dateTo, classId, examId]
  );

  // Student reports list
  const studentReports = useApi(
    () => reportsApi.studentReports({
      ...filterParams,
      ...listQuery({
        page: studentPage,
        pageSize: studentPageSize,
        sort: studentSort,
        order: studentOrder,
        search: studentSearch,
        q: studentSearch,
      }),
    }),
    [
      academicYearId, dateFrom, dateTo, classId, examId,
      studentPage, studentPageSize, studentSort, studentOrder, studentSearch
    ]
  );

  // Staff reports list
  const staffReports = useApi(
    () => reportsApi.staffReports({
      ...filterParams,
      designation: staffDesignation || undefined,
      ...listQuery({
        page: staffPage,
        pageSize: staffPageSize,
        sort: staffSort,
        order: staffOrder,
        search: staffSearch,
        q: staffSearch,
      }),
    }),
    [
      academicYearId, dateFrom, dateTo, staffDesignation,
      staffPage, staffPageSize, staffSort, staffOrder, staffSearch
    ]
  );

  // Set default academic year and date range on initial load
  useEffect(() => {
    if (!initialized && academicYears.data?.length) {
      const defaultYear = defaultYearOption(academicYears.data);
      if (defaultYear) {
        setAcademicYearId(defaultYear.year_id ?? defaultYear.academic_year_id);
        const range = defaultDateRange(academicYears.data);
        if (range.from) setDateFrom(range.from);
        if (range.to) setDateTo(range.to);
        setInitialized(true);
      }
    }
  }, [initialized, academicYears.data]);

  // Update date range when academic year changes (but not on initial load)
  useEffect(() => {
    if (initialized && academicYearId && academicYears.data?.length) {
      const selectedYear = academicYears.data.find(
        (y) => (y.year_id ?? y.academic_year_id) === academicYearId
      );
      if (selectedYear) {
        const range = defaultDateRange([selectedYear]);
        if (range.from) setDateFrom(range.from);
        if (range.to) setDateTo(range.to);
      }
    }
  }, [initialized, academicYearId, academicYears.data]);

  // Reset pagination when filters change
  useEffect(() => { setStudentPage(1); }, [academicYearId, dateFrom, dateTo, classId, examId, studentSearch]);
  useEffect(() => { setStaffPage(1); }, [academicYearId, dateFrom, dateTo, staffDesignation, staffSearch]);

  const handleSort = (field, currentSort, currentOrder, setSort, setOrder) => {
    if (currentSort === field) {
      setOrder(currentOrder === "asc" ? "desc" : "asc");
    } else {
      setSort(field);
      setOrder("asc");
    }
  };

  const renderSortableHeader = (label, field, currentSort, currentOrder, setSort, setOrder) => (
    <th
      scope="col"
      className={[styles.sortHeader, currentSort === field ? styles.sorted : ""].join(" ")}
      aria-sort={currentSort === field ? (currentOrder === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        className={styles.sortButton}
        onClick={() => handleSort(field, currentSort, currentOrder, setSort, setOrder)}
      >
        <span>{label}</span>
        {currentSort === field ? (
          <span className={styles.sortIcon} aria-hidden="true">{currentOrder === "asc" ? "▲" : "▼"}</span>
        ) : null}
      </button>
    </th>
  );

  const bands = useMemo(
    () => classBands(dashboard.data?.academic_analytics?.by_class),
    [dashboard.data]
  );

  // Guarded so the fallback literal is only evaluated once data has loaded.
  const summaryNumbers = useMemo(() => {
    if (!dashboard.data) return null;
    return {
      students: dashboard.data.students ?? dashboard.data.total_students,
      staff: dashboard.data.staff ?? dashboard.data.total_staff,
      classes: dashboard.data.classes ?? dashboard.data.total_classes,
    };
  }, [dashboard.data]);

  const studentItems = studentReports.data?.items || EMPTY_LIST;
  const staffItems = staffReports.data?.items || EMPTY_LIST;
  const allStudentsSelected = studentItems.length > 0
    && studentItems.every((item) => selectedStudents.includes(item.student_id));
  const allStaffSelected = staffItems.length > 0
    && staffItems.every((item) => selectedStaff.includes(item.staff_id));

  const toggleStudent = (studentId) => {
    setSelectedStudents((current) => (
      current.includes(studentId)
        ? current.filter((id) => id !== studentId)
        : [...current, studentId]
    ));
  };

  const toggleStaff = (staffId) => {
    setSelectedStaff((current) => (
      current.includes(staffId)
        ? current.filter((id) => id !== staffId)
        : [...current, staffId]
    ));
  };

  const toggleAllStudents = () => {
    setSelectedStudents(allStudentsSelected ? EMPTY_LIST : studentItems.map((item) => item.student_id));
  };

  const toggleAllStaff = () => {
    setSelectedStaff(allStaffSelected ? EMPTY_LIST : staffItems.map((item) => item.staff_id));
  };

  const handleStudentDownload = async (student) => {
    setDownloadError("");
    try {
      const report = await reportsApi.studentReport(student.student_id, filterParams);
      const terms = report?.marks_by_term || EMPTY_LIST;
      const term = terms.length ? terms[terms.length - 1].term : undefined;
      downloadStudentReport(report, term, undefined, { schoolName, schoolLogoUrl });
    } catch (error) {
      setDownloadError(error?.message || "Could not generate that student report.");
    }
  };

  const handleStaffDownload = async (staff) => {
    setDownloadError("");
    try {
      const report = await reportsApi.staffReport(staff.staff_id, filterParams);
      downloadStaffReport(report, undefined, { schoolName, schoolLogoUrl });
    } catch (error) {
      setDownloadError(error?.message || "Could not generate that staff report.");
    }
  };

  const handleRecentReportDownload = async (report) => {
    setDownloadError("");
    try {
      const type = report?.type || report?.report_type;
      const id = report?.student_id ?? report?.staff_id ?? report?.person_id;
      if (!type || !id) return;
      if (type === "student" || type === "student_report") {
        const studentReport = await reportsApi.studentReport(id, filterParams);
        const terms = studentReport?.marks_by_term || EMPTY_LIST;
        const term = terms.length ? terms[terms.length - 1].term : undefined;
        downloadStudentReport(studentReport, term, undefined, { schoolName, schoolLogoUrl });
      } else if (type === "staff" || type === "staff_report") {
        const staffReport = await reportsApi.staffReport(id, filterParams);
        downloadStaffReport(staffReport, undefined, { schoolName, schoolLogoUrl });
      }
    } catch (error) {
      setDownloadError(error?.message || "Could not generate that report.");
    }
  };

  const generateStudentReport = () => {
    const id = selectedStudents[0] ?? studentItems[0]?.student_id;
    if (id) setOpenStudentId(id);
  };

  const generateStaffReport = () => {
    const id = selectedStaff[0] ?? staffItems[0]?.staff_id;
    if (id) setOpenStaffId(id);
  };

  const attendanceValue = dashboard.data?.attendance?.percentage ?? dashboard.data?.avg_student_attendance_pct;
  const academicValue = dashboard.data?.academic?.percentage ?? dashboard.data?.avg_academic_performance_pct;
  const financial = dashboard.data?.financial_analytics;
  const studentAnalytics = dashboard.data?.student_analytics;
  const staffAnalytics = dashboard.data?.staff_analytics;
  const attendanceAnalytics = dashboard.data?.attendance_analytics;
  const academicAnalytics = dashboard.data?.academic_analytics;

  const designationOptions = staffAnalytics?.by_designation || EMPTY_LIST;

  return (
    <AdminShell>
      <div className={styles.page}>
        <header className={styles.pageHeader}>
          <div>
            <h1 className={styles.pageTitle}>Reporting</h1>
            <p className={styles.pageSubtitle}>
              View student, staff, academic, attendance, and financial reports.
            </p>
          </div>

          <div className={styles.headerFilters}>
            <div className={styles.headerField}>
              <label className={styles.headerLabel} htmlFor="report-academic-year">Academic Year</label>
              <Select
                id="report-academic-year"
                className={styles.headerSelect}
                value={academicYearId}
                onChange={(event) => setAcademicYearId(event.target.value)}
                aria-label="Academic Year"
              >
                <option value="all">All years</option>
                {academicYears.data?.map((year) => (
                  <option key={year.year_id ?? year.academic_year_id} value={year.year_id ?? year.academic_year_id}>
                    {year.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className={styles.headerField}>
              <span className={styles.headerLabel} id="report-date-range-label">Date Range</span>
              <div
                className={styles.dateRange}
                role="group"
                aria-labelledby="report-date-range-label"
              >
                <CalendarDays className={styles.dateIcon} aria-hidden="true" />
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(event) => setDateFrom(event.target.value)}
                  aria-label="Date from"
                  className={styles.dateInput}
                />
                <span className={styles.dateDash} aria-hidden="true">–</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(event) => setDateTo(event.target.value)}
                  aria-label="Date to"
                  className={styles.dateInput}
                />
              </div>
            </div>
          </div>
        </header>

        {downloadError ? <ErrorBanner message={downloadError} /> : null}

        <section className={styles.summaryGrid} aria-label="School summary">
          <SummaryCard
            label="Total Students"
            value={formatCount(summaryNumbers?.students)}
            iconKey="students"
          />
          <SummaryCard
            label="Total Staff"
            value={formatCount(summaryNumbers?.staff)}
            iconKey="staff"
          />
          <SummaryCard
            label="Avg. Attendance"
            aria-label="Average Student Attendance"
            value={hasValue(attendanceValue) ? `${attendanceValue}%` : "—"}
            iconKey="attendance"
          />
          <SummaryCard
            label="Avg. Performance"
            aria-label="Average Academic Performance"
            value={hasValue(academicValue) ? `${academicValue}%` : "—"}
            iconKey="academic"
          />
          <SummaryCard
            label="Total Classes"
            value={formatCount(summaryNumbers?.classes)}
            iconKey="classes"
          />
          <SummaryCard
            label="Reports Generated"
            value={formatCount(dashboard.data?.reports_generated ?? 0)}
            iconKey="reports"
          />
        </section>

        <section className={styles.reportsCard} aria-labelledby="reports-heading">
          <div className={styles.reportsHeader}>
            <h2 id="reports-heading" className={styles.reportsTitle}>Reports &amp; Analytics</h2>
            <Tabs
              hidePanel
              variant="pills"
              value={activeTab}
              onChange={setActiveTab}
              className={styles.tabs}
              tabs={[
                { id: "overview", label: "Overview", icon: LayoutGrid },
                { id: "students", label: "Student Reports", icon: Users },
                { id: "staff", label: "Staff Reports", icon: UserCheck },
                { id: "analytics", label: "School Analytics", icon: BarChart3 },
              ]}
            />
          </div>

          <div className={styles.reportsBody}>
            {activeTab === "overview" ? (
              <div className={styles.overviewTab}>
                {dashboard.loading ? (
                  <div className={styles.loadingContainer}>
                    <Spinner label="Loading dashboard..." />
                  </div>
                ) : null}
                {dashboard.error ? <ErrorBanner message={dashboard.error} /> : null}

                {!dashboard.loading && !dashboard.error ? (
                  <>
                    <div className={styles.overviewRowTop}>
                      <article className={[styles.panel, styles.panelWide].join(" ")}>
                        <div className={styles.panelHeader}>
                          <h3 className={styles.panelTitle}>Student Attendance Trend</h3>
                        </div>
                        <AttendanceTrendChart data={attendanceAnalytics?.monthly} height={236} />
                      </article>

                      <article className={styles.panel}>
                        <div className={styles.panelHeader}>
                          <h3 className={styles.panelTitle}>Class-wise Strength</h3>
                        </div>
                        <ClassStrengthChart
                          data={studentAnalytics?.by_class}
                          onViewAll={() => setActiveTab("analytics")}
                        />
                      </article>

                      <article className={styles.panel}>
                        <div className={styles.panelHeader}>
                          <h3 className={styles.panelTitle}>Report Shortcuts</h3>
                        </div>
                        <ReportShortcuts activeTab={activeTab} onTabChange={setActiveTab} />
                      </article>
                    </div>

                    <div className={styles.overviewRowBottom}>
                      <article className={styles.panel}>
                        <div className={styles.panelHeader}>
                          <h3 className={styles.panelTitle}>
                            Academic Performance <span className={styles.panelHint}>(Latest Exam)</span>
                          </h3>
                        </div>
                        <AcademicPerformanceDonut data={bands} height={172} />
                      </article>

                      <article className={styles.panel}>
                        <RecentReports
                          reports={dashboard.data?.recent_reports || EMPTY_LIST}
                          onViewAll={() => setActiveTab("students")}
                          onDownload={handleRecentReportDownload}
                        />
                      </article>
                    </div>
                  </>
                ) : null}
              </div>
            ) : null}

            {activeTab === "students" ? (
              <div className={styles.listTab}>
                <div className={styles.toolbar}>
                  <div className={styles.toolbarFields}>
                    <div className={styles.field}>
                      <label className={styles.fieldLabel} htmlFor="student-class">Class</label>
                      <Select
                        id="student-class"
                        className={styles.select}
                        value={classId}
                        onChange={(event) => setClassId(event.target.value)}
                        aria-label="Class"
                      >
                        <option value="">All classes</option>
                        {classes.data?.map((item) => (
                          <option key={item.class_id} value={item.class_id}>{item.name}</option>
                        ))}
                      </Select>
                    </div>

                    <div className={styles.field}>
                      <label className={styles.fieldLabel} htmlFor="student-exam">Examination</label>
                      <Select
                        id="student-exam"
                        className={styles.select}
                        value={examId}
                        onChange={(event) => setExamId(event.target.value)}
                        aria-label="Examination"
                      >
                        <option value="">All examinations</option>
                        {dashboard.data?.examinations?.map((exam, index) => (
                          <option
                            key={exam.exam_id ?? exam.examination_id ?? exam.id ?? index}
                            value={exam.exam_id ?? exam.examination_id ?? exam.id ?? exam.value}
                          >
                            {exam.name ?? exam.label}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className={styles.searchField}>
                      <label className={styles.visuallyHidden} htmlFor="student-search">Search students</label>
                      <Search className={styles.searchIcon} aria-hidden="true" />
                      <input
                        id="student-search"
                        type="search"
                        value={studentSearch}
                        onChange={(event) => setStudentSearch(event.target.value)}
                        placeholder="Search by name or admission no..."
                        aria-label="Search students"
                        className={styles.searchInput}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    className={styles.primaryButton}
                    onClick={generateStudentReport}
                    disabled={studentItems.length === 0}
                  >
                    <FileText aria-hidden="true" />
                    Generate Report
                  </button>
                </div>

                {studentReports.loading ? (
                  <div className={styles.loadingContainer}>
                    <Spinner label="Loading student reports..." />
                  </div>
                ) : null}

                {studentReports.error ? <ErrorBanner message={studentReports.error} /> : null}

                {!studentReports.loading && !studentReports.error && studentItems.length === 0 ? (
                  <Empty>
                    {studentSearch
                      ? "No students match that search."
                      : "No students found for the selected filters."}
                  </Empty>
                ) : null}

                {!studentReports.loading && !studentReports.error && studentItems.length > 0 ? (
                  <>
                    <div className={styles.tableWrapper}>
                      <table className={styles.dataTable} role="grid">
                        <thead>
                          <tr>
                            <th scope="col" className={styles.checkCell}>
                              <input
                                type="checkbox"
                                className={styles.checkbox}
                                checked={allStudentsSelected}
                                onChange={toggleAllStudents}
                                aria-label="Select all students"
                              />
                            </th>
                            {renderSortableHeader("Student", "name", studentSort, studentOrder, setStudentSort, setStudentOrder)}
                            {renderSortableHeader("Admission No", "admission_no", studentSort, studentOrder, setStudentSort, setStudentOrder)}
                            {renderSortableHeader("Class", "class", studentSort, studentOrder, setStudentSort, setStudentOrder)}
                            {renderSortableHeader("Gender", "gender", studentSort, studentOrder, setStudentSort, setStudentOrder)}
                            {renderSortableHeader("Attendance", "attendance", studentSort, studentOrder, setStudentSort, setStudentOrder)}
                            {renderSortableHeader("Academic Performance", "academic", studentSort, studentOrder, setStudentSort, setStudentOrder)}
                            <th scope="col" className={styles.actionHeader}>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {studentItems.map((student) => (
                            <StudentTableRow
                              key={student.student_id}
                              student={student}
                              onOpen={setOpenStudentId}
                              onDownload={handleStudentDownload}
                              selected={selectedStudents.includes(student.student_id)}
                              onToggle={toggleStudent}
                            />
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <Pagination
                      page={studentReports.data.page}
                      pageSize={studentReports.data.page_size}
                      total={studentReports.data.total}
                      onPageChange={setStudentPage}
                      onPageSizeChange={(size) => { setStudentPageSize(size); setStudentPage(1); }}
                      label="students"
                    />
                  </>
                ) : null}
              </div>
            ) : null}

            {activeTab === "staff" ? (
              <div className={styles.listTab}>
                <div className={styles.toolbar}>
                  <div className={styles.toolbarFields}>
                    <div className={styles.field}>
                      <label className={styles.fieldLabel} htmlFor="staff-designation">Designation</label>
                      <Select
                        id="staff-designation"
                        className={styles.select}
                        value={staffDesignation}
                        onChange={(event) => setStaffDesignation(event.target.value)}
                        aria-label="Designation"
                      >
                        <option value="">All designations</option>
                        {designationOptions.map((option) => (
                          <option key={option.value} value={option.value}>{option.value}</option>
                        ))}
                      </Select>
                    </div>

                    <div className={styles.searchField}>
                      <label className={styles.visuallyHidden} htmlFor="staff-search">Search staff</label>
                      <Search className={styles.searchIcon} aria-hidden="true" />
                      <input
                        id="staff-search"
                        type="search"
                        value={staffSearch}
                        onChange={(event) => setStaffSearch(event.target.value)}
                        placeholder="Search by name, designation, phone..."
                        aria-label="Search staff"
                        className={styles.searchInput}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    className={styles.primaryButton}
                    onClick={generateStaffReport}
                    disabled={staffItems.length === 0}
                  >
                    <FileText aria-hidden="true" />
                    Generate Report
                  </button>
                </div>

                {staffReports.loading ? (
                  <div className={styles.loadingContainer}>
                    <Spinner label="Loading staff reports..." />
                  </div>
                ) : null}

                {staffReports.error ? <ErrorBanner message={staffReports.error} /> : null}

                {!staffReports.loading && !staffReports.error && staffItems.length === 0 ? (
                  <Empty>
                    {staffSearch
                      ? "No staff match that search."
                      : "No staff found for the selected filters."}
                  </Empty>
                ) : null}

                {!staffReports.loading && !staffReports.error && staffItems.length > 0 ? (
                  <>
                    <div className={styles.tableWrapper}>
                      <table className={styles.dataTable} role="grid">
                        <thead>
                          <tr>
                            <th scope="col" className={styles.checkCell}>
                              <input
                                type="checkbox"
                                className={styles.checkbox}
                                checked={allStaffSelected}
                                onChange={toggleAllStaff}
                                aria-label="Select all staff"
                              />
                            </th>
                            {renderSortableHeader("Staff Name", "name", staffSort, staffOrder, setStaffSort, setStaffOrder)}
                            {renderSortableHeader("Designation", "designation", staffSort, staffOrder, setStaffSort, setStaffOrder)}
                            {renderSortableHeader("Contact", "phone", staffSort, staffOrder, setStaffSort, setStaffOrder)}
                            {renderSortableHeader("Attendance", "attendance", staffSort, staffOrder, setStaffSort, setStaffOrder)}
                            {renderSortableHeader("Salary Status", "salary", staffSort, staffOrder, setStaffSort, setStaffOrder)}
                            <th scope="col" className={styles.actionHeader}>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {staffItems.map((staff) => (
                            <StaffTableRow
                              key={staff.staff_id}
                              staff={staff}
                              onOpen={setOpenStaffId}
                              onDownload={handleStaffDownload}
                              selected={selectedStaff.includes(staff.staff_id)}
                              onToggle={toggleStaff}
                            />
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <Pagination
                      page={staffReports.data.page}
                      pageSize={staffReports.data.page_size}
                      total={staffReports.data.total}
                      onPageChange={setStaffPage}
                      onPageSizeChange={(size) => { setStaffPageSize(size); setStaffPage(1); }}
                      label="staff"
                    />
                  </>
                ) : null}
              </div>
            ) : null}

            {activeTab === "analytics" ? (
              <div className={styles.analyticsTab}>
                {dashboard.loading ? (
                  <div className={styles.loadingContainer}>
                    <Spinner label="Loading analytics..." />
                  </div>
                ) : null}
                {dashboard.error ? <ErrorBanner message={dashboard.error} /> : null}

                {!dashboard.loading && !dashboard.error ? (
                  <div className={styles.analyticsGrid}>
                    <article className={styles.analyticsCard}>
                      <div className={styles.analyticsHead}>
                        <h3>Student Distribution</h3>
                        <a href="/admin/students">View in Students module →</a>
                      </div>
                      <dl className={styles.statList}>
                        <div>
                          <dt>Total students</dt>
                          <dd>{formatCount(dashboard.data?.students)}</dd>
                        </div>
                        <div>
                          <dt>Classes</dt>
                          <dd>{formatCount(dashboard.data?.classes)}</dd>
                        </div>
                      </dl>
                      {studentAnalytics?.by_class?.length ? (
                        <table className={styles.miniTable}>
                          <thead>
                            <tr><th scope="col">Class</th><th scope="col">Students</th></tr>
                          </thead>
                          <tbody>
                            {sortedClasses(studentAnalytics.by_class).map((row, index) => (
                              <tr key={row.class_id ?? index}>
                                <td>{row.class_name || "—"}</td>
                                <td>{formatCount(row.students ?? row.student_count)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : null}
                      {studentAnalytics?.gender?.length ? (
                        <ul className={styles.chipList}>
                          {studentAnalytics.gender.map((row) => (
                            <li key={row.gender ?? row.value}>
                              <Pill tone="mute">
                                {capitalize(row.gender ?? row.value)}: {formatCount(row.count)}
                              </Pill>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </article>

                    <article className={styles.analyticsCard}>
                      <div className={styles.analyticsHead}>
                        <h3>Attendance Trends</h3>
                        <a href="/admin/attendance">View in Attendance module →</a>
                      </div>
                      <dl className={styles.statList}>
                        <div>
                          <dt>Average attendance</dt>
                          <dd>{hasValue(attendanceValue) ? `${attendanceValue}%` : "—"}</dd>
                        </div>
                        <div>
                          <dt>Marked days</dt>
                          <dd>{formatCount(attendanceAnalytics?.monthly?.length)} months</dd>
                        </div>
                      </dl>
                      {attendanceAnalytics?.monthly?.length ? (
                        <table className={styles.miniTable}>
                          <thead>
                            <tr><th scope="col">Month</th><th scope="col">Attendance</th></tr>
                          </thead>
                          <tbody>
                            {attendanceAnalytics.monthly.map((row) => (
                              <tr key={row.month}>
                                <td>{formatMonth(row.month)}</td>
                                <td>{row.percentage !== null && row.percentage !== undefined ? `${row.percentage}%` : "No records"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : null}
                    </article>

                    <article className={styles.analyticsCard}>
                      <div className={styles.analyticsHead}>
                        <h3>Academic Performance</h3>
                        <a href="/admin/exam-results">View in Exam Results module →</a>
                      </div>
                      <dl className={styles.statList}>
                        <div>
                          <dt>School average</dt>
                          <dd>{hasValue(academicValue) ? `${academicValue}%` : "—"}</dd>
                        </div>
                        <div>
                          <dt>Classes assessed</dt>
                          <dd>{formatCount(academicAnalytics?.by_class?.length)}</dd>
                        </div>
                      </dl>
                      {academicAnalytics?.by_class?.length ? (
                        <table className={styles.miniTable}>
                          <thead>
                            <tr>
                              <th scope="col">Class</th>
                              <th scope="col">Students</th>
                              <th scope="col">Average</th>
                            </tr>
                          </thead>
                          <tbody>
                            {sortedClasses(academicAnalytics.by_class).map((row, index) => (
                              <tr key={row.class_id ?? index}>
                                <td>{row.class_name || "—"}</td>
                                <td>{formatCount(row.students_assessed)}</td>
                                <td>{row.percentage !== null && row.percentage !== undefined ? `${row.percentage}%` : "No records"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : null}
                    </article>

                    <article className={styles.analyticsCard}>
                      <div className={styles.analyticsHead}>
                        <h3>Staff Distribution</h3>
                        <a href="/admin/staff">View in Staff module →</a>
                      </div>
                      <dl className={styles.statList}>
                        <div>
                          <dt>Total staff</dt>
                          <dd>{formatCount(staffAnalytics?.total ?? dashboard.data?.staff)}</dd>
                        </div>
                        <div>
                          <dt>Active staff</dt>
                          <dd>{formatCount(staffAnalytics?.active)}</dd>
                        </div>
                      </dl>
                      {designationOptions.length ? (
                        <ul className={styles.chipList}>
                          {designationOptions.map((row) => (
                            <li key={row.value}>
                              <Pill tone="mute">{row.value}: {formatCount(row.count)}</Pill>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </article>

                    <article className={styles.analyticsCard}>
                      <div className={styles.analyticsHead}>
                        <h3>Financial Summary</h3>
                        <a href="/admin/accounts">View in Accounts module →</a>
                      </div>
                      <dl className={styles.statList}>
                        <div>
                          <dt>Fees recorded</dt>
                          <dd>₹{formatAmount(financial?.fees?.total_recorded ?? 0)}</dd>
                        </div>
                        <div>
                          <dt>Fee payments</dt>
                          <dd>{formatCount(financial?.fees?.payments_count)}</dd>
                        </div>
                        <div>
                          <dt>Payroll recorded</dt>
                          <dd>₹{formatAmount(financial?.payroll?.total_recorded ?? 0)}</dd>
                        </div>
                        <div>
                          <dt>Payroll payments</dt>
                          <dd>{formatCount(financial?.payroll?.payments_count)}</dd>
                        </div>
                      </dl>
                    </article>

                    {!studentAnalytics && !attendanceAnalytics && !academicAnalytics && !staffAnalytics && !financial ? (
                      <Empty>
                        No analytics data available for the selected filters.
                      </Empty>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>

        {openStudentId != null ? (
          <StudentReportDialog
            studentId={openStudentId}
            onClose={() => setOpenStudentId(null)}
            schoolName={schoolName}
            schoolLogoUrl={schoolLogoUrl}
            filterParams={filterParams}
          />
        ) : null}

        {openStaffId != null ? (
          <StaffReportDialog
            staffId={openStaffId}
            onClose={() => setOpenStaffId(null)}
            schoolName={schoolName}
            schoolLogoUrl={schoolLogoUrl}
            filterParams={filterParams}
          />
        ) : null}
      </div>
    </AdminShell>
  );
}
