import { toLocalDate } from "./parentDashboard.js";

/** Parse a date string safely. */
export function parseDate(value) {
  if (!value) return null;
  const date = toLocalDate(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Format date as "DD MMM YYYY". */
export function formatDate(value) {
  const date = parseDate(value);
  if (!date) return "—";
  const day = String(date.getDate()).padStart(2, "0");
  const month = date.toLocaleString("en-US", { month: "short" });
  return `${day} ${month} ${date.getFullYear()}`;
}

/** Format date as "MMM YYYY". */
export function formatMonthYear(value) {
  const date = parseDate(value);
  if (!date) return "—";
  return date.toLocaleString("en-US", { month: "short", year: "numeric" });
}

/** Get grade label from grade object or string. */
export function getGradeLabel(grade) {
  if (!grade) return null;
  if (typeof grade === "string") return grade;
  return grade.label || grade;
}

/** Determine if a grade indicates pass/fail based on common patterns. */
export function isPassingGrade(gradeLabel) {
  if (!gradeLabel) return null;
  const label = String(gradeLabel).toUpperCase().trim();
  // Common passing grades: A+, A, A-, B+, B, B-, C+, C, C-, D, P, PASS, etc.
  const failPatterns = ["F", "FAIL", "U", "UNGRADED", "E"];
  return !failPatterns.some((p) => label === p || label.startsWith(p + "+") || label.startsWith(p + "-"));
}

/** Get tone for grade badge. */
export function getGradeTone(gradeLabel) {
  if (!gradeLabel) return "mute";
  const label = String(gradeLabel).toUpperCase().trim();
  if (label.startsWith("A")) return "ok";
  if (label.startsWith("B")) return "info";
  if (label.startsWith("C")) return "warn";
  if (["D", "E", "F", "U", "FAIL"].includes(label)) return "danger";
  if (["P", "PASS"].includes(label)) return "ok";
  return "mute";
}

/** Calculate percentage from obtained/possible. */
export function calculatePercentage(obtained, possible) {
  if (!possible || possible <= 0) return null;
  return Math.round((obtained / possible) * 100);
}

/** Get subject initial/icon. */
export function getSubjectInitial(name) {
  if (!name) return "?";
  const words = name.trim().split(/\s+/);
  if (words.length === 1) return words[0].charAt(0).toUpperCase();
  return words.map((w) => w.charAt(0)).join("").toUpperCase().slice(0, 2);
}

/** Filter examinations by type. */
export function filterExaminationsByType(examinations, typeFilter) {
  if (!typeFilter || typeFilter === "all") return examinations;
  return examinations.filter((exam) => {
    const typeName = (exam.type_name || "").toLowerCase();
    if (typeFilter === "unit") return typeName.includes("unit");
    if (typeFilter === "mid") return typeName.includes("mid");
    if (typeFilter === "final") return typeName.includes("final") || typeName.includes("term");
    return true;
  });
}

/** Filter examinations by term/period. */
export function filterExaminationsByPeriod(examinations, periodId, academicPeriods) {
  if (!periodId || periodId === "all") return examinations;
  const period = academicPeriods?.find((p) => String(p.period_id) === String(periodId));
  if (!period) return examinations;
  const periodStart = parseDate(period.start_date);
  const periodEnd = parseDate(period.end_date);
  return examinations.filter((exam) => {
    const examStart = parseDate(exam.start_date);
    const examEnd = parseDate(exam.end_date);
    if (!examStart || !examEnd) return false;
    return examStart >= periodStart && examEnd <= periodEnd;
  });
}

/** Build subject-wise performance from examinations (latest or all). */
export function buildSubjectPerformance(examinations, subjectNames) {
  const subjectMap = new Map();

  for (const exam of examinations) {
    for (const subject of exam.subjects || []) {
      if (subject.assessment_status !== "present" || subject.score == null) continue;

      const key = String(subject.subject_id);
      const name = subjectNames?.get?.(key) || subject.subject_name || `Subject #${key}`;
      const existing = subjectMap.get(key) || {
        subject_id: key,
        name,
        scores: [],
        maxMarks: 0,
        grades: [],
      };

      existing.scores.push(subject.score);
      existing.maxMarks = Math.max(existing.maxMarks, subject.max_marks || 0);
      if (subject.grade?.label) existing.grades.push(subject.grade.label);

      subjectMap.set(key, existing);
    }
  }

  return [...subjectMap.values()]
    .map((s) => {
      const avgScore = s.scores.reduce((a, b) => a + b, 0) / s.scores.length;
      const percentage = s.maxMarks > 0 ? Math.round((avgScore / s.maxMarks) * 100) : null;
      const latestGrade = s.grades[s.grades.length - 1] || null;
      return {
        subject_id: s.subject_id,
        name: s.name,
        initial: getSubjectInitial(s.name),
        avgScore: Math.round(avgScore),
        maxMarks: s.maxMarks,
        percentage,
        grade: latestGrade,
        gradeTone: getGradeTone(latestGrade),
        isPassing: isPassingGrade(latestGrade),
        examCount: s.scores.length,
      };
    })
    .sort((a, b) => (b.percentage || 0) - (a.percentage || 0));
}

/** Build performance trend data for chart. */
export function buildPerformanceTrend(examinations) {
  return examinations
    .filter((exam) => exam.percentage != null)
    .map((exam) => ({
      exam_id: exam.exam_id,
      name: exam.name,
      date: exam.end_date || exam.start_date,
      percentage: exam.percentage,
      grade: exam.grade?.label || null,
      type: exam.type_name || "Examination",
    }))
    .sort((a, b) => parseDate(a.date).getTime() - parseDate(b.date).getTime());
}

/** Build subject comparison data. */
export function buildSubjectComparison(subjectPerformance) {
  return subjectPerformance.map((s) => ({
    name: s.name,
    initial: s.initial,
    percentage: s.percentage,
    grade: s.grade,
    gradeTone: s.gradeTone,
    isPassing: s.isPassing,
  }));
}

/** Build examination results table data. */
export function buildExaminationResults(examinations, subjectNames) {
  const rows = [];
  for (const exam of examinations) {
    for (const subject of exam.subjects || []) {
      const key = String(subject.subject_id);
      const name = subjectNames?.get?.(key) || subject.subject_name || `Subject #${key}`;
      rows.push({
        exam_id: exam.exam_id,
        exam_name: exam.name,
        exam_date: exam.end_date || exam.start_date,
        exam_type: exam.type_name || "Examination",
        subject_id: key,
        subject_name: name,
        max_marks: subject.max_marks,
        score: subject.score,
        percentage:
          subject.score != null && subject.max_marks
            ? Math.round((subject.score / subject.max_marks) * 100)
            : null,
        grade: subject.grade?.label || null,
        assessment_status: subject.assessment_status,
      });
    }
  }
  return rows.sort((a, b) => {
    const dateA = parseDate(a.exam_date)?.getTime() || 0;
    const dateB = parseDate(b.exam_date)?.getTime() || 0;
    return dateB - dateA;
  });
}

/** Get aggregate summary for summary cards. */
export function getAggregateSummary(results) {
  const aggregate = results?.aggregate;
  if (!aggregate) return null;

  if (aggregate.scope === "grade-only") {
    return {
      isGradeOnly: true,
      note: aggregate.note,
      grade: aggregate.grade?.label || null,
      gradeDistribution: aggregate.grade_distribution || {},
      subjectsCounted: aggregate.subjects_counted,
      subjectsTotal: aggregate.subjects_total,
    };
  }

  return {
    isGradeOnly: false,
    obtained: aggregate.obtained,
    possible: aggregate.possible,
    percentage: aggregate.percentage,
    grade: aggregate.grade?.label || null,
    gradeDistribution: aggregate.grade_distribution || {},
    subjectsCounted: aggregate.subjects_counted,
    subjectsTotal: aggregate.subjects_total,
    scope: aggregate.scope,
  };
}

/** Count subjects passed/needing improvement. */
export function countSubjectStatus(subjectPerformance) {
  let passed = 0;
  let needsImprovement = 0;
  for (const s of subjectPerformance) {
    if (s.isPassing === true) passed++;
    else if (s.isPassing === false) needsImprovement++;
    else if (s.percentage != null) {
      if (s.percentage >= 40) passed++;
      else needsImprovement++;
    }
  }
  return { passed, needsImprovement, total: subjectPerformance.length };
}

/** Check if results are published/available. */
export function hasPublishedResults(results) {
  return (
    results &&
    ((results.examinations && results.examinations.length > 0) ||
      (results.legacy_terms && results.legacy_terms.length > 0) ||
      results.aggregate)
  );
}

/** Check if data is grade-only (no numeric marks). */
export function isGradeOnly(results) {
  const aggregate = results?.aggregate;
  if (aggregate?.scope === "grade-only") return true;
  const exams = results?.examinations || [];
  return exams.every((e) => e.result_format === "grade");
}

/** Get class rank if available (would need backend support). */
export function getClassRank(results) {
  // This would need to come from the backend; for now return null
  // Backend would need to add rank to StudentResultsRead
  return null;
}