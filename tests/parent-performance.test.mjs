import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";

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
  latestSubjectGrade,
  performanceCategory,
  sortSubjectComparison,
} from "../src/utils/parentPerformance.js";

const read = (file) => fs.readFileSync(file, "utf8");

/* -------------------------------------------------------------------------- */
/* Fixtures                                                                   */
/* -------------------------------------------------------------------------- */

const subject = (id, name, score, max, grade, status = "present") => ({
  subject_id: id,
  subject_name: name,
  score,
  max_marks: max,
  grade: grade ? { label: grade } : null,
  assessment_status: status,
});

const exam = (id, name, date, percentage, subjects, extra = {}) => ({
  exam_id: id,
  name,
  type_name: extra.type_name || "Unit Test",
  start_date: date,
  end_date: date,
  percentage,
  obtained: percentage,
  possible: 100,
  grade: extra.grade ? { label: extra.grade } : null,
  incomplete: Boolean(extra.incomplete),
  subjects,
});

const examList = [
  exam(1, "Unit Test 1", "2026-07-05", 81, [
    subject(1, "Mathematics", 80, 100, "A"),
    subject(2, "Science", 78, 100, "B"),
    subject(3, "English", 85, 100, "A"),
  ], { type_name: "Unit Test", grade: "A" }),
  exam(2, "Unit Test 2", "2026-08-02", 88, [
    subject(1, "Mathematics", 84, 100, "A"),
    subject(2, "Science", 90, 100, "A"),
    subject(3, "English", 88, 100, "A"),
  ], { type_name: "Unit Test", grade: "A+" }),
  exam(3, "Mid-Term", "2026-09-15", 91, [
    subject(1, "Mathematics", 92, 100, "A+"),
    subject(2, "Science", 94, 100, "A+"),
    subject(3, "English", 88, 100, "A"),
  ], { type_name: "Mid-Term", grade: "A+" }),
];

/* -------------------------------------------------------------------------- */
/* Routes + navigation                                                        */
/* -------------------------------------------------------------------------- */

test("parent navigation and routes expose Academic Performance", () => {
  assert.match(
    read("src/components/layout/ParentShell.jsx"),
    /\/parent\/performance[^\n]*Academic Performance/
  );
  assert.match(read("src/App.jsx"), /import ParentPerformance from/);
  assert.match(read("src/App.jsx"), /path="performance" element=\{<ParentPerformance \/>\}/);
});

test("existing Report Card navigation and route are untouched", () => {
  assert.match(read("src/components/layout/ParentShell.jsx"), /\/parent\/report[^\n]*My Report/);
  assert.match(read("src/App.jsx"), /path="report" element=\{<ParentReport \/>\}/);
});

test("academic performance screen uses parent context and real APIs", () => {
  const page = read("src/pages/parent/ParentPerformance.jsx");
  assert.match(page, /useParentContext/);
  assert.match(page, /selectedChild/);
  assert.match(page, /studentId/);
  assert.match(page, /marksApi\.studentResults/);
  assert.match(page, /marksApi\.examResultsHistory/);
  assert.match(page, /academicsApi\.listAcademicYears/);
  assert.match(page, /academicsApi\.listAcademicPeriods/);
  assert.match(page, /academicsApi\.listSubjects/);
});

test("academic performance has every required section", () => {
  const page = read("src/pages/parent/ParentPerformance.jsx");
  for (const section of [
    "Academic Performance",
    "Track your child's academic progress, strengths and areas for improvement.",
    "Overall Performance",
    "Performance Improvement",
    "Subject Performance",
    "Examination Consistency",
    "Academic Progress Over Time",
    "Subject Performance Comparison",
    "Subject-wise Analysis",
    "Subject Analysis",
    "Academic Strengths",
    "Areas Requiring Attention",
    "Examination Comparison",
    "Teacher Insights",
    "Academic Consistency",
    "Academic Milestones",
    "Parent Actions",
    "Academic Year",
    "All Terms",
    "All Examinations",
    "All Subjects",
    "Reset",
  ]) {
    assert.ok(page.includes(section), `missing section: ${section}`);
  }
});

