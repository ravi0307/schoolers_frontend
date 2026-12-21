import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BarChart3,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  FileText,
  GraduationCap,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  TrendingUp,
  Trophy,
  Users,
  XCircle,
} from "lucide-react";
import TeacherShell from "../../components/layout/TeacherShell";
import Tabs from "../../components/ui/Tabs";
import DataTable from "../../components/ui/DataTable";
import Pagination, { PAGE_SIZE, usePagination, useServerPagination } from "../../components/ui/Pagination";
import RightDrawer from "../../components/ui/RightDrawer";
import Skeleton from "../../components/ui/Skeleton";
import { Empty, ErrorBanner, initials } from "../../components/ui/Primitives";
import { useApi } from "../../hooks/useApi";
import { useAuth } from "../../context/AuthContext";
import { useTeacherContext } from "../../context/TeacherContext";
import { useToast } from "../../context/ToastContext";
import * as academicsApi from "../../api/academics";
import * as marksApi from "../../api/marks";
import {
  asArray,
  catalogOptions,
  correctionAuditTrail,
  correctionCounts,
  distributionFromRows,
  downloadResultBlob,
  examinationRows,
  filterExaminationRows,
  formatDate,
  formatDateTime,
  sameId,
  sessionAction,
  uniqueOptions,
} from "../../utils/teacherPortal";
import styles from "./TeacherMarksRedesign.module.css";

const TABS = [
  { id: "overview", label: "Overview", icon: ClipboardList },
  { id: "examinations", label: "Examinations", icon: FileText },
  { id: "corrections", label: "Corrections", icon: RefreshCw },
  { id: "results", label: "Results & Analytics", icon: BarChart3 },
];

const EMPTY_FILTERS = { year: "", period: "", type: "", class: "", subject: "", status: "" };
const SUMMARY_CARDS = [
  { key: "upcoming", label: "Upcoming Exams", tone: "blue", icon: CalendarDays },
  { key: "pending_marks", label: "Pending Marks", tone: "amber", icon: Pencil },
  { key: "drafts", label: "Draft", tone: "purple", icon: FileText },
  { key: "submitted", label: "Submitted", tone: "green", icon: Send },
  { key: "published", label: "Published", tone: "teal", icon: ShieldCheck },
  { key: "pending_corrections", label: "Correction Requests", tone: "red", icon: RotateCcw },
];

const display = (value, fallback = "—") => (value == null || value === "" ? fallback : String(value));
const count = (value) => (value == null ? "—" : Number(value).toLocaleString());
const percent = (value) => (value == null ? "—" : `${Number(value).toFixed(1)}%`);

function statusBadgeTone(status) {
  const key = String(status || "").toLowerCase().replace(/\s+/g, "_");
  if (key === "published" || key === "submitted") return "green";
  if (key === "draft") return "purple";
  if (key === "pending_marks" || key === "pending") return "amber";
  if (key === "upcoming" || key === "in_progress") return "blue";
  if (key === "correction_request") return "red";
  return "grey";
}

function statusLabel(status) {
  const key = String(status || "").toLowerCase().replace(/_/g, " ");
  if (!key) return "—";
  return key.replace(/\b\w/g, (char) => char.toUpperCase());
}

function badgeClass(tone) {
  if (tone === "green") return styles.badgeGreen;
  if (tone === "red") return styles.badgeRed;
  if (tone === "blue") return styles.badgeBlue;
  if (tone === "purple") return styles.badgePurple;
  if (tone === "amber") return styles.badgeAmber;
  return styles.badgeGrey;
}

function markChange(request) {
  // A grade-only correction has no requested score. Number(null) is 0, which
  // would report a bogus score change that disagrees with the "A" shown in the
  // Requested Marks column, so treat an absent score as absent here too.
  const previous = request?.previous_score ?? request?.old_score;
  const requested = request?.requested_score;
  if (previous == null || requested == null) return "—";
  const prev = Number(previous);
  const next = Number(requested);
  if (!Number.isFinite(prev) || !Number.isFinite(next)) return "—";
  const delta = next - prev;
  return `${delta > 0 ? "+" : ""}${delta}`;
}

