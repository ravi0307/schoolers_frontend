import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Calendar, Edit, FileText, Send, ShieldCheck, RefreshCw } from "lucide-react";
import TeacherShell from "../../components/layout/TeacherShell";
import PageHeader from "../../components/ui/PageHeader";
import Tabs from "../../components/ui/Tabs";
import DataTable from "../../components/ui/DataTable";
import Pagination, { PAGE_SIZE, usePagination, useServerPagination } from "../../components/ui/Pagination";
import SideDrawer from "../../components/ui/SideDrawer";
import Skeleton from "../../components/ui/Skeleton";
import { Empty, ErrorBanner, Pill } from "../../components/ui/Primitives";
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
  { id: "overview", label: "Overview" },
  { id: "examinations", label: "Examinations" },
  { id: "corrections", label: "Corrections" },
  { id: "results", label: "Results & Analytics" },
];

const EMPTY_FILTERS = { year: "", period: "", type: "", class: "", subject: "", status: "" };
const KPI_ICONS = {
  upcoming: Calendar,
  pending_marks: Edit,
  drafts: FileText,
  submitted: Send,
  published: ShieldCheck,
  pending_corrections: RefreshCw,
};

const SUMMARY_CARDS = [
  { key: "upcoming", label: "Upcoming Exams", tone: "info" },
  { key: "pending_marks", label: "Pending Marks", tone: "warn" },
  { key: "drafts", label: "Draft", tone: "info" },
  { key: "submitted", label: "Submitted", tone: "success" },
  { key: "published", label: "Published", tone: "success" },
  { key: "pending_corrections", label: "Correction Requests", tone: "danger" },
];

const display = (value, fallback = "—") => (value == null || value === "" ? fallback : String(value));
const count = (value) => (value == null ? "—" : Number(value).toLocaleString());
const percent = (value) => (value == null ? "—" : `${Number(value).toFixed(1)}%`);

function workflowTone(status) {
  const key = String(status || "").toLowerCase();
  if (key === "published") return "ok";
  if (key === "submitted" || key === "locked") return "info";
  if (key === "draft") return "warn";
  return "mute";
}