test("screen never fabricates teacher remarks or contact features", () => {
  const page = read("src/pages/parent/ParentPerformance.jsx");
  assert.match(page, /Generated from published results\. These are not teacher-written remarks\./);
  assert.match(page, /No teacher remarks have been recorded/);
  assert.match(page, /No teacher remarks are recorded for this subject/);
  // No invented teacher identity and no non-existent contact-school action.
  assert.doesNotMatch(page, /Ms\.\s+[A-Z]|Mr\.\s+[A-Z]|Teacher Name/);
  assert.doesNotMatch(page, /Contact School|contactSchool/);
});

test("screen handles honest empty and unavailable states", () => {
  const page = read("src/pages/parent/ParentPerformance.jsx");
  assert.match(page, /No academic results are available for this selection yet/);
  assert.match(page, /grade-based results have no numeric consistency|Grade-based results have no numeric consistency/i);
  assert.match(page, /Need at least two published examinations/);
  assert.match(page, /No published percentages are available/);
  assert.match(page, /grades without numeric percentages/);
  assert.match(page, /No numeric result published/);
  assert.match(page, /Subject categories need published subject results/);
  assert.match(page, /Some examinations have incomplete assessments/);
  assert.match(page, /Topic-level breakdown is not available/);
  assert.match(page, /Skeleton/);
  assert.match(page, /ErrorBanner/);
});

/* -------------------------------------------------------------------------- */
/* CSS constraints                                                            */
/* -------------------------------------------------------------------------- */

test("academic performance stylesheet follows token and unit rules", () => {
  const css = read("src/pages/parent/ParentPerformance.module.css");
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/, "hex colours are not allowed");
  assert.doesNotMatch(css, /\b\d+(?:\.\d+)?px\b/, "px units are not allowed");
  assert.doesNotMatch(css, /!important/, "!important is not allowed");

  const jsx = read("src/pages/parent/ParentPerformance.jsx");
  const used = [...new Set([...jsx.matchAll(/styles\.([A-Za-z0-9_]+)/g)].map((m) => m[1]))];
  const defined = new Set([...css.matchAll(/\.([A-Za-z0-9_-]+)/g)].map((m) => m[1]));
  const missing = used.filter((name) => !defined.has(name));
  assert.deepEqual(missing, [], `missing CSS classes: ${missing.join(", ")}`);
});

test("stylesheet provides responsive and reduced-motion rules", () => {
  const css = read("src/pages/parent/ParentPerformance.module.css");
  assert.match(css, /@media \(max-width: 75rem\)/);
  assert.match(css, /@media \(max-width: 56rem\)/);
  assert.match(css, /@media \(max-width: 34rem\)/);
  assert.match(css, /prefers-reduced-motion/);
});

/* -------------------------------------------------------------------------- */
/* Analytics helpers                                                          */
/* -------------------------------------------------------------------------- */

test("performanceCategory follows the school grade tone first", () => {
  assert.equal(performanceCategory(60, "A+").key, "excellent");
  assert.equal(performanceCategory(60, "B").key, "good");
  assert.equal(performanceCategory(60, "C").key, "satisfactory");
  assert.equal(performanceCategory(60, "F").key, "attention");
  assert.equal(performanceCategory(20, null).key, "attention");
  assert.equal(performanceCategory(60, null).key, "satisfactory");
  assert.equal(performanceCategory(75, null).key, "good");
  assert.equal(performanceCategory(90, null).key, "excellent");
  assert.equal(performanceCategory(null, null).key, "unknown");
});

test("buildExamSeries sorts chronologically and supports subject filtering", () => {
  const shuffled = [examList[2], examList[0], examList[1]];
  const overall = buildExamSeries(shuffled);
  assert.deepEqual(overall.map((point) => point.name), ["Unit Test 1", "Unit Test 2", "Mid-Term"]);
  assert.equal(overall.at(-1).percentage, 91);

  const maths = buildExamSeries(shuffled, "1");
  assert.equal(maths.length, 3);
  assert.deepEqual(maths.map((point) => point.percentage), [80, 84, 92]);
});