export default function TeacherMarksDashboard() {
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const { loading: teacherLoading, teachingLoadError, responsibilitiesError } = useTeacherContext();
  const [activeTab, setActiveTab] = useState("overview");
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [search, setSearch] = useState("");
  const [detailExam, setDetailExam] = useState(null);
  const [correctionStatus, setCorrectionStatus] = useState("");
  const [detailRequest, setDetailRequest] = useState(null);
  const [resultsExamId, setResultsExamId] = useState("");
  const [resultClass, setResultClass] = useState("");
  const [resultSubject, setResultSubject] = useState("");
  const [resultSearchInput, setResultSearchInput] = useState("");
  const [resultSearch, setResultSearch] = useState("");
  const [resultPage, setResultPage] = useState(1);
  const [student, setStudent] = useState(null);
  const [exporting, setExporting] = useState(false);

  const apiFilters = useMemo(() => ({
    year_id: filters.year || undefined,
    period_id: filters.period || undefined,
    type_id: filters.type || undefined,
    class_id: filters.class || undefined,
    subject_id: filters.subject || undefined,
    status: filters.status || undefined,
  }), [filters]);
  const filterKey = JSON.stringify(apiFilters);

  const {
    data: examData,
    loading: examsLoading,
    error: examsError,
    refetch: refetchExams,
  } = useApi(() => marksApi.teacherExaminations(apiFilters), [filterKey], {
    clearOnChange: true,
    clearOnError: true,
  });

  const { data: allExamsData, loading: allExamsLoading, error: allExamsError, refetch: refetchAllExams } = useApi(() => marksApi.teacherExaminations(), []);

  const { data: years } = useApi(() => academicsApi.listAcademicYears(), []);
  // The academic-period endpoint is year-scoped server-side. Until a teacher
  // picks a filter, use the school's active year so the period catalog still
  // reflects configured data instead of firing an invalid unscoped request.
  const periodYearId = useMemo(() => {
    if (filters.year) return filters.year;
    const yearRows = asArray(years);
    return (yearRows.find((year) => year.is_active !== false) || yearRows[0])?.year_id ?? null;
  }, [filters.year, years]);
  const { data: periods } = useApi(
    () => (periodYearId != null
      ? academicsApi.listAcademicPeriods(Number(periodYearId))
      : Promise.resolve([])),
    [periodYearId]
  );
  const { data: examTypes } = useApi(() => academicsApi.listExaminationTypes(), []);
  const { data: classes } = useApi(() => academicsApi.listClasses(), []);
  const { data: subjects } = useApi(() => academicsApi.listSubjects(), []);

  const sessionRows = useMemo(() => examinationRows(examData), [examData]);
  const visibleRows = useMemo(
    () => filterExaminationRows(sessionRows, apiFilters, search),
    [sessionRows, apiFilters, search]
  );
  const pager = usePagination(visibleRows, PAGE_SIZE);
  const summary = examData?.summary || null;

  const yearOptions = useMemo(() => catalogOptions(years, "year_id", ["name"]), [years]);
  const periodOptions = useMemo(() => catalogOptions(periods, "period_id", ["name"]), [periods]);
  const typeOptions = useMemo(() => catalogOptions(examTypes, "type_id", ["name"]), [examTypes]);
  const classOptions = useMemo(() => catalogOptions(classes, "class_id", ["name", "class_name"]), [classes]);
  const subjectOptions = useMemo(() => catalogOptions(subjects, "subject_id", ["name", "subject_name"]), [subjects]);

  const { data: correctionRequests, error: correctionsError, refetch: refetchCorrections } = useApi(
    () => marksApi.listMarkCorrectionRequests(),
    []
  );
  const correctionCountsValue = useMemo(() => correctionCounts(correctionRequests), [correctionRequests]);
  const visibleCorrections = useMemo(
    () => asArray(correctionRequests).filter(
      (request) => !correctionStatus || String(request.status) === correctionStatus
    ),
    [correctionRequests, correctionStatus]
  );
  const correctionPager = usePagination(visibleCorrections, PAGE_SIZE);

  const accessibleExams = useMemo(
    () => asArray(allExamsData?.examinations).filter((exam) => asArray(exam.sessions).length),
    [allExamsData]
  );
  const resultClassOptions = useMemo(
    () => uniqueOptions(
      accessibleExams.flatMap((exam) => asArray(exam.sessions)),
      (row) => row.class_id,
      (row) => row.class_name || `Class #${row.class_id}`
    ),
    [accessibleExams]
  );
  const resultSubjectOptions = useMemo(
    () => uniqueOptions(
      accessibleExams.flatMap((exam) => asArray(exam.sessions)),
      (row) => row.subject_id,
      (row) => row.subject_name || `Subject #${row.subject_id}`
    ),
    [accessibleExams]
  );

  useEffect(() => {
    if (!accessibleExams.length) {
      setResultsExamId("");
      return;
    }
    if (!accessibleExams.some((exam) => sameId(exam.exam_id, resultsExamId))) {
      const preferred = accessibleExams.find((exam) => exam.status === "published") || accessibleExams[0];
      setResultsExamId(String(preferred.exam_id));
    }
  }, [accessibleExams, resultsExamId]);

  useEffect(() => {
    setStudent(null);
    setResultPage(1);
  }, [resultsExamId, resultClass, resultSubject, resultSearch]);

  const selectedResultsExam = accessibleExams.find((exam) => sameId(exam.exam_id, resultsExamId)) || null;

  const { data: resultsOverview, error: overviewError } = useApi(
    () => (resultsExamId
      ? marksApi.examResultsOverview(resultsExamId, user?.schoolId)
      : Promise.resolve(null)),
    [resultsExamId, user?.schoolId],
    { clearOnChange: true, clearOnError: true }
  );

  const listingParams = useMemo(() => ({
    page: resultPage,
    page_size: PAGE_SIZE,
    class_id: resultClass || undefined,
    subject_id: resultSubject || undefined,
    search: resultSearch || undefined,
    result_status: "published",
  }), [resultPage, resultClass, resultSubject, resultSearch]);
  const listingKey = JSON.stringify(listingParams);

  const { data: resultsListing, loading: listingLoading, error: listingError } = useApi(
    () => (resultsExamId ? marksApi.examResultsListing(resultsExamId, listingParams) : Promise.resolve(null)),
    [resultsExamId, listingKey],
    { clearOnChange: true, clearOnError: true }
  );
  const resultsPager = useServerPagination({
    page: resultPage,
    setPage: setResultPage,
    items: resultsListing?.items,
    total: resultsListing?.total ?? 0,
    resetKey: `${resultsExamId}:${resultClass}:${resultSubject}:${resultSearch}`,
  });

  const { data: studentDetail, error: studentDetailError } = useApi(
    () => (student && resultsExamId
      ? marksApi.examResultsStudentDetail(resultsExamId, student.student_id, user?.schoolId)
      : Promise.resolve(null)),
    [resultsExamId, student?.student_id, user?.schoolId]
  );
  const { data: studentHistory, error: historyError } = useApi(
    () => (student ? marksApi.examResultsHistory(student.student_id, user?.schoolId) : Promise.resolve(null)),
    [student?.student_id, user?.schoolId]
  );

  const distribution = useMemo(() => {
    const items = asArray(resultsListing?.items);
    const total = resultsListing?.total ?? 0;
    const isPartial = items.length < total;
    const grades = distributionFromRows(items, "grade");
    return grades.length ? { title: `Grade distribution${isPartial ? " (This page)" : ""}`, rows: grades } : {
      title: `Result distribution ${isPartial ? "(This page)" : ""}`,
      rows: distributionFromRows(items, "result_status"),
    };
  }, [resultsListing]);

  function openSession(row) {
    const action = sessionAction(row);
    if (action === "View Results") {
      setResultsExamId(String(row.exam_id));
      setDetailExam(null);
      setActiveTab("results");
      return;
    }
    navigate(`/teacher/academics/marks/entry/${row.session_id}`);
  }

  function actionIcon(action) {
    if (action === "View Results") return BarChart3;
    if (action === "Review Submission") return Eye;
    return Pencil;
  }

  function renderAction(row, compact = false) {
    const action = sessionAction(row);
    const Icon = actionIcon(action);
    return (
      <div className={styles.toolbar}>
        <button
          type="button"
          className={styles.rowAction}
          onClick={() => {
            if (compact) setDetailExam(null);
            openSession(row);
          }}
        >
          <Icon size={14} className={styles.rowActionIcon} aria-hidden="true" />
          {action}
        </button>
        {Number(row.pending_corrections) > 0 && (
          <button
            type="button"
            className="btn ghost sm"
            onClick={() => {
              setDetailExam(null);
              setActiveTab("corrections");
            }}
          >
            View Corrections
          </button>
        )}
      </div>
    );
  }

  function renderFilters() {
    return (
      <section className={styles.panel} aria-label="Examination filters">
        <div className={styles.filterBar}>
          <div className={styles.field}>
            <label htmlFor="marks-year">Academic Year</label>
            <select
              id="marks-year"
              value={filters.year}
              onChange={(event) => setFilters((prev) => ({ ...prev, year: event.target.value, period: "" }))}
            >
              <option value="">All Years</option>
              {yearOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="marks-period">Academic Period</label>
            <select
              id="marks-period"
              value={filters.period}
              onChange={(event) => setFilters((prev) => ({ ...prev, period: event.target.value }))}
            >
              <option value="">All Periods</option>
              {periodOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="marks-type">Examination Type</label>
            <select
              id="marks-type"
              value={filters.type}
              onChange={(event) => setFilters((prev) => ({ ...prev, type: event.target.value }))}
            >
              <option value="">All Types</option>
              {typeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="marks-class">Class</label>
            <select
              id="marks-class"
              value={filters.class}
              onChange={(event) => setFilters((prev) => ({ ...prev, class: event.target.value }))}
            >
              <option value="">All Classes</option>
              {classOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="marks-subject">Subject</label>
            <select
              id="marks-subject"
              value={filters.subject}
              onChange={(event) => setFilters((prev) => ({ ...prev, subject: event.target.value }))}
            >
              <option value="">All Subjects</option>
              {subjectOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </div>
          <div className={styles.filterActions}>
            <button
              type="button"
              className="btn ghost"
              onClick={() => { setFilters(EMPTY_FILTERS); setSearch(""); }}
            >
              <RotateCcw size={16} aria-hidden="true" />
              Reset
            </button>
          </div>
        </div>
        <div className={styles.searchRow}>
          <div className={styles.searchField}>
            <Search size={16} aria-hidden="true" />
            <input
              className={styles.searchInput}
              type="search"
              value={search}
              placeholder="Search by examination, class or subject..."
              aria-label="Search examinations"
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        </div>
      </section>
    );
  }

  function renderRowsTable(rows, pagerValue, compact = false) {
    if (examsLoading) {
      return <div className={styles.skeletonList} role="status" aria-label="Loading examinations">
        {Array.from({ length: 5 }, (_, index) => <div key={index} className={styles.skeletonRow} />)}
      </div>;
    }
    if (examsError) {
      return <div className={styles.errorBlock} role="alert">
        <span>{examsError}</span>
        <button type="button" className="btn ghost sm" onClick={refetchExams}>Retry</button>
      </div>;
    }
    if (!rows.length) {
      return <Empty title="No examinations found" description="No sessions match the selected filters." />;
    }
    return (
      <>
        <DataTable label="Examination sessions">
          <table className={`${styles.table}${compact ? ` ${styles.denseTable}` : ""}`}>
            <thead>
              <tr>
                <th className={styles.indexCell}>#</th>
                <th>Examination</th>
                <th>Academic Period</th>
                <th>Class</th>
                <th>Subject</th>
                <th>Exam Date</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {pagerValue.pageItems.map((row, index) => {
                const action = sessionAction(row);
                const Icon = actionIcon(action);
                return (
                  <tr key={row.session_id}>
                    <td className={styles.indexCell}>{pagerValue.start + index + 1}</td>
                    <td>
                      <strong>{display(row.examination_name)}</strong>
                    </td>
                    <td>{display(row.academic_period)}</td>
                    <td>{display(row.class_name)}</td>
                    <td>{display(row.subject_name)}</td>
                    <td className={styles.nowrap}>
                      {row.exam_date ? (
                        <span className={styles.dateCell}>
                          <Calendar size={14} aria-hidden="true" />
                          {formatDate(row.exam_date)}
                        </span>
                      ) : "—"}
                    </td>
                    <td>
                      <span className={`${styles.badge} ${badgeClass(statusBadgeTone(row.workflow_status))}`}>
                        {statusLabel(row.workflow_status)}
                      </span>
                    </td>
                    <td>
                      {compact ? (
                        <button
                          type="button"
                          className={styles.rowAction}
                          onClick={() => openSession(row)}
                        >
                          <Icon size={14} className={styles.rowActionIcon} aria-hidden="true" />
                          {action}
                        </button>
                      ) : (
                        <div className={styles.toolbar}>
                          <button
                            type="button"
                            className={styles.rowAction}
                            onClick={() => {
                              setDetailExam(null);
                              openSession(row);
                            }}
                          >
                            <Icon size={14} className={styles.rowActionIcon} aria-hidden="true" />
                            {action}
                          </button>
                          <button
                            type="button"
                            className={styles.moreButton}
                            aria-label="More actions"
                            onClick={() => openExamDetails(row)}
                          >
                            ⋮
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </DataTable>
        <Pagination {...pagerValue} label="examinations" />
      </>
    );
  }

  // A table row is a flattened session, not an examination. The details drawer
  // needs the parent examination (title, sessions) plus the clicked session.
  function openExamDetails(row) {
    const exam = asArray(examData?.examinations ?? examData).find((item) =>
      sameId(item?.exam_id ?? item?.id, row?.exam_id)
    );
    // examinationRows treats the parent id as authoritative for every session.
    // The drawer's View Results action needs that id on each session row too.
    const examId = exam?.exam_id ?? exam?.id ?? row?.exam_id ?? null;
    setDetailExam({
      ...(exam || {}),
      exam_id: examId,
      sessions: asArray(exam?.sessions).map((session) => ({ ...session, exam_id: examId })),
      selectedSessionId: row?.session_id,
    });
  }

  // Refreshing the queue must also update the open request, otherwise the
  // drawer keeps rendering the stale object it captured when it was opened.
  async function refreshCorrectionHistory() {
    // Capture the id at click time so a late response cannot reopen a closed
    // drawer or overwrite a different request the teacher opened meanwhile.
    const requestedId = detailRequest?.request_id;
    try {
      const refreshed = await refetchCorrections();
      const updated = asArray(refreshed).find((item) => sameId(item?.request_id, requestedId));
      if (!updated) return;
      setDetailRequest((current) => (
        current != null && sameId(current.request_id, requestedId) ? updated : current
      ));
    } catch {
      // The list's ErrorBanner already surfaces the failure.
    }
  }

  function renderOverview() {
    return (
      <div className={styles.tabPanel}>
        <section className={styles.statGrid} aria-label="Examination summary">
          {SUMMARY_CARDS.map(({ key, label, tone, icon: Icon }) => (
            <article key={key} className={styles.statCard} data-tone={tone}>
              <span className={styles.statIcon}>
                <Icon size={18} strokeWidth={2.2} aria-hidden="true" />
              </span>
              <span className={styles.statBody}>
                <span className={styles.statLabel}>{label}</span>
                <strong className={styles.statValue}>{count(summary?.[key])}</strong>
              </span>
            </article>
          ))}
        </section>
        {renderFilters()}
        <section className={styles.panel}>
          {renderRowsTable(visibleRows, pager)}
        </section>
      </div>
    );
  }

  function renderExaminations() {
    return (
      <div className={styles.tabPanel}>
        {renderFilters()}
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <div>
              <h2 className={styles.panelTitle}>Examination sessions</h2>
              <p className={styles.panelSubtitle}>Actions follow the teacher scope and workflow returned by the server.</p>
            </div>
          </div>
          {renderRowsTable(visibleRows, pager)}
        </section>
      </div>
    );
  }

  function renderCorrections() {
    const cards = [
      { key: "total", label: "Total Requests", tone: "blue", icon: ClipboardList },
      { key: "approved", label: "Approved", tone: "green", icon: CheckCircle2 },
      { key: "rejected", label: "Rejected", tone: "red", icon: XCircle },
      { key: "pending", label: "Pending", tone: "amber", icon: RefreshCw },
    ];
    return (
      <div className={styles.tabPanel}>
        <section className={styles.statGrid} aria-label="Correction request summary">
          {cards.map(({ key, label, tone, icon: Icon }) => (
            <article key={key} className={styles.statCard} data-tone={tone}>
              <span className={styles.statIcon}>
                <Icon size={18} strokeWidth={2.2} aria-hidden="true" />
              </span>
              <span className={styles.statBody}>
                <span className={styles.statLabel}>{label}</span>
                <strong className={styles.statValue}>{count(correctionCountsValue[key])}</strong>
              </span>
            </article>
          ))}
        </section>
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <div>
              <h2 className={styles.panelTitle}>Correction Requests</h2>
              <p className={styles.panelSubtitle}>Teachers propose changes; an authorized admin decides them.</p>
            </div>
            <div className={styles.field}>
              <label htmlFor="correction-status">Status</label>
              <select
                id="correction-status"
                value={correctionStatus}
                onChange={(event) => setCorrectionStatus(event.target.value)}
              >
                <option value="">All statuses</option>
                {["pending", "approved", "rejected"].map((status) => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </select>
            </div>
          </div>
          <ErrorBanner message={correctionsError} />
          {!correctionsError && !visibleCorrections.length && (
            <Empty title="No correction requests" description="You have not requested any mark corrections." />
          )}
          {!!visibleCorrections.length && (
            <>
              <DataTable label="Correction requests">
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th className={styles.indexCell}>#</th>
                      <th>Student</th>
                      <th>Examination</th>
                      <th>Subject</th>
                      <th className={styles.numeric}>Previous Marks</th>
                      <th className={styles.numeric}>Requested Marks</th>
                      <th>Reason</th>
                      <th>Request Date</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {correctionPager.pageItems.map((request, index) => (
                      <tr key={request.request_id}>
                        <td className={styles.indexCell}>{correctionPager.start + index + 1}</td>
                        <td>
                          <div className={styles.studentCell}>
                            <span className={styles.avatar}>
                              {initials(request.student_name || "?")}
                            </span>
                            <span className={styles.studentNameWrap}>
                              <strong>{display(request.student_name || (request.student_id != null ? `Student #${request.student_id}` : `Mark #${request.mark_id}`))}</strong>
                              {request.admission_no && <span className={styles.muted}>{request.admission_no}</span>}
                            </span>
                          </div>
                        </td>
                        <td>{display(request.exam_name || request.examination_name)}</td>
                        <td>{display(request.subject_name)}</td>
                        <td className={styles.numeric}>{display(request.previous_score ?? request.old_score)}</td>
                        <td className={styles.numeric}>{display(request.requested_score ?? request.requested_grade_label)}</td>
                        <td className={styles.reasonCell}>{display(request.reason)}</td>
                        <td className={styles.nowrap}>{request.created_at ? formatDate(request.created_at) : "—"}</td>
                        <td>
                          <span className={`${styles.badge} ${badgeClass(
                            request.status === "approved" ? "green" : request.status === "rejected" ? "red" : "amber"
                          )}`}>
                            {statusLabel(request.status)}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className={styles.moreButton}
                            aria-label="View correction request"
                            onClick={() => setDetailRequest(request)}
                          >
                            <Eye size={16} aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </DataTable>
              <Pagination {...correctionPager} label="correction requests" />
            </>
          )}
        </section>
      </div>
    );
  }

  async function exportResults() {
    if (!resultsExamId || exporting) return;
    setExporting(true);
    try {
      const blob = await marksApi.exportExamResults(resultsExamId, {
        format: "csv",
        class_id: resultClass || undefined,
        subject_id: resultSubject || undefined,
        search: resultSearch || undefined,
        result_status: "published",
      });
      downloadResultBlob(`exam-results-${resultsExamId}.csv`, blob);
      toast("Results exported");
    } catch (error) {
      toast(error?.response?.data?.detail || "Could not export results");
    } finally {
      setExporting(false);
    }
  }

  async function downloadReportCard() {
    if (!student || !resultsExamId) return;
    try {
      const blob = await marksApi.examResultsReportCard(resultsExamId, student.student_id, user?.schoolId);
      downloadResultBlob(`report-card-${student.student_id}.pdf`, blob);
      toast("Report card downloaded");
    } catch (error) {
      toast(error?.response?.data?.detail || "Could not download the report card");
    }
  }

  function renderResults() {
    return (
      <div className={styles.tabPanel}>
        <section className={styles.panel}>
          <div className={styles.filterGrid}>
            <div className={styles.field}>
              <label htmlFor="results-exam">Examination</label>
              <select
                id="results-exam"
                value={resultsExamId}
                onChange={(event) => setResultsExamId(event.target.value)}
              >
                <option value="">Select examination</option>
                {accessibleExams.map((exam) => (
                  <option key={exam.exam_id} value={exam.exam_id}>{display(exam.name)}</option>
                ))}
              </select>
            </div>
            <div className={styles.field}>
              <label htmlFor="results-class">Class</label>
              <select id="results-class" value={resultClass} onChange={(event) => setResultClass(event.target.value)}>
                <option value="">All Classes</option>
                {resultClassOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </div>
            <div className={styles.field}>
              <label htmlFor="results-subject">Subject</label>
              <select id="results-subject" value={resultSubject} onChange={(event) => setResultSubject(event.target.value)}>
                <option value="">All Subjects</option>
                {resultSubjectOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </div>
            <div className={styles.field}>
              <label htmlFor="results-search">Search student</label>
              <input
                id="results-search"
                className={styles.searchInput}
                type="search"
                value={resultSearchInput}
                onChange={(event) => setResultSearchInput(event.target.value)}
              />
            </div>
            <div className={styles.field}>
              <span className={styles.kpiLabel}>&nbsp;</span>
              <div className={styles.toolbar}>
                <button type="button" className="btn ghost" onClick={() => { setResultSearch(resultSearchInput); setResultPage(1); }}>
                  Apply
                </button>
                <button type="button" className="btn ghost" disabled={exporting} onClick={exportResults}>
                  {exporting ? "Exporting…" : "Export CSV"}
                </button>
              </div>
            </div>
          </div>
        </section>

        {allExamsLoading && <Skeleton lines={3} label="Loading examinations" />}
        {allExamsError && !allExamsLoading && (
          <div className={styles.errorBlock} role="alert">
            <span>{allExamsError}</span>
            <button type="button" className="btn ghost sm" onClick={refetchAllExams}>Retry</button>
          </div>
        )}
        {!allExamsLoading && !allExamsError && !selectedResultsExam && (
          <Empty title="No accessible examination" description="Select an examination to see its results." />
        )}
        {selectedResultsExam && (
          <>
            <ErrorBanner message={overviewError || listingError} />
            <section className={styles.statGrid} aria-label="Result summary">
              {[
                ["total_students", "Total Students", Users, "blue", null],
                ["results_published", "Results Published", CheckCircle2, "green", null],
                ["incomplete_results", "Incomplete Results", Clock, "amber", null],
                ["class_average", "Class Average", TrendingUp, "blue", percent],
                ["highest_score", "Highest Score", Trophy, "teal", percent],
              ].map(([key, label, Icon, tone, formatter]) => (
                <article key={key} className={styles.statCard} data-tone={tone}>
                  <span className={styles.statIcon}>
                    <Icon size={18} strokeWidth={2.2} aria-hidden="true" />
                  </span>
                  <span className={styles.statBody}>
                    <span className={styles.statLabel}>{label}</span>
                    <strong className={styles.statValue}>
                      {resultsOverview?.[key] == null ? "—" : formatter ? formatter(resultsOverview[key]) : count(resultsOverview[key])}
                    </strong>
                  </span>
                </article>
              ))}
            </section>

            <section className={styles.panel}>
              <div className={styles.panelHeader}>
                <div>
                  <h2 className={styles.panelTitle}>Student results</h2>
                  <p className={styles.panelSubtitle}>Only published rows returned by the results API are shown.</p>
                </div>
              </div>
              {listingLoading && <Skeleton lines={5} label="Loading results" />}
              {!listingLoading && !asArray(resultsListing?.items).length && (
                <Empty title="No results" description="No published results match this selection." />
              )}
              {!!asArray(resultsListing?.items).length && (
                <>
                  <DataTable label="Student results">
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Student</th>
                          <th>Admission No.</th>
                          <th>Class</th>
                          <th className={styles.numeric}>Obtained</th>
                          <th className={styles.numeric}>Maximum</th>
                          <th className={styles.numeric}>Percentage</th>
                          <th>Grade</th>
                          <th>Result</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {resultsPager.pageItems.map((row) => (
                          <tr key={row.student_id}>
                            <td>{display(row.name)}</td>
                            <td>{display(row.admission_no)}</td>
                            <td>{display(row.class_name)}</td>
                            <td className={styles.numeric}>{display(row.marks_obtained)}</td>
                            <td className={styles.numeric}>{display(row.maximum_marks)}</td>
                            <td className={styles.numeric}>{percent(row.percentage)}</td>
                            <td>{display(row.grade)}</td>
                            <td>{display(row.result_status)}</td>
                            <td>
                              <button type="button" className="btn ghost sm" onClick={() => setStudent(row)}>
                                View Details
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </DataTable>
                  <Pagination {...resultsPager} label="students" />
                </>
              )}
            </section>

            {!!distribution.rows.length && (
              <section className={styles.panel}>
                <h2 className={styles.sectionTitle}>{distribution.title}</h2>
                <div className={styles.distributionList}>
                  {distribution.rows.map((item) => (
                    <div key={item.label} className={styles.distributionRow}>
                      <span>{item.label}</span>
                      <div className={styles.barTrack}>
                        <div className={styles.barFill} style={{ width: `${item.pct}%` }} />
                      </div>
                      <span className={styles.numeric}>{item.count}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    );
  }

  function renderPanel(activeTab) {
    if (activeTab === "examinations") return renderExaminations();
    if (activeTab === "corrections") return renderCorrections();
    if (activeTab === "results") return renderResults();
    return renderOverview();
  }

  function startEntry() {
    const target = visibleRows.find((row) => {
      const action = sessionAction(row);
      return action === "Enter Marks" || action === "Continue Draft";
    });
    if (target) {
      openSession(target);
      return;
    }
    setActiveTab("examinations");
  }

  return (
    <TeacherShell>
      <div className={styles.page}>
        <header className={styles.pageHeader}>
          <div className={styles.headerTitleWrap}>
            <span className={styles.headerIcon}>
              <GraduationCap size={26} strokeWidth={2} aria-hidden="true" />
            </span>
            <div>
              <h1 className={styles.pageTitle}>Marks &amp; Examinations</h1>
              <p className={styles.pageSubtitle}>
                Manage examinations, enter marks, review requests and published results.
              </p>
            </div>
          </div>
          <button type="button" className="btn primary" onClick={startEntry} disabled={teacherLoading}>
            <Plus size={16} aria-hidden="true" />
            Enter Marks
          </button>
        </header>
        <ErrorBanner message={teachingLoadError || responsibilitiesError} />
        <Tabs tabs={TABS} value={activeTab} onChange={setActiveTab} renderPanel={renderPanel} className={styles.tabs} />
      </div>

      {detailExam && (
        <RightDrawer open
          title={display(detailExam.name || detailExam.exam_name || detailExam.examination_name)}
          description={display(detailExam.academic_period || detailExam.period_name)}
          onClose={() => setDetailExam(null)}
        >
          <div className={styles.drawerStack}>
            <div className={styles.detailGrid}>
              {[
                ["Academic Year", display(detailExam.academic_year || detailExam.year_name)],
                ["Examination Type", display(detailExam.exam_type || detailExam.type_name)],
                ["Result Format", display(detailExam.result_format)],
                ["Pending Corrections", count(detailExam.pending_corrections)],
              ].map(([label, value]) => (
                <div key={label} className={styles.detailItem}>
                  <span className={styles.detailLabel}>{label}</span>
                  <span className={styles.detailValue}>{value}</span>
                </div>
              ))}
            </div>
            <section>
              <h3 className={styles.sectionTitle}>Sessions</h3>
              <div className={styles.tableScroll}>
                <table className={`${styles.table} ${styles.denseTable}`}>
                  <thead>
                    <tr>
                      <th>Class / Subject</th>
                      <th>Date</th>
                      <th className={styles.numeric}>Max</th>
                      <th>Entered / Missing</th>
                      <th>Workflow</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {asArray(detailExam.sessions).map((row) => (
                      <tr
                        key={row.session_id}
                        className={sameId(row.session_id, detailExam.selectedSessionId) ? styles.selectedRow : undefined}
                      >
                        <td>{display(row.class_name)} / {display(row.subject_name)}</td>
                        <td>{row.exam_date ? formatDate(row.exam_date) : "—"}</td>
                        <td className={styles.numeric}>{display(row.max_marks)}</td>
                        <td>{display(row.entered)} / {display(row.missing)}</td>
                        <td>
                          <span className={`${styles.badge} ${badgeClass(statusBadgeTone(row.workflow_status))}`}>
                            {statusLabel(row.workflow_status)}
                          </span>
                        </td>
                        <td>{renderAction(row)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </RightDrawer>
      )}

      {detailRequest && (
        <RightDrawer open
          title="Correction Request Details"
          description={`Request #${detailRequest.request_id}`}
          onClose={() => setDetailRequest(null)}
        >
          <div className={styles.drawerStack}>
            <div className={styles.requestStudent}>
              <span className={styles.requestAvatar}>
                {initials(detailRequest.student_name || "?")}
              </span>
              <div className={styles.studentNameWrap}>
                <strong className={styles.requestStudentName}>
                  {display(detailRequest.student_name || (detailRequest.student_id != null ? `Student #${detailRequest.student_id}` : `Mark #${detailRequest.mark_id}`))}
                </strong>
                <span className={styles.muted}>
                  Admission No.: {display(detailRequest.admission_no)}
                </span>
                <span className={styles.muted}>
                  Class: {display(detailRequest.class_name)}
                  {detailRequest.section ? ` | Section: ${detailRequest.section}` : ""}
                </span>
              </div>
              <span className={`${styles.badge} ${badgeClass(
                detailRequest.status === "approved" ? "green" : detailRequest.status === "rejected" ? "red" : "amber"
              )}`}>
                {statusLabel(detailRequest.status)}
              </span>
            </div>

            <div className={styles.requestMeta}>
              {[
                [CalendarDays, "Examination", detailRequest.exam_name || detailRequest.examination_name],
                [FileText, "Subject", detailRequest.subject_name],
                [Calendar, "Exam Date", detailRequest.exam_date ? formatDate(detailRequest.exam_date) : "—"],
              ].map(([Icon, label, value]) => (
                <div key={label} className={styles.requestMetaItem}>
                  <Icon size={18} className={styles.metaIcon} aria-hidden="true" />
                  <span className={styles.metaText}>
                    <span className={styles.metaLabel}>{label}</span>
                    <span className={styles.metaValue}>{display(value)}</span>
                  </span>
                </div>
              ))}
            </div>

            <section className={styles.requestSection}>
              <h3 className={styles.sectionTitle}>Marks Information</h3>
              <div className={styles.marksCompare}>
                <div className={styles.marksBox}>
                  <span className={styles.metaLabel}>Previous Marks</span>
                  <strong>{display(detailRequest.previous_score ?? detailRequest.old_score)}</strong>
                </div>
                <span className={styles.marksArrow} aria-hidden="true">→</span>
                <div className={`${styles.marksBox} ${styles.marksBoxNew}`}>
                  <span className={styles.metaLabel}>Requested Marks</span>
                  <strong>{display(detailRequest.requested_score ?? detailRequest.requested_grade_label)}</strong>
                </div>
                <div className={`${styles.marksBox} ${styles.marksBoxDelta}`}>
                  <span className={styles.metaLabel}>Change</span>
                  <strong>{markChange(detailRequest)}</strong>
                </div>
              </div>
            </section>

            <section className={styles.requestSection}>
              <h3 className={styles.sectionTitle}>Request Information</h3>
              <div className={styles.requestInfoList}>
                <div className={styles.requestInfoRow}>
                  <span className={styles.metaLabel}>Reason</span>
                  <span>{display(detailRequest.reason)}</span>
                </div>
                <div className={styles.requestInfoRow}>
                  <span className={styles.metaLabel}>Request Date</span>
                  <span>{detailRequest.created_at ? formatDateTime(detailRequest.created_at) : "—"}</span>
                </div>
                <div className={styles.requestInfoRow}>
                  <span className={styles.metaLabel}>Requested By</span>
                  <span>{display(detailRequest.requested_by_name || detailRequest.actor_name || "—")}</span>
                </div>
              </div>
            </section>

            {!!correctionAuditTrail(detailRequest).length && (
              <section>
                <h3 className={styles.sectionTitle}>Audit trail</h3>
                <ul className={styles.auditList}>
                  {correctionAuditTrail(detailRequest).map((entry, index) => (
                    <li key={entry.audit_id ?? index} className={styles.auditItem}>
                      <strong>{display(entry.action ?? entry.status ?? `Event ${index + 1}`)}</strong>
                      <span className={styles.auditMeta}>
                        {[entry.actor_name ?? entry.actor, entry.created_at ? formatDateTime(entry.created_at) : null]
                          .filter(Boolean).join(" · ") || "—"}
                      </span>
                      {entry.note && <span>{entry.note}</span>}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <div className={styles.notice}>
              Correction decisions are admin-only. This view is read-only for teachers.
            </div>
            <button type="button" className="btn ghost" onClick={refreshCorrectionHistory}>View full history</button>
          </div>
        </RightDrawer>
      )}

      {student && (
        <RightDrawer open
          title={display(student.name)}
          description={`Admission No. ${display(student.admission_no)}`}
          onClose={() => setStudent(null)}
          footer={<button type="button" className="btn ghost" onClick={downloadReportCard}>Download report card</button>}
        >
          <div className={styles.drawerStack}>
            <ErrorBanner message={studentDetailError || historyError} />
            <div className={styles.detailGrid}>
              {[
                ["Class", display(student.class_name ?? studentDetail?.class_name)],
                ["Examination", display(studentDetail?.exam_name || selectedResultsExam?.name)],
                ["Overall Percentage", percent(studentDetail?.overall?.percentage)],
                ["Overall Grade", display(studentDetail?.overall?.grade)],
                ["Subjects Counted", display(studentDetail?.overall?.subjects_counted)],
                ["Remarks", display(studentDetail?.remarks)],
              ].map(([label, value]) => (
                <div key={label} className={styles.detailItem}>
                  <span className={styles.detailLabel}>{label}</span>
                  <span className={styles.detailValue}>{value}</span>
                </div>
              ))}
            </div>
            {!!asArray(studentDetail?.subjects).length && (
              <section>
                <h3 className={styles.sectionTitle}>Subject-wise marks</h3>
                <div className={styles.tableScroll}>
                  <table className={`${styles.table} ${styles.denseTable}`}>
                    <thead>
                      <tr>
                        <th>Subject</th>
                        <th className={styles.numeric}>Score</th>
                        <th className={styles.numeric}>Maximum</th>
                        <th className={styles.numeric}>Percentage</th>
                        <th>Grade</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {studentDetail.subjects.map((row) => (
                        <tr key={row.subject_id}>
                          <td>{display(row.subject_name)}</td>
                          <td className={styles.numeric}>{display(row.score)}</td>
                          <td className={styles.numeric}>{display(row.max_marks)}</td>
                          <td className={styles.numeric}>{percent(row.percentage)}</td>
                          <td>{display(row.grade)}</td>
                          <td>{display(row.assessment_status)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
            <section>
              <h3 className={styles.sectionTitle}>History</h3>
              {!asArray(studentHistory?.history).length && <p className={styles.muted}>No history available.</p>}
              {!!asArray(studentHistory?.history).length && (
                <div className={styles.tableScroll}>
                  <table className={`${styles.table} ${styles.denseTable}`}>
                    <thead>
                      <tr><th>Examination</th><th>Year</th><th>Percentage</th><th>Grade</th><th>Status</th></tr>
                    </thead>
                    <tbody>
                      {studentHistory.history.map((row) => (
                        <tr key={row.exam_id}>
                          <td>{display(row.exam_name)}</td>
                          <td>{display(row.academic_year)}</td>
                          <td>{percent(row.overall_percentage)}</td>
                          <td>{display(row.overall_grade)}</td>
                          <td>{display(row.result_status)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </RightDrawer>
      )}
    </TeacherShell>
  );
}
