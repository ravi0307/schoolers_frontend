import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { lookupOwnMeta } from "../src/utils/parentLeave.js";

const read = (file) => fs.readFileSync(file, "utf8");
const page = read("src/pages/parent/ParentLeave.jsx");
const css = read("src/pages/parent/ParentLeave.module.css");
const rightDrawer = read("src/components/ui/RightDrawer.jsx");
const leaveApi = read("src/api/leave.js");

test("parent leave screen keeps the requested header, summary and table contract", () => {
  assert.ok(page.includes(`title="Leave Management"`));
  assert.ok(page.includes(`subtitle="Apply for leave and track your child's leave requests."`));
  assert.ok(page.includes("Apply for Leave"));
  assert.ok(page.includes("icon={<CalendarCheck2"));

  for (const label of ["Total Leave Requests", "Approved", "Pending", "Rejected"]) {
    assert.ok(page.includes(label), `${label} summary card is required`);
  }

  const columns = [
    "Request ID",
    "Leave Type",
    "From Date",
    "To Date",
    "Days",
    "Reason",
    "Status",
    "Action",
  ];
  for (const column of columns) {
    assert.ok(
      page.includes(`<th scope="col">${column}</th>`),
      `table column ${column} is required`
    );
  }
  assert.ok(
    !page.includes(`<th scope="col">Submitted Date</th>`),
    "submitted date belongs in the details drawer, not the compact table"
  );

  assert.ok(page.includes("No leave requests yet."));
  assert.ok(page.includes("Recent Leave Activity"));
  assert.ok(page.includes("buildActivity(yearLeaves)"));
});

test("the compact table uses one details action and a tinted leave-type icon", () => {
  assert.ok(page.includes("function leaveTypeMeta(type)"));
  assert.ok(page.includes("LEAVE_TYPE_META.Other"));
  for (const tone of [
    "typeSick",
    "typeMedical",
    "typePersonal",
    "typeCasual",
    "typeFamily",
    "typeEmergency",
    "typeOther",
  ]) {
    assert.match(css, new RegExp(`\\.${tone}\\b`), `${tone} tint is required`);
  }

  assert.ok(page.includes("className={styles.rowAction}"));
  assert.ok(page.includes("View details for"));
  assert.equal((page.match(/<Eye\b/g) || []).length, 1, "only the row action uses an eye icon");
  // The backend has no edit or withdraw transition; the UI must not imply one.
  assert.ok(!page.includes("Edit unavailable for"));
  assert.ok(!page.includes("Withdraw unavailable for"));
});

test("leave type metadata ignores inherited object keys", () => {
  const fallback = { icon: "FileText", tone: "typeOther" };
  const meta = { "Sick Leave": { icon: "Thermometer", tone: "typeSick" }, Other: fallback };
  assert.equal(lookupOwnMeta(meta, "constructor", fallback), fallback);
  assert.equal(lookupOwnMeta(meta, "toString", fallback), fallback);
  assert.equal(lookupOwnMeta(meta, "Sick Leave", fallback), meta["Sick Leave"]);
  assert.match(page, /lookupOwnMeta\(LEAVE_TYPE_META, type, LEAVE_TYPE_META\.Other\)/);
});

test("leave filters and pagination are backed by the scoped API", () => {
  for (const token of [
    "filters.year",
    "filters.status",
    "filters.leaveType",
    "filters.from",
    "filters.to",
    "filters.search",
    "PAGE_SIZE_OPTIONS",
    "onPageSizeChange",
    "usePagination(filtered.rows, pageSize)",
    "leaveApi.listMine()",
  ]) {
    assert.ok(page.includes(token), `${token} is required`);
  }
  assert.match(leaveApi, /listMine = \(\) => client\.get\("\/leave\/mine"\)/);
  assert.equal((page.match(/<DatePicker\b/g) || []).length, 4);

  // The default toolbar stays compact; the two date pickers sit behind a disclosure.
  assert.ok(page.includes("const [showDateFilter, setShowDateFilter] = useState(false)"));
  assert.ok(page.includes('aria-controls="leave-date-range"'));
  assert.ok(page.includes('aria-expanded={showDateFilter}'));
  assert.ok(page.includes("{showDateFilter && ("));

  // Fallback years must be April–March so Jan–Mar leaves stay in their own filter.
  assert.ok(page.includes("function academicStartYear(date)"));
  assert.ok(page.includes("return date.getMonth() < 3 ? date.getFullYear() - 1 : date.getFullYear();"));
  assert.ok(page.includes("const to = parseDate(leave?.to_date) || from;"));
  assert.ok(page.includes("const lastYear = Math.max(firstYear, academicStartYear(to));"));
  assert.ok(page.includes("start_date: `${startYear}-04-01`"));
});

test("the apply drawer preserves real request data and only writes supported APIs", () => {
  assert.equal((page.match(/function LeaveDrawer\b/g) || []).length, 1);
  // Optional heading overrides must be bound, otherwise opening the drawer throws.
  assert.match(
    page,
    /function LeaveDrawer\(\{[\s\S]*?mode,[\s\S]*?request,[\s\S]*?title: titleOverride,[\s\S]*?subtitle: subtitleOverride,[\s\S]*?onClose,[\s\S]*?onBeforeClose,[\s\S]*?children,[\s\S]*?footer,[\s\S]*?\}\)/
  );
  assert.ok(page.includes("<RightDrawer"));
  assert.ok(page.includes('icon={mode === "apply"'));
  // RightDrawer uses createPortal for rendering, role="dialog" in RightDrawer.jsx
  const rightDrawerSource = fs.readFileSync("src/components/ui/RightDrawer.jsx", "utf8");
  assert.ok(rightDrawerSource.includes('role="dialog"'));
  assert.ok(rightDrawerSource.includes('aria-modal="true"'));
  assert.ok(rightDrawerSource.includes("data-right-drawer"));
  assert.ok(rightDrawerSource.includes("styles.body"));
  assert.ok(rightDrawerSource.includes("styles.footer"));
  assert.ok(rightDrawerSource.includes("styles.heading"));

  assert.ok(page.includes("leaveApi.createLeave({"));
  assert.ok(page.includes('requester_type: "Student"'));
  assert.ok(page.includes("requester_name: student.name"));
  assert.ok(page.includes("leaveApi.uploadLeaveAttachment(file)"));
  assert.ok(page.includes("resolveMediaUrl(leave.attachment_url)"));
  assert.ok(page.includes("notifyLeaveChanged()"));

  for (const forbidden of [
    "leaveApi.update",
    "leaveApi.cancel",
    "leaveApi.withdraw",
    "/leave/edit",
    "/leave/cancel",
    "/leave/withdraw",
    "approved_by:",
    "approved_at:",
  ]) {
    assert.ok(!page.includes(forbidden), `${forbidden} is not a backend capability`);
  }
});

test("validation, attachment limits and review fields stay honest", () => {
  assert.ok(page.includes("MAX_REASON = 250"));
  assert.ok(page.includes("maxLength={MAX_REASON}"));
  assert.ok(page.includes("{form.reason.length} / {MAX_REASON}"));
  assert.ok(page.includes("formatFileSize(form.attachment.size)"));
  assert.ok(page.includes("if (submitting || uploading || drawer.mode !== \"apply\") return"));
  assert.ok(page.includes("loading={submitting}"));

  assert.ok(page.includes("leave.reviewed_by || \"—\""));
  assert.ok(page.includes("leave.review_remark &&"));
  assert.ok(page.includes("No decision recorded yet"));
});

