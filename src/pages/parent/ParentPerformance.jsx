import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Download,
  FileText,
  GraduationCap,
  Layers,
  Lightbulb,
  LineChart,
  ListChecks,
  Minus,
  RotateCcw,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
  X,
} from "lucide-react";
import Card from "../../components/ui/Card";
import EmptyState from "../../components/ui/EmptyState";
import PageHeader from "../../components/ui/PageHeader";
import Skeleton from "../../components/ui/Skeleton";
import { ErrorBanner } from "../../components/ui/Primitives";
import { useParentContext } from "../../context/ParentContext";
import { useApi } from "../../hooks/useApi";
import * as marksApi from "../../api/marks";
import * as academicsApi from "../../api/academics";
import {
  formatDate,
  getAggregateSummary,
  getGradeTone,
  isGradeOnly,
  parseDate,
} from "../../utils/parentReport.js";
import {
  COMPARISON_SORTS,
  buildAttention,
  buildConsistencyStats,
  buildExamComparison,
  buildExamSeries,
  buildImprovement,
  buildInsights,
  buildMilestones,
  buildPerformanceCsv,
  buildStrengths,
  buildSubjectAnalytics,
  buildYearComparison,
  filterPerformanceExaminations,
  sortSubjectComparison,
} from "../../utils/parentPerformance.js";
import styles from "./ParentPerformance.module.css";

const EMPTY_OBJECT = {};
const EMPTY_LIST = [];

const TONE_CLASS = {
  ok: styles.toneOk,
  info: styles.toneInfo,
  warn: styles.toneWarn,
  danger: styles.toneDanger,
  mute: styles.toneMute,
};

const tileClass = (index) => styles[`tile${index % 6}`];
const barClass = (index) => styles[`bar${index % 6}`];

function percentage(value) {
  if (value === null || value === undefined || value === "") return "—";
  return `${value}%`;
}

function points(value) {
  if (value === null || value === undefined) return "—";
  return `${value > 0 ? "+" : ""}${value} pp`;
}

function yearRange(year) {
  if (!year) return "—";
  if (year.name) return year.name;
  const start = String(year.start_date || "").slice(0, 4);
  const end = String(year.end_date || "").slice(0, 4);
  if (!start && !end) return "—";
  return `${start || "—"} – ${end || "—"}`;
}

function TrendIcon({ trend, className }) {
  if (trend === "up") return <ArrowUpRight className={className} aria-hidden="true" />;
  if (trend === "down") return <ArrowDownRight className={className} aria-hidden="true" />;
  return <Minus className={className} aria-hidden="true" />;
}