test("buildSubjectAnalytics computes latest, previous, change and trend", () => {
  const rows = buildSubjectAnalytics(examList, new Map([["1", "Mathematics"]]));
  const maths = rows.find((row) => row.subject_id === "1");
  assert.equal(maths.name, "Mathematics");
  assert.equal(maths.latest.percentage, 92);
  assert.equal(maths.previous.percentage, 84);
  assert.equal(maths.change, 8);
  assert.equal(maths.trend, "up");
  assert.equal(maths.examCount, 3);
  assert.equal(maths.improving, true);
  assert.equal(maths.declining, false);
  assert.equal(maths.category.key, "excellent");
});

test("buildSubjectAnalytics ignores non-present assessments", () => {
  const withAbsent = [
    exam(1, "Test 1", "2026-01-01", 50, [subject(9, "Hindi", null, 100, null, "absent")]),
  ];
  assert.deepEqual(buildSubjectAnalytics(withAbsent, null), []);
});

test("sortSubjectComparison supports every advertised mode", () => {
  const rows = buildSubjectAnalytics(examList, null);
  const highest = sortSubjectComparison(rows, "highest").map((row) => row.name);
  const lowest = sortSubjectComparison(rows, "lowest").map((row) => row.name);
  assert.equal(highest[0], "Science");
  assert.equal(lowest[0], "English");
  assert.deepEqual(
    COMPARISON_SORTS.map((option) => option.id),
    ["highest", "lowest", "improvement", "decline"]
  );
  assert.equal(sortSubjectComparison(rows, "improvement").length, rows.length);
});

test("buildConsistencyStats reports range and consistency level", () => {
  const steady = buildConsistencyStats([
    { percentage: 90 },
    { percentage: 92 },
    { percentage: 94 },
  ]);
  assert.equal(steady.average, 92);
  assert.equal(steady.highest, 94);
  assert.equal(steady.lowest, 90);
  assert.equal(steady.range, 4);
  assert.equal(steady.label, "Consistent");
  assert.equal(steady.tone, "ok");

  const jumpy = buildConsistencyStats([
    { percentage: 70 },
    { percentage: 95 },
  ]);
  assert.equal(jumpy.label, "Inconsistent");
  assert.equal(jumpy.tone, "danger");

  const single = buildConsistencyStats([{ percentage: 88 }]);
  assert.equal(single.participation, 1);
  assert.equal(single.label, "Single result");
  assert.equal(single.tone, "mute");

  assert.equal(buildConsistencyStats([]), null);
});

test("buildImprovement needs two points and uses the latest pair", () => {
  assert.equal(buildImprovement([]).delta, null);
  assert.equal(buildImprovement([{ percentage: 80 }]).delta, null);
  const improvement = buildImprovement([
    { name: "A", percentage: 80 },
    { name: "B", percentage: 88 },
  ]);
  assert.equal(improvement.delta, 8);
  assert.equal(improvement.previous.name, "A");
});

test("buildExamComparison marks the first exam as baseline", () => {
  const rows = buildExamComparison(buildExamSeries(examList));
  assert.equal(rows[0].trend, "baseline");
  assert.equal(rows[0].change, null);
  assert.equal(rows[1].change, 7);
  assert.equal(rows[1].trend, "improving");
});

test("buildYearComparison compares the selected year with the previous one", () => {
  const history = [
    { academic_year: "2026 – 2027", overall_percentage: 93.5, result_status: "published" },
    { academic_year: "2026 – 2027", overall_percentage: 92.5, result_status: "published" },
    { academic_year: "2025 – 2026", overall_percentage: 90, result_status: "published" },
  ];
  const comparison = buildYearComparison(history, "2026 – 2027");
  assert.equal(comparison.current.average, 93);
  assert.equal(comparison.current.count, 2);
  assert.equal(comparison.previous.average, 90);
  assert.equal(comparison.delta, 3);
  assert.equal(buildYearComparison([], "2026 – 2027"), null);
});