test("the leave details drawer mirrors the Trip Details layout", () => {
  for (const token of [
    "styles.detailBody",
    "styles.detailHero",
    "styles.detailHeroTop",
    "styles.detailTypeBadge",
    "styles.detailHeroTitle",
    "styles.detailMeta",
    "styles.detailSectionTitle",
    "styles.studentCard",
    "styles.studentAvatar",
    "styles.detailStudentCopy",
    "styles.detailStudentName",
    "styles.detailStudentMeta",
    "styles.detailInfoGrid",
    "styles.detailInfoItem",
    "styles.detailTimeline",
    "styles.detailTimelineItem",
    "styles.detailRail",
    "styles.detailDot",
    "styles.detailLine",
    "styles.detailTimelineBody",
    "styles.detailTimelineHead",
    "styles.detailTimelineLabel",
    "styles.detailTimelineStatus",
    "styles.detailTimelineTime",
    "styles.detailRemarkList",
    "styles.detailRemark",
    "styles.detailRemarkLabel",
    "styles.detailRemarkValue",
    "styles.documentRow",
    "styles.detailNote",
  ]) {
    assert.ok(page.includes(token), `${token} is required in the details drawer`);
  }

  for (const token of [
    "function leaveTypeTone(leave)",
    "function LeaveInfoItem({ label, value })",
    "function LeaveRemark({ label, value })",
    "function LeaveTimelineIcon({ tone })",
    "Student Information",
    "Leave Information",
    "Request Timeline",
    "Remarks",
    "Documents",
    "Awaiting school admin",
    "Decision recorded",
    "cancelled = leave.status === \"Cancelled\"",
    "Request Cancelled",
    "Request no longer active",
    "No decision needed",
    "Request closed by cancellation",
    "No decision recorded yet",
    "No administrator remarks recorded.",
    "No reason recorded.",
    "initials(studentName)",
    "resolveMediaUrl(child?.photo_url)",
  ]) {
    assert.ok(page.includes(token), `${token} is required`);
  }

  // The same badge/tone language and railed timeline as the trip drawer.
  assert.match(css, /\.detailHero\s*\{[^}]*var\(--color-surface\)/);
  assert.match(css, /\.detailTimelineItem\s*\{[^}]*grid-template-columns/);
  assert.match(css, /\.detailDot\[data-tone="success"\]/);
  assert.match(css, /\.detailDot\[data-tone="danger"\]/);
  assert.match(css, /\.detailTimelineStatus\[data-tone="warning"\]/);
  assert.match(css, /@media \(max-width: 40rem\)[\s\S]*\.detailInfoGrid/);

  // RightDrawer uses a sticky Close footer for view/edit modes
  assert.ok(page.includes('const drawerFooter = drawer.mode === "view" || drawer.mode === "edit" ? ('));
  // LeaveDrawer computes title dynamically: `Leave Request <id>` or `Edit <id>`
  assert.ok(page.includes('Leave Request ${displayRequestId'));
});

test("the drawer form is a polished student, duration and document flow", () => {
  for (const token of [
    "styles.studentCard",
    "styles.studentAvatar",
    "styles.studentSelect",
    "styles.segmented",
    "styles.segment",
    "styles.selectWrap",
    "styles.selectIcon",
    "styles.daysSummary",
    "styles.attachmentRow",
    "styles.attachmentCopy",
    "styles.browseButton",
    "styles.formDivider",
  ]) {
    assert.ok(page.includes(token), `${token} is required`);
  }

  assert.ok(page.includes("Choose File"));
  assert.ok(page.includes("PDF, DOC, PNG or JPG"));
  assert.ok(page.includes("No file attached"));
  assert.match(css, /\.studentCard\s*\{[^}]*position:\s*relative/);
  assert.match(css, /\.studentSelect\s*\{[^}]*padding:[^;]*var\(--space-4\)/);
  assert.match(css, /\.studentChevron\s*\{[^}]*position:\s*absolute/);
  assert.match(css, /\.studentChevron\s*\{[^}]*pointer-events:\s*none/);
});

