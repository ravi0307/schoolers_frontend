import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = (file) => fs.readFileSync(file, "utf8");

test("admin exam results page renders with correct styling elements", () => {
  const src = read("src/pages/admin/AdminExamResults.jsx");
  
  // Check that key structural elements exist (check class name strings appear in JSX)
  const dotChecks = [
    "actionBtn",
    "actionBtnView",
    "applyBtn",
    "btn",
    "btnClose",
    "btnDownload",
    "btnPrint",
    "clearBtn",
    "detailItem",
    "detailLabel",
    "detailValue",
    "drawerClose",
    "drawerContent",
    "drawerFooter",
    "drawerHeader",
    "drawerSidebar",
    "drawerTitle",
    "filterCard",
    "filterGroup",
    "filterGroupActions",
    "filterGroupSearch",
    "filterInput",
    "filterLabel",
    "filterRow",
    "filterSelect",
    "gradeNone",
    "gradePill",
    "kpiCard",
    "kpiContent",
    "kpiGrid",
    "kpiIcon",
    "kpiLabel",
    "kpiSubtitle",
    "kpiValue",
    "marksCell",
    "navArrow",
    "navArrows",
    "overallResult",
    "percentageCell",
    "remarksBox",
    "remarksLabel",
    "remarksText",
    "resultDetails",
    "resultHeader",
    "resultLabel",
    "resultPercentage",
    "searchWrapper",
    "statusPill",
    "statusPublished",
    "studentAvatar",
    "studentBadges",
    "studentHeader",
    "studentId",
    "studentInfo",
    "studentName",
    "subjectName",
    "subjectTable",
    "tabActive",
    "tabPanel",
    "tableBody",
    "tableCard",
    "tableCount",
    "tableHeader",
    "tableTitle",
    "tabs",
  ];
  
  const bracketChecks = [
    "exam-badge",
    "exam-card",
    "header-btn",
    "page-shell",
  ];
  
  for (const className of dotChecks) {
    const pattern = `styles.${className}`;
    if (!src.includes(pattern)) {
      throw new Error(`Missing dot-notation class: ${className} (looked for: ${pattern})`);
    }
  }
  
  for (const className of bracketChecks) {
    const pattern = `styles["${className}"]`;
    if (!src.includes(pattern)) {
      throw new Error(`Missing bracket-notation class: ${className} (looked for: ${pattern})`);
    }
  }

  if (!src.includes("<Pagination")) {
    throw new Error("Missing shared Pagination component");
  }
  if (/pagination(?:Info|Btn|Controls|Footer)/.test(src)) {
    throw new Error("Exam results still references removed pagination CSS-module classes");
  }
  
  console.log("All structural elements verified!");
});