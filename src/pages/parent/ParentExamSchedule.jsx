import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CalendarX2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  ExternalLink,
  FileText,
  History,
  Info,
  ListChecks,
  MapPin,
  Megaphone,
  Printer,
  RotateCcw,
  Search,
  Timer,
  X,
} from "lucide-react";
import Card from "../../components/ui/Card";
import EmptyState from "../../components/ui/EmptyState";
import PageHeader from "../../components/ui/PageHeader";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import Skeleton from "../../components/ui/Skeleton";
import { ErrorBanner } from "../../components/ui/Primitives";
import { useParentContext } from "../../context/ParentContext";
import { useApi } from "../../hooks/useApi";
import * as academicsApi from "../../api/academics";
import * as marksApi from "../../api/marks";
import * as communicationApi from "../../api/communication";
import { announcementView, toLocalDate } from "../../utils/parentDashboard.js";
import {
  EXAM_STATUS_FILTERS,
  STATUS_LABELS,
  buildCalendarMonth,
  buildExamHistory,
  buildExamRows,
  buildExamScheduleCsv,
  buildPublishedResultsMap,
  buildScheduleUpdates,
  calendarWeekdays,
  collectExamInstructions,
  countdownLabel,
  filterExamRows,
  formatFullDate,
  monthLabel,
  shiftMonth,
  sortExamRows,
  statusTone,
  summarizeExamRows,
} from "../../utils/parentExamSchedule.js";
import {
  buildExamSchedulePdfModel,
  downloadExamSchedulePdf,
} from "../../utils/parentExamSchedulePdf.js";
import styles from "./ParentExamSchedule.module.css";

const EMPTY_LIST = [];
const PAGE_SIZE = 8;

const TONE_CLASS = {
  ok: styles.toneOk,
  info: styles.toneInfo,
  warn: styles.toneWarn,
  danger: styles.toneDanger,
  mute: styles.toneMute,
};

const DOT_CLASS = {
  ok: styles.dotOk,
  info: styles.dotInfo,
  warn: styles.dotWarn,
  danger: styles.dotDanger,
  mute: styles.dotMute,
};

const GENERAL_GUIDELINES = [
  "Arrive at least 15 minutes before the examination begins.",
  "Carry your school ID card to every examination.",
  "Bring the required stationery — blue/black pen, pencil, eraser and ruler.",
  "Follow the school examination guidelines and invigilator instructions.",
  "Use only permitted materials; electronic devices are not allowed.",
];

function subjectTileClass(subjectId) {
  const index = Math.abs(Number(subjectId) || 0) % 6;
  return styles[`tile${index}`];
}

function yearLabelFor(years, yearId) {
  const year = (years || []).find((item) => String(item.year_id) === String(yearId));
  return year?.name || "";
}

function StatusPill({ status, label }) {
  return (
    <span className={`${styles.statusPill} ${TONE_CLASS[statusTone(status)]}`.trim()}>
      {label || STATUS_LABELS[status] || "Upcoming"}
    </span>
  );
}

function DetailRow({ icon: Icon, label, value }) {
  if (value == null || value === "") return null;
  return (
    <div className={styles.detailRow}>
      <span className={styles.detailIcon} aria-hidden="true">
        <Icon />
      </span>
      <span className={styles.detailCopy}>
        <span className={styles.detailLabel}>{label}</span>
        <span className={styles.detailValue}>{value}</span>
      </span>
    </div>
  );
}