test("review fixes keep child identity, uploads and calendar honest", () => {
  for (const token of [
    "function leaveBelongsToChild(leave, child, kids)",
    "function childForLeave(leave, kids, fallback = null)",
    "String(leave.student_id) === String(child.student_id)",
    "event.target.value === \"\" ? \"\" : Number(event.target.value)",
    "String(kid.student_id) === String(form.studentId)",
    "leaveBelongsToChild(leave, student, childList)",
    "const requestDrawerClose = useCallback(() => {",
    "if (!submitting) closeDrawer();",
    "onBeforeClose={() => !submitting}",
    "uploadGeneration.current += 1;",
    "const drawerLeave = useMemo(",
    "String(leave.leave_id) === String(drawer.leaveId)",
    "This request is no longer available in the leave history.",
    "The school receives only the selected dates. Half Day is a preview",
    "selectedYear ? selectedYear.label : \"All years\"",
    "across all years",
    "function leaveDaysInYear(leave, year) {",
    "total + leaveDaysInYear(leave, selectedYear)",
    "if (!year) return leaveDays(leave.from_date, leave.to_date);",
  ]) {
    assert.ok(page.includes(token), `${token} is required`);
  }

  assert.ok(page.includes("<table className={styles.calendarGrid}"));
  assert.ok(page.includes("const priority = { Rejected: 1, Pending: 2, Approved: 3 };"));
  assert.ok(!page.includes("calendarLeaveCancelled"), "cancelled leave is not an active marker");
  // A pending upload may be abandoned; closing invalidates the upload generation.
  assert.ok(!page.includes("!submitting && !uploading"), "uploading must not block drawer dismissal");
  assert.ok(page.includes('<Button variant="outline" onClick={requestDrawerClose} disabled={submitting}>Cancel</Button>'));
  // RightDrawer uses a similar escape handling pattern
  assert.ok(rightDrawer.includes("document.addEventListener(\"keydown\""));
  assert.match(css, /\.calendarGrid\s*\{[\s\S]*border-collapse/);
});

test("the calendar uses Sun–Sat, rejected markers and a neutral holiday style", () => {
  assert.ok(
    page.includes('["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]'),
    "weeks must start on Sunday"
  );
  assert.ok(page.includes("const firstWeekday = new Date(month.year, month.month, 1).getDay();"));
  assert.ok(page.includes("legendApproved"));
  assert.ok(page.includes("legendPending"));
  assert.ok(page.includes("legendRejected"));
  assert.ok(page.includes("legendHoliday"));
  assert.match(css, /\.calendarLeaveRejected\s*\{/);

  // Weekday cells are table headers, so flex/block would collapse them vertically.
  assert.doesNotMatch(css, /\.calendarWeekday[^{]*\{[^}]*display:\s*(flex|block)/);
  assert.match(css, /\.calendarHoliday\s*\{[^}]*var\(--color-neutral-100\)/);
  assert.ok(page.includes("styles.calendarHolidayMark"));
  assert.match(css, /\.calendarDay\s*\{[^}]*position:\s*relative/);
  assert.match(css, /\.calendarHolidayMark\s*\{[^}]*position:\s*absolute/);
  assert.match(css, /\.calendarLegend\s*\{[^}]*flex-wrap/);
});

test("the activity timeline and side cards match the reference", () => {
  assert.match(css, /\.activityItem:not\(:last-child\)::before/);
  assert.ok(page.includes("className={styles.viewAll}"));
  assert.ok(page.includes('className={styles.attendanceButton} to="/parent/attendance"'));
  assert.ok(page.includes("<ArrowRight size={15}"));
  assert.ok(page.includes("<Info size={16} aria-hidden=\"true\" />"));
  assert.ok(page.includes("styles.guidelines"));
  assert.match(css, /\.guidelines svg\s*\{[^}]*var\(--color-success\)/);
});

test("status colours and responsive drawer widths use tokens", () => {
  for (const name of ["statusApproved", "statusPending", "statusRejected", "statusCancelled"]) {
    assert.match(css, new RegExp(`\\.${name}\\s*\\{`));
  }
  assert.match(css, /var\(--color-success-light\)/);
  assert.match(css, /var\(--color-warning-surface\)/);
  assert.match(css, /var\(--color-error-light\)/);
  // RightDrawer widths
  const rightDrawerCss = read("src/components/ui/RightDrawer.module.css");
  assert.match(rightDrawerCss, /width: min\(100%, 42rem\)/);
  assert.match(rightDrawerCss, /\.(wide|default)\s*\{/);
});

test("loading, empty and error states are present without mock data", () => {
  assert.ok(page.includes('<Spinner label="Loading leave requests" />'));
  assert.ok(page.includes("<ErrorBanner"));
  assert.ok(page.includes("emptyTitle"));
  assert.ok(page.includes("Apply for Leave"));
  assert.doesNotMatch(page, /mock/i);
});
