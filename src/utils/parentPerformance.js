/**
 * Pure analytics for the parent Academic Performance screen.
 *
 * Every value here comes from published examination results. Nothing is
 * invented: missing history yields nulls, "not enough data" states keep the
 * UI honest, and category labels follow the school's own grade labels when a
 * result carries one. Percentage bands are only a fallback for schools whose
 * marks have no grade attached.
 */
import { parseDate, getGradeTone } from "./parentReport.js";
import { csvCell } from "./csv.js";

const round1 = (value) => Math.round(value * 10) / 10;

function toNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function examDate(exam) {
  return exam?.end_date || exam?.start_date || null;
}

function examGrade(exam) {
  if (!exam) return null;
  if (typeof exam.grade === "string") return exam.grade;
  return exam.grade?.label || null;
}

function subjectRow(exam, subjectId) {
  if (!exam || subjectId == null) return null;
  return (exam.subjects || []).find(
    (subject) => String(subject.subject_id) === String(subjectId)
  ) || null;
}

function subjectPercentage(subject) {
  const score = toNumber(subject?.score);
  const max = toNumber(subject?.max_marks);
  if (score == null || max == null || max <= 0) return null;
  return round1((score / max) * 100);
}

function byChronology(a, b) {
  const dateA = parseDate(a.date)?.getTime() ?? 0;
  const dateB = parseDate(b.date)?.getTime() ?? 0;
  if (dateA !== dateB) return dateA - dateB;
  return (a.exam_id ?? 0) - (b.exam_id ?? 0);
}

/**
 * Category for one result. The school's grade label wins because it already
 * encodes the configured grade scale; the percentage band is a fallback for
 * ungraded marks.
 */
export function performanceCategory(percentage, gradeLabel) {
  const pct = toNumber(percentage);
  const tone = gradeLabel ? getGradeTone(gradeLabel) : "mute";
  if (tone === "ok") return { key: "excellent", label: "Excellent", tone: "ok" };
  if (tone === "info") return { key: "good", label: "Good", tone: "info" };
  if (tone === "warn") return { key: "satisfactory", label: "Satisfactory", tone: "warn" };
  if (tone === "danger") return { key: "attention", label: "Needs Attention", tone: "danger" };
  if (pct == null) return { key: "unknown", label: "Not assessed", tone: "mute" };
  if (pct >= 85) return { key: "excellent", label: "Excellent", tone: "ok" };
  if (pct >= 70) return { key: "good", label: "Good", tone: "info" };
  if (pct >= 50) return { key: "satisfactory", label: "Satisfactory", tone: "warn" };
  return { key: "attention", label: "Needs Attention", tone: "danger" };
}

/** Chronological examination series, optionally narrowed to one subject. */
export function buildExamSeries(examinations, subjectId = "") {
  const rows = [];
  for (const exam of examinations || []) {
    const subject = subjectRow(exam, subjectId);
    let percentage = toNumber(exam.percentage);
    let grade = examGrade(exam);

    if (subjectId) {
      if (!subject) continue;
      const subjectPct = subjectPercentage(subject);
      if (subjectPct == null) continue;
      percentage = subjectPct;
      grade = subject.grade?.label || null;
    } else if (percentage == null) {
      const obtained = toNumber(exam.obtained);
      const possible = toNumber(exam.possible);
      if (obtained != null && possible) percentage = round1((obtained / possible) * 100);
    }

    if (percentage == null) continue;

    rows.push({
      exam_id: exam.exam_id,
      name: exam.name || "Examination",
      date: examDate(exam),
      type: exam.type_name || "Examination",
      percentage,
      grade,
      incomplete: Boolean(exam.incomplete),
      subjectId: subjectId ? String(subjectId) : null,
    });
  }
  return rows.sort(byChronology);
}

/** Latest published subject grade, using the same exam order as numeric results. */
export function latestSubjectGrade(examinations, subjectId) {
  let latest = null;
  for (const exam of examinations || []) {
    const grade = examGrade(subjectRow(exam, subjectId));
    if (!grade) continue;
    const candidate = { exam_id: exam.exam_id, date: examDate(exam), grade };
    if (!latest || byChronology(latest, candidate) <= 0) latest = candidate;
  }
  return latest?.grade ?? null;
}

