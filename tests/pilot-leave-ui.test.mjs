import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const read = (file) => fs.readFileSync(path.resolve(file), "utf8");
const page = read("src/pages/pilot/PilotLeave.jsx");
const css = read("src/pages/pilot/PilotLeave.module.css");
const leaveApi = read("src/api/leave.js");

test("pilot leave page keeps the shell and two-card layout", () => {
  assert.match(page, /<PilotShell>/);
  assert.match(page, /styles\.layout/);
  assert.match(page, /New Leave Request/);
  assert.match(page, /Leave History/);
  assert.match(css, /\.layout\s*\{[^}]*grid-template-columns:/s);
});

test("the request form exposes a leave type, both dates, and an inclusive day count", () => {
  assert.match(page, /const LEAVE_TYPES = \[/);
  for (const type of ["Sick Leave", "Medical Leave", "Personal Leave", "Casual Leave", "Other"]) {
    assert.ok(page.includes(`"${type}"`), `${type} should be selectable`);
  }
  assert.equal((page.match(/<DatePicker\b/g) || []).length, 2);
  assert.match(page, /const days = countDays\(fromDate, toDate\)/);
  assert.match(page, /Math\.round\(\(end - start\) \/ 86400000\) \+ 1/);
  assert.match(page, /Number of Days/);
});

test("submission sends the classified leave type and optional attachment", () => {
  assert.match(page, /leave_type: leaveType/);
  assert.match(page, /attachment_url: attachment\?\.url \|\| null/);
  assert.match(page, /requester_type: "Pilot"/);
  assert.match(page, /leaveApi\.createLeave\(/);
});

test("the reason is capped at 250 characters with a live counter", () => {
  assert.match(page, /const MAX_REASON = 250/);
  assert.match(page, /maxLength=\{MAX_REASON\}/);
  assert.match(page, /\{reason\.length\} \/ \{MAX_REASON\}/);
  assert.match(css, /\.counterFull\s*\{/);
});

test("attachments upload through the leave endpoint, not the admin-only school route", () => {
  assert.match(page, /leaveApi\.uploadLeaveAttachment\(file\)/);
  assert.match(leaveApi, /export function uploadLeaveAttachment/);
  assert.match(leaveApi, /\.post\("\/leave\/attachments"/);
  assert.doesNotMatch(leaveApi, /documents\/upload/);
});

test("history filters by status and paginates with the shared pager", () => {
  assert.match(page, /const STATUS_OPTIONS = \[/);
  assert.match(page, /statusFilter === "all"/);
  assert.match(page, /usePagination\(filtered\)/);
  assert.match(page, /pager\.pageItems\.map\(/);
  assert.match(page, /<Pagination \{\.\.\.pager\}[^>]*label="requests"/);
});

test("selecting a history row opens a focus-trapped details drawer", () => {
  assert.match(page, /function LeaveDetailsDrawer/);
  assert.match(page, /role="dialog"/);
  assert.match(page, /aria-modal="true"/);
  assert.match(page, /event\.key === "Escape"/);
  assert.match(page, /event\.key === "Tab"/);
  assert.match(page, /document\.body\.style\.overflow = "hidden"/);
  assert.match(page, /previouslyFocused\.focus\(\)/);
  assert.match(css, /\.drawerPanel\s*\{[^}]*width:\s*min\(32rem, 100vw\)/s);
});

test("the drawer shows request and approval information, including reviewer details", () => {
  assert.match(page, /Request Information/);
  assert.match(page, /Approval Information/);
  assert.match(page, /const reviewerLabel = approved \? "Approved By" : "Reviewed By"/);
  assert.match(page, /const reviewedOnLabel = approved \? "Approved On" : "Reviewed On"/);
  assert.match(page, /\{leave\.reviewed_by \|\| "—"\}/);
  assert.match(page, /\{leave\.review_remark &&/);
  assert.match(page, /awaiting review by your school admin/);
});

test("the drawer links an attachment through the resolved API path", () => {
  assert.match(page, /\{leave\.attachment_url &&/);
  assert.match(page, /resolveMediaUrl\(leave\.attachment_url\)/);
  assert.match(page, /downloadLink/);
});

test("status pills, calendar tiles, and responsive breakpoints match the pilot theme", () => {
  assert.match(css, /\.statusApproved\s*\{/);
  assert.match(css, /\.statusPending\s*\{/);
  assert.match(css, /\.statusRejected\s*\{/);
  assert.match(css, /\.calTile\s*\{[^}]*background:\s*#eceafd/s);
  assert.match(css, /@media \(max-width: 64rem\)\s*\{[^}]*\.layout/s);
  assert.match(css, /@media \(max-width: 40rem\)\s*\{[^}]*\.drawerPanel/s);
});