test("buildAttention only calls out sustained declines", () => {
  const rows = buildSubjectAnalytics(examList, null);
  const attention = buildAttention(rows, examList[2]);
  assert.ok(attention.every((item) => !item.includes("declining")));

  const declining = buildSubjectAnalytics(
    [
      exam(1, "Test 1", "2026-01-01", 90, [subject(1, "Mathematics", 90, 100, "A")]),
      exam(2, "Test 2", "2026-02-01", 80, [subject(1, "Mathematics", 80, 100, "B")]),
      exam(3, "Test 3", "2026-03-01", 70, [subject(1, "Mathematics", 70, 100, "C")]),
    ],
    null
  );
  assert.equal(declining[0].declining, true);
  const flagged = buildAttention(declining, null);
  assert.ok(flagged.some((item) => item.includes("declining across recent examinations")));

  const exempt = buildAttention([], {
    subjects: [subject(9, "Hindi", null, 100, null, "exempt")],
  });
  assert.deepEqual(exempt, []);
  const absent = buildAttention([], {
    subjects: [subject(9, "Hindi", null, 100, null, "absent")],
  });
  assert.ok(absent[0].includes("results are incomplete"));
});

test("attention shows missing assessments only for the selected subject", () => {
  const exams = [{ subjects: [
    subject(9, "Hindi", null, 100, null, "absent"),
    subject(8, "Math", null, 100, null, "missing"),
  ] }];
  assert.deepEqual(buildAttention([], exams, "8"), [
    "Math — assessment missing; results are incomplete.",
  ]);
  assert.equal(buildAttention([], exams).length, 2);
});

test("buildStrengths, buildMilestones and buildInsights derive from data", () => {
  const rows = buildSubjectAnalytics(examList, null);
  const series = buildExamSeries(examList);
  const consistency = buildConsistencyStats(series);

  const strengths = buildStrengths(rows);
  assert.ok(strengths.some((item) => item.includes("Science")));

  const milestones = buildMilestones(series, rows, consistency);
  assert.ok(milestones.some((item) => item.id === "streak"));

  const insights = buildInsights(rows, consistency, series);
  assert.ok(insights.observations.length > 0);
  assert.ok(insights.recommendations.length > 0);
  assert.ok(insights.observations.every((item) => typeof item === "string"));
});

test("buildPerformanceCsv exports real rows with safe filenames", () => {
  const rows = buildSubjectAnalytics(examList, null);
  const { filename, content } = buildPerformanceCsv({
    studentName: "Riya Menon",
    className: "Grade 6",
    yearLabel: "2026 – 2027",
    series: buildExamSeries(examList),
    subjects: rows,
    consistency: buildConsistencyStats(buildExamSeries(examList)),
  });
  assert.equal(filename, "academic-performance-riya-menon.csv");
  assert.match(content, /Academic Performance Summary/);
  assert.match(content, /Unit Test 1/);
  assert.match(content, /Mathematics/);
  assert.match(content, /Consistency/);
});

test("filterPerformanceExaminations narrows by type, date and subject", () => {
  assert.equal(filterPerformanceExaminations(examList, { type: "mid" }).length, 1);
  assert.equal(filterPerformanceExaminations(examList, { type: "unit" }).length, 2);
  assert.equal(
    filterPerformanceExaminations(examList, { from: "2026-08-01", to: "2026-09-30" }).length,
    2
  );
  assert.equal(filterPerformanceExaminations(examList, { subjectId: "2" }).length, 3);
  assert.equal(filterPerformanceExaminations(examList, { subjectId: "99" }).length, 0);
});

test("selected subject grades follow exam chronology independently of numeric scores", () => {
  const olderGrade = exam(9, "Grade only", "2026-07-04", null, [
    subject(1, "Mathematics", null, null, "B"),
  ]);
  const numeric = examList[0];
  const newerGrade = exam(2, "Grade only", "2026-07-05", null, [
    subject(1, "Mathematics", null, null, "A+"),
    subject(2, "Science", null, null, "C"),
  ]);
  const missing = exam(3, "Incomplete", "2026-07-06", null, [
    subject(1, "Mathematics", null, 100, null, "missing"),
  ]);
  const exams = [missing, newerGrade, olderGrade, numeric];

  assert.equal(buildExamSeries(exams, "1").at(-1).exam_id, numeric.exam_id);
  assert.equal(latestSubjectGrade(exams, "1"), "A+");
  assert.equal(latestSubjectGrade([numeric, olderGrade], "1"), "A");
  assert.equal(latestSubjectGrade([newerGrade], "1"), "A+");
  assert.equal(latestSubjectGrade([missing], "1"), null);
});
