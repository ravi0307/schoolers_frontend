import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { asArray, sameId, todayIso } from "../src/utils/teacherPortal.js";

const root = path.resolve(".");

function source(file) {
  return fs.readFileSync(path.join(root, file), "utf8");
}

function assertContains(file, patterns) {
  const text = source(file);
  for (const pattern of patterns) {
    assert.match(text, pattern, `${file} is missing ${pattern}`);
  }
}

function assertOmits(file, patterns) {
  const text = source(file);
  for (const pattern of patterns) {
    assert.doesNotMatch(text, pattern, `${file} must not contain ${pattern}`);
  }
}

test("teacher responsibility identity comes from the JWT-scoped 'me' endpoint", () => {
  assertContains("src/api/people.js", [
    /myTeacherResponsibilities = \(\) =>/,
    /client\.get\("\/teachers\/me\/responsibilities"\)/,
  ]);
  assertContains("src/context/TeacherContext.jsx", [
    /peopleApi\.myTeacherResponsibilities\(\)/,
    /normalizeResponsibilities/,
    /classTeacherClassIds/,
    /function canMonitorClass\(classId\)/,
    /function canTeachSubject\(classId, subjectId\)/,
    /function hasPermission\(permissionKey\)/,
    /canMarkAttendance: canTeachSubject/,
  ]);
  // A legacy [] response must be tolerated rather than crashing the portal.
  assertContains("src/context/TeacherContext.jsx", [
    /Array\.isArray\(value\) \? value : \[\]/,
  ]);
});

