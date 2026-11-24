import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";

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
    "Teacher Feedback",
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