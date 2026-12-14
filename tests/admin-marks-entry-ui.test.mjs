import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const page = fs.readFileSync("src/pages/admin/AdminMarksEntry.jsx", "utf8");
const css = fs.readFileSync("src/pages/admin/AdminMarksEntry.module.css", "utf8");
const api = fs.readFileSync("src/api/marks.js", "utf8");

test("marks entry loads its roster from the dedicated session endpoint", () => {
  assert.match(api, /sessionRoster\s*=\s*\(sessionId/);
  assert.match(api, /\/marks\/sessions\/\$\{sessionId\}\/roster/);
  assert.match(page, /marksApi\.sessionRoster\(Number\(sessionId\)\)/);
  // The grid never falls back to a previous session's rows while loading.
  assert.match(page, /Number\(roster\.data\.session_id\)\s*===\s*Number\(sessionId\)/);
});

test("marks entry keeps missing, zero and absent distinct", () => {
  // Missing is derived from the backend status, never a fabricated zero.
  assert.match(page, /s\.status\s*===\s*"missing"/);
  assert.match(page, /row\.marks_obtained\s*!=\s*null\s*\?\s*String\(row\.marks_obtained\)\s*:\s*""/);
  assert.match(page, /value < 0/);
  assert.match(page, /value > meta\.max_marks/);
  // Absent/exempt never show an editable score field.
  assert.match(page, /row\.attendance === "absent"\s*\|\|\s*row\.attendance === "exempt"/);
  // A published row is locked in the UI and defers to the correction flow.
  assert.match(page, /row\.workflow_status === "published"/);
  assert.match(page, /Published marks change only through the correction flow/);
});

test("grades come from the configured scale, never a client threshold table", () => {
  assert.match(page, /activeExam\?\.grade_scale_id/);
  assert.match(page, /academicsApi\.listGradeLevels\(activeExam\.grade_scale_id\)/);
  assert.match(page, /l\.min_score != null && l\.max_score != null/);
  assert.doesNotMatch(page, /score\s*>=\s*\d{2,3}/);
  assert.doesNotMatch(page, /90.*A\+/);
});

test("toolbar wires template, import preview/commit, submit and publish", () => {
  assert.match(page, /marksApi\.importTemplate\(sessionId\)/);
  assert.match(page, /marksApi\.previewImport\(sessionId, file\)/);
  assert.match(page, /marksApi\.commitImport\(importPreview\.batch_id, applyPartial\)/);
  assert.match(page, /setCommitConfirm\(true\)/);
  assert.match(page, /<ConfirmDialog[\s\S]*?Commit import/);
  assert.match(page, /\) > 0 && isAdmin/);
  assert.match(page, /marksApi\.submitSessionMarks\(Number\(sessionId\)\)/);
  assert.match(page, /marksApi\.publishSessionMarks\(Number\(sessionId\)\)/);
  // Publishing stays admin-only and every irreversible action confirms first.
  assert.match(page, /const isAdmin = user\?\.role === "admin"/);
  assert.match(page, /disabled=\{[^}]*!isAdmin/);
  assert.match(page, /<ConfirmDialog[\s\S]*?Submit session/);
  assert.match(page, /<ConfirmDialog[\s\S]*?Publish session/);
  // Import writes nothing until the user explicitly commits.
  assert.match(page, /Nothing is written until you commit/);
});

test("admin-only published-mark flows are preserved in the redesign", () => {
  // Withhold/unwithhold and corrections target a real mark id, never a
  // student or a fabricated row.
  assert.match(page, /marksApi\.withholdMarks\(\[row\.mark_id\]/);
  assert.match(page, /marksApi\.unwithholdMarks\(\[row\.mark_id\]\)/);
  assert.match(page, /marksApi\.correctMark\(row\.mark_id, payload\)/);
  assert.match(page, /marksApi\.listCorrections\(row\.mark_id\)/);
  // The audit trail and the CSV export stay reachable from the new grid.
  assert.match(page, /marksApi\.exportSessionMarks\(sessionId\)/);
  assert.match(page, /CorrectionHistoryModal/);
  assert.match(page, /Corrected value/);
});

test("saving is debounced per cell and Save Draft flushes pending writes", () => {
  assert.match(page, /setTimeout\([\s\S]*?700\)/);
  assert.match(page, /async function flushAll\(\)/);
  assert.match(page, /await Promise\.all\(tasks\.filter\(Boolean\)\)/);
  assert.match(page, /setLastSaved\(new Date\(\)\)/);
});

test("pagination, selection and bulk actions cover the whole result set", () => {
  assert.match(page, /const PER_PAGE_OPTIONS = \[10, 25, 50, 100\]/);
  assert.match(page, /<Pagination[\s\S]*?total=\{students\.length\}[\s\S]*?pageSizeOptions=\{PER_PAGE_OPTIONS\}/);
  assert.match(page, /start=\{\(page - 1\) \* perPage\}/);
  assert.match(page, /end=\{Math\.min\(page \* perPage, students\.length\)\}/);
  assert.match(page, /bulkMarkAbsent/);
  // The summary reads the full roster, not the current page slice.
  assert.match(page, /const missing = students\.filter/);
  assert.match(page, /const entered = total - missing/);
});

test("responsive styles match the desktop/tablet/mobile contract", () => {
  assert.match(css, /grid-template-columns: repeat\(5, minmax\(0, 1fr\)\)/);
  assert.match(css, /grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/);
  assert.match(css, /@media \(max-width: 1200px\)[\s\S]*?grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css, /@media \(max-width: 640px\)[\s\S]*?grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(css, /overflow-x: auto/);
  assert.match(css, /position: sticky/);
});