/** Subject history computed only from numeric, present assessment rows. */
export function buildSubjectAnalytics(examinations, subjectNames) {
  // Normalize dates for correct chronological sorting (exams may have start_date or end_date)
  const ordered = [...(examinations || [])].sort((a, b) =>
    byChronology({ ...a, date: examDate(a) }, { ...b, date: examDate(b) })
  );
  const map = new Map();

  for (const exam of ordered) {
    for (const subject of exam.subjects || []) {
      const pct = subjectPercentage(subject);
      if (subject.assessment_status !== "present" || pct == null) continue;
      const key = String(subject.subject_id);
      const name = subjectNames?.get?.(key) || subject.subject_name || `Subject #${key}`;
      const entry = map.get(key) || { subject_id: key, name, points: [] };
      entry.points.push({
        exam_id: exam.exam_id,
        exam_name: exam.name || "Examination",
        date: examDate(exam),
        percentage: pct,
        grade: subject.grade?.label || null,
        score: toNumber(subject.score),
        max_marks: toNumber(subject.max_marks),
      });
      map.set(key, entry);
    }
  }

  return [...map.values()]
    .map((entry) => {
      const points = entry.points;
      const latest = points[points.length - 1] || null;
      const previous = points[points.length - 2] || null;
      const change =
        latest && previous ? round1(latest.percentage - previous.percentage) : null;
      const grades = points.map((point) => point.grade).filter(Boolean);
      const category = performanceCategory(latest?.percentage, latest?.grade);
      const lastThree = points.slice(-3);
      const improving =
        lastThree.length === 3 &&
        lastThree[0].percentage < lastThree[1].percentage &&
        lastThree[1].percentage < lastThree[2].percentage;
      const declining =
        lastThree.length === 3 &&
        lastThree[0].percentage > lastThree[1].percentage &&
        lastThree[1].percentage > lastThree[2].percentage;

      return {
        subject_id: entry.subject_id,
        name: entry.name,
        points,
        latest,
        previous,
        change,
        trend: change == null ? "flat" : change > 0 ? "up" : change < 0 ? "down" : "flat",
        category,
        improving,
        declining,
        grade: latest?.grade || null,
        previousGrade: previous?.grade || null,
        grades,
        examCount: points.length,
      };
    })
    .sort((a, b) => (b.latest?.percentage ?? 0) - (a.latest?.percentage ?? 0));
}

/** Sort modes offered by the comparison panel. */
export const COMPARISON_SORTS = [
  { id: "highest", label: "Highest score" },
  { id: "lowest", label: "Lowest score" },
  { id: "improvement", label: "Most improved" },
  { id: "decline", label: "Most declined" },
];

export function sortSubjectComparison(subjects, mode = "highest") {
  const rows = [...(subjects || [])];
  const pct = (row) => row.latest?.percentage ?? -1;
  const change = (row) => row.change ?? -999;
  switch (mode) {
    case "lowest":
      return rows.sort((a, b) => pct(a) - pct(b));
    case "improvement":
      return rows.sort((a, b) => change(b) - change(a));
    case "decline":
      return rows.sort((a, b) => change(a) - change(b));
    default:
      return rows.sort((a, b) => pct(b) - pct(a));
  }
}

/** Compact averages/high/low/variation for the consistency panel. */
export function buildConsistencyStats(series) {
  const values = (series || [])
    .map((point) => toNumber(point.percentage))
    .filter((value) => value != null);
  if (!values.length) return null;

  const sum = values.reduce((total, value) => total + value, 0);
  const average = round1(sum / values.length);
  const highest = Math.max(...values);
  const lowest = Math.min(...values);
  const range = round1(highest - lowest);
  const variance =
    values.reduce((total, value) => total + (value - average) ** 2, 0) / values.length;
  const variation = round1(Math.sqrt(variance));

  let level = "consistent";
  let label = "Consistent";
  let tone = "ok";
  if (values.length < 2) {
    level = "insufficient";
    label = "Single result";
    tone = "mute";
  } else if (range > 16) {
    level = "inconsistent";
    label = "Inconsistent";
    tone = "danger";
  } else if (range > 8) {
    level = "variable";
    label = "Variable";
    tone = "warn";
  }

  return {
    average,
    highest,
    lowest,
    range,
    variation,
    level,
    label,
    tone,
    participation: values.length,
  };
}

/** Latest change against the previous examination in the series. */
export function buildImprovement(series) {
  const points = series || [];
  if (points.length < 2) return { delta: null, previous: null, latest: points.at(-1) || null };
  const latest = points[points.length - 1];
  const previous = points[points.length - 2];
  return {
    delta: round1(latest.percentage - previous.percentage),
    previous,
    latest,
  };
}

/**
 * Current-vs-previous academic-year averages from the history endpoint.
 * History arrives newest-first; groups keep their first-seen order.
 * Only includes records where result_status is "published".
 */