function Sparkline({ points: history }) {
  const values = (history || []).map((point) => Number(point.percentage)).filter((v) => Number.isFinite(v));
  if (values.length < 2) {
    return <span className={styles.sparkEmpty} aria-hidden="true" />;
  }
  const width = 64;
  const height = 24;
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = high - low || 1;
  const coords = values.map((value, index) => {
    const x = (index * width) / (values.length - 1);
    const y = height - ((value - low) / span) * (height - 4) - 2;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return (
    <svg className={styles.sparkline} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <polyline className={styles.sparkLine} points={coords.join(" ")} />
    </svg>
  );
}

function ProgressChart({ series, previousAverage, subjectLabel }) {
  const [active, setActive] = useState(null);
  const width = 760;
  const height = 300;
  const padLeft = 46;
  const padRight = 18;
  const padTop = 28;
  const padBottom = 46;

  const values = series.map((point) => point.percentage);
  const dataLow = Math.min(...values, previousAverage ?? 100);
  const dataHigh = Math.max(...values, previousAverage ?? 0);
  const tickStep = dataHigh - dataLow <= 10 ? 2 : dataHigh - dataLow <= 25 ? 5 : 10;
  let low = Math.max(0, Math.floor((dataLow - tickStep) / tickStep) * tickStep);
  let high = Math.min(100, Math.ceil((dataHigh + tickStep) / tickStep) * tickStep);
  if (high - low < tickStep * 2) {
    low = Math.max(0, low - tickStep);
    high = Math.min(100, high + tickStep);
  }
  const span = high - low || 1;
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;
  const baseline = padTop + plotHeight;
  const xAt = (index) =>
    series.length === 1 ? padLeft + plotWidth / 2 : padLeft + (index * plotWidth) / (series.length - 1);
  const yAt = (value) => padTop + (1 - (value - low) / span) * plotHeight;
  const coords = series.map((point, index) => ({ ...point, x: xAt(index), y: yAt(point.percentage) }));
  const line = coords.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
  const area = `${padLeft},${baseline} ${line} ${xAt(series.length - 1).toFixed(1)},${baseline}`;
  const ticks = [];
  for (let tick = high; tick >= low - 0.001; tick -= tickStep) ticks.push(tick);
  const denseLabels = coords.length > 5;

  const activePoint = active == null ? null : coords[active];
  const tooltipWidth = 168;
  const tooltipX = activePoint
    ? Math.min(
        Math.max(activePoint.x - tooltipWidth / 2, padLeft),
        width - padRight - tooltipWidth
      )
    : 0;

  return (
    <div className={styles.chartWrap}>
      <div className={styles.chartLegend}>
        <span className={styles.legendItem}>
          <span className={`${styles.legendDot} ${styles.legendCurrent}`} aria-hidden="true" />
          {subjectLabel ? subjectLabel : "Overall performance"}
        </span>
        {previousAverage != null && (
          <span className={styles.legendItem}>
            <span className={`${styles.legendDot} ${styles.legendPrevious}`} aria-hidden="true" />
            {`Previous year average ${percentage(previousAverage)}`}
          </span>
        )}
      </div>

      <div className={styles.chartScroll}>
        <svg
          className={styles.chartSvg}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Academic progress over time${subjectLabel ? ` for ${subjectLabel}` : ""}`}
        >
        {ticks.map((tick) => {
          const y = yAt(tick);
          return (
            <g key={`tick-${tick}`}>
              <line className={styles.chartGrid} x1={padLeft} x2={width - padRight} y1={y} y2={y} />
              <text className={styles.chartAxis} x={0} y={y + 4}>
                {`${Math.round(tick)}%`}
              </text>
            </g>
          );
        })}

        {previousAverage != null && (
          <line
            className={styles.previousLine}
            x1={padLeft}
            x2={width - padRight}
            y1={yAt(previousAverage)}
            y2={yAt(previousAverage)}
          />
        )}

        {series.length > 1 && <polygon className={styles.chartArea} points={area} />}
        {series.length > 1 && <polyline className={styles.chartLine} points={line} />}

        {coords.map((point, index) => {
          const fullLabel = String(point.name || "").trim();
          const label = fullLabel.length > 20 ? `${fullLabel.slice(0, 19)}…` : fullLabel;
          const anchor = denseLabels
            ? "end"
            : index === 0
              ? "start"
              : index === coords.length - 1
                ? "end"
                : "middle";
          const labelY = height - 26;
          return (
            <g key={`point-${point.exam_id ?? index}`}>
              <circle
                className={styles.chartDot}
                cx={point.x}
                cy={point.y}
                r={5}
              />
              <circle
                className={styles.chartHit}
                cx={point.x}
                cy={point.y}
                r={14}
                tabIndex={0}
                role="img"
                aria-label={`${point.name}: ${percentage(point.percentage)}${point.grade ? `, grade ${point.grade}` : ""}`}
                onMouseEnter={() => setActive(index)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(index)}
                onBlur={() => setActive(null)}
              />
              <text className={styles.chartValue} x={point.x} y={point.y - 12} textAnchor={anchor}>
                {percentage(point.percentage)}
              </text>
              <text
                className={styles.chartAxis}
                x={point.x}
                y={labelY}
                textAnchor={anchor}
                transform={denseLabels ? `rotate(-30 ${point.x} ${labelY})` : undefined}
              >
                {label}
              </text>
            </g>
          );
        })}

        {activePoint && (
          <g transform={`translate(${tooltipX}, ${Math.max(activePoint.y - 66, 4)})`} aria-hidden="true">
            <rect className={styles.tooltipBox} width={tooltipWidth} height={52} rx={8} />
            <text className={styles.tooltipTitle} x={10} y={19}>
              {String(activePoint.name || "").slice(0, 26)}
            </text>
            <text className={styles.tooltipValue} x={10} y={38}>
              {percentage(activePoint.percentage)}
              {activePoint.grade ? `  ·  Grade ${activePoint.grade}` : ""}
            </text>
          </g>
        )}
        </svg>
      </div>
      <p className={styles.chartHint}>Scroll horizontally to see every examination.</p>
    </div>
  );
}

function RangeBar({ stats }) {
  if (!stats) return null;
  const width = 320;
  const height = 34;
  const pad = 12;
  const xAt = (value) => pad + (value / 100) * (width - pad * 2);
  const marks = stats.participation > 1 ? [stats.lowest, stats.highest] : [stats.average];
  return (
    <svg
      className={styles.rangeSvg}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Score range ${percentage(stats.lowest)} to ${percentage(stats.highest)}`}
    >
      <line className={styles.rangeTrack} x1={pad} x2={width - pad} y1={height / 2} y2={height / 2} />
      <line
        className={styles.rangeFill}
        x1={xAt(stats.lowest)}
        x2={xAt(stats.highest)}
        y1={height / 2}
        y2={height / 2}
      />
      {marks.map((value, index) => (
        <circle
          key={`${value}-${index}`}
          className={styles.rangeDot}
          cx={xAt(value)}
          cy={height / 2}
          r={4}
        />
      ))}
    </svg>
  );
}

export default function ParentPerformance() {
  const { selectedChild, loading: parentLoading } = useParentContext();
  const studentId = selectedChild?.student_id;

  const yearsQuery = useApi(() => academicsApi.listAcademicYears(), []);
  const subjectsQuery = useApi(() => academicsApi.listSubjects(), []);

  const [yearId, setYearId] = useState("");
  const [periodId, setPeriodId] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [subjectId, setSubjectId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sortMode, setSortMode] = useState("highest");
  const [openSubjectId, setOpenSubjectId] = useState("");

  const periodsQuery = useApi(
    () => (yearId ? academicsApi.listAcademicPeriods(Number(yearId)) : Promise.resolve(EMPTY_LIST)),
    [yearId]
  );
  const resultsQuery = useApi(
    () =>
      studentId
        ? marksApi.studentResults(studentId, {
            year_id: yearId ? Number(yearId) : undefined,
            period_id: periodId ? Number(periodId) : undefined,
          })
        : Promise.resolve(null),
    [studentId, yearId, periodId]
  );
  const historyQuery = useApi(
    () =>
      studentId && selectedChild?.school_id
        ? marksApi.examResultsHistory(studentId, selectedChild.school_id)
        : Promise.resolve(null),
    [studentId, selectedChild?.school_id]
  );

  const years = yearsQuery.data || EMPTY_LIST;
  const periods = periodsQuery.data || EMPTY_LIST;
  const subjects = subjectsQuery.data || EMPTY_LIST;

  useEffect(() => {
    if (!yearId && years.length) {
      const active = years.find((year) => year.is_active) || years[0];
      setYearId(String(active.year_id));
    }
  }, [years, yearId]);

  // Guard against stale data when child changes: only use results for the current student
  const results = resultsQuery.data?.student_id === studentId ? resultsQuery.data : null;
  const aggregate = results ? getAggregateSummary(results) : null;
  const gradeOnly = results ? isGradeOnly(results) : false;
  const examList = results?.examinations || EMPTY_LIST;
  const loading =
    parentLoading || yearsQuery.loading || resultsQuery.loading || (!results && !resultsQuery.error);
  const errorMessage =
    yearsQuery.error || subjectsQuery.error || periodsQuery.error || resultsQuery.error;

  const currentYear = years.find((year) => String(year.year_id) === String(yearId)) || null;
  const yearLabel = yearRange(currentYear);

  const subjectNames = useMemo(() => {
    const map = new Map();
    subjects.forEach((subject) => {
      map.set(String(subject.subject_id), subject.name || `Subject #${subject.subject_id}`);
    });
    return map;
  }, [subjects]);

  const filteredExams = useMemo(
    () => filterPerformanceExaminations(examList, { type: typeFilter, from: fromDate, to: toDate, subjectId }),
    [examList, typeFilter, fromDate, toDate, subjectId]
  );

  const series = useMemo(() => buildExamSeries(filteredExams, subjectId), [filteredExams, subjectId]);
  const hasIncomplete = useMemo(
    () => filteredExams.some((exam) => exam.incomplete),
    [filteredExams]
  );
  const subjectAnalytics = useMemo(
    () => buildSubjectAnalytics(filteredExams, subjectNames),
    [filteredExams, subjectNames]
  );
  const visibleSubjects = useMemo(
    () =>
      subjectId
        ? subjectAnalytics.filter((subject) => subject.subject_id === String(subjectId))
        : subjectAnalytics,
    [subjectAnalytics, subjectId]
  );
  const comparisonRows = useMemo(
    () => sortSubjectComparison(visibleSubjects, sortMode),
    [visibleSubjects, sortMode]
  );
  const consistency = useMemo(() => buildConsistencyStats(series), [series]);
  const improvement = useMemo(() => buildImprovement(series), [series]);
  const examComparison = useMemo(() => buildExamComparison(series), [series]);
  const strengths = useMemo(() => buildStrengths(visibleSubjects), [visibleSubjects]);
  const attention = useMemo(() => {
    const attentionExams = filterPerformanceExaminations(examList, { type: typeFilter, from: fromDate, to: toDate });
    return buildAttention(
      visibleSubjects,
      subjectId
        ? attentionExams.map((exam) => ({
            ...exam,
            subjects: (exam.subjects || []).filter((subject) => String(subject.subject_id) === String(subjectId)),
          }))
        : attentionExams
    );
  }, [visibleSubjects, examList, typeFilter, fromDate, toDate, subjectId]);
  const milestones = useMemo(
    () => buildMilestones(series, visibleSubjects, consistency),
    [series, visibleSubjects, consistency]
  );
  const insights = useMemo(
    () => buildInsights(visibleSubjects, consistency, series),
    [visibleSubjects, consistency, series]
  );
  const yearComparison = useMemo(
    () => buildYearComparison(historyQuery.data?.student_id === studentId ? historyQuery.data?.history : null, currentYear?.name),
    [historyQuery.data, studentId, currentYear]
  );

  const latestPoint = series.length ? series[series.length - 1] : null;
  // When a subject is selected, only show the filtered selection's data
  // For unfiltered view, latestPoint takes precedence over aggregate
  const overallPercentage = latestPoint?.percentage ?? (subjectId ? null : aggregate?.percentage) ?? null;
  const overallGrade = latestPoint?.grade ?? (subjectId ? null : aggregate?.grade) ?? null;

  const totalSubjects = visibleSubjects.length;
  const strongSubjects = visibleSubjects.filter(
    (subject) => subject.category.key === "excellent" || subject.category.key === "good"
  ).length;
  const attentionSubjects = totalSubjects - strongSubjects;

  const openSubject = visibleSubjects.find((subject) => subject.subject_id === openSubjectId) || null;

  useEffect(() => {
    if (openSubjectId && !visibleSubjects.some((subject) => subject.subject_id === openSubjectId)) {
      setOpenSubjectId("");
    }
  }, [visibleSubjects, openSubjectId]);

  const donutRadius = 42;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutPercent = Math.min(100, Math.max(0, overallPercentage ?? 0));
  const donutOffset = donutCircumference * (1 - donutPercent / 100);

  const lastUpdated = useMemo(() => {
    const dates = (filteredExams.length ? filteredExams : examList)
      .map((exam) => exam.end_date || exam.start_date)
      .filter(Boolean)
      .sort((a, b) => (parseDate(a)?.getTime() ?? 0) - (parseDate(b)?.getTime() ?? 0));
    return dates.length ? dates[dates.length - 1] : null;
  }, [filteredExams, examList]);

  const hasResults = Boolean(examList.length || aggregate);
  const hasNumericData = series.length > 0;
  const canDownloadSummary = hasResults && (hasNumericData || visibleSubjects.length > 0);

  const resetFilters = () => {
    setPeriodId("");
    setTypeFilter("all");
    setSubjectId("");
    setFromDate("");
    setToDate("");
    setSortMode("highest");
    setOpenSubjectId("");
  };

  const downloadSummary = () => {
    if (!canDownloadSummary) return;
    const { filename, content } = buildPerformanceCsv({
      studentName: selectedChild?.name,
      className: selectedChild?.class_name,
      yearLabel,
      series,
      subjects: visibleSubjects,
      consistency,
    });
    const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const header = (
    <PageHeader
      icon={<LineChart aria-hidden="true" />}
      title="Academic Performance"
      subtitle="Track your child's academic progress, strengths and areas for improvement."
      action={
        <div className={styles.headerActions}>
          <Link className={`btn ${styles.headerBtn}`} to="/parent/report">
            <FileText className={styles.btnIcon} aria-hidden="true" />
            View Report Card
          </Link>
          <button
            type="button"
            className={`btn ${styles.headerBtn} ${styles.headerBtnPrimary}`}
            onClick={downloadSummary}
            disabled={!canDownloadSummary}
          >
            <Download className={styles.btnIcon} aria-hidden="true" />
            Download Summary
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
          <Skeleton lines={8} label="Loading academic performance" />
        </div>
      </div>
    );
  }

  if (!selectedChild) {
    return (
      <div className={styles.page}>
        {header}
        <ErrorBanner message="Please select a child to view academic performance." />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {header}

      <ErrorBanner message={errorMessage} />

      <div className={styles.filterBar}>
        <div className={styles.filterGroup}>
          <label className={styles.filterLabel} htmlFor="perf-year">Academic Year</label>
          <select
            id="perf-year"
            className={styles.filterSelect}
            value={yearId}
            onChange={(event) => {
              setYearId(event.target.value);
              setPeriodId("");
              setOpenSubjectId("");
            }}
            disabled={yearsQuery.loading}
          >
            {years.length === 0 ? (
              <option value="">—</option>
            ) : (
              years.map((year) => (
                <option key={year.year_id} value={String(year.year_id)}>
                  {yearRange(year)}
                </option>
              ))
            )}
          </select>
        </div>

        <div className={styles.filterGroup}>
          <label className={styles.filterLabel} htmlFor="perf-term">Term</label>
          <select
            id="perf-term"
            className={styles.filterSelect}
            value={periodId}
            onChange={(event) => setPeriodId(event.target.value)}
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
          <label className={styles.filterLabel} htmlFor="perf-type">Examination</label>
          <select
            id="perf-type"
            className={styles.filterSelect}
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value)}
          >
            <option value="all">All Examinations</option>
            <option value="unit">Unit Tests</option>
            <option value="mid">Mid-Term</option>
            <option value="final">Final Examination</option>
          </select>
        </div>

        <div className={styles.filterGroup}>
          <label className={styles.filterLabel} htmlFor="perf-subject">Subject</label>
          <select
            id="perf-subject"
            className={styles.filterSelect}
            value={subjectId}
            onChange={(event) => {
              setSubjectId(event.target.value);
              setOpenSubjectId("");
            }}
            disabled={subjectsQuery.loading}
          >
            <option value="">All Subjects</option>
            {subjects.map((subject) => (
              <option key={subject.subject_id} value={String(subject.subject_id)}>
                {subject.name}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.filterGroup}>
          <label className={styles.filterLabel} htmlFor="perf-from">From</label>
          <input
            id="perf-from"
            type="date"
            className={styles.filterDate}
            value={fromDate}
            max={toDate || undefined}
            onChange={(event) => setFromDate(event.target.value)}
          />
        </div>

        <div className={styles.filterGroup}>
          <label className={styles.filterLabel} htmlFor="perf-to">To</label>
          <input
            id="perf-to"
            type="date"
            className={styles.filterDate}
            value={toDate}
            min={fromDate || undefined}
            onChange={(event) => setToDate(event.target.value)}
          />
        </div>

        <button type="button" className={styles.resetButton} onClick={resetFilters}>
          <RotateCcw className={styles.btnIcon} aria-hidden="true" />
          Reset
        </button>
      </div>

      {loading ? (
        <div className={styles.loadingCard}>
          <Skeleton lines={10} label="Loading academic performance" />
        </div>
      ) : !hasResults ? (
        <EmptyState>
          No academic results are available for this selection yet. Published examination results will appear here.
        </EmptyState>
      ) : (
        <>
          <div className={styles.summaryCards}>
            <Card className={styles.kpiCard}>
              <div className={styles.kpiTop}>
                <span className={`${styles.kpiIcon} ${styles.iconSuccess}`}>
                  <Activity aria-hidden="true" />
                </span>
                <span className={styles.kpiTitle}>
                  {subjectId ? "Selected Subject" : "Overall Performance"}
                </span>
              </div>
              <div className={styles.kpiBody}>
                {overallPercentage != null ? (
                  <div className={styles.donutRing}>
                    <svg
                      viewBox="0 0 100 100"
                      role="img"
                      aria-label={`Overall performance ${percentage(overallPercentage)}`}
                    >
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
                      <span className={styles.donutValue}>{percentage(overallPercentage)}</span>
                      <span className={styles.donutCaption}>{subjectId ? "Subject" : "Overall"}</span>
                    </div>
                  </div>
                ) : (
                  <div className={styles.donutCenterFallback}>
                    <span className={styles.donutValue}>{overallGrade || "—"}</span>
                    <span className={styles.donutCaption}>
                      {overallGrade
                        ? "Grade-based assessment"
                        : "No numeric result published"}
                    </span>
                  </div>
                )}
                {overallGrade && (
                  <span className={`${styles.gradePill} ${TONE_CLASS[getGradeTone(overallGrade)]}`}>
                    {overallGrade}
                  </span>
                )}
              </div>
              {improvement.delta != null ? (
                <span className={styles.delta}>
                  <ArrowUpRight aria-hidden="true" />
                  {`${points(improvement.delta)} vs ${improvement.previous.name} (${percentage(improvement.previous.percentage)})`}
                </span>
              ) : (
                <span className={styles.kpiNote}>
                  {hasNumericData ? "Add another examination to see the change." : "No numeric history for this selection."}
                </span>
              )}
            </Card>

            <Card className={styles.kpiCard}>
              <div className={styles.kpiTop}>
                <span className={`${styles.kpiIcon} ${styles.iconInfo}`}>
                  <BarChart3 aria-hidden="true" />
                </span>
                <span className={styles.kpiTitle}>Performance Improvement</span>
              </div>
              <div className={styles.improvementValue}>
                {improvement.delta != null ? (
                  <>
                    {improvement.delta >= 0 ? (
                      <TrendingUp className={styles.trendUp} aria-hidden="true" />
                    ) : (
                      <TrendingDown className={styles.trendDown} aria-hidden="true" />
                    )}
                    <span className={improvement.delta >= 0 ? styles.valueUp : styles.valueDown}>
                      {points(improvement.delta)}
                    </span>
                  </>
                ) : (
                  <span className={styles.valueMuted}>—</span>
                )}
              </div>
              <div className={styles.kpiNote}>
                {improvement.previous
                  ? `vs ${improvement.previous.name} (${percentage(improvement.previous.percentage)})`
                  : "Need at least two published examinations."}
              </div>
            </Card>

            <Card className={styles.kpiCard}>
              <div className={styles.kpiTop}>
                <span className={`${styles.kpiIcon} ${styles.iconPrimary}`}>
                  <Layers aria-hidden="true" />
                </span>
                <span className={styles.kpiTitle}>Subject Performance</span>
              </div>
              <div className={styles.kpiValueRow}>
                <span className={styles.kpiValue}>{totalSubjects || "—"}</span>
                <span className={styles.kpiValueMuted}>{totalSubjects === 1 ? "Subject" : "Subjects"}</span>
              </div>
              <div className={styles.subjectStats}>
                {totalSubjects > 0 ? (
                  <>
                    <span className={`${styles.stat} ${styles.statOk}`}>
                      <CheckCircle2 aria-hidden="true" />
                      {`${strongSubjects} Strong`}
                    </span>
                    <span className={`${styles.stat} ${styles.statWarn}`}>
                      <AlertTriangle aria-hidden="true" />
                      {`${attentionSubjects} Need Attention`}
                    </span>
                  </>
                ) : (
                  <span className={styles.kpiNote}>
                    Subject categories need published subject results.
                  </span>
                )}
              </div>
            </Card>

            <Card className={styles.kpiCard}>
              <div className={styles.kpiTop}>
                <span className={`${styles.kpiIcon} ${styles.iconGold}`}>
                  <Trophy aria-hidden="true" />
                </span>
                <span className={styles.kpiTitle}>Examination Consistency</span>
              </div>
              {consistency ? (
                <>
                  <dl className={styles.consistencyRows}>
                    <div className={styles.consistencyRow}>
                      <dt>Avg</dt>
                      <dd>{percentage(consistency.average)}</dd>
                    </div>
                    <div className={styles.consistencyRow}>
                      <dt>Highest</dt>
                      <dd>{percentage(consistency.highest)}</dd>
                    </div>
                    <div className={styles.consistencyRow}>
                      <dt>Lowest</dt>
                      <dd>{percentage(consistency.lowest)}</dd>
                    </div>
                  </dl>
                  <span className={`${styles.consistencyPill} ${TONE_CLASS[consistency.tone]}`}>
                    <CheckCircle2 aria-hidden="true" />
                    {consistency.label}
                  </span>
                </>
              ) : (
                <span className={styles.kpiNote}>{gradeOnly ? "Grade-based results have no numeric consistency." : "No examinations in this selection."}</span>
              )}
            </Card>
          </div>

          <div className={styles.analyticsRow}>
            <section className={styles.panel}>
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>
                  <TrendingUp aria-hidden="true" />
                  Academic Progress Over Time
                </h2>
                <div className={styles.panelControls}>
                  {yearComparison?.delta != null && (
                    <span className={styles.chartChip}>
                      {`${points(yearComparison.delta)} vs ${yearComparison.previous.name}`}
                    </span>
                  )}
                  <select
                    className={styles.inlineSelect}
                    value={subjectId}
                    onChange={(event) => setSubjectId(event.target.value)}
                    aria-label="Chart subject"
                  >
                    <option value="">Overall Performance</option>
                    {subjects.map((subject) => (
                      <option key={subject.subject_id} value={String(subject.subject_id)}>
                        {subject.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {hasNumericData ? (
                <ProgressChart
                  series={series}
                  previousAverage={yearComparison?.previous?.average ?? null}
                  subjectLabel={
                    subjectId
                      ? subjectNames.get(String(subjectId)) || "Selected subject"
                      : ""
                  }
                />
              ) : (
                <div className={styles.panelEmpty}>
                  {gradeOnly
                    ? "This school records grades without numeric percentages, so a progress line is not available."
                    : "No published percentages are available for this selection."}
                </div>
              )}
              {hasIncomplete && (
                <p className={styles.mutedNote}>
                  Some examinations have incomplete assessments. Percentages reflect published subjects only.
                </p>
              )}
            </section>

            <section className={styles.panel}>
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>
                  <BarChart3 aria-hidden="true" />
                  Subject Performance Comparison
                </h2>
                <select
                  className={styles.inlineSelect}
                  value={sortMode}
                  onChange={(event) => setSortMode(event.target.value)}
                  aria-label="Sort subjects"
                >
                  {COMPARISON_SORTS.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              {comparisonRows.length ? (
                <ul className={styles.comparisonList}>
                  {comparisonRows.map((subject, index) => (
                    <li key={subject.subject_id} className={styles.comparisonRow}>
                      <div className={styles.comparisonCopy}>
                        <button
                          type="button"
                          className={styles.subjectLink}
                          onClick={() =>
                            setOpenSubjectId(
                              openSubjectId === subject.subject_id ? "" : subject.subject_id
                            )
                          }
                        >
                          {subject.name}
                        </button>
                        <span className={`${styles.categoryText} ${TONE_CLASS[subject.category.tone]}`}>
                          {subject.category.label}
                        </span>
                      </div>
                      <progress
                        className={`${styles.meter} ${barClass(index)}`}
                        max={100}
                        value={subject.latest?.percentage ?? 0}
                        aria-label={`${subject.name} ${percentage(subject.latest?.percentage)}`}
                      />
                      <span className={styles.comparisonValue}>
                        {percentage(subject.latest?.percentage)}
                      </span>
                      {subject.grade && (
                        <span className={`${styles.gradePill} ${TONE_CLASS[getGradeTone(subject.grade)]}`}>
                          {subject.grade}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className={styles.panelEmpty}>No subject percentages for this selection.</div>
              )}
            </section>
          </div>

          <div className={styles.analysisRow}>
            <section className={styles.panel}>
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>
                  <ListChecks aria-hidden="true" />
                  Subject-wise Analysis
                </h2>
                <span className={styles.panelHint}>
                  {openSubject ? "Select the subject again to close its analysis." : "Select a subject for a deep dive."}
                </span>
              </div>

              <div className={styles.tableScroll}>
                <table className={styles.dataTable}>
                  <thead>
                    <tr>
                      <th scope="col">Subject</th>
                      <th scope="col" className={styles.numeric}>Latest %</th>
                      <th scope="col" className={styles.numeric}>Previous %</th>
                      <th scope="col" className={styles.numeric}>Change</th>
                      <th scope="col">Trend</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleSubjects.length === 0 ? (
                      <tr>
                        <td colSpan={6} className={styles.tableEmpty}>
                          {gradeOnly
                            ? "This school records grades without numeric percentages, so subject percentages are not available."
                            : "No subject-wise results are available for this selection."}
                        </td>
                      </tr>
                    ) : (
                      visibleSubjects.map((subject, index) => (
                        <tr key={subject.subject_id} className={openSubjectId === subject.subject_id ? styles.rowActive : undefined}>
                          <td>
                            <button
                              type="button"
                              className={styles.subjectCell}
                              aria-expanded={openSubjectId === subject.subject_id}
                              onClick={() =>
                                setOpenSubjectId(
                                  openSubjectId === subject.subject_id ? "" : subject.subject_id
                                )
                              }
                            >
                              <span className={`${styles.subjectTile} ${tileClass(index)}`}>
                                {subject.name.slice(0, 2).toUpperCase()}
                              </span>
                              <span className={styles.subjectName}>{subject.name}</span>
                              <ChevronRight
                                className={`${styles.rowChevron} ${openSubjectId === subject.subject_id ? styles.chevronOpen : ""}`}
                                aria-hidden="true"
                              />
                            </button>
                          </td>
                          <td className={styles.numeric}>{percentage(subject.latest?.percentage)}</td>
                          <td className={styles.numeric}>{percentage(subject.previous?.percentage)}</td>
                          <td className={styles.numeric}>
                            <span className={subject.change > 0 ? styles.changeUp : subject.change < 0 ? styles.changeDown : styles.changeFlat}>
                              <TrendIcon trend={subject.trend} className={styles.changeIcon} />
                              {subject.change == null ? "—" : points(subject.change)}
                            </span>
                          </td>
                          <td>
                            <Sparkline points={subject.points} />
                          </td>
                          <td>
                            <span className={`${styles.statusPill} ${TONE_CLASS[subject.category.tone]}`}>
                              {subject.category.label}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <div className={styles.sideStack}>
              <section className={`${styles.panel} ${styles.strengthPanel}`}>
                <div className={styles.panelHead}>
                  <h2 className={styles.panelTitle}>
                    <Trophy aria-hidden="true" />
                    Academic Strengths
                  </h2>
                </div>
                {strengths.length ? (
                  <ul className={styles.insightList}>
                    {strengths.map((item) => (
                      <li key={item} className={styles.insightItem}>
                        <CheckCircle2 aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={styles.mutedNote}>Strengths appear once published results cover more than one examination.</p>
                )}
              </section>

              <section className={`${styles.panel} ${styles.attentionPanel}`}>
                <div className={styles.panelHead}>
                  <h2 className={styles.panelTitle}>
                    <Target aria-hidden="true" />
                    Areas Requiring Attention
                  </h2>
                </div>
                {attention.length ? (
                  <ul className={styles.insightList}>
                    {attention.map((item) => (
                      <li key={item} className={styles.insightItem}>
                        <AlertTriangle aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={styles.mutedNote}>No sustained declines or incomplete assessments in this selection.</p>
                )}
              </section>
            </div>
          </div>

          {openSubject && (
            <div className={styles.deepDive}>
              <div className={styles.deepDiveHead}>
                <h3 className={styles.deepDiveTitle}>
                  <GraduationCap aria-hidden="true" />
                  {`Subject Analysis — ${openSubject.name}`}
                </h3>
                <button
                  type="button"
                  className={styles.iconButton}
                  onClick={() => setOpenSubjectId("")}
                  aria-label="Close subject analysis"
                >
                  <X aria-hidden="true" />
                </button>
              </div>

              <div className={styles.deepDiveStats}>
                <div className={styles.deepDiveStat}>
                  <span>Latest</span>
                  <b>{percentage(openSubject.latest?.percentage)}</b>
                </div>
                <div className={styles.deepDiveStat}>
                  <span>Previous</span>
                  <b>{percentage(openSubject.previous?.percentage)}</b>
                </div>
                <div className={styles.deepDiveStat}>
                  <span>Change</span>
                  <b className={openSubject.change > 0 ? styles.changeUp : openSubject.change < 0 ? styles.changeDown : undefined}>
                    {openSubject.change == null ? "—" : points(openSubject.change)}
                  </b>
                </div>
                <div className={styles.deepDiveStat}>
                  <span>Grade</span>
                  <b>{openSubject.grade || "—"}</b>
                </div>
                <div className={styles.deepDiveStat}>
                  <span>Status</span>
                  <b className={TONE_CLASS[openSubject.category.tone]}>{openSubject.category.label}</b>
                </div>
              </div>

              <div className={styles.deepDiveGrid}>
                <div>
                  <h4 className={styles.deepDiveLabel}>Performance history</h4>
                  <div className={styles.tableScroll}>
                    <table className={styles.detailTable}>
                      <thead>
                        <tr>
                          <th scope="col">Examination</th>
                          <th scope="col">Date</th>
                          <th scope="col" className={styles.numeric}>Score</th>
                          <th scope="col" className={styles.numeric}>Percentage</th>
                          <th scope="col">Grade</th>
                        </tr>
                      </thead>
                      <tbody>
                        {openSubject.points.map((point) => (
                          <tr key={`${point.exam_id}-${point.percentage}`}>
                            <td>{point.exam_name}</td>
                            <td className={styles.nowrap}>{formatDate(point.date)}</td>
                            <td className={styles.numeric}>
                              {point.score != null && point.max_marks != null
                                ? `${point.score} / ${point.max_marks}`
                                : "—"}
                            </td>
                            <td className={styles.numeric}>{percentage(point.percentage)}</td>
                            <td>{point.grade || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className={styles.mutedNote}>
                    Topic-level breakdown is not available because the school records subject-level results only.
                  </p>
                </div>

                <div className={styles.deepDiveNotes}>
                  <h4 className={styles.deepDiveLabel}>Strengths</h4>
                  <ul className={styles.bulletList}>
                    {openSubject.category.key === "excellent" || openSubject.category.key === "good" ? (
                      <li>{`Latest result is ${openSubject.category.label.toLowerCase()} (${percentage(openSubject.latest?.percentage)}).`}</li>
                    ) : null}
                    {openSubject.improving ? (
                      <li>Improved across the last three published examinations.</li>
                    ) : null}
                    {openSubject.examCount >= 2 ? (
                      <li>{`Assessed in ${openSubject.examCount} published examinations.`}</li>
                    ) : null}
                    {openSubject.category.key !== "excellent" &&
                    openSubject.category.key !== "good" &&
                    !openSubject.improving &&
                    openSubject.examCount < 2 ? (
                      <li>Not enough published history to identify a strength yet.</li>
                    ) : null}
                  </ul>

                  <h4 className={styles.deepDiveLabel}>Areas for improvement</h4>
                  <ul className={styles.bulletList}>
                    {openSubject.declining ? (
                      <li>Scores declined across the last three examinations.</li>
                    ) : null}
                    {openSubject.category.key === "attention" || openSubject.category.key === "satisfactory" ? (
                      <li>{`Latest result is ${openSubject.category.label.toLowerCase()}; plan weekly practice.`}</li>
                    ) : null}
                    {openSubject.previous && openSubject.change < 0 ? (
                      <li>{`Down ${Math.abs(openSubject.change)} pp from ${openSubject.previous.exam_name}.`}</li>
                    ) : null}
                    {!openSubject.declining &&
                    openSubject.category.key !== "attention" &&
                    openSubject.category.key !== "satisfactory" &&
                    !(openSubject.change < 0) ? (
                      <li>No sustained decline in the published results.</li>
                    ) : null}
                  </ul>

                  <h4 className={styles.deepDiveLabel}>Teacher feedback</h4>
                  <p className={styles.mutedNote}>
                    No teacher remarks are recorded for this subject. Subject remarks will appear here when the school publishes them.
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className={styles.bottomRow}>
            <section className={styles.panel}>
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>
                  <CalendarDays aria-hidden="true" />
                  Examination Comparison
                </h2>
              </div>

              {examComparison.length ? (
                <div className={styles.tableScroll}>
                  <table className={styles.dataTable}>
                    <thead>
                      <tr>
                        <th scope="col">Examination</th>
                        <th scope="col">Date</th>
                        <th scope="col" className={styles.numeric}>Percentage</th>
                        <th scope="col">Grade</th>
                        <th scope="col">Change</th>
                        <th scope="col" aria-label="Report card" />
                      </tr>
                    </thead>
                    <tbody>
                      {examComparison.map((exam) => (
                        <tr key={exam.exam_id}>
                          <td>{exam.name}</td>
                          <td className={styles.nowrap}>{formatDate(exam.date)}</td>
                          <td className={styles.numeric}>{percentage(exam.percentage)}</td>
                          <td>
                            {exam.grade ? (
                              <span className={`${styles.gradePill} ${TONE_CLASS[getGradeTone(exam.grade)]}`}>
                                {exam.grade}
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td>
                            <span
                              className={
                                exam.change == null
                                  ? styles.changeFlat
                                  : exam.change > 0
                                    ? styles.changeUp
                                    : exam.change < 0
                                      ? styles.changeDown
                                      : styles.changeFlat
                              }
                            >
                              {exam.change == null ? "Baseline" : points(exam.change)}
                            </span>
                          </td>
                          <td>
                            <Link
                              className={styles.reportLink}
                              to="/parent/report"
                              aria-label={`Open report card for ${exam.name}`}
                            >
                              <FileText aria-hidden="true" />
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className={styles.panelEmpty}>
                  {gradeOnly
                    ? "This school records grades without numeric percentages, so this comparison is not available."
                    : "No published examinations in this selection."}
                </div>
              )}
            </section>

            <section className={styles.panel} id="teacher-insights">
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>
                  <Sparkles aria-hidden="true" />
                  Teacher Insights &amp; Recommendations
                </h2>
                <span className={styles.panelHint}>{`Updated ${formatDate(lastUpdated)}`}</span>
              </div>

              <p className={styles.insightCaption}>
                Generated from published results. These are not teacher-written remarks.
              </p>

              <h3 className={styles.insightHeading}>
                <CheckCircle2 aria-hidden="true" />
                Observations
              </h3>
              {insights.observations.length ? (
                <ul className={styles.insightList}>
                  {insights.observations.map((item) => (
                    <li key={item} className={styles.insightItem}>
                      <CheckCircle2 aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.mutedNote}>Observations appear once published results are available.</p>
              )}

              <h3 className={styles.insightHeading}>
                <Lightbulb aria-hidden="true" />
                Recommended actions
              </h3>
              {insights.recommendations.length ? (
                <ul className={styles.insightList}>
                  {insights.recommendations.map((item) => (
                    <li key={item} className={styles.insightItem}>
                      <Lightbulb aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.mutedNote}>Recommendations appear once published results are available.</p>
              )}

              <p className={styles.mutedNote}>
                No teacher remarks have been recorded for this class yet.
              </p>
            </section>
          </div>

          <div className={styles.consistencyPanelRow}>
            <section className={styles.panel}>
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>
                  <Activity aria-hidden="true" />
                  Academic Consistency
                </h2>
                {consistency && (
                  <span className={`${styles.consistencyPill} ${TONE_CLASS[consistency.tone]}`}>
                    {consistency.label}
                  </span>
                )}
              </div>

              {consistency ? (
                <>
                  <dl className={styles.statGrid}>
                    <div>
                      <dt>Average</dt>
                      <dd>{percentage(consistency.average)}</dd>
                    </div>
                    <div>
                      <dt>Highest</dt>
                      <dd>{percentage(consistency.highest)}</dd>
                    </div>
                    <div>
                      <dt>Lowest</dt>
                      <dd>{percentage(consistency.lowest)}</dd>
                    </div>
                    <div>
                      <dt>Variation</dt>
                      <dd>{`${consistency.variation} pp`}</dd>
                    </div>
                    <div>
                      <dt>Participation</dt>
                      <dd>{`${consistency.participation} exams`}</dd>
                    </div>
                  </dl>
                  <RangeBar stats={consistency} />
                  <p className={styles.mutedNote}>
                    A narrow range means results stay steady between examinations, not just on the latest one.
                  </p>
                </>
              ) : (
                <div className={styles.panelEmpty}>Consistency needs at least one published percentage.</div>
              )}
            </section>

            <div className={styles.sideStack}>
              {milestones.length > 0 && (
                <section className={styles.panel}>
                  <div className={styles.panelHead}>
                    <h2 className={styles.panelTitle}>
                      <Sparkles aria-hidden="true" />
                      Academic Milestones
                    </h2>
                  </div>
                  <ul className={styles.milestoneList}>
                    {milestones.map((milestone) => (
                      <li key={milestone.id} className={styles.milestoneItem}>
                        <span className={styles.milestoneIcon}>
                          <Trophy aria-hidden="true" />
                        </span>
                        <span>
                          <b>{milestone.title}</b>
                          <small>{milestone.detail}</small>
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section className={styles.panel}>
                <div className={styles.panelHead}>
                  <h2 className={styles.panelTitle}>
                    <FileText aria-hidden="true" />
                    Parent Actions
                  </h2>
                </div>
                <div className={styles.actionsGrid}>
                  <Link className={styles.actionButton} to="/parent/report">
                    <FileText aria-hidden="true" />
                    View detailed Report Card
                  </Link>
                  <Link className={styles.actionButton} to="/parent/marks">
                    <CalendarDays aria-hidden="true" />
                    View Examination Schedule
                  </Link>
                  <button type="button" className={styles.actionButton} onClick={downloadSummary} disabled={!canDownloadSummary}>
                    <Download aria-hidden="true" />
                    Download Performance Summary
                  </button>
                  <a className={styles.actionButton} href="#teacher-insights">
                    <Sparkles aria-hidden="true" />
                    View Teacher Insights
                  </a>
                </div>
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