test("teacher write helpers never send actor or school identity in payloads", () => {
  // Scope the check to the new helpers: legacy admin report helpers still
  // pass school_id query parameters for their own read-only endpoints.
  const between = (file, startMarker, endMarker) => {
    const text = source(file);
    const start = text.indexOf(startMarker);
    assert.ok(start >= 0, `${file} is missing ${startMarker}`);
    const end = endMarker ? text.indexOf(endMarker, start) : text.length;
    assert.ok(end > start, `${file} is missing ${endMarker}`);
    return text.slice(start, end);
  };
  const additions = [
    between("src/api/attendance.js", "// Teacher Portal attendance workflow"),
    between("src/api/marks.js", "// A teacher proposes", "// Read-only correction audit trail"),
    between("src/api/gallery.js", "// Teacher Portal gallery workflow"),
  ];
  for (const text of additions) {
    assert.doesNotMatch(text, /teacher_id:/, "client must not send a teacher id");
    assert.doesNotMatch(text, /school_id:/, "client must not send a school id");
    assert.doesNotMatch(text, /marked_by:/, "client must not choose the marker");
    assert.doesNotMatch(text, /entered_by:/, "client must not choose the enterer");
  }
  assertContains("src/api/attendance.js", [
    /client\.post\("\/attendance\/sessions"/,
    /client\.post\(`\/attendance\/sessions\/\$\{sessionId\}\/submit`\)/,
    /client\.get\(`\/attendance\/classes\/\$\{classId\}\/sheet`/,
    /client\.post\("\/attendance\/corrections"/,
  ]);
  assertContains("src/api/marks.js", [
    /client\.post\("\/marks\/correction-requests"/,
    /client\.get\("\/marks\/correction-requests"/,
  ]);
  assertContains("src/api/gallery.js", [
    /\.post\("\/media\/gallery\/uploads"/,
    /client\.get\("\/media\/gallery\/pending"\)/,
    /client\.post\(`\/media\/gallery\/\$\{mediaId\}\/approve`\)/,
    /client\.post\(`\/media\/gallery\/\$\{mediaId\}\/reject`\)/,
  ]);
});

test("new teacher routes are registered and every legacy route survives", () => {
  const app = source("src/App.jsx");
  for (const path of [
    "workspace",
    "classes/:classId",
    "subjects/:classId/:subjectId",
    "academics/attendance",
    "academics/marks",
    "notifications",
    // Legacy routes must remain addressable.
    "dashboard",
    "attendance",
    "marks",
    "timetable",
    "broadcast",
    "gallery",
    "report",
  ]) {
    assert.ok(app.includes(`path="${path}"`), `missing /teacher/${path} route`);
  }
  for (const component of [
    "TeacherWorkspace",
    "ClassWorkspace",
    "SubjectWorkspace",
    "TeacherAttendanceWorkspace",
    "TeacherMarksWorkspace",
    "TeacherNotifications",
  ]) {
    assert.match(app, new RegExp(`import ${component} from`), `${component} is not imported`);
  }
});

test("teacher navigation is grouped, badged and keeps the legacy labels", () => {
  const shell = source("src/components/layout/TeacherShell.jsx");
  for (const nav of [
    'to: "/teacher/workspace"',
    'to: "/teacher/dashboard"',
    'to: "/teacher/academics/attendance"',
    'to: "/teacher/academics/marks"',
    'to: "/teacher/broadcast"',
    'icon: Megaphone',
    'label: "Broadcast"',
    'to: "/teacher/gallery"',
    'label: "My Report"',
    'to: "/teacher/report"',
    'to: "/teacher/notifications"',
  ]) {
    assert.ok(shell.includes(nav), `teacher nav is missing ${nav}`);
  }
  assert.match(shell, /section: "My Work"/);
  assert.match(shell, /section: "Academics"/);
  assert.match(shell, /section: "Communication"/);
  assert.match(shell, /communicationApi\.teacherUnreadCount\(\)/);
  assert.match(shell, /badge: unreadCount \|\| undefined/);
});

test("teacher portal opens on the dashboard and shares one unread count", () => {
  const app = source("src/App.jsx");
  assert.match(app, /teacher: "\/teacher\/dashboard"/);
  assert.match(app, /<Route index element=\{<Navigate to="dashboard" replace \/>\} \/>/);
  assert.match(app, /<TeacherNotificationProvider>/);
  const shell = source("src/components/layout/TeacherShell.jsx");
  assert.match(shell, /export function TeacherNotificationProvider/);
  assert.match(shell, /export function useTeacherNotifications/);
  assert.match(shell, /useTeacherNotifications\(\)/);
});

test("attendance workflow cannot overwrite another teacher's locked sheet", () => {
  const page = source("src/pages/teacher/TeacherAttendanceWorkspace.jsx");
  assertContains("src/pages/teacher/TeacherAttendanceWorkspace.jsx", [
    /attendanceApi\.saveAttendanceSession/,
    /attendanceApi\.submitAttendanceSession/,
    /attendanceApi\.requestAttendanceCorrection/,
    /row\.marked_by/,
    /workflow !== "locked"/,
    /canTeachSubject\(classId, subjectId\)/,
  ]);
  assert.ok(page.includes("You can only edit your own draft sheets"));
});

test("published marks are changed only through teacher requests and admin approval", () => {
  assertContains("src/pages/teacher/TeacherMarksWorkspace.jsx", [
    /marksApi\.upsertMark/,
    /marksApi\.createMarkCorrectionRequest/,
    /marksApi\.listMarkCorrectionRequests/,
    /mark\.workflow_status === "published"/,
    /canTeachSubject\(classId, subjectId\)/,
    /Published marks are never overwritten directly/,
  ]);
  // A Class Teacher can monitor another subject's marks but cannot write them.
  assertContains("src/pages/teacher/ClassWorkspace.jsx", [
    /marksApi\.classMarks\(classId\)/,
    /canMonitorClass\(classId\)/,
  ]);
  assertContains("src/pages/teacher/SubjectWorkspace.jsx", [
    /owns \|\| canMonitorClass\(classId\)/,
    /createMarkCorrectionRequest/,
  ]);
});

test("teacher inbox is owned by the signed-in teacher", () => {
  assertContains("src/pages/teacher/TeacherNotifications.jsx", [
    /communicationApi\.teacherNotifications\(query\)/,
    /communicationApi\.teacherUnreadCount\(\)/,
    /communicationApi\.markTeacherNotificationRead/,
    /communicationApi\.markTeacherNotificationUnread/,
    /communicationApi\.markAllTeacherNotificationsRead/,
  ]);
  assertOmits("src/pages/teacher/TeacherNotifications.jsx", [
    /teacherId/,
    /schoolId/,
    /userId/,
  ]);
});

test("gallery drafts need approval without changing the shared GalleryView contract", () => {
  assertContains("src/components/gallery/TeacherGalleryBatchUpload.jsx", [
    /uploadGalleryBatch/,
    /drafts await admin approval/,
  ]);
  assertContains("src/pages/teacher/TeacherGallery.jsx", [
    /<TeacherGalleryBatchUpload/,
    /<GalleryView canUpload canManage formOpen=\{formOpen\} onFormOpenChange=\{setFormOpen\}/,
  ]);
  assertContains("src/pages/admin/AdminGallery.jsx", [
    /<GalleryApprovalQueue/,
    /<GalleryView canUpload canManage formOpen=\{formOpen\} onFormOpenChange=\{setFormOpen\}/,
  ]);
  assertContains("src/components/gallery/GalleryApprovalQueue.jsx", [
    /approveGalleryUpload/,
    /rejectGalleryUpload/,
    /pending gallery approvals/i,
  ]);
});

test("school-wide broadcasts require an explicit teacher permission", () => {
  const page = source("src/pages/teacher/TeacherBroadcast.jsx");
  assert.match(page, /hasPermission\("school_broadcast"\)/);
  assert.match(page, /canSchoolBroadcast && <option value="school">/);
  assert.match(page, /scope === "school" && !canSchoolBroadcast/);
  assert.match(page, /You need school broadcast permission/);
});

test("teacher portal helpers normalise legacy array responses and ids", () => {
  assert.deepEqual(asArray(null), []);
  assert.deepEqual(asArray([1, 2]), [1, 2]);
  assert.equal(sameId(1, "1"), true);
  assert.equal(sameId(null, 1), false);
  assert.match(todayIso(), /^\d{4}-\d{2}-\d{2}$/);
});