function statusPillTone(status) {
  const key = String(status || "").toLowerCase();
  if (key === "published" || key === "submitted") return "ok";
  if (key === "draft") return "warn";
  if (key === "upcoming") return "info";
  if (key === "correction request" || key === "correction_request") return "danger";
  return "mute";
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
  const statusOptions = useMemo(() => {
    const valueOf = (row) => row.exam_status ?? row.status ?? row.workflow_status;
    const allSessions = examinationRows(allExamsData);
    const options = uniqueOptions(allSessions, valueOf, valueOf);
    if (filters.status && !options.some((o) => o.id === filters.status)) {
      options.push({ id: filters.status, label: filters.status });
    }
    return options;
  }, [allExamsData, filters.status]);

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
    const grades = distributionFromRows(items, "grade");
    return grades.length ? { title: "Grade distribution", rows: grades } : {
      title: "Result distribution",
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

  function renderAction(row, compact = false) {
    const action = sessionAction(row);
    return (
      <div className={styles.toolbar}>
        <button
          type="button"
          className="btn primary sm"
          onClick={() => {
            if (compact) setDetailExam(null);
            openSession(row);
          }}
        >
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
        <div className={styles.filterGrid}>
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
          <div className={styles.field}>
            <label htmlFor="marks-status">Examination Status</label>
            <select
              id="marks-status"
              value={filters.status}
              onChange={(event) => setFilters((prev) => ({ ...prev, status: event.target.value }))}
            >
              <option value="">All Statuses</option>
              {statusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </div>
        </div>
        <div className={styles.searchRow}>
          <div className={styles.field}>
            <label htmlFor="marks-search">Search</label>
            <input
              id="marks-search"
              className={styles.searchInput}
              type="search"
              value={search}
              placeholder="Search by examination, class or subject"
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <button
            type="button"
            className="btn ghost"
            onClick={() => { setFilters(EMPTY_FILTERS); setSearch(""); }}
          >
            Reset filters
          </button>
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
              {pagerValue.pageItems.map((row) => (
                <tr key={row.session_id}>
                  <td>
                    <strong>{display(row.examination_name)}</strong>
                    {row.exam_type && <div className={styles.muted}>{row.exam_type}</div>}
                    {row.academic_year && <div className={styles.muted}>{row.academic_year}</div>}
                  </td>
                  <td>{display(row.academic_period)}</td>
                  <td>{display(row.class_name)}</td>
                  <td>{display(row.subject_name)}</td>
                  <td className={styles.nowrap}>{row.exam_date ? formatDate(row.exam_date) : "—"}</td>
                  <td>
                    <Pill tone={statusPillTone(row.workflow_status)}>
                      {display(row.workflow_status)}
                    </Pill>
                  </td>
                  <td>
                    {compact ? (
                      <button type="button" className="btn primary sm" onClick={() => openSession(row)}>
                        {sessionAction(row)}
                      </button>
                    ) : (
                      <div className={styles.toolbar}>
                        <button
                          type="button"
                          className="btn primary sm"
                          onClick={() => {
                            setDetailExam(null);
                            openSession(row);
                          }}
                        >
                          {sessionAction(row)}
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
                        <button type="button" className="btn ghost sm" aria-label="More actions" onClick={() => setDetailExam(row)}>
                          ⋮
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </DataTable>
        <Pagination {...pagerValue} label="sessions" />
      </>
    );
  }

  function renderOverview() {
    return (
      <div className={styles.tabPanel}>
        <section className={styles.kpiGridWide} aria-label="Examination summary">
          {SUMMARY_CARDS.map(({ key, label, tone }) => {
            const Icon = KPI_ICONS[key] || Calendar;
            return (
              <article key={key} className={`${styles.kpiCard} ${styles.kpiAccent}`}>
                <span className={styles.kpiChip}>
                  <Icon size={18} strokeWidth={2} />
                </span>
                <span className={styles.kpiLabel}>{label}</span>
                <strong className={styles.kpiValue} data-tone={tone}>
                  {count(summary?.[key])}
                </strong>
              </article>
            );
          })}
        </section>
        {renderFilters()}
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <div>
              <h2 className={styles.panelTitle}>Examinations</h2>
              <p className={styles.panelSubtitle}>Open a session to enter marks or review its workflow.</p>
            </div>
            <button type="button" className="btn ghost sm" onClick={() => setActiveTab("examinations")}>
              View all examinations
            </button>
          </div>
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
    return (
      <div className={styles.tabPanel}>
        <section className={styles.kpiGrid} aria-label="Correction request summary">
          {[
            ["total", "Total Requests"],
            ["pending", "Pending"],
            ["approved", "Approved"],
            ["rejected", "Rejected"],
          ].map(([key, label]) => (
            <article key={key} className={`${styles.kpiCard} ${styles.kpiAccent}`}>
              <span className={styles.kpiLabel}>{label}</span>
              <strong className={styles.kpiValue}>{count(correctionCountsValue[key])}</strong>
            </article>
          ))}
        </section>
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <div>
              <h2 className={styles.panelTitle}>My correction requests</h2>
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
                      <th>Student</th>
                      <th>Examination</th>
                      <th>Subject</th>
                      <th>Previous</th>
                      <th>Requested</th>
                      <th>Reason</th>
                      <th>Date</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {correctionPager.pageItems.map((request) => (
                      <tr key={request.request_id}>
                        <td>{display(request.student_name || `Student #${request.student_id}`)}</td>
                        <td>{display(request.exam_name || request.examination_name)}</td>
                        <td>{display(request.subject_name)}</td>
                        <td>{display(request.previous_score ?? request.old_score)}</td>
                        <td>{display(request.requested_score ?? request.requested_grade_label)}</td>
                        <td>{display(request.reason)}</td>
                        <td className={styles.nowrap}>{request.created_at ? formatDateTime(request.created_at) : "—"}</td>
                        <td><Pill tone={request.status === "approved" ? "ok" : request.status === "rejected" ? "danger" : "warn"}>{display(request.status)}</Pill></td>
                        <td>
                          <button type="button" className="btn ghost sm" onClick={() => setDetailRequest(request)}>
                            View Details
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
                {allExamsLoading && <Skeleton lines={3} label="Loading examinations" />}
  {allExamsError && !allExamsLoading && (
    <div className={styles.errorBlock} role="alert">
      <span>{allExamsError}</span>
      <button type="button" className="btn ghost sm" onClick={refetchAllExams}>Retry</button>
    </div>
  )}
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

        {!selectedResultsExam && <Empty title="No accessible examination" description="Select an examination to see its results." />}
        {selectedResultsExam && (
          <>
            <ErrorBanner message={overviewError || listingError} />
            <section className={styles.kpiGrid} aria-label="Result summary">
              {[
                ["total_students", "Total Students", null],
                ["results_published", "Results Published", null],
                ["incomplete_results", "Incomplete Results", null],
                ["class_average", "Class Average", percent],
                ["highest_score", "Highest Score", percent],
              ].map(([key, label, formatter]) => (
                <article key={key} className={`${styles.kpiCard} ${styles.kpiAccent}`}>
                  <span className={styles.kpiLabel}>{label}</span>
                  <strong className={styles.kpiValue}>
                    {resultsOverview?.[key] == null ? "—" : formatter ? formatter(resultsOverview[key]) : count(resultsOverview[key])}
                  </strong>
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

  return (
    <TeacherShell>
      <div className={styles.page}>
        <PageHeader
          title="Marks & Examinations"
          subtitle="Manage examinations, enter marks, review requests and published results."
          badge={teacherLoading ? "Loading assignments" : undefined}
        />
        <ErrorBanner message={teachingLoadError || responsibilitiesError} />
        <Tabs tabs={TABS} value={activeTab} onChange={setActiveTab} renderPanel={renderPanel} className={styles.tabs} />
      </div>

      {detailExam && (
        <SideDrawer
          title={display(detailExam.name)}
          subtitle={display(detailExam.academic_period)}
          onClose={() => setDetailExam(null)}
        >
          <div className={styles.drawerStack}>
            <div className={styles.detailGrid}>
              {[
                ["Academic Year", display(detailExam.academic_year)],
                ["Examination Type", display(detailExam.exam_type)],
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
                      <tr key={row.session_id}>
                        <td>{display(row.class_name)} / {display(row.subject_name)}</td>
                        <td>{row.exam_date ? formatDate(row.exam_date) : "—"}</td>
                        <td className={styles.numeric}>{display(row.max_marks)}</td>
                        <td>{display(row.entered)} / {display(row.missing)}</td>
                        <td><Pill tone={workflowTone(row.workflow_status)}>{display(row.workflow_status)}</Pill></td>
                        <td>{renderAction(row)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </SideDrawer>
      )}

      {detailRequest && (
        <SideDrawer
          title="Correction request details"
          subtitle={`Request #${detailRequest.request_id}`}
          onClose={() => setDetailRequest(null)}
        >
          <div className={styles.drawerStack}>
            <div className={styles.detailGrid}>
              {[
                ["Student", display(detailRequest.student_name || `Student #${detailRequest.student_id}`)],
                ["Examination", display(detailRequest.exam_name || detailRequest.examination_name)],
                ["Subject", display(detailRequest.subject_name)],
                ["Exam Date", detailRequest.exam_date ? formatDate(detailRequest.exam_date) : "—"],
                ["Previous Marks", display(detailRequest.previous_score ?? detailRequest.old_score)],
                ["Requested Marks", display(detailRequest.requested_score ?? detailRequest.requested_grade_label)],
                ["Requested Date", detailRequest.created_at ? formatDateTime(detailRequest.created_at) : "—"],
                ["Status", display(detailRequest.status)],
              ].map(([label, value]) => (
                <div key={label} className={styles.detailItem}>
                  <span className={styles.detailLabel}>{label}</span>
                  <span className={styles.detailValue}>{value}</span>
                </div>
              ))}
            </div>
            <section>
              <h3 className={styles.sectionTitle}>Reason</h3>
              <p>{display(detailRequest.reason)}</p>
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
            <button type="button" className="btn ghost" onClick={() => refetchCorrections()}>Refresh requests</button>
          </div>
        </SideDrawer>
      )}

      {student && (
        <SideDrawer
          title={display(student.name)}
          subtitle={`Admission No. ${display(student.admission_no)}`}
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
        </SideDrawer>
      )}
    </TeacherShell>
  );
}