function DetailsDrawer({ row, onClose, onPrint, onDownloadCsv }) {
  const panelRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement;
    const focusable = () =>
      Array.from(
        panelRef.current?.querySelectorAll(
          'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
        ) || []
      );
    const onKeyDown = (event) => {
      if (event.key === "Escape") closeRef.current();
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) {
        event.preventDefault();
      } else if (event.shiftKey && document.activeElement === items[0]) {
        event.preventDefault();
        items.at(-1).focus();
      } else if (!event.shiftKey && document.activeElement === items.at(-1)) {
        event.preventDefault();
        items[0].focus();
      }
    };
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    focusable()[0]?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      if (previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) {
        previouslyFocused.focus();
      }
    };
  }, []);

  if (!row) return null;

  const materials = Array.isArray(row.requiredMaterials)
    ? row.requiredMaterials.filter(Boolean)
    : row.requiredMaterials
      ? [row.requiredMaterials]
      : [];

  return (
    <div
      className={styles.drawerOverlay}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        ref={panelRef}
        className={styles.drawerPanel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="exam-drawer-title"
      >
        <header className={styles.drawerHead}>
          <div className={styles.drawerHeadCopy}>
            <p className={styles.drawerEyebrow}>{row.examName}</p>
            <h2 id="exam-drawer-title" className={styles.drawerTitle}>
              {row.subjectName}
            </h2>
            <div className={styles.drawerBadges}>
              <StatusPill status={row.status} />
              {row.rescheduled && (
                <span className={`${styles.statusPill} ${styles.toneWarn}`.trim()}>Rescheduled</span>
              )}
              {row.examStatus && row.examStatus !== "published" && (
                <span className={`${styles.statusPill} ${styles.toneMute}`.trim()}>
                  {row.examStatus === "cancelled" ? "Examination cancelled" : "Draft schedule"}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            className={styles.iconButton}
            onClick={onClose}
            aria-label="Close examination details"
          >
            <X aria-hidden="true" />
          </button>
        </header>

        <div className={styles.drawerBody}>
          <dl className={styles.detailList}>
            <DetailRow icon={FileText} label="Examination" value={row.examName} />
            <DetailRow icon={BookOpen} label="Subject" value={row.subjectName} />
            <DetailRow icon={CalendarDays} label="Date" value={row.fullDateLabel} />
            {row.reportingTime && (
              <DetailRow icon={Clock3} label="Reporting time" value={row.reportingTime} />
            )}
            <DetailRow icon={Clock3} label="Time" value={row.timeLabel} />
            <DetailRow icon={Timer} label="Duration" value={row.durationLabel} />
            <DetailRow
              icon={Award}
              label="Maximum marks"
              value={row.maxMarks != null ? String(row.maxMarks) : ""}
            />
            <DetailRow icon={MapPin} label="Venue" value={row.venue} />
            <DetailRow
              icon={Info}
              label="Schedule status"
              value={row.rescheduled ? "Rescheduled" : STATUS_LABELS[row.status]}
            />
          </dl>

          {row.instructions && (
            <section className={styles.drawerSection}>
              <h3 className={styles.drawerSectionTitle}>
                <Info aria-hidden="true" />
                Examination instructions
              </h3>
              <p className={styles.drawerNote}>{row.instructions}</p>
            </section>
          )}

          {materials.length > 0 && (
            <section className={styles.drawerSection}>
              <h3 className={styles.drawerSectionTitle}>
                <ListChecks aria-hidden="true" />
                Required materials
              </h3>
              <ul className={styles.materialList}>
                {materials.map((item) => (
                  <li key={item}>
                    <CheckCircle2 aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {!row.instructions && !materials.length && (
            <p className={styles.drawerHint}>
              The school has not published additional instructions or required materials for this
              examination. General examination guidelines apply.
            </p>
          )}
        </div>

        <footer className={styles.drawerFoot}>
          <button type="button" className={styles.secondaryButton} onClick={onDownloadCsv}>
            <Download className={styles.btnIcon} aria-hidden="true" />
            Download CSV
          </button>
          <button type="button" className={styles.primaryButton} onClick={onPrint}>
            <Printer className={styles.btnIcon} aria-hidden="true" />
            Print Schedule
          </button>
        </footer>
      </aside>
    </div>
  );
}

export default function ParentExamSchedule() {
  const { selectedChild, loading: parentLoading, error: parentError } = useParentContext();
  const studentId = selectedChild?.student_id;
  const classId = selectedChild?.class_id;
  const schoolId = selectedChild?.school_id;

  const [now, setNow] = useState(() => new Date());
  const [yearId, setYearId] = useState("");
  const [periodId, setPeriodId] = useState("");
  const [examId, setExamId] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [sortDirection, setSortDirection] = useState("asc");
  const [viewMode, setViewMode] = useState("list");
  const [selectedDateKey, setSelectedDateKey] = useState("");
  const [calendarCursor, setCalendarCursor] = useState(() => {
    const base = new Date();
    return { year: base.getFullYear(), month: base.getMonth() };
  });
  const calendarInitialised = useRef(false);
  const [activeSession, setActiveSession] = useState(null);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [downloadError, setDownloadError] = useState(null);

  useEffect(() => {
    let timeout;
    function tick() {
      const current = new Date();
      setNow(current);
      timeout = window.setTimeout(tick, 60_000 - (current.getTime() % 60_000));
    }
    tick();
    return () => window.clearTimeout(timeout);
  }, []);

  const yearsQuery = useApi(() => academicsApi.listAcademicYears(), []);
  const periodsQuery = useApi(
    async () =>
      yearId ? { yearId, options: await academicsApi.listAcademicPeriods(Number(yearId)) } : null,
    [yearId]
  );
  const examsQuery = useApi(
    async () =>
      yearId ? { yearId, options: await academicsApi.listExaminations(Number(yearId)) } : null,
    [yearId]
  );
  const timetableQuery = useApi(
    () =>
      classId
        ? academicsApi.examinationTimetable({
            class_id: Number(classId),
            year_id: yearId ? Number(yearId) : undefined,
          })
        : Promise.resolve(EMPTY_LIST),
    [classId, yearId]
  );
  const historyQuery = useApi(
    () =>
      studentId && schoolId
        ? marksApi.examResultsHistory(studentId, schoolId)
        : Promise.resolve(null),
    [studentId, schoolId]
  );
  const broadcastsQuery = useApi(() => communicationApi.listBroadcasts(), []);

  const years = yearsQuery.data || EMPTY_LIST;
  const periods = (periodsQuery.data?.yearId === yearId ? periodsQuery.data.options : null) || EMPTY_LIST;
  const yearExams = (examsQuery.data?.yearId === yearId ? examsQuery.data.options : null) || EMPTY_LIST;

  const defaultYearId = useMemo(() => {
    const active = years.find((year) => year.is_active) || years[0];
    return active ? String(active.year_id) : "";
  }, [years]);

  useEffect(() => {
    if (!yearId && defaultYearId) setYearId(defaultYearId);
  }, [yearId, defaultYearId]);

  const examinationOptions = useMemo(() => {
    if (!periodId) return yearExams;
    return yearExams.filter((exam) => String(exam.period_id) === String(periodId));
  }, [yearExams, periodId]);

  useEffect(() => {
    if (examId && !examinationOptions.some((exam) => String(exam.exam_id) === examId)) {
      setExamId("");
    }
  }, [examId, examinationOptions]);

  useEffect(() => {
    setActiveSession(null);
  }, [studentId]);

  const rows = useMemo(
    () =>
      buildExamRows({
        sessions: timetableQuery.data || EMPTY_LIST,
        examinations: yearExams,
        now,
      }),
    [timetableQuery.data, yearExams, now, classId]
  );

  const scopedRows = useMemo(
    () => filterExamRows(rows, { periodId, examId }),
    [rows, periodId, examId]
  );
  const validScopedRows = classId && scopedRows.every((row) => row.className === selectedChild?.class_name) ? scopedRows : EMPTY_LIST;
  const visibleRows = useMemo(
    () => filterExamRows(scopedRows, { status: statusFilter, search }),
    [scopedRows, statusFilter, search]
  );
  const sortedRows = useMemo(
    () => sortExamRows(visibleRows, sortDirection),
    [visibleRows, sortDirection]
  );

  const summary = useMemo(() => summarizeExamRows(validScopedRows, now), [validScopedRows, now]);
  const publishedByExamId = useMemo(
    () => buildPublishedResultsMap(historyQuery.data?.student_id === studentId && historyQuery.data?.school_id === schoolId ? historyQuery.data : null),
    [historyQuery.data, studentId, schoolId]
  );
  const historyRows = useMemo(
    () => buildExamHistory(validScopedRows, publishedByExamId),
    [validScopedRows, publishedByExamId]
  );
  const scheduleUpdates = useMemo(() => buildScheduleUpdates(validScopedRows), [validScopedRows]);
  const configuredInstructions = useMemo(
    () => collectExamInstructions(validScopedRows),
    [validScopedRows]
  );
  const announcements = useMemo(
    () => (broadcastsQuery.data || EMPTY_LIST).map(announcementView),
    [broadcastsQuery.data]
  );

  const calendar = useMemo(
    () =>
      buildCalendarMonth({
        year: calendarCursor.year,
        month: calendarCursor.month,
        rows: validScopedRows,
        now,
      }),
    [calendarCursor, validScopedRows, now]
  );
  const selectedCell = useMemo(
    () => calendar.weeks.flat().find((cell) => cell.dateKey === selectedDateKey) || null,
    [calendar, selectedDateKey]
  );

  // Start the calendar on the month of the next examination, once the data
  // arrives. Later month navigation is never reset by filter changes.
  useEffect(() => {
    if (calendarInitialised.current) return;
    const target = summary.next?.dateKey;
    if (!target) return;
    const date = toLocalDate(target);
    if (Number.isNaN(date.getTime())) return;
    calendarInitialised.current = true;
    setCalendarCursor({ year: date.getFullYear(), month: date.getMonth() });
    setSelectedDateKey(target);
  }, [summary.next?.dateKey]);

  useEffect(() => {
    if (downloadError == null) return undefined;
    const timer = window.setTimeout(() => setDownloadError(null), 4000);
    return () => window.clearTimeout(timer);
  }, [downloadError]);

  const pager = usePagination(sortedRows, PAGE_SIZE);

  const loading =
    parentLoading ||
    (yearsQuery.loading && years.length === 0) ||
    (Boolean(yearId) && examsQuery.loading && yearExams.length === 0) ||
    (Boolean(classId) && timetableQuery.loading && !timetableQuery.data);
  const timetableError = timetableQuery.error;
  const errorMessage =
    parentError || timetableError || examsQuery.error || yearsQuery.error || periodsQuery.error;
  const historyUnavailable = historyQuery.error;

  // Guard against stale data: only show data for the current class/child
  const validRows = classId && rows.every((row) => row.className === selectedChild?.class_name) ? rows : EMPTY_LIST;
  const validSortedRows = classId && sortedRows.every((row) => row.className === selectedChild?.class_name) ? sortedRows : EMPTY_LIST;

  const yearLabel = yearLabelFor(years, yearId);
  const termLabel =
    periods.find((period) => String(period.period_id) === String(periodId))?.name || "All Terms";

  function resetFilters() {
    setYearId(defaultYearId);
    setPeriodId("");
    setExamId("");
    setStatusFilter("all");
    setSearch("");
    setSortDirection("asc");
    setSelectedDateKey("");
  }

  function openSession(row) {
    setActiveSession(row);
  }

  function goToMonth(delta) {
    setCalendarCursor((cursor) => shiftMonth(cursor.year, cursor.month, delta));
  }

  function downloadCsv() {
    const { filename, content } = buildExamScheduleCsv({
      rows: validSortedRows.length ? validSortedRows : validScopedRows,
      studentName: selectedChild?.name,
      className: selectedChild?.class_name,
      yearLabel,
      termLabel,
    });
    const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function downloadPdf() {
    if (!validSortedRows.length && !validScopedRows.length) return;
    setPdfBusy(true);
    setDownloadError(null);
    try {
      const model = buildExamSchedulePdfModel({
        rows: validSortedRows.length ? validSortedRows : validScopedRows,
        studentName: selectedChild?.name,
        className: selectedChild?.class_name,
        yearLabel,
        termLabel,
        generatedAt: formatFullDate(now),
      });
      await downloadExamSchedulePdf(model);
    } catch {
      setDownloadError("Could not create the PDF. Please try again.");
    } finally {
      setPdfBusy(false);
    }
  }

  const hasSchedule = validRows.length > 0;
  const rawSessions = timetableQuery.data || EMPTY_LIST;
  const allDrafts = rawSessions.length > 0 && rows.length === 0;
  const noFilters = !periodId && !examId && statusFilter === "all" && !search;

  const header = (
    <PageHeader
      icon={<CalendarDays aria-hidden="true" />}
      title="Examination Schedule"
      subtitle="View upcoming examinations, subject-wise schedules and important examination instructions."
      action={
        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.headerBtn}
            onClick={downloadPdf}
            disabled={!hasSchedule || pdfBusy}
          >
            <Download className={styles.btnIcon} aria-hidden="true" />
            {pdfBusy ? "Preparing PDF…" : "Download Schedule (PDF)"}
          </button>
          <button
            type="button"
            className={`${styles.headerBtn} ${styles.headerBtnPrimary}`.trim()}
            onClick={() => window.print()}
            disabled={!hasSchedule}
          >
            <Printer className={styles.btnIcon} aria-hidden="true" />
            Print Schedule
          </button>
        </div>
      }
    />
  );

  if (parentLoading && !selectedChild) {
    return (
      <div className={styles.page}>
        {header}
        <div className={styles.loadingCard}>
          <Skeleton lines={8} label="Loading examination schedule" />
        </div>
      </div>
    );
  }

  if (!selectedChild) {
    return (
      <div className={styles.page}>
        {header}
        <ErrorBanner message="Please select a child to view the examination schedule." />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {header}

      <ErrorBanner message={errorMessage} />
      {downloadError && <ErrorBanner message={downloadError} />}

      <div className={`${styles.filterBar} ${styles.noPrint}`.trim()}>
        <div className={styles.filterGroup}>
          <label className={styles.filterLabel} htmlFor="exam-year">Academic Year</label>
          <select
            id="exam-year"
            className={styles.filterSelect}
            value={yearId}
            onChange={(event) => {
              setYearId(event.target.value);
              setPeriodId("");
              setExamId("");
              setSelectedDateKey("");
            }}
            disabled={yearsQuery.loading || years.length === 0}
          >
            {years.length === 0 ? (
              <option value="">—</option>
            ) : (
              years.map((year) => (
                <option key={year.year_id} value={String(year.year_id)}>
                  {year.name}
                </option>
              ))
            )}
          </select>
        </div>

        <div className={styles.filterGroup}>
          <label className={styles.filterLabel} htmlFor="exam-term">Term</label>
          <select
            id="exam-term"
            className={styles.filterSelect}
            value={periodId}
            onChange={(event) => {
              setPeriodId(event.target.value);
              setExamId("");
            }}
            disabled={periodsQuery.loading || periods.length === 0}
          >
            <option value="">All Terms</option>
            {periods.map((period) => (
              <option key={period.period_id} value={String(period.period_id)}>
                {period.name}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.filterGroup}>
          <label className={styles.filterLabel} htmlFor="exam-name">Examination</label>
          <select
            id="exam-name"
            className={styles.filterSelect}
            value={examId}
            onChange={(event) => setExamId(event.target.value)}
            disabled={examsQuery.loading || examinationOptions.length === 0}
          >
            <option value="">All Examinations</option>
            {examinationOptions.map((exam) => (
              <option key={exam.exam_id} value={String(exam.exam_id)}>
                {exam.name}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.filterGroup}>
          <label className={styles.filterLabel} htmlFor="exam-status">Status</label>
          <select
            id="exam-status"
            className={styles.filterSelect}
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            {EXAM_STATUS_FILTERS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <button type="button" className={styles.resetButton} onClick={resetFilters}>
          <RotateCcw className={styles.btnIcon} aria-hidden="true" />
          Reset
        </button>
      </div>

      {loading ? (
        <div className={styles.loadingCard}>
          <Skeleton lines={10} label="Loading examination schedule" />
        </div>
      ) : (
        <>
          <div className={styles.summaryCards}>
            <Card className={styles.kpiCard}>
              <div className={styles.kpiTop}>
                <span className={`${styles.kpiIcon} ${styles.iconInfo}`.trim()}>
                  <CalendarDays aria-hidden="true" />
                </span>
                <span className={styles.kpiTitle}>Total Examinations</span>
              </div>
              <span className={styles.kpiValue}>{summary.total}</span>
              <span className={styles.kpiNote}>
                {summary.total === 1 ? "Scheduled examination" : "Scheduled examinations"}
              </span>
            </Card>

            <Card className={styles.kpiCard}>
              <div className={styles.kpiTop}>
                <span className={`${styles.kpiIcon} ${styles.iconSuccess}`.trim()}>
                  <CalendarClock aria-hidden="true" />
                </span>
                <span className={styles.kpiTitle}>Upcoming Examinations</span>
              </div>
              <span className={styles.kpiValue}>{summary.upcoming}</span>
              <span className={styles.kpiNote}>
                Yet to take place
              </span>
            </Card>

            <Card className={styles.kpiCard}>
              <div className={styles.kpiTop}>
                <span className={`${styles.kpiIcon} ${styles.iconPrimary}`.trim()}>
                  <CalendarCheck2 aria-hidden="true" />
                </span>
                <span className={styles.kpiTitle}>Completed Examinations</span>
              </div>
              <span className={styles.kpiValue}>{summary.completed}</span>
              <span className={styles.kpiNote}>
                {summary.cancelled > 0
                  ? `${summary.cancelled} cancelled`
                  : "Already conducted"}
              </span>
            </Card>

            <Card className={`${styles.kpiCard} ${styles.kpiNext}`.trim()}>
              <div className={styles.kpiTop}>
                <span className={`${styles.kpiIcon} ${styles.iconGold}`.trim()}>
                  <CalendarDays aria-hidden="true" />
                </span>
                <span className={styles.kpiTitle}>Next Examination</span>
              </div>
              {summary.next ? (
                <div className={styles.kpiNextBody}>
                  <div className={styles.kpiNextCopy}>
                    <span className={styles.kpiNextSubject}>{summary.next.subjectName}</span>
                    <span className={styles.kpiNote}>{summary.next.dateLabel}</span>
                  </div>
                  <span className={styles.countdown}>{countdownLabel(summary.next.date, now)}</span>
                </div>
              ) : (
                <span className={styles.kpiValueMuted}>None scheduled</span>
              )}
            </Card>
          </div>

          <section className={`${styles.nextCard} ${styles.noPrint}`.trim()}>
            {summary.next ? (
              <>
                <div className={styles.nextMain}>
                  <span className={styles.nextIcon} aria-hidden="true">
                    <FileText />
                  </span>
                  <div className={styles.nextCopy}>
                    <span className={styles.nextEyebrow}>Next Examination</span>
                    <h2 className={styles.nextSubject}>{summary.next.subjectName}</h2>
                    <span className={styles.nextExam}>
                      {summary.next.examName}
                      {summary.next.examType ? ` · ${summary.next.examType}` : ""}
                    </span>
                  </div>
                </div>

                <ul className={styles.nextMeta}>
                  <li>
                    <CalendarDays aria-hidden="true" />
                    <span>{summary.next.fullDateLabel}</span>
                  </li>
                  <li>
                    <Clock3 aria-hidden="true" />
                    <span>{summary.next.timeLabel}</span>
                  </li>
                  <li>
                    <Timer aria-hidden="true" />
                    <span>Duration: {summary.next.durationLabel}</span>
                  </li>
                  <li>
                    <Award aria-hidden="true" />
                    <span>
                      {summary.next.maxMarks != null
                        ? `Max Marks: ${summary.next.maxMarks}`
                        : "Max marks not set"}
                    </span>
                  </li>
                </ul>

                <div className={styles.nextSide}>
                  {summary.next.venue && (
                    <p className={styles.nextVenue}>
                      <MapPin aria-hidden="true" />
                      Venue: {summary.next.venue}
                    </p>
                  )}
                  <p className={styles.nextHint}>
                    <Info aria-hidden="true" />
                    Arrive 15 minutes early and carry your school ID card.
                  </p>
                  <div className={styles.nextActions}>
                    <span className={styles.countdown}>{countdownLabel(summary.next.date, now)}</span>
                    <button
                      type="button"
                      className={styles.primaryButton}
                      onClick={() => openSession(summary.next)}
                    >
                      View Details
                      <ArrowRight className={styles.btnIcon} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className={styles.nextEmpty}>
                <CalendarX2 aria-hidden="true" />
                <div>
                  <h2 className={styles.nextSubject}>No upcoming examination</h2>
                  <p className={styles.nextExam}>
                    {hasSchedule
                      ? "Every scheduled examination for this selection has been completed."
                      : "No examination has been scheduled for this selection yet."}
                  </p>
                </div>
              </div>
            )}
          </section>

          <section className={styles.schedulePanel}>
            <div className={styles.panelHead}>
              <div className={styles.panelTitleWrap}>
                <h2 className={styles.panelTitle}>
                  <CalendarDays aria-hidden="true" />
                  Examination Schedule
                  {termLabel !== "All Terms" ? ` (${termLabel})` : ""}
                </h2>
                <span className={styles.panelHint}>
                  {sortedRows.length} of {scopedRows.length} examinations
                </span>
              </div>
              <div className={styles.panelControls}>
                <div className={styles.viewToggle} role="group" aria-label="Schedule view">
                  <button
                    type="button"
                    className={`${styles.viewButton} ${viewMode === "calendar" ? styles.viewButtonActive : ""}`.trim()}
                    aria-pressed={viewMode === "calendar"}
                    onClick={() => setViewMode("calendar")}
                  >
                    <CalendarDays aria-hidden="true" />
                    Calendar View
                  </button>
                  <button
                    type="button"
                    className={`${styles.viewButton} ${viewMode === "list" ? styles.viewButtonActive : ""}`.trim()}
                    aria-pressed={viewMode === "list"}
                    onClick={() => setViewMode("list")}
                  >
                    <ListChecks aria-hidden="true" />
                    List View
                  </button>
                </div>
              </div>
            </div>

            {!hasSchedule ? (
              <EmptyState>
                {allDrafts
                  ? "The examination schedule for this selection has not been published yet."
                  : classId
                    ? "No examinations have been scheduled for this class yet."
                    : "Your child is not assigned to a class yet, so no examination schedule is available."}
              </EmptyState>
            ) : viewMode === "calendar" ? (
              <div className={styles.calendarWrap}>
                <div className={styles.calendarHead}>
                  <button
                    type="button"
                    className={styles.iconButton}
                    onClick={() => goToMonth(-1)}
                    aria-label="Previous month"
                  >
                    <ChevronLeft aria-hidden="true" />
                  </button>
                  <p className={styles.calendarLabel} aria-live="polite">
                    {monthLabel(calendarCursor.year, calendarCursor.month)}
                  </p>
                  <button
                    type="button"
                    className={styles.iconButton}
                    onClick={() => goToMonth(1)}
                    aria-label="Next month"
                  >
                    <ChevronRight aria-hidden="true" />
                  </button>
                </div>

                <div className={styles.calendarGrid} role="grid" aria-label="Examination calendar">
                  <div className={styles.calendarWeekdays} role="row">
                    {calendarWeekdays().map((day) => (
                      <span key={day.short} role="columnheader" title={day.long} className={styles.calendarWeekday}>
                        {day.short}
                      </span>
                    ))}
                  </div>
                  {calendar.weeks.map((week, weekIndex) => (
                    <div className={styles.calendarWeek} role="row" key={`week-${weekIndex}`}>
                      {week.map((cell) => {
                        const count = cell.rows.length;
                        const selected = cell.dateKey === selectedDateKey;
                        const label = count
                          ? `${formatFullDate(cell.dateKey)}: ${count} examination${count === 1 ? "" : "s"}`
                          : formatFullDate(cell.dateKey);
                        return (
                          <button
                            type="button"
                            key={cell.dateKey}
                            role="gridcell"
                            className={[
                              styles.calendarCell,
                              !cell.inMonth ? styles.calendarCellOutside : "",
                              cell.isToday ? styles.calendarCellToday : "",
                              selected ? styles.calendarCellSelected : "",
                              count ? styles.calendarCellHasExam : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                            aria-label={label}
                            aria-pressed={selected}
                            onClick={() => setSelectedDateKey(cell.dateKey)}
                          >
                            <span className={styles.calendarDay}>{cell.day}</span>
                            {count > 0 && (
                              <span className={styles.calendarDots} aria-hidden="true">
                                {cell.rows.slice(0, 3).map((row) => (
                                  <span
                                    key={row.sessionId}
                                    className={`${styles.calendarDot} ${DOT_CLASS[statusTone(row.status)]}`.trim()}
                                  />
                                ))}
                                {count > 3 && <span className={styles.calendarMore}>{`+${count - 3}`}</span>}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>

                <div className={styles.calendarLegend}>
                  <span className={styles.legendItem}>
                    <span className={`${styles.calendarDot} ${styles.dotInfo}`.trim()} aria-hidden="true" />
                    Upcoming
                  </span>
                  <span className={styles.legendItem}>
                    <span className={`${styles.calendarDot} ${styles.dotOk}`.trim()} aria-hidden="true" />
                    Completed
                  </span>
                  <span className={styles.legendItem}>
                    <span className={`${styles.calendarDot} ${styles.dotDanger}`.trim()} aria-hidden="true" />
                    Cancelled
                  </span>
                  <span className={styles.legendItem}>
                    <span className={`${styles.calendarDot} ${styles.dotWarn}`.trim()} aria-hidden="true" />
                    Rescheduled
                  </span>
                </div>

                <div className={styles.selectedDay}>
                  <h3 className={styles.selectedDayTitle}>
                    {selectedDateKey ? formatFullDate(selectedDateKey) : "Select a date"}
                  </h3>
                  {!selectedDateKey ? (
                    <p className={styles.mutedNote}>
                      Choose a highlighted date to see the examinations scheduled that day.
                    </p>
                  ) : !selectedCell || selectedCell.rows.length === 0 ? (
                    <p className={styles.mutedNote}>No examinations on this date.</p>
                  ) : (
                    <ul className={styles.selectedDayList}>
                      {selectedCell.rows.map((row) => (
                        <li key={row.sessionId}>
                          <button
                            type="button"
                            className={styles.selectedDayItem}
                            onClick={() => openSession(row)}
                          >
                            <span className={`${styles.subjectTile} ${subjectTileClass(row.subjectId)}`.trim()}>
                              {String(row.subjectName || "—").slice(0, 2).toUpperCase()}
                            </span>
                            <span className={styles.selectedDayCopy}>
                              <b>{row.subjectName}</b>
                              <small>
                                {row.examName} · {row.timeLabel}
                              </small>
                            </span>
                            <StatusPill status={row.status} />
                            <ArrowRight className={styles.rowChevron} aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className={styles.listControls}>
                  <div className={styles.searchWrap}>
                    <Search className={styles.searchIcon} aria-hidden="true" />
                    <label htmlFor="exam-search" className={styles.srOnly}>
                      Search by subject or examination
                    </label>
                    <input
                      id="exam-search"
                      type="search"
                      className={styles.searchInput}
                      placeholder="Search by subject or examination…"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                  </div>
                  <div className={styles.listButtons}>
                    <select
                      className={styles.sortSelect}
                      value={sortDirection}
                      onChange={(event) => setSortDirection(event.target.value)}
                      aria-label="Sort by date"
                    >
                      <option value="asc">Date · Earliest first</option>
                      <option value="desc">Date · Latest first</option>
                    </select>
                    <button
                      type="button"
                      className={styles.secondaryButton}
                      onClick={downloadCsv}
                      disabled={scopedRows.length === 0}
                    >
                      <Download className={styles.btnIcon} aria-hidden="true" />
                      Download CSV
                    </button>
                  </div>
                </div>

                {sortedRows.length === 0 ? (
                  <div className={styles.tableEmpty}>
                    <p>No examinations match these filters.</p>
                    {!noFilters && (
                      <button type="button" className={styles.secondaryButton} onClick={resetFilters}>
                        Clear filters
                      </button>
                    )}
                  </div>
                ) : (
                  <div className={styles.tableScroll}>
                    <table className={styles.dataTable}>
                      <thead>
                        <tr>
                          <th scope="col">Subject</th>
                          <th scope="col">Examination</th>
                          <th scope="col">Date</th>
                          <th scope="col">Day</th>
                          <th scope="col">Time</th>
                          <th scope="col">Duration</th>
                          <th scope="col">Max Marks</th>
                          <th scope="col">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pager.pageItems.map((row) => (
                          <tr key={row.sessionId}>
                            <td data-label="Subject">
                              <button
                                type="button"
                                className={styles.subjectCell}
                                onClick={() => openSession(row)}
                                aria-label={`View details for ${row.subjectName} ${row.examName}`}
                              >
                                <span className={`${styles.subjectTile} ${subjectTileClass(row.subjectId)}`.trim()}>
                                  {String(row.subjectName || "—").slice(0, 2).toUpperCase()}
                                </span>
                                <span className={styles.subjectName}>{row.subjectName}</span>
                              </button>
                            </td>
                            <td data-label="Examination">{row.examName}</td>
                            <td data-label="Date" className={styles.nowrap}>{row.dateLabel}</td>
                            <td data-label="Day">{row.dayLabel}</td>
                            <td data-label="Time" className={styles.nowrap}>{row.timeLabel}</td>
                            <td data-label="Duration">{row.durationLabel}</td>
                            <td data-label="Max Marks" className={styles.numeric}>
                              {row.maxMarks ?? "—"}
                            </td>
                            <td data-label="Status">
                              <StatusPill status={row.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <Pagination {...pager} label="examinations" />
              </>
            )}
          </section>

          <div className={`${styles.bottomRow} ${styles.noPrint}`.trim()}>
            <section className={styles.panel}>
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>
                  <ListChecks aria-hidden="true" />
                  Examination Instructions
                </h2>
              </div>
              <ul className={styles.guidelineList}>
                {GENERAL_GUIDELINES.map((item) => (
                  <li key={item}>
                    <CheckCircle2 aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
              {configuredInstructions.length > 0 ? (
                <div className={styles.configuredBlock}>
                  <h3 className={styles.configuredTitle}>Examination-specific instructions</h3>
                  {configuredInstructions.map((item) => (
                    <div key={item.id} className={styles.configuredItem}>
                      <b>{`${item.examName} · ${item.subjectName}`}</b>
                      <p>{item.instructions}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className={styles.mutedNote}>
                  The school has not published examination-specific instructions for this selection.
                </p>
              )}
            </section>

            <section className={styles.panel}>
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>
                  <Megaphone aria-hidden="true" />
                  Recent Announcements
                </h2>
                <Link to="/parent/home" className={styles.panelLink}>
                  View All
                  <ArrowRight aria-hidden="true" />
                </Link>
              </div>
              {broadcastsQuery.loading ? (
                <Skeleton lines={3} label="Loading announcements" />
              ) : broadcastsQuery.error ? (
                <p className={styles.mutedNote}>Announcements are unavailable right now.</p>
              ) : announcements.length === 0 ? (
                <p className={styles.mutedNote}>No announcements have been published yet.</p>
              ) : (
                <ul className={styles.announcementList}>
                  {announcements.slice(0, 3).map((item) => (
                    <li key={item.id} className={styles.announcementRow}>
                      <span className={styles.announcementIcon} aria-hidden="true">
                        <Megaphone />
                      </span>
                      <span className={styles.announcementCopy}>
                        <b>{item.title}</b>
                        {item.body && <small>{item.body}</small>}
                      </span>
                      <time className={styles.announcementDate} dateTime={item.date || undefined}>
                        {item.dateLabel}
                      </time>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className={styles.panel}>
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>
                  <Bell aria-hidden="true" />
                  Schedule Updates
                </h2>
                <Link to="/parent/home#recent-notifications" className={styles.panelLink}>
                  Notifications
                  <ArrowRight aria-hidden="true" />
                </Link>
              </div>
              {scheduleUpdates.length === 0 ? (
                <p className={styles.mutedNote}>
                  No schedule changes have been published for this selection.
                </p>
              ) : (
                <ul className={styles.updateList}>
                  {scheduleUpdates.slice(0, 3).map((item) => (
                    <li key={item.id} className={styles.updateRow}>
                      <span
                        className={`${styles.updateIcon} ${TONE_CLASS[item.tone] || ""}`.trim()}
                        aria-hidden="true"
                      >
                        {item.kind === "cancelled" ? <CalendarX2 /> : <AlertTriangle />}
                      </span>
                      <span className={styles.updateCopy}>
                        <b>{item.title}</b>
                        <small>{item.detail}</small>
                      </span>
                      <time className={styles.announcementDate}>{item.dateLabel}</time>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className={`${styles.panel} ${styles.historyPanel}`}>
            <div className={styles.panelHead}>
              <h2 className={styles.panelTitle}>
                <History aria-hidden="true" />
                Examination History
              </h2>
              {historyRows.length > 4 && (
                <button
                  type="button"
                  className={styles.panelLink}
                  onClick={() => setShowAllHistory((value) => !value)}
                  aria-expanded={showAllHistory}
                >
                  {showAllHistory ? "Show less" : "View All"}
                  <ArrowRight aria-hidden="true" />
                </button>
              )}
            </div>

            {historyUnavailable && (
              <p className={styles.mutedNote}>
                Published results are unavailable right now, so result links may be missing.
              </p>
            )}

            {historyRows.length === 0 ? (
              <p className={styles.mutedNote}>
                No completed examinations in this selection yet.
              </p>
            ) : (
              <div className={styles.tableScroll}>
                <table className={`${styles.dataTable} ${styles.historyTable}`.trim()}>
                  <thead>
                    <tr>
                      <th scope="col">Examination</th>
                      <th scope="col">Subject</th>
                      <th scope="col">Date</th>
                      <th scope="col">Status</th>
                      <th scope="col">Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(showAllHistory ? historyRows : historyRows.slice(0, 4)).map((row) => (
                      <tr key={row.sessionId}>
                        <td data-label="Examination">{row.examName}</td>
                        <td data-label="Subject">{row.subjectName}</td>
                        <td data-label="Date" className={styles.nowrap}>{row.dateLabel}</td>
                        <td data-label="Status">
                          <StatusPill status={row.status} />
                        </td>
                        <td data-label="Result">
                          {row.resultAvailable ? (
                            <Link className={styles.resultLink} to="/parent/report">
                              <ExternalLink aria-hidden="true" />
                              {row.result.percentage != null
                                ? `View Result · ${row.result.percentage}%`
                                : "View Result"}
                            </Link>
                          ) : (
                            <span className={styles.mutedNote}>Not published</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {activeSession && (
        <DetailsDrawer
          row={activeSession}
          onClose={() => setActiveSession(null)}
          onPrint={() => window.print()}
          onDownloadCsv={downloadCsv}
        />
      )}
    </div>
  );
}