export function buildYearComparison(history, currentYearName) {
  const entries = (history || []).filter(
    (item) =>
      toNumber(item.overall_percentage) != null &&
      item.result_status === "published"
  );
  if (!entries.length) return null;

  const ordered = [];
  const groups = new Map();
  for (const entry of entries) {
    const name = entry.academic_year || "—";
    if (!groups.has(name)) {
      groups.set(name, []);
      ordered.push(name);
    }
    groups.get(name).push(toNumber(entry.overall_percentage));
  }

  const summarise = (name) => {
    const values = groups.get(name);
    return {
      name,
      average: round1(values.reduce((total, value) => total + value, 0) / values.length),
      count: values.length,
    };
  };

  let currentIndex = currentYearName ? ordered.indexOf(currentYearName) : 0;
  if (currentIndex < 0) currentIndex = 0;
  const current = summarise(ordered[currentIndex]);
  const previous = ordered[currentIndex + 1] ? summarise(ordered[currentIndex + 1]) : null;

  return {
    current,
    previous,
    delta: previous ? round1(current.average - previous.average) : null,
  };
}

/** Strengths lists built strictly from the subject analytics. */
export function buildStrengths(subjects) {
  const list = [];
  const rows = subjects || [];
  const best = rows[0];
  if (best?.latest) {
    list.push(`${best.name} (${best.latest.percentage}%) — best performance.`);
  }
  for (const row of rows) {
    if (row.improving) {
      list.push(`${row.name} (${row.change > 0 ? "+" : ""}${row.change} pp) — steady improvement.`);
    }
  }
  for (const row of rows) {
    if (
      row !== best &&
      row.latest &&
      row.category.key === "excellent" &&
      row.examCount >= 2 &&
      !row.improving
    ) {
      list.push(`${row.name} (${row.latest.percentage}%) — consistently strong.`);
    }
  }
  return [...new Set(list)].slice(0, 4);
}

/**
 * Attention lists. A decline is only called out when it is sustained across
 * two consecutive comparisons; a single dip is reported as a change, not a
 * weakness.
 */
export function buildAttention(subjects, exams, subjectId = "") {
  const list = [];
  for (const row of subjects || []) {
    if (row.declining) {
      list.push(`${row.name} (${row.change} pp) — declining across recent examinations.`);
    } else if (row.category.key === "attention") {
      list.push(`${row.name} (${row.latest?.percentage}%) — focus on core concepts.`);
    } else if (row.category.key === "satisfactory") {
      list.push(`${row.name} (${row.latest?.percentage}%) — needs consistent practice.`);
    }
  }
  // Determine missing assessments across all filtered exams
  // Handle both array and single object (for backwards compatibility)
  const examArray = Array.isArray(exams) ? exams : (exams ? [exams] : []);
  const missingSet = new Set();
  for (const exam of examArray) {
    for (const subject of exam.subjects || []) {
      if (subjectId !== "" && String(subject.subject_id) !== String(subjectId)) continue;
      const status = String(subject.assessment_status || "").toLowerCase();
      if (["absent", "missing"].includes(status)) {
        missingSet.add(subject.subject_name || subject.subject_id || JSON.stringify(subject));
      }
    }
  }
  const missing = Array.from(missingSet).slice(0, 2);
  for (const name of missing) {
    list.push(`${name} — assessment missing; results are incomplete.`);
  }
  return [...new Set(list)].slice(0, 4);
}

/** Milestones that can be proven from the published series. */
export function buildMilestones(series, subjects, consistency) {
  const milestones = [];
  const points = series || [];

  let streak = 0;
  for (let index = points.length - 1; index > 0; index -= 1) {
    if (points[index].percentage > points[index - 1].percentage) streak += 1;
    else break;
  }
  if (streak >= 2) {
    milestones.push({
      id: "streak",
      title: "Improvement streak",
      detail: `${streak + 1} examinations in a row with a higher score.`,
    });
  }

  if (consistency && consistency.participation >= 3 && consistency.range <= 5) {
    milestones.push({
      id: "consistency",
      title: "Consistent performer",
      detail: `Scores stayed within ${consistency.range} percentage points across ${consistency.participation} examinations.`,
    });
  }

  const excellent = (subjects || []).filter(
    (row) => row.latest && row.latest.percentage >= 90
  );
  if (excellent.length) {
    milestones.push({
      id: "excellence",
      title: "Subject excellence",
      detail: `${excellent.length} subject${excellent.length === 1 ? "" : "s"} at or above 90% in the latest examination.`,
    });
  }

  return milestones;
}

/**
 * Observations and recommended actions derived from the analytics. These are
 * explicitly not teacher remarks; the UI labels them as generated insights.
 */
