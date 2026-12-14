import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Download,
  Layers,
  Lightbulb,
  Printer,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
  XCircle,
} from "lucide-react";
import Card from "../../components/ui/Card";
import EmptyState from "../../components/ui/EmptyState";
import PageHeader from "../../components/ui/PageHeader";
import { ErrorBanner, Spinner } from "../../components/ui/Primitives";
import { useParentContext } from "../../context/ParentContext";
import { useApi } from "../../hooks/useApi";
import * as marksApi from "../../api/marks";
import * as academicsApi from "../../api/academics";
import {
  buildExaminationResults,
  buildPerformanceTrend,
  buildSubjectComparison,
  buildSubjectPerformance,
  calculatePercentage,
  countSubjectStatus,
  filterExaminationsByPeriod,
  filterExaminationsByType,
  formatDate,
  getAggregateSummary,
  getClassRank,
  getGradeLabel,
  getGradeTone,
  hasPublishedResults,
  isGradeOnly,
  isPassingGrade,
  parseDate,
} from "../../utils/parentReport.js";
import styles from "./ParentReport.module.css";

// Translation helper: returns the fallback (our English copy) unless a real
// translation bundle is wired in later. Passing the fallback as the second
// argument keeps the on-screen copy readable instead of leaking keys.
function tr(key, fallback) {
  return fallback || key || "—";
}

const TONE_CLASS = {
  ok: styles.toneOk,
  info: styles.toneInfo,
  warn: styles.toneWarn,
  danger: styles.toneDanger,
  mute: styles.toneMute,
};

// Stable empty references keep hook dependency arrays from changing every render.
const EMPTY_OBJECT = {};
const EMPTY_LIST = [];

// Six repeatable tile/bar accents mirror the multi-colour reference.
const tileClass = (index) => styles[`tile${index % 6}`];
const barClass = (index) => styles[`bar${index % 6}`];

function formatValue(value) {
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
}

function formatPercentage(value) {
  if (value === null || value === undefined || value === "") return "—";
  return `${value}%`;
}

function splitTrendLabel(name) {
  const words = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  if (words.length === 1) return [words[0]];
  return [words[0], words.slice(1).join(" ")];
}

/**
 * Performance trend drawn from real examination percentages. Geometry is
 * computed in the parent so every value comes straight from the API rows.
 */
