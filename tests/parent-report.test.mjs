import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import {
  buildPerformanceTrend,
  buildSubjectComparison,
  buildSubjectPerformance,
} from "../src/utils/parentReport.js";

const read = (file) => fs.readFileSync(file, "utf8");

test("parent navigation and routes expose My Report", () => {
  assert.match(read("src/components/layout/ParentShell.jsx"), /\/parent\/report.*My Report/);
  assert.match(read("src/App.jsx"), /path="\/parent"[\s\S]*?<ParentShell \/>/);
  assert.match(read("src/App.jsx"), /path="report" element=\{<ParentReport \/>\}/);
});

test("parent report uses parent context and APIs", () => {
  const page = read("src/pages/parent/ParentReport.jsx");
  assert.match(page, /useParentContext/);
  assert.match(page, /selectedChild/);
  assert.match(page, /studentId/);
  assert.match(page, /marksApi\.studentResults/);
  assert.match(page, /marksApi\.examResultsReportCard/);
  assert.match(page, /academicsApi\.listAcademicYears/);
  assert.match(page, /academicsApi\.listExaminations/);
  assert.match(page, /academicsApi\.listSubjects/);
  assert.match(page, /academicsApi\.listAcademicPeriods/);
});

test("parent report has required sections", () => {
  const page = read("src/pages/parent/ParentReport.jsx");
  for (const section of [
    "Report Card",
    "Overall Performance",
    "Total Marks",
    "Subjects",
    "Class Position",
    "Subject-wise Performance",
    "Examination Results",
    "Feedback Generated from Results",
    "Download Report",
    "Print Report",
  ]) {
    assert.ok(page.includes(section), `missing ${section} section`);
  }
});

test("parent report module CSS uses rem units", () => {
  const css = read("src/pages/parent/ParentReport.module.css");
  // Verify no hardcoded px values
  const pxMatches = css.match(/px/g);
  // px may appear in rem conversions like 0.0625rem which is fine
  // but actual "10px" style values should not exist
  const actualPx = css.match(/(\d+\.?\d*)px/g) || [];
  assert.ok(
    actualPx.length === 0,
    `found hardcoded px values: ${actualPx.join(", ")}`
  );
});

test("parent report module CSS uses CSS variables", () => {
  const css = read("src/pages/parent/ParentReport.module.css");
  assert.ok(css.includes("var(--color-text)"), "should use CSS variable for text color");
  assert.ok(css.includes("var(--space-"), "should use CSS variable for spacing");
  assert.ok(css.includes("var(--radius-"), "should use CSS variable for radius");
});

test("subject analytics use paired marks and retain published grade-only subjects", () => {
  const present = { assessment_status: "present" };
  const rows = buildSubjectPerformance([
    { subjects: [
      { ...present, subject_id: 1, score: 40, max_marks: 50 },
      { ...present, subject_id: 2, score: null, max_marks: 100, grade: { label: "B" } },
      { subject_id: 3, score: null, grade: { label: "A" }, assessment_status: "absent" },
    ] },
    { subjects: [
      { ...present, subject_id: 1, score: 50, max_marks: 100 },
      { ...present, subject_id: 1, score: null, max_marks: 100 },
    ] },
  ]);

  assert.equal(rows.length, 2);
  assert.equal(rows[0].avgScore, 45);
  assert.equal(rows[0].maxMarks, 75);
  assert.equal(rows[0].percentage, 60);
  assert.equal(rows[1].grade, "B");
  assert.equal(rows[1].avgScore, null);
  assert.equal(rows[1].maxMarks, null);
  assert.equal(rows[1].percentage, null);
  assert.deepEqual(buildSubjectComparison(rows).map((row) => row.percentage), [60]);
});

test("performance trend orders valid dated points and drops unusable dates", () => {
  const exams = [
    { exam_id: 1, percentage: 75, end_date: "2026-09-10" },
    { exam_id: 2, percentage: 80, end_date: "unavailable" },
    { exam_id: 3, percentage: 0, start_date: "2026-05-02" },
    { exam_id: 4, percentage: 90 },
    { exam_id: 5, start_date: "2026-05-01" },
  ];
  assert.deepEqual(buildPerformanceTrend(exams).map((row) => row.exam_id), [3, 1]);
});