export function buildInsights(subjects, consistency, series) {
  const rows = subjects || [];
  const observations = [];
  const recommendations = [];

  if (rows.length) {
    const best = rows[0];
    const lowest = rows[rows.length - 1];
    observations.push(
      `${best.name} is the strongest subject at ${best.latest?.percentage}% (${best.category.label}).`
    );
    if (lowest !== best) {
      observations.push(
        `${lowest.name} is the lowest at ${lowest.latest?.percentage}% (${lowest.category.label}).`
      );
    }
  }

  if (consistency) {
    observations.push(
      `${consistency.label} performance across ${consistency.participation} examination${consistency.participation === 1 ? "" : "s"} (range ${consistency.range} pp).`
    );
  }

  const improving = rows.filter((row) => row.improving);
  if (improving.length) {
    observations.push(
      `Improving across recent examinations: ${improving.map((row) => row.name).join(", ")}.`
    );
  }

  const declining = rows.filter((row) => row.declining);
  if (declining.length) {
    recommendations.push(
      `Review recent work in ${declining.map((row) => row.name).join(", ")} with the subject teacher.`
    );
  }

  const needsPractice = rows.filter(
    (row) => row.category.key === "attention" || row.category.key === "satisfactory"
  );
  for (const row of needsPractice.slice(0, 2)) {
    recommendations.push(`Set aside weekly practice for ${row.name}.`);
  }

  if (series && series.length >= 2) {
    const latest = series[series.length - 1];
    const previous = series[series.length - 2];
    if (latest.percentage < previous.percentage) {
      recommendations.push(
        `Revisit topics from ${previous.name} before the next assessment.`
      );
    }
  }

  if (!recommendations.length && rows.length) {
    recommendations.push("Keep the current study routine going.");
    recommendations.push("Continue reading and practice activities between examinations.");
  }

  return { observations: observations.slice(0, 4), recommendations: recommendations.slice(0, 4) };
}

/** CSV export for the summary download action. */
export function buildPerformanceCsv({ studentName, className, yearLabel, series, subjects, consistency }) {
  const rows = [
    ["Academic Performance Summary"],
    ["Student", studentName || ""],
    ["Class", className || ""],
    ["Academic Year", yearLabel || ""],
    [],
    ["Examination", "Date", "Percentage", "Grade"],
  ];
  for (const point of series || []) {
    rows.push([point.name, point.date || "", point.percentage, point.grade || ""]);
  }
  rows.push([]);
  rows.push(["Subject", "Latest %", "Previous %", "Change (pp)", "Grade", "Status"]);
  for (const row of subjects || []) {
    rows.push([
      row.name,
      row.latest?.percentage ?? "",
      row.previous?.percentage ?? "",
      row.change ?? "",
      row.grade || "",
      row.category.label,
    ]);
  }
  if (consistency) {
    rows.push([]);
    rows.push(["Average", consistency.average]);
    rows.push(["Highest", consistency.highest]);
    rows.push(["Lowest", consistency.lowest]);
    rows.push(["Variation", consistency.variation]);
    rows.push(["Consistency", consistency.label]);
  }
  const slug = String(studentName || "student")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return {
    filename: `academic-performance-${slug || "student"}.csv`,
    content: rows.map((row) => row.map(csvCell).join(",")).join("\n"),
  };
}

/** Filter examinations by type, exam date range and a single subject. */
export function filterPerformanceExaminations(
  examinations,
  { type = "all", from = "", to = "", subjectId = "" } = {}
) {
  const fromDate = from ? parseDate(from) : null;
  const toDate = to ? parseDate(to) : null;
  return (examinations || []).filter((exam) => {
    if (type !== "all") {
      const typeName = String(exam.type_name || "").toLowerCase();
      if (type === "unit" && !typeName.includes("unit")) return false;
      // Include "mid" and "half" for mid-term examinations
      if (type === "mid" && !(typeName.includes("mid") || typeName.includes("half"))) return false;
      // Include final, term, and annual examinations for final filter
      if (type === "final" && !(typeName.includes("final") || typeName.includes("term") || typeName.includes("annual"))) {
        return false;
      }
    }
    const date = parseDate(examDate(exam));
    if (fromDate && (!date || date < fromDate)) return false;
    if (toDate && (!date || date > toDate)) return false;
    if (subjectId) {
      const row = subjectRow(exam, subjectId);
      if (!row || subjectPercentage(row) == null) return false;
    }
    return true;
  });
}

/** Exam rows for the comparison table, with change from the previous exam. */
export function buildExamComparison(series) {
  return (series || []).map((point, index, all) => {
    const previous = index > 0 ? all[index - 1] : null;
    const change = previous ? round1(point.percentage - previous.percentage) : null;
    let trend = "baseline";
    if (change != null) {
      trend = change > 0 ? "improving" : change < 0 ? "declining" : "steady";
    }
    return { ...point, change, trend };
  });
}
