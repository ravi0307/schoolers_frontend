import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const page = fs.readFileSync("src/pages/admin/AdminLeave.jsx", "utf8");
const styles = fs.readFileSync("src/pages/admin/AdminLeave.module.css", "utf8");

test("leave page uses module CSS and accessible action names", () => {
  assert.match(page, /import styles from "\.\/AdminLeave\.module\.css"/);
  assert.doesNotMatch(page, /style=\{\{/);
  assert.match(page, /aria-label=\{`Approve leave request from/);
  assert.match(page, /aria-label=\{`Reject leave request from/);
  assert.match(styles, /var\(--space-2\)/);
  assert.match(styles, /@media \(max-width: 48rem\)/);
});

test("summary cards show pending, approved, rejected, total counts", () => {
  assert.match(page, /Pending/);
  assert.match(page, /Approved/);
  assert.match(page, /Rejected/);
  assert.match(page, /Total Requests/);
  assert.match(page, /summaryGrid/);
  assert.match(styles, /\.summaryCard\s*\{/);
  assert.match(styles, /\.summaryIcon\s*\{/);
  assert.match(styles, /\.summaryValue\s*\{/);
  assert.match(styles, /\.summaryLabel\s*\{/);
});

test("summary cards use accent colors and icons", () => {
  assert.match(styles, /cardPending/);
  assert.match(styles, /cardApproved/);
  assert.match(styles, /cardRejected/);
  assert.match(styles, /cardTotal/);
  assert.match(page, /AlertCircle/);
  assert.match(page, /CheckCircle/);
  assert.match(page, /XCircle/);
  assert.match(page, /Layers/);
});

test("no HTML entity text renders in UI except pagination arrows", () => {
  assert.doesNotMatch(page, />&check;</);
  assert.doesNotMatch(page, />&cross;</);
  assert.doesNotMatch(page, />&zigzag;</);
  assert.doesNotMatch(page, />&layers;</);
});

test("filter toolbar provides search, role, status, dates, sort", () => {
  assert.match(page, /Search by applicant name/);
  assert.match(page, /All roles/);
  assert.match(page, /All statuses/);
  assert.match(page, /From Date/);
  assert.match(page, /To Date/);
  assert.match(page, /Sort By/);
  assert.match(page, /Newest first/);
  assert.match(page, /Oldest first/);
  assert.match(page, /Clear Filters/);
  assert.match(page, /Apply Filters/);
  assert.match(styles, /\.filterRow\s*\{/);
});

test("header has Refresh and Export actions", () => {
  assert.match(page, /RefreshCw/);
  assert.match(page, /Download/);
  assert.match(page, /aria-label="Refresh leave requests"/);
  assert.match(styles, /\.headerActions\s*\{/);
});

test("approve and reject open a remark dialog with confirm and cancel", () => {
  assert.match(page, /from "\.\.\/\.\.\/components\/ui\/Modal"/);
  assert.match(page, /openDecision\(leave, "Approved"\)/);
  assert.match(page, /openDecision\(leave, "Rejected"\)/);
  assert.match(page, /titleId="leave-decision-title"/);
  assert.match(page, /htmlFor="leave-decision-remark"/);
  assert.match(page, /<textarea/);
  assert.match(page, /Cancel\s*<\/button>/);
  assert.match(page, /\{ remark: remark\.trim\(\) \}/);
  assert.match(page, /leaveApi\.approveLeave\(decision\.request\.leave_id, body\)/);
  assert.match(page, /leaveApi\.rejectLeave\(decision\.request\.leave_id, body\)/);
});

test("remarks are mandatory for approve and reject", () => {
  assert.match(page, /Remarks are required/);
  assert.match(page, /disabled=\{savingDecision \|\| !remark\.trim\(\)\}/);
  assert.match(page, /requiredMark/);
});

test("decision submit guards double submits", () => {
  assert.match(page, /if \(!decision \|\| savingDecision\) return/);
  assert.match(page, /disabled=\{savingDecision\}/);
  assert.match(page, /savingDecision \? "Saving…" :/);
});

test("pending buttons open the dialog instead of deciding directly", () => {
  assert.doesNotMatch(page, /approveLeave\(id\)/);
  assert.doesNotMatch(page, /rejectLeave\(id\)/);
  assert.match(page, /setDecision\(\{ request, action \}\)/);
});

test("pending requests is horizontal cards not a table", () => {
  assert.match(page, /pendingCard/);
  assert.match(page, /pendingApplicant/);
  assert.match(page, /pendingDetails/);
  assert.match(page, /pendingActionsGroup/);
  assert.match(page, /pendingList/);
  assert.match(styles, /\.pendingCard\s*\{/);
  assert.match(styles, /\.btnApprove\s*\{/);
  assert.match(styles, /\.btnReject\s*\{/);
});

test("pending cards display requested-on timestamp from created_at", () => {
  assert.match(page, /l\.created_at/);
  assert.match(page, /Requested On/);
});

test("leave history is a structured table showing decision remarks and reviewer", () => {
  assert.match(page, /<th[^>]*>Applicant<\/th>/);
  assert.match(page, /<th[^>]*>Role<\/th>/);
  assert.match(page, /<th[^>]*>Leave Period<\/th>/);
  assert.match(page, /<th[^>]*>Days<\/th>/);
  assert.match(page, /<th[^>]*>Reason<\/th>/);
  assert.match(page, /<th[^>]*>Status<\/th>/);
  assert.match(page, /<th[^>]*>Reviewed By<\/th>/);
  assert.match(page, /<th[^>]*>Remarks<\/th>/);
  assert.match(page, /l\.review_remark/);
  assert.match(page, /l\.reviewed_by/);
  assert.match(styles, /\.historySub\s*\{/);
  assert.match(styles, /\.historyRemark\s*\{[^}]*overflow-wrap:\s*anywhere/s);
  assert.match(styles, /\.historyEmpty\s*\{/);
});

test("pagination uses page numbers for both sections", () => {
  assert.match(page, /usePagination\(pending, pageSize\)/);
  assert.match(page, /usePagination\(history, pageSize\)/);
  assert.match(styles, /\.pagination\s*\{/);
  assert.match(styles, /\.pagerBtn\s*\{/);
  assert.match(styles, /\.pagerBtnActive\b/);
  assert.match(page, /aria-label="Previous page"/);
  assert.match(page, /aria-label="Next page"/);
});

test("pagination rows per page on one line", () => {
  assert.match(styles, /\.pageSize\s*\{/);
  assert.match(styles, /white-space:\s*nowrap/);
  assert.match(page, /Rows per page/);
});

test("section headings are visible against dark background", () => {
  assert.match(page, /Pending Requests/);
  assert.match(page, /Leave History/);
  assert.match(styles, /\.sectionTitle\s*\{/);
  assert.match(styles, /color: var\(--color-text-on-dark\)/);
});

test("request detail modal is available", () => {
  assert.match(page, /openDetail\(/);
  assert.match(page, /Leave Request Details/);
  assert.match(page, /View Details/);
  assert.match(page, /panelClassName=\{styles\.detailBox\}/);
  assert.match(styles, /\.detailBox\s*\{/);
});

test("filter actions sit side by side in one toolbar row", () => {
  assert.match(page, /className=\{styles\.filterActions\}/);
  assert.match(page, /Apply Filters/);
  assert.match(page, /Clear Filters/);
  assert.match(styles, /\.filterActions\s*\{[^}]*display:\s*flex/s);
});

test("pending cards create a three-section grid with no clipping", () => {
  assert.match(styles, /\.pendingCard\s*\{[^}]*display:\s*grid/s);
  assert.match(styles, /grid-template-columns:\s*minmax\(11rem,\s*0\.85fr\)\s*minmax\(0,\s*2\.15fr\)\s*auto/);
  assert.match(styles, /\.pendingActionsGroup\s*\{[^}]*align-items:\s*flex-end/s);
  assert.match(styles, /\.pendingActionButtons\s*\{[^}]*flex-wrap:\s*nowrap/s);
});

test("pagination uses chevron icons and renders a single compact footer", () => {
  assert.match(page, /ChevronLeft/);
  assert.match(page, /ChevronRight/);
  assert.match(styles, /\.pagerInfo\s*\{[^}]*white-space:\s*nowrap/s);
  assert.match(styles, /\.pageSizeLabel\s*\{[^}]*white-space:\s*nowrap/s);
  assert.match(styles, /\.pagerBtn\s*\{[^}]*width:\s*2\.25rem/s);
});

test("history table removes duplicate role from the applicant cell", () => {
  assert.match(page, /<span className=\{styles\.historyName\}>\{leave\.requester_name\}<\/span>/);
  assert.match(styles, /\.historyTable\s*\{[^}]*table-layout:\s*fixed/s);
});

test("approve button uses solid green, reject uses red outline", () => {
  assert.match(styles, /\.btnApprove\s*\{/);
  assert.match(styles, /\.btnReject\s*\{/);
  assert.match(page, /btnApprove/);
  assert.match(page, /btnReject/);
});

test("export writes the filtered leave rows to a CSV download", () => {
  assert.match(page, /const handleExport = useCallback\(/);
  assert.match(page, /filtered\.map\(/);
  assert.match(page, /new Blob\(\[csv\], \{ type: "text\/csv;charset=utf-8;" \}\)/);
  assert.match(page, /link\.download = `leave-requests-/);
});

test("remarks and leave period columns have adequate width in history table", () => {
  assert.match(styles, /\.colRemarks\s*\{\s*width:\s*18%\s*;?\s*\}/);
  assert.match(styles, /\.colPeriod\s*\{\s*width:\s*16%\s*;?\s*\}/);
  assert.match(styles, /\.historyTable :global\(\.pill\)\s*\{[^}]*white-space:\s*nowrap/s);
});
