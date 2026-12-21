import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const page = fs.readFileSync("src/pages/admin/AdminLeave.jsx", "utf8");
const styles = fs.readFileSync("src/pages/admin/AdminLeave.module.css", "utf8");
const sharedPagination = fs.readFileSync("src/components/ui/Pagination.jsx", "utf8");
const sharedPaginationStyles = fs.readFileSync("src/styles/global.css", "utf8");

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
  assert.match(page, /styles\.searchWrap/);
  assert.match(page, /styles\.filterInput/);
  assert.match(styles, /\.searchWrap\s*\{/);
  assert.match(styles, /\.filterInput\s*\{/);
});

test("header has Refresh and Export actions", () => {
  assert.match(page, /RefreshCw/);
  assert.match(page, /Download/);
  assert.match(page, /aria-label="Refresh leave requests"/);
  assert.match(styles, /\.headerActions\s*\{/);
});

test("approve and reject open a remark drawer with confirm and cancel", () => {
  assert.match(page, /from "\.\.\/\.\.\/components\/ui\/RightDrawer"/);
  assert.match(page, /openDecision\(leave, "Approved"\)/);
  assert.match(page, /openDecision\(leave, "Rejected"\)/);
  assert.match(page, /leave-decision-remark/);
  assert.match(page, /htmlFor="leave-decision-remark"/);
  assert.match(page, /<textarea/);
  // Match Button components in footer (handles multi-line formatting)
  assert.match(page, /<Button[^>]*variant="outline"[^>]*>[\s\S]*?Cancel[\s\S]*?<\/Button>/);
  assert.match(page, /{ remark: remark\.trim\(\) }/);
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

test("pending requests renders a compact seven-column table", () => {
  assert.match(page, /styles\.pendingTableCard/);
  assert.match(page, /className=\{`data-table \$\{styles\.pendingTable\}`\}/);
  assert.match(page, /styles\.pendingApplicant/);
  assert.match(page, /styles\.pendingActionButtons/);
  assert.match(styles, /\.pendingTableCard\s*\{/);
  assert.match(styles, /\.pendingTable\s*\{[^}]*table-layout:\s*fixed/s);
  assert.match(styles, /\.btnApprove\s*\{/);
  assert.match(styles, /\.btnReject\s*\{/);
  assert.match(styles, /\.btnView\s*\{/);
  assert.doesNotMatch(page, /pendingCard/);
  assert.doesNotMatch(page, /pendingList/);
});

test("pending table columns follow the reference order", () => {
  const columns = [
    "Applicant",
    "Role",
    "Leave Period",
    "Days",
    "Reason",
    "Requested On",
    "Actions",
  ];
  const positions = columns.map((column) => page.indexOf(`>${column}</th>`));
  positions.forEach((position) => assert.ok(position > -1, `missing ${columns[positions.indexOf(position)]} column`));
  for (let index = 1; index < positions.length; index += 1) {
    assert.ok(positions[index] > positions[index - 1], `${columns[index]} must follow ${columns[index - 1]}`);
  }
  assert.match(page, /styles\.pcolApplicant/);
  assert.match(page, /styles\.pcolRole/);
  assert.match(page, /styles\.pcolPeriod/);
  assert.match(page, /styles\.pcolDays/);
  assert.match(page, /styles\.pcolReason/);
  assert.match(page, /styles\.pcolRequested/);
  assert.match(page, /styles\.pcolActions/);
});

test("pending table keeps the status badge inside the applicant cell", () => {
  const pendingTable = page.slice(
    page.indexOf("Pending Requests — compact seven-column table"),
    page.indexOf("{/* Leave History */}")
  );
  assert.match(page, /styles\.pendingStatusBadge/);
  assert.match(styles, /\.pendingStatusBadge\s*\{/);
  assert.doesNotMatch(pendingTable, /<th[^>]*>Status<\/th>/);
  assert.match(page, /<th className=\{styles\.colStatus\}>Status<\/th>/);
});

test("pending table pagination sits inside the same container", () => {
  assert.match(page, /<\/table>\s*<\/div>\s*\{renderPagination\(pendingPager,/);
});

test("pending table displays requested-on timestamp from created_at", () => {
  assert.match(page, /leave\.created_at/);
  assert.match(page, /formatDateTime\(leave\.created_at\)/);
  assert.match(page, /Requested On/);
  assert.doesNotMatch(page, /formatDate\(leave\.created_at\)/);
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
  assert.match(page, /leave\.review_remark/);
  assert.match(page, /leave\.reviewed_by/);
  assert.match(page, /leave\.reviewed_at/);
  assert.match(page, /styles\.reviewedName/);
  assert.match(styles, /\.reviewedName\s*\{/);
  assert.match(styles, /\.historySub\s*\{/);
  assert.match(styles, /\.historyRemark\s*\{[^}]*overflow-wrap:\s*anywhere/s);
  assert.match(styles, /\.historyEmpty\s*\{/);
});

test("pagination uses page numbers for both sections", () => {
  assert.match(page, /usePagination\(pending, pageSize\)/);
  assert.match(page, /usePagination\(history, pageSize\)/);
  assert.match(page, /import Pagination, \{ usePagination \}/);
  assert.match(page, /<Pagination[\s\S]*?pageSizeOptions=\{\[5, 10, 25\]\}/);
  assert.match(sharedPagination, /pager-num\$\{page === n/);
  assert.match(sharedPagination, /aria-label="Previous page"/);
  assert.match(sharedPagination, /aria-label="Next page"/);
});

test("pagination rows per page on one line", () => {
  assert.match(sharedPaginationStyles, /\.pager-size\s*\{[^}]*display:\s*inline-flex/s);
  assert.match(sharedPaginationStyles, /\.pager-size\s*\{[^}]*gap:/s);
  assert.match(sharedPagination, /pageSizeLabel = "Rows per page"/);
});

test("section headings are visible against dark background", () => {
  assert.match(page, /Pending Requests/);
  assert.match(page, /Leave History/);
  assert.match(styles, /\.sectionTitle\s*\{/);
  assert.match(styles, /color: var\(--color-text-on-dark\)/);
});

test("request detail drawer is available", () => {
  assert.match(page, /openDetail\(/);
  assert.match(page, /Leave Request Details/);
  assert.match(page, /View Details/);
  assert.match(page, /<RightDrawer[\s\S]*?title="Leave Request Details"/);
  assert.match(styles, /\.detailBody\s*\{/);
  assert.doesNotMatch(page, /Eye/);
});

test("filter actions sit side by side in one toolbar row", () => {
  assert.match(page, /className=\{styles\.filterActions\}/);
  assert.match(page, /Apply Filters/);
  assert.match(page, /Clear Filters/);
  assert.match(styles, /\.filterActions\s*\{[^}]*display:\s*flex/s);
});

test("pending table uses fixed columns and keeps compact actions within its scroll container", () => {
  assert.match(styles, /\.pendingTable\s*\{[^}]*min-width:\s*66rem/s);
  assert.match(styles, /\.pendingTable\s*\{[^}]*table-layout:\s*fixed/s);
  assert.match(styles, /\.pendingActionButtons\s*\{[^}]*align-items:\s*center/s);
  assert.match(styles, /\.pendingActionButtons\s*\{[^}]*justify-content:\s*flex-end/s);
  assert.match(styles, /\.pendingActionButtons\s*\{[^}]*flex-wrap:\s*nowrap/s);
});

test("pagination uses the shared compact footer and preserves readable disabled controls", () => {
  assert.match(page, /<Pagination/);
  assert.match(sharedPaginationStyles, /\.pager\s*\{/);
  assert.match(sharedPaginationStyles, /\.pager \.btn\.ghost:not\(\.pager-num\.is-active\):disabled\s*\{[^}]*opacity:\s*1/s);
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

test("history table gives the leave period enough room for one line", () => {
  assert.match(styles, /\.colRemarks\s*\{\s*width:\s*11\.5%\s*;?\s*\}/);
  assert.match(styles, /\.colPeriod\s*\{\s*width:\s*20\.5%\s*;?\s*\}/);
  assert.match(styles, /\.historyTable :global\(\.pill\)\s*\{[^}]*white-space:\s*nowrap/s);
  assert.match(styles, /\.periodValue\s*\{[^}]*display:\s*inline-flex/s);
});

test("history actions are right-aligned and use the compact button size", () => {
  assert.match(styles, /\.historyTable th\.actionsCol\s*\{[^}]*text-align:\s*right/s);
  assert.match(styles, /\.historyTable td\.actionsCell\s*\{[^}]*text-align:\s*right/s);
  assert.match(styles, /\.historyTable td \.historyAction\s*\{[^}]*height:\s*2\.25rem/s);
});

test("leave periods use a calendar icon in the pending table and history", () => {
  assert.match(page, /CalendarDays size=\{14\}/);
  assert.match(page, /styles\.pendingPeriodCell/);
  assert.match(page, /styles\.periodValue/);
  assert.match(styles, /\.pendingPeriodCell\s*\{/);
  assert.match(styles, /\.periodValue\s*\{/);
});

test("filter actions use filter and clear icons", () => {
  assert.match(page, /<Filter size=\{15\}/);
  assert.match(page, /<XIcon size=\{15\}/);
});