function TrendChart({ points }) {
  const W = 340;
  const H = 180;
  const padLeft = 34;
  const padRight = 12;
  const padTop = 26;
  const padBottom = 36;

  const percentages = points.map((p) => Number(p.percentage) || 0);
  const dataMin = Math.min(...percentages);
  const dataMax = Math.max(...percentages);
  let low = Math.max(0, Math.floor((dataMin - 5) / 5) * 5);
  let high = Math.min(100, Math.ceil((dataMax + 5) / 5) * 5);
  if (high - low < 10) {
    low = Math.max(0, low - 5);
    high = Math.min(100, high + 5);
  }
  const span = high - low || 1;
  const plotW = W - padLeft - padRight;
  const plotH = H - padTop - padBottom;
  const baseline = padTop + plotH;
  const xAt = (index) =>
    points.length === 1 ? padLeft + plotW / 2 : padLeft + (index * plotW) / (points.length - 1);
  const yAt = (value) => padTop + (1 - (value - low) / span) * plotH;

  const coords = points.map((point, index) => ({
    ...point,
    x: xAt(index),
    y: yAt(Number(point.percentage) || 0),
  }));
  const line = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const area = `${padLeft},${baseline} ${line} ${xAt(points.length - 1).toFixed(1)},${baseline}`;
  const ticks = [0, 1, 2, 3].map((step) => high - (span * step) / 3);

  return (
    <svg
      className={styles.trendSvg}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={tr("performanceTrend", "Performance Trend")}
    >
      {ticks.map((tick) => {
        const y = yAt(tick);
        return (
          <g key={`tick-${tick}`}>
            <line className={styles.trendGrid} x1={padLeft} x2={W - padRight} y1={y} y2={y} />
            <text className={styles.trendAxis} x={0} y={y + 3}>
              {`${Math.round(tick)}%`}
            </text>
          </g>
        );
      })}

      {points.length > 1 && <polygon className={styles.trendArea} points={area} />}
      {points.length > 1 && <polyline className={styles.trendLine} points={line} />}

      {coords.map((c, index) => {
        const anchor = index === 0 ? "start" : index === coords.length - 1 ? "end" : "middle";
        const labelLines = splitTrendLabel(c.name);
        return (
          <g key={`point-${c.exam_id ?? index}`}>
            <circle className={styles.trendDot} cx={c.x} cy={c.y} r={4} />
            <text className={styles.trendValue} x={c.x} y={c.y - 9} textAnchor={anchor}>
              {formatPercentage(c.percentage)}
            </text>
            {labelLines.map((lineText, lineIndex) => (
              <text
                key={`label-${lineIndex}`}
                className={styles.trendAxis}
                x={c.x}
                y={H - 16 + lineIndex * 10}
                textAnchor={anchor}
              >
                {lineText}
              </text>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

export default function ParentReport() {
  const { selectedChild, loading: parentLoading, error: parentError } = useParentContext();
  const studentId = selectedChild?.student_id;
  const schoolId = selectedChild?.school_id;

  const [yearId, setYearId] = useState("");
  const [periodId, setPeriodId] = useState("");
  const [selectedExamId, setSelectedExamId] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [openExamId, setOpenExamId] = useState(null);
  const [downloadError, setDownloadError] = useState(null);
  const downloadAttempt = useRef({ id: 0 });

  const yearsQuery = useApi(() => academicsApi.listAcademicYears(), []);
  const subjectsQuery = useApi(() => academicsApi.listSubjects(), []);
  const periodsQuery = useApi(
    async () => (yearId ? { yearId, options: await academicsApi.listAcademicPeriods(Number(yearId)) } : null),
    [yearId]
  );
  const examsQuery = useApi(
    async () => (yearId ? { yearId, options: await academicsApi.listExaminations(Number(yearId)) } : null),
    [yearId]
  );
  const years = yearsQuery.data || EMPTY_LIST;
  // useApi retains the last successful catalogs across year changes.
  const periods = (periodsQuery.data?.yearId === yearId ? periodsQuery.data.options : null) || EMPTY_LIST;
  const yearExaminations = (examsQuery.data?.yearId === yearId ? examsQuery.data.options : null) || EMPTY_LIST;
  const examinations = filterExaminationsByPeriod(yearExaminations, periodId);
  const examId = examinations.some((exam) => String(exam.exam_id) === selectedExamId)
    ? selectedExamId
    : "";

  const selection = useMemo(
    () => ({ studentId, schoolId, yearId, periodId, examId }),
    [studentId, schoolId, yearId, periodId, examId]
  );
  const resultsQuery = useApi(async () => {
    if (!selection.studentId) return null;
    const results = await marksApi.studentResults(selection.studentId, {
      year_id: selection.yearId ? Number(selection.yearId) : undefined,
      period_id: selection.periodId ? Number(selection.periodId) : undefined,
      exam_id: selection.examId ? Number(selection.examId) : undefined,
    });
    return { selection, results };
  }, [selection]);

  useLayoutEffect(() => {
    setDownloadError(null);
    const attempt = downloadAttempt.current;
    return () => { attempt.id++; };
  }, [selection]);

  useEffect(() => {
    if (!yearId && years.length > 0) setYearId(String(years[0].year_id));
  }, [years, yearId]);

  // useApi retains the last successful response while a new request runs.
  const response = resultsQuery.data?.selection === selection ? resultsQuery.data : null;
  const results = response?.results || EMPTY_OBJECT;
  const loading = parentLoading || yearsQuery.loading || resultsQuery.loading;
  const queryError =
    parentError || yearsQuery.error || examsQuery.error || periodsQuery.error || resultsQuery.error;

  const aggregate = getAggregateSummary(results);
  const gradeOnly = isGradeOnly(results);
  const examPublished = hasPublishedResults(results);
  const examinationsData = results.examinations || EMPTY_LIST;

  const subjectNames = useMemo(() => {
    const map = new Map();
    (subjectsQuery.data || []).forEach((subject) =>
      map.set(String(subject.subject_id), subject.name || `Subject #${subject.subject_id}`)
    );
    return map;
  }, [subjectsQuery.data]);

  const subjectPerformance = useMemo(
    () => buildSubjectPerformance(examinationsData, subjectNames),
    [examinationsData, subjectNames]
  );
  const { passed: subjectsPassed, needsImprovement: subjectsNeedsImprovement } =
    countSubjectStatus(subjectPerformance);

  const comparisonSubjects = buildSubjectComparison(subjectPerformance);
  const trendData = buildPerformanceTrend(examinationsData);
  const examResultsData = useMemo(
    () => buildExaminationResults(examinationsData, subjectNames),
    [examinationsData, subjectNames]
  );

  const examSummaries = useMemo(() => {
    const rows = (examinationsData || []).map((exam) => ({
      exam_id: exam.exam_id,
      name: exam.name || "—",
      date: exam.end_date || exam.start_date || null,
      type_name: exam.type_name || "Examination",
      total: exam.possible ?? null,
      obtained: exam.obtained ?? null,
      percentage: exam.percentage ?? null,
      grade: exam.grade?.label || null,
      incomplete: Boolean(exam.incomplete),
    }));
    return rows.sort(
      (a, b) => (parseDate(a.date)?.getTime() ?? -Infinity) - (parseDate(b.date)?.getTime() ?? -Infinity)
    );
  }, [examinationsData]);

  const visibleExamSummaries = filterExaminationsByType(examSummaries, typeFilter);

  const overallPercentage = aggregate?.percentage ?? null;
  const overallGrade = getGradeLabel(aggregate?.grade);
  const overallTone = getGradeTone(overallGrade);
  const classRank = getClassRank(results);

  const totalMarksObtained = aggregate?.obtained ?? 0;
  const totalMarksPossible = aggregate?.possible ?? 0;
  const marksPercentage =
    aggregate?.percentage ?? calculatePercentage(totalMarksObtained, totalMarksPossible);

  const gradeDistribution = aggregate?.gradeDistribution || EMPTY_OBJECT;
  const gradeOnlyTotal = Object.values(gradeDistribution).reduce((sum, count) => sum + count, 0);
  const totalSubjects = gradeOnly
    ? aggregate?.subjectsTotal ?? gradeOnlyTotal
    : subjectPerformance.length;

  const gradeOnlyPassed = Object.entries(gradeDistribution).reduce(
    (sum, [grade, count]) => sum + (isPassingGrade(grade) ? count : 0),
    0
  );
  const gradeOnlyNeeds = gradeOnlyTotal - gradeOnlyPassed;
  const passedCount = gradeOnly ? gradeOnlyPassed : subjectsPassed;
  const needsCount = gradeOnly ? gradeOnlyNeeds : subjectsNeedsImprovement;

  const delta = useMemo(() => {
    if (trendData.length < 2) return null;
    const latest = trendData[trendData.length - 1].percentage;
    const previous = trendData[trendData.length - 2].percentage;
    if (latest == null || previous == null) return null;
    const diff = Math.round((latest - previous) * 10) / 10;
    return Number.isFinite(diff) ? diff : null;
  }, [trendData]);

  const latestExamDate = examSummaries.at(-1)?.date;

  const feedback = useMemo(() => {
    const strengths = [];
    const improvements = [];
    const recommendations = [];

    if (gradeOnly) {
      const entries = Object.entries(gradeDistribution);
      if (entries.length) {
        strengths.push(
          `${tr("gradesAwarded", "Grades awarded")}: ${entries.map(([g, c]) => `${g} × ${c}`).join(", ")}.`
        );
      }
      if (totalSubjects) {
        strengths.push(`${totalSubjects} ${tr("subjectsAssessed", "subjects assessed")}.`);
      }
    } else {
      if (totalSubjects > 0 && passedCount > 0) {
        strengths.push(
          `${passedCount}/${totalSubjects} ${tr("subjectsAtPassing", "subjects at or above the passing mark")}.`
        );
      }
      const top = subjectPerformance.find((subject) => subject.percentage != null);
      if (top) {
        strengths.push(
          `${top.name}: ${formatPercentage(top.percentage)} — ${tr("strongestSubject", "strongest subject")}.`
        );
      }

      const weak = subjectPerformance.filter((s) => s.percentage != null && s.percentage < 60);
      weak.slice(0, 3).forEach((s) => {
        improvements.push(
          `${s.name}: ${formatPercentage(s.percentage)} — ${tr("needsPractice", "needs additional practice")}.`
        );
      });

      const lowest = [...subjectPerformance]
        .filter((s) => s.percentage != null)
        .sort((a, b) => a.percentage - b.percentage)[0];
      if (lowest && lowest.percentage < 80) {
        recommendations.push(`${tr("practiceSubject", "Set aside weekly practice for")} ${lowest.name}.`);
      }
      if (totalSubjects > 0 && passedCount === totalSubjects) {
        recommendations.push(tr("maintainRoutine", "Keep the current study routine going."));
      }
      if (improvements.length) {
        recommendations.push(
          tr("reviewWithTeacher", "Review the focus areas above with the class teacher.")
        );
      }
    }

    return { strengths, improvements, recommendations };
  }, [
    gradeOnly,
    gradeDistribution,
    totalSubjects,
    passedCount,
    subjectPerformance,
  ]);

  const hasFeedback =
    feedback.strengths.length > 0 ||
    feedback.improvements.length > 0 ||
    feedback.recommendations.length > 0;

  const downloadExamId = examId || (examSummaries[examSummaries.length - 1]?.exam_id ?? "");
  const canDownload = examPublished && Boolean(schoolId && downloadExamId);

  const donutRadius = 42;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutPercent = overallPercentage ?? 0;
  const donutOffset = donutCircumference * (1 - Math.min(100, Math.max(0, donutPercent)) / 100);

  const handleDownloadPdf = async (examId) => {
    if (!canDownload || !examId) return;
    const attempt = ++downloadAttempt.current.id;
    setDownloadError(null);
    try {
      const pdfBlob = await marksApi.examResultsReportCard(examId, studentId, schoolId);
      if (attempt !== downloadAttempt.current.id) return;
      const url = URL.createObjectURL(pdfBlob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${selectedChild?.name || "report"}-${examId || "full"}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      if (attempt === downloadAttempt.current.id) {
        setDownloadError(tr("pdfDownloadError", "Could not download the report. Please try again."));
      }
    }
  };

  const handlePrintReport = () => {
    window.print();
  };

  const handlePeriodChange = (event) => {
    const nextPeriodId = event.target.value;
    setPeriodId(nextPeriodId);
    const nextExaminations = filterExaminationsByPeriod(yearExaminations, nextPeriodId);
    if (!nextExaminations.some((exam) => String(exam.exam_id) === selectedExamId)) {
      setSelectedExamId("");
    }
  };

  const handleYearChange = (event) => {
    setYearId(event.target.value);
    setPeriodId("");
    setSelectedExamId("");
  };

  const header = (
    <PageHeader
      icon={<BookOpen aria-hidden="true" />}
      title={tr("reportCard.title", "Report Card")}
      subtitle={tr(
        "reportCard.subtitle",
        "View your child's academic results, subject-wise marks and examination performance."
      )}
      action={
        <div className={styles.headerActions}>
          <button
            type="button"
            className={`btn ${styles.headerBtn} ${styles.headerBtnPrimary}`}
            onClick={() => handleDownloadPdf(downloadExamId)}
            disabled={!canDownload}
            title={tr("reportCard.downloadPdf", "Download Report (PDF)")}
          >
            <Download className={styles.btnIcon} aria-hidden="true" />
            {tr("downloadReport", "Download Report")} (PDF)
          </button>
          <button
            type="button"
            className={`btn ${styles.headerBtn}`}
            onClick={handlePrintReport}
            disabled={!examPublished}
            title={tr("reportCard.print", "Print Report")}
          >
            <Printer className={styles.btnIcon} aria-hidden="true" />
            {tr("printReport", "Print Report")}
          </button>
          <ErrorBanner message={downloadError} />
        </div>
      }
    />
  );

  if (parentLoading && !selectedChild) {
    return (
      <div className={styles.page}>
        {header}
        <div className={styles.loadingContainer}>
          <Spinner label={tr("loading", "Loading")} />
        </div>
      </div>
    );
  }

  if (!selectedChild) {
    return (
      <div className={styles.page}>
        {header}
        <ErrorBanner
          message={tr("parent.selectChildFirst", "Please select a child to view report card.")}
        />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {header}

      <ErrorBanner message={queryError} />

      {/* Filter bar ------------------------------------------------------ */}
      <div className={styles.filterBar}>
        <div className={styles.filterGroup}>
          <label className={styles.filterLabel} htmlFor="report-year">
            {tr("academicYear", "Academic Year")}
          </label>
          <select
            id="report-year"
            className={styles.filterSelect}
            value={yearId}
            onChange={handleYearChange}
            disabled={yearsQuery.loading}
          >
            {years.length === 0 ? (
              <option value="">—</option>
            ) : (
              years.map((year) => (
                <option key={year.year_id} value={String(year.year_id)}>
                  {`${year.start_date?.slice(0, 4) ?? "—"} – ${year.end_date?.slice(0, 4) ?? "—"}`}
                </option>
              ))
            )}
          </select>
        </div>

        <div className={styles.filterGroup}>
          <label className={styles.filterLabel} htmlFor="report-term">
            {tr("term", "Term")}
          </label>
          <select
            id="report-term"
            className={styles.filterSelect}
            value={periodId}
            onChange={handlePeriodChange}
            disabled={periodsQuery.loading}
          >
            <option value="">{tr("allTerms", "All Terms")}</option>
            {periods.map((period) => (
              <option key={period.period_id} value={String(period.period_id)}>
                {period.name}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.filterGroup}>
          <label className={styles.filterLabel} htmlFor="report-exam">
            {tr("examination", "Examination")}
          </label>
          <select
            id="report-exam"
            className={styles.filterSelect}
            value={examId}
            onChange={(event) => setSelectedExamId(event.target.value)}
            disabled={examsQuery.loading}
          >
            <option value="">{tr("allExaminations", "All Examinations")}</option>
            {examinations.map((exam) => (
              <option key={exam.exam_id} value={String(exam.exam_id)}>
                {exam.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className={styles.loadingContainer}>
          <Spinner label={tr("loading", "Loading")} />
        </div>
      ) : !response ? null : !examPublished ? (
        <EmptyState>
          {`${tr("noResultsTitle", "No Results Published Yet")} — ${tr(
            "noResultsDescription",
            "Your child's academic results are not yet published. Please check back later."
          )}`}
        </EmptyState>
      ) : (
        <>
          {/* Summary KPIs ------------------------------------------------ */}
          <div className={styles.summaryCards}>
            <Card className={styles.kpiCard}>
              <div className={styles.kpiTop}>
                <span className={`${styles.kpiIcon} ${styles.iconSuccess}`}>
                  <TrendingUp aria-hidden="true" />
                </span>
                <span className={styles.kpiTitle}>
                  {tr("overallPerformance", "Overall Performance")}
                </span>
              </div>
              <div className={styles.kpiBody}>
                <div className={styles.donutRing}>
                  <svg viewBox="0 0 100 100" role="img" aria-label={formatPercentage(overallPercentage)}>
                    <circle className={styles.donutTrack} cx="50" cy="50" r={donutRadius} />
                    <circle
                      className={styles.donutFill}
                      cx="50"
                      cy="50"
                      r={donutRadius}
                      strokeDasharray={donutCircumference}
                      strokeDashoffset={donutOffset}
                    />
                  </svg>
                  <div className={styles.donutCenter}>
                    <span className={styles.donutValue}>{formatPercentage(overallPercentage)}</span>
                    <span className={styles.donutCaption}>{tr("overall", "Overall")}</span>
                  </div>
                </div>
                {overallGrade && (
                  <span className={`${styles.gradePill} ${TONE_CLASS[overallTone]}`}>
                    {overallGrade}
                  </span>
                )}
              </div>
              {delta !== null && (
                <span className={`${styles.delta} ${delta < 0 ? styles.deltaDown : ""}`.trim()}>
                  {delta < 0 ? (
                    <TrendingDown aria-hidden="true" />
                  ) : (
                    <ArrowUpRight aria-hidden="true" />
                  )}
                  {`${delta > 0 ? "+" : ""}${delta}% ${tr("vsPrevious", "vs previous examination")}`}
                </span>
              )}
            </Card>

            <Card className={styles.kpiCard}>
              <div className={styles.kpiTop}>
                <span className={`${styles.kpiIcon} ${styles.iconInfo}`}>
                  <ClipboardCheck aria-hidden="true" />
                </span>
                <span className={styles.kpiTitle}>{tr("totalMarks", "Total Marks")}</span>
              </div>
              <div className={styles.kpiValueRow}>
                <span className={styles.kpiValue}>{formatValue(aggregate?.obtained)}</span>
                <span className={styles.kpiValueMuted}>/ {formatValue(aggregate?.possible)}</span>
              </div>
              <div className={styles.meterRow}>
                <progress
                  className={styles.meter}
                  max={totalMarksPossible > 0 ? totalMarksPossible : 100}
                  value={totalMarksPossible > 0 ? totalMarksObtained : 0}
                  aria-label={formatPercentage(marksPercentage)}
                />
                <span className={styles.meterValue}>{formatPercentage(marksPercentage)}</span>
              </div>
            </Card>

            <Card className={styles.kpiCard}>
              <div className={styles.kpiTop}>
                <span className={`${styles.kpiIcon} ${styles.iconPrimary}`}>
                  <Layers aria-hidden="true" />
                </span>
                <span className={styles.kpiTitle}>{tr("subjects", "Subjects")}</span>
              </div>
              <div className={styles.kpiValue}>{totalSubjects}</div>
              <div className={styles.subjectStats}>
                <span className={`${styles.stat} ${styles.statOk}`}>
                  <CheckCircle2 aria-hidden="true" />
                  {`${passedCount} ${tr("passed", "Passed")}`}
                </span>
                <span className={`${styles.stat} ${styles.statWarn}`}>
                  <XCircle aria-hidden="true" />
                  {`${needsCount} ${tr("needAttention", "Need Attention")}`}
                </span>
              </div>
            </Card>

            <Card className={styles.kpiCard}>
              <div className={styles.kpiTop}>
                <span className={`${styles.kpiIcon} ${styles.iconGold}`}>
                  <Trophy aria-hidden="true" />
                </span>
                <span className={styles.kpiTitle}>{tr("classPosition", "Class Position")}</span>
              </div>
              <div className={styles.kpiValue}>{formatValue(classRank)}</div>
              <div className={styles.kpiNote}>
                {classRank
                  ? tr("classRankNote", "Rank within the class")
                  : tr("rankUnavailable", "Class rank is not published by the school.")}
              </div>
            </Card>
          </div>

          {/* Subject-wise + trend + comparison --------------------------- */}
          <div className={styles.analyticsRow}>
            <section className={`${styles.panel} ${styles.subjectPanel}`}>
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>
                  <Layers aria-hidden="true" />
                  {tr("subjectPerformance", "Subject-wise Performance")}
                </h2>
              </div>

              <div className={styles.tableScroll}>
                <table className={styles.dataTable}>
                  <thead>
                    <tr>
                      <th scope="col">{tr("subject", "Subject")}</th>
                      <th scope="col" className={styles.numeric}>
                        {tr("maximumMarks", "Max Marks")}
                      </th>
                      <th scope="col" className={styles.numeric}>
                        {tr("marksObtained", "Marks Obtained")}
                      </th>
                      <th scope="col" className={styles.numeric}>
                        {tr("percentage", "Percentage")}
                      </th>
                      <th scope="col">{tr("grade", "Grade")}</th>
                      <th scope="col" aria-label={tr("progress", "Progress")} />
                    </tr>
                  </thead>
                  <tbody>
                    {subjectPerformance.length === 0 ? (
                      <tr>
                        <td colSpan={6} className={styles.detailMeta}>
                          {tr("noSubjectMarks", "No subject marks are available for this selection.")}
                        </td>
                      </tr>
                    ) : (
                      subjectPerformance.map((subject, index) => (
                        <tr key={subject.subject_id}>
                          <td>
                            <span className={styles.subjectCell}>
                              <span className={`${styles.subjectTile} ${tileClass(index)}`}>
                                {subject.initial}
                              </span>
                              <span className={styles.subjectName}>{subject.name}</span>
                            </span>
                          </td>
                          <td className={styles.numeric}>{formatValue(subject.maxMarks)}</td>
                          <td className={styles.numeric}>{formatValue(subject.avgScore)}</td>
                          <td className={styles.numeric}>{formatPercentage(subject.percentage)}</td>
                          <td>
                            <span
                              className={`${styles.gradePill} ${TONE_CLASS[subject.gradeTone] || ""}`.trim()}
                            >
                              {formatValue(subject.grade)}
                            </span>
                          </td>
                          <td className={styles.barCell}>
                            {subject.percentage != null && (
                              <progress
                                className={`${styles.meter} ${barClass(index)}`}
                                max={100}
                                value={Math.min(100, subject.percentage)}
                                aria-label={`${subject.name} ${formatPercentage(subject.percentage)}`}
                              />
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className={styles.panel}>
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>
                  <TrendingUp aria-hidden="true" />
                  {tr("performanceTrend", "Performance Trend")}
                </h2>
                <span className={styles.chartChip}>{tr("overall", "Overall")}</span>
              </div>
              {trendData.length > 0 ? (
                <TrendChart points={trendData} />
              ) : (
                <div className={styles.trendEmpty}>
                  {tr("noTrendData", "Performance trend will appear once examinations are published.")}
                </div>
              )}
            </section>

            <section className={styles.panel}>
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>
                  <BarChart3 aria-hidden="true" />
                  {tr("subjectComparison", "Subject Comparison")}
                </h2>
              </div>
              {comparisonSubjects.length > 0 ? (
                <ul className={styles.comparisonList}>
                  {comparisonSubjects.map((subject, index) => (
                    <li key={subject.name} className={styles.comparisonRow}>
                      <span className={styles.comparisonName}>{subject.name}</span>
                      <progress
                        className={`${styles.meter} ${barClass(index)}`}
                        max={100}
                        value={Math.min(100, subject.percentage)}
                        aria-label={`${subject.name} ${formatPercentage(subject.percentage)}`}
                      />
                      <span className={styles.comparisonValue}>
                        {formatPercentage(subject.percentage)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className={styles.comparisonEmpty}>
                  {tr("noComparison", "Subject comparison will appear once marks are published.")}
                </div>
              )}
            </section>
          </div>

          {/* Examination results + generated feedback --------------------- */}
          <div className={styles.bottomRow}>
            <section className={styles.panel}>
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>
                  <ClipboardCheck aria-hidden="true" />
                  {tr("examinationResults", "Examination Results")}
                </h2>
              </div>

              <div className={styles.examTabs} role="group" aria-label={tr("examinationType", "Examination type")}>
                {[
                  { id: "all", label: tr("allExaminations", "All Examinations") },
                  { id: "unit", label: tr("unitTests", "Unit Tests") },
                  { id: "mid", label: tr("midTerm", "Mid-Term") },
                  { id: "final", label: tr("finalExam", "Final Examination") },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={typeFilter === tab.id}
                    className={`${styles.examTab} ${typeFilter === tab.id ? styles.examTabActive : ""}`.trim()}
                    onClick={() => setTypeFilter(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {visibleExamSummaries.length === 0 ? (
                <EmptyState>
                  {tr("noExaminations", "No examinations match this selection.")}
                </EmptyState>
              ) : (
                <div className={styles.tableScroll}>
                  <table className={`${styles.dataTable} ${styles.examTable}`}>
                    <thead>
                      <tr>
                        <th scope="col" aria-label={tr("expand", "Expand")} />
                        <th scope="col">{tr("examination", "Examination")}</th>
                        <th scope="col">{tr("date", "Date")}</th>
                        <th scope="col" className={styles.numeric}>
                          {tr("totalMarks", "Total Marks")}
                        </th>
                        <th scope="col" className={styles.numeric}>
                          {tr("marksObtained", "Marks Obtained")}
                        </th>
                        <th scope="col" className={styles.numeric}>
                          {tr("percentage", "Percentage")}
                        </th>
                        <th scope="col">{tr("grade", "Grade")}</th>
                        <th scope="col">{tr("status", "Status")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleExamSummaries.map((exam) => {
                        const expanded = openExamId === exam.exam_id;
                        const detailRows = examResultsData.filter(
                          (row) => String(row.exam_id) === String(exam.exam_id)
                        );
                        return (
                          <React.Fragment key={exam.exam_id}>
                            <tr>
                              <td className={styles.expandCell}>
                                <button
                                  type="button"
                                  className={styles.expandButton}
                                  aria-expanded={expanded}
                                  aria-label={`${tr("expand", "Expand")} ${exam.name}`}
                                  onClick={() => setOpenExamId(expanded ? null : exam.exam_id)}
                                >
                                  <ChevronRight
                                    aria-hidden="true"
                                    className={expanded ? styles.chevronOpen : undefined}
                                  />
                                </button>
                              </td>
                              <td>{exam.name}</td>
                              <td className={styles.dateCell}>{formatDate(exam.date)}</td>
                              <td className={styles.numeric}>{formatValue(exam.total)}</td>
                              <td className={styles.numeric}>{formatValue(exam.obtained)}</td>
                              <td className={styles.numeric}>{formatPercentage(exam.percentage)}</td>
                              <td>
                                {exam.grade ? (
                                  <span
                                    className={`${styles.gradePill} ${TONE_CLASS[getGradeTone(exam.grade)]}`}
                                  >
                                    {exam.grade}
                                  </span>
                                ) : (
                                  "—"
                                )}
                              </td>
                              <td>
                                {exam.incomplete ? (
                                  <span className={`${styles.status} ${styles.statusPending}`}>
                                    <ChevronRight aria-hidden="true" />
                                    {tr("incomplete", "Incomplete")}
                                  </span>
                                ) : (
                                  <span className={styles.status}>
                                    <CheckCircle2 aria-hidden="true" />
                                    {tr("published", "Published")}
                                  </span>
                                )}
                              </td>
                            </tr>
                            {expanded && (
                              <tr>
                                <td colSpan={8} className={styles.detailCell}>
                                  {detailRows.length === 0 ? (
                                    <span className={styles.detailMeta}>
                                      {tr("noSubjectRows", "No subject rows for this examination.")}
                                    </span>
                                  ) : (
                                    <ul className={styles.detailList}>
                                      {detailRows.map((row) => (
                                        <li
                                          key={`${row.exam_id}-${row.subject_id}`}
                                          className={styles.detailItem}
                                        >
                                          <span>{row.subject_name}</span>
                                          <span className={styles.detailMeta}>
                                            {formatValue(row.score)} / {formatValue(row.max_marks)}
                                          </span>
                                          <span className={styles.detailMeta}>
                                            {formatPercentage(row.percentage)}
                                          </span>
                                          {row.grade ? (
                                            <span
                                              className={`${styles.gradePill} ${TONE_CLASS[getGradeTone(row.grade)]}`}
                                            >
                                              {row.grade}
                                            </span>
                                          ) : null}
                                          {row.assessment_status && row.assessment_status !== "present" ? (
                                            <span className={`${styles.status} ${styles.statusPending}`}>
                                              {row.assessment_status[0].toUpperCase() +
                                                row.assessment_status.slice(1)}
                                            </span>
                                          ) : null}
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className={styles.panel}>
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>
                  <Lightbulb aria-hidden="true" />
                  {tr("resultsFeedback", "Feedback Generated from Results")}
                </h2>
                <span className={styles.feedbackUpdated}>
                  {`${tr("latestExamDate", "Latest Examination Date")}: ${formatDate(latestExamDate)}`}
                </span>
              </div>

              {!hasFeedback ? (
                <EmptyState>
                  {tr(
                    "noFeedback",
                    "Feedback will appear once examination results are published."
                  )}
                </EmptyState>
              ) : (
                <>
                  {feedback.strengths.length > 0 && (
                    <div className={`${styles.feedbackBlock} ${styles.fbStrengths}`}>
                      <h3 className={styles.feedbackTitle}>
                        <Trophy aria-hidden="true" />
                        {tr("strengths", "Strengths")}
                      </h3>
                      <ul className={styles.feedbackList}>
                        {feedback.strengths.map((item) => (
                          <li key={item} className={styles.feedbackItem}>
                            <CheckCircle2 aria-hidden="true" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {feedback.improvements.length > 0 && (
                    <div className={`${styles.feedbackBlock} ${styles.fbImprove}`}>
                      <h3 className={styles.feedbackTitle}>
                        <Target aria-hidden="true" />
                        {tr("areasForImprovement", "Areas for Improvement")}
                      </h3>
                      <ul className={styles.feedbackList}>
                        {feedback.improvements.map((item) => (
                          <li key={item} className={styles.feedbackItem}>
                            <Target aria-hidden="true" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {feedback.recommendations.length > 0 && (
                    <div className={`${styles.feedbackBlock} ${styles.fbRecommend}`}>
                      <h3 className={styles.feedbackTitle}>
                        <Lightbulb aria-hidden="true" />
                        {tr("generatedRecommendations", "Generated Recommendations")}
                      </h3>
                      <ul className={styles.feedbackList}>
                        {feedback.recommendations.map((item) => (
                          <li key={item} className={styles.feedbackItem}>
                            <CheckCircle2 aria-hidden="true" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
