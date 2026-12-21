import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  asArray,
  assessmentLabel,
  attendanceClassOptions,
  attendancePercentage,
  canEnterSession,
  catalogOptions,
  correctionAuditTrail,
  correctionCounts,
  distributionFromRows,
  examinationRows,
  filterExaminationRows,
  formatDate,
  hasTeachingAssignment,
  monthBounds,
  monthTitle,
  previousMonths,
  rosterCounters,
  sameId,
  sessionAction,
  todayIso,
  uniqueOptions,
} from "../src/utils/teacherPortal.js";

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
    /function canMarkAttendance\(classId\)/,
    /return canMonitorClass\(classId\)/,
    /function hasPermission\(permissionKey\)/,
    /canMarkAttendance,/,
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
    /subject_id: null/,
    /client\.post\(`\/attendance\/sessions\/\$\{sessionId\}\/submit`\)/,
    /client\.get\(`\/attendance\/classes\/\$\{classId\}\/sheet`/,
    /client\.get\(`\/attendance\/classes\/\$\{classId\}\/range`/,
    /client\.get\("\/attendance\/history",/,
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

test("teacher navigation is grouped, badged and follows the communication design", () => {
  const shell = source("src/components/layout/TeacherShell.jsx");
  for (const nav of [
    'to: "/teacher/workspace"',
    'to: "/teacher/dashboard"',
    'to: "/teacher/academics/attendance"',
    'to: "/teacher/academics/marks"',
    'to: "/teacher/broadcast"',
    'icon: Megaphone',
    'label: "Sent Broadcasts"',
    'label: "Drafts"',
    'to: "/teacher/gallery"',
    'label: "Reports Dashboard"',
    'to: "/teacher/reports"',
    'to: "/teacher/reports/attendance"',
    'to: "/teacher/reports/salary"',
    'to: "/teacher/reports/leave"',
    'to: "/teacher/reports/teaching"',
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
  const teacherStart = app.indexOf('path="/teacher"');
  const teacherEnd = app.indexOf("{/* Staff */}", teacherStart);
  assert.ok(teacherStart >= 0 && teacherEnd > teacherStart, "teacher route branch is missing");
  const teacherRoutes = app.slice(teacherStart, teacherEnd);
  assert.match(app, /teacher: "\/teacher\/dashboard"/);
  assert.match(teacherRoutes, /<Route index element=\{<Navigate to="dashboard" replace \/>\} \/>/);
  assert.match(teacherRoutes, /<TeacherNotificationProvider>/);

  const shell = source("src/components/layout/TeacherShell.jsx");
  assert.match(shell, /export function TeacherNotificationProvider/);
  assert.match(shell, /export function useTeacherNotifications/);
  assert.match(shell, /refetch: refreshUnreadCount/);
  // Scope this to the shell body so the hook declaration cannot satisfy it.
  const shellBody = shell.slice(shell.indexOf("export default function TeacherShell"));
  assert.match(shellBody, /const \{ unreadCount \} = useTeacherNotifications\(\);/);
});

test("attendance writes belong to the Class Teacher and are draft-only", () => {
  const file = "src/pages/teacher/TeacherAttendanceWorkspace.jsx";
  const page = source(file);
  assertContains(file, [
    /canMarkAttendance\(classId\)/,
    /const owns = canMarkAttendance\(classId\)/,
    /const EDITABLE_WORKFLOWS = new Set\(\["draft", "unmarked"\]\)/,
    /const LOCKED_WORKFLOWS = new Set\(\["submitted", "locked"\]\)/,
    /const CORRECTION_STATUSES = \["Present", "Absent"\]/,
    /row\.marked_by/,
    /const ownedByMe = ownerIds\.length === 0 \|\| ownerIds\.every/,
    /const canEdit = owns && ownedByMe && EDITABLE_WORKFLOWS\.has\(workflow\)/,
    /clearOnChange: true, clearOnError: true/,
    /const sheetReady = !sheetLoading && !sheetError && sheet != null/,
    /const rosterReady = !studentsLoading && !studentsError && students != null/,
    /hasUnsavedStatuses/,
    /async function persistDraft\(\)/,
    /if \(hasUnsavedStatuses\) await persistDraft\(\);/,
    /attendanceApi\.saveAttendanceSession/,
    /attendanceApi\.submitAttendanceSession/,
    /attendanceApi\.requestAttendanceCorrection/,
    /disabled=\{!canEdit \|\| saving\}/,
    /disabled=\{!canEdit \|\| !sessionId \|\| saving\}/,
  ]);
  assert.ok(page.includes("Only the Class Teacher can edit a draft sheet"));
  assert.ok(page.includes("Only the Class Teacher can submit a draft sheet"));
});

test("subject teachers get a read-only attendance view with no write controls", () => {
  const file = "src/pages/teacher/TeacherAttendanceWorkspace.jsx";
  const page = source(file);
  assert.ok(page.includes("Subject Teacher · read-only"));
  assert.ok(page.includes(
    "You can view attendance for this class. Only the Class Teacher can mark or edit attendance."
  ));
  assert.ok(page.includes('{!owns && <Pill tone="mute">Read-only</Pill>}'));
  assert.ok(page.includes("{owns && ("));
  assert.ok(page.includes("{correctionFor && owns && ("));
  assertOmits(file, [
    /canTeachSubject\(classId, subjectId\)/,
    /subjectId: subjectId \?\? null/,
  ]);
  assertOmits("src/api/attendance.js", [/subjectId: subjectId \?\? null/]);
});

test("attendance workspace follows the mockup roll-up, trend and history layout", () => {
  const file = "src/pages/teacher/TeacherAttendanceWorkspace.jsx";
  assertContains(file, [
    /classAttendanceRange\(classId, bounds\.dateFrom, bounds\.dateTo\)/,
    /attendanceApi\.attendanceHistory\(\{/,
    /monthBounds\(month\)/,
    /previousMonths\(month, 6\)/,
    /monthTitle\(month\)/,
    /styles\.summaryGrid/,
    /styles\.attendanceGrid/,
    /styles\.attendanceAside/,
    /styles\.donut/,
    /styles\.chartLine/,
    /aria-label="Search students"/,
    /aria-label="Attendance status filter"/,
  ]);
  assertContains("src/pages/teacher/TeacherPortal.module.css", [
    /\.attendanceNotice \{/,
    /\.attendanceGrid \{/,
    /\.attendanceAside \{/,
    /\.donut \{/,
    /\.chartLine \{/,
    /\.historyList \{/,
    /\.dailyRoster \{/,
    /@media \(max-width: 48rem\)/,
  ]);
});

test("attendance workspace shows loading, empty and error states", () => {
  assertContains("src/pages/teacher/TeacherAttendanceWorkspace.jsx", [
    /Loading your assigned classes/,
    /No attendance classes assigned/,
    /Loading attendance/,
    /No attendance records yet/,
    /ErrorBanner message=\{responsibilitiesError \|\| classesError\}/,
    /ErrorBanner message=\{rangeError\}/,
    /ErrorBanner message=\{studentsError \|\| sheetError\}/,
    /ErrorBanner message=\{correctionsError\}/,
    /ErrorBanner message=\{historyError\}/,
  ]);
});

test("attendance helpers clamp the current month and split class roles", () => {
  const currentMonth = todayIso().slice(0, 7);
  assert.equal(monthBounds(currentMonth).dateFrom, `${currentMonth}-01`);
  assert.equal(monthBounds(currentMonth).dateTo, todayIso());
  assert.deepEqual(monthBounds("2026-09"), {
    dateFrom: "2026-09-01",
    dateTo: "2026-09-30",
  });
  assert.deepEqual(
    previousMonths("2026-11", 3).map((entry) => entry.key),
    ["2026-09", "2026-10", "2026-11"]
  );
  assert.equal(monthTitle("2026-11"), "November 2026");
  assert.equal(attendancePercentage({ present: 3, marked_days: 4 }), 75);
  assert.equal(attendancePercentage({ present: 0, marked_days: 0 }), 0);

  const options = attendanceClassOptions({
    load: [{ class_id: 1 }],
    responsibilities: { subject_assignments: [{ class_id: 2 }, { class_id: 3 }] },
    classTeacherClassIds: [2],
  });
  assert.deepEqual(options.map((option) => option.class_id), [1, 2, 3]);
  assert.deepEqual(options.map((option) => option.owns), [false, true, false]);
});

test("admin attendance is registered, navigable and approval-only", () => {
  assertContains("src/App.jsx", [
    /import AdminAttendance from "\.\/pages\/admin\/AdminAttendance"/,
    /<Route path="attendance" element=\{<AdminAttendance \/>\} \/>/,
  ]);
  const shell = source("src/components/layout/AdminShell.jsx");
  assert.ok(shell.includes('to: "/admin/attendance"'));
  assert.ok(shell.includes('label: "Attendance"'));
  assert.match(shell, /CalendarCheck2/);

  assertContains("src/pages/admin/AdminAttendance.jsx", [
    /const \{ dateFrom, dateTo \} = monthBounds\(month\);/,
    /classAttendanceRange\(classId, dateFrom, dateTo\)/,
    /\[classId, month\]/,
    /formatDate\(request\.date\)/,
    /attendanceApi\.attendanceCorrections\(/,
    /attendanceApi\.decideAttendanceCorrection\(/,
    /\["admin", "subadmin"\]\.includes\(user\?\.role\)/,
    /canDecide && request\.status === "pending"/,
    /No correction requests match this status/,
  ]);
  assertOmits("src/pages/admin/AdminAttendance.jsx", [
    /saveAttendanceSession/,
    /submitAttendanceSession/,
    /requestAttendanceCorrection/,
  ]);
});

test("admin attendance avatar falls back to initials on photo load failure", () => {
  const page = source("src/pages/admin/AdminAttendance.jsx");
  assert.match(page, /const \[failedPhotos, setFailedPhotos\] = useState\(\(\) => new Set\(\)\);/);
  assert.match(page, /const rangeStudents = useMemo\(\(\) => asArray\(range\?\.students\), \[range\?\.students\]\);/);
  assert.match(page, /useEffect\(\(\) => \{\s*setFailedPhotos\(new Set\(\)\);\s*\}, \[rangeStudents\]\);/);
  assert.match(page, /row\.photo_url && !failedPhotos\.has\(row\.student_id\)/);
  assert.match(page, /loading="lazy"/);
  assert.match(page, /decoding="async"/);
  assert.match(page, /onError=\{\(\) => markPhotoFailed\(row\.student_id\)\}/);
  assert.match(page, /\(row\.student_name \|\| "\?"\)\[0\]/);
});

test("admin attendance refreshes the cutoff and shows the target mark date", () => {
  const page = source("src/pages/admin/AdminAttendance.jsx");
  assert.ok(page.indexOf("monthBounds(month)") > page.indexOf("useApi("));
  assert.match(page, /Attendance \{formatDate\(request\.date\)\}/);
  assert.match(page, /const \{ dateFrom, dateTo \} = monthBounds\(month\);/);
  assert.doesNotMatch(page, /bounds\.dateFrom|bounds\.dateTo/);

  const css = source("src/pages/admin/AdminAttendance.module.css");
  const mobile = css.slice(css.indexOf("@media (max-width: 48rem)"));
  assert.match(mobile, /\.noteInput \{\s*flex: 0 0 auto;\s*\}/);
  assert.match(css.slice(0, css.indexOf("@media (max-width: 48rem)")), /\.noteInput \{\s*flex: 1 1 12rem;/);
});

test("attendance helpers format date-only values without a UTC shift", () => {
  assert.match(formatDate("2026-11-29"), /29 Nov 2026/);
  assert.equal(formatDate(null), "Date unavailable");
});

test("legacy attendance page adopts an owned class for single-class coordinators", () => {
  const page = source("src/pages/teacher/TeacherAttendance.jsx");
  assert.match(page, /if \(!classTeacherClassIds\.some\(\(id\) => sameId\(id, selectedClassId\)\)\)/);
  assert.match(page, /setSelectedClassId\(classTeacherClassIds\[0\]\)/);
});

test("attendance mutations refresh the monthly trend immediately", () => {
  const workspace = source("src/pages/teacher/TeacherAttendanceWorkspace.jsx");
  const afterSave = workspace.slice(
    workspace.indexOf("async function saveDraft"),
    workspace.indexOf("async function submitSheet")
  );
  const afterSubmit = workspace.slice(
    workspace.indexOf("async function submitSheet"),
    workspace.indexOf("async function submitCorrection")
  );
  for (const handler of [afterSave, afterSubmit]) {
    assert.match(handler, /refetchTrend\(\);/);
  }
});

test("visual fixtures populate the admin attendance range and correction queue", () => {
  const fixtures = source("tests/portal-visual.spec.mjs");
  assert.ok(fixtures.includes('\\/attendance\\/classes\\/\\d+\\/range$/'));
  assert.match(fixtures, /marked_days: 30/);
  assert.match(fixtures, /student_name: "Aarav Sharma"/);
  assert.match(fixtures, /pathname\.endsWith\("\/attendance\/corrections"\)/);
  assert.match(fixtures, /status: "pending"/);
  assert.match(fixtures, /date: iso/);
});

test("published marks are changed only through teacher requests and admin approval", () => {
  assertContains("src/pages/teacher/TeacherMarksWorkspace.jsx", [
    /marksApi\.upsertMark/,
    /marksApi\.createMarkCorrectionRequest/,
    /marksApi\.listMarkCorrectionRequests/,
    /mark\.workflow_status === "published"/,
    /canTeachSubject\(classId, subjectId\)/,
    /Published marks are never overwritten directly/,
    /clearOnChange: true, clearOnError: true/,
    /const marksReady = !marksLoading && !marksError && marks != null/,
    /!owns \|\| !marksReady/,
    /const \[editedMarkIds, setEditedMarkIds\] = useState\(\{\}\)/,
    /setEditedMarkIds\(\{\}\)/,
    /editedMarkIds\[mark\.mark_id\]/,
    /setEditedMarkIds\(\(prev\) => \(\{ \.\.\.prev, \[mark\.mark_id\]: true \}\)\)/,
    /delete next\[mark\.mark_id\]/,
    /if \(marks == null\) return;/,
    /const savingMarkRef = useRef\(null\)/,
    /const markSaveInFlight = savingMarkId != null/,
    /if \(savingMarkRef\.current != null\) return;/,
    /if \(savingMarkRef\.current === mark\.mark_id\)/,
    /disabled=\{!editable \|\| markSaveInFlight\}/,
    /disabled=\{markSaveInFlight\}/,
  ]);
  assertContains("src/pages/teacher/TeacherMarksWorkspace.jsx", [
    /academicsApi\.listAcademicYears\(\)/,
    /academicsApi\.listAcademicPeriods\(Number\(periodYearId\)\)/,
    /termOptions\.map\(/,
  ]);
  assertOmits("src/pages/teacher/TeacherMarksWorkspace.jsx", [/"Term 1"/]);
  assertOmits("src/pages/teacher/TeacherMarks.jsx", [/"Term 1"/]);
  // A Class Teacher can monitor another subject's marks but cannot write them.
  assertContains("src/pages/teacher/ClassWorkspace.jsx", [
    /marksApi\.classMarks\(classId\)/,
    /canMonitorClass\(classId\)/,
    /clearOnChange: true, clearOnError: true/,
  ]);
  assertContains("src/pages/teacher/SubjectWorkspace.jsx", [
    /owns \|\| canMonitorClass\(classId\)/,
    /createMarkCorrectionRequest/,
    /clearOnChange: true, clearOnError: true/,
  ]);
});

test("teacher inbox is owned by the signed-in teacher", () => {
  assertContains("src/pages/teacher/TeacherNotifications.jsx", [
    /communicationApi\.teacherNotifications\(\{/,
    /page_size: FETCH_PAGE_SIZE/,
    /clearOnError: true/,
    /const \{ refreshUnreadCount \} = useTeacherNotifications\(\);/,
    /refreshUnreadCount\?\.\(\)/,
    /usePagination\(filtered, pageSize, resetKey\)/,
    /communicationApi\.markTeacherNotificationRead/,
    /communicationApi\.markTeacherNotificationUnread/,
    /communicationApi\.markAllTeacherNotificationsRead/,
    /const detailBusy = busyId !== null;/,
    /function requestCloseDetail\(\) \{\s*if \(!detailBusy\) closeDetail\(\);\s*\}/,
    /onBeforeClose=\{\(\) => !detailBusy\}/,
    /disabled=\{detailBusy\} onClick=\{requestCloseDetail\}/,
    /if \(!detailBusy\) navigate\(detailLink\)/,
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
    /if \(open\) return;/,
    /setFiles\(\[\]\)/,
  ]);
  assertContains("src/pages/teacher/TeacherGallery.jsx", [
    /<TeacherGalleryBatchUpload/,
    /<GalleryView canUpload canManage formOpen=\{formOpen\} onFormOpenChange=\{setFormOpen\}/,
    /refreshSignal=\{galleryVersion\}/,
  ]);
  assertContains("src/pages/admin/AdminGallery.jsx", [
    /<GalleryApprovalQueue/,
    /<GalleryView canUpload canManage formOpen=\{formOpen\} onFormOpenChange=\{setFormOpen\}/,
    /refreshSignal=\{galleryVersion\}/,
  ]);
  assertOmits("src/pages/teacher/TeacherGallery.jsx", [/key=\{galleryVersion\}/]);
  assertOmits("src/pages/admin/AdminGallery.jsx", [/key=\{galleryVersion\}/]);
  assertContains("src/components/gallery/GalleryView.jsx", [
    /refreshSignal = 0/,
    /useApi\(\(\) => galleryApi\.listGallery\(\), \[refreshSignal\]\)/,
  ]);
  assertContains("src/components/gallery/GalleryApprovalQueue.jsx", [
    /approveGalleryUpload/,
    /rejectGalleryUpload/,
    /pending gallery approvals/i,
    /item\.media_kind === "video"/,
    /<video/,
    /controls/,
  ]);
});

test("school-wide broadcasts require an explicit teacher permission", () => {
  const page = source("src/pages/teacher/TeacherBroadcast.jsx");
  assert.match(page, /hasPermission\("school_broadcast"\)/);
  assert.match(page, /canSchoolBroadcast && \(/);
  assert.match(page, /input type="radio" name="scope" value="school"/);
  assert.match(page, /form\.scope === "school" && !canSchoolBroadcast/);
  assert.match(page, /You need school broadcast permission/);
});

test("responsibility and teaching-load failures stay explicit and retryable", () => {
  assertContains("src/context/TeacherContext.jsx", [
    /loadRef\.current/,
    /teachingLoadError/,
    /responsibilitiesError/,
    /retryResponsibilities/,
    /loadResult\.ok \? asArray\(loadResult\.value\) : loadRef\.current/,
    /scopeResult\.ok \? null : "Could not load your teaching responsibilities\."/,
    /loadResult\.ok \? null : "Could not load your teaching assignments\."/,
  ]);
  assertContains("src/pages/teacher/TeacherWorkspace.jsx", [
    /const assignmentError = teachingLoadError \|\| responsibilitiesError/,
    /retryResponsibilities\?\.\(\)/,
    /Retry loading assignments/,
  ]);
});

test("teacher workspace reports catalog failures instead of spinning forever", () => {
  assertContains("src/pages/teacher/TeacherWorkspace.jsx", [
    /loading: classesLoading/,
    /error: classesError/,
    /refetch: refetchClasses/,
    /loading: subjectsLoading/,
    /error: subjectsError/,
    /refetch: refetchSubjects/,
    /const catalogError = classesError \|\| subjectsError/,
    /classesLoading \|\| subjectsLoading \? \(/,
    /refetchClasses\(\);/,
    /refetchSubjects\(\);/,
  ]);
});

test("teacher workspace counts assignments from both supported sources", () => {
  assertContains("src/pages/teacher/TeacherWorkspace.jsx", [
    /const subjectAssignments = useMemo\(\(\) => \{/,
    /\[\.\.\.asArray\(load\), \.\.\.asArray\(responsibilities\.subject_assignments\)\]/,
    /subjectAssignments\.map\(\(row\) => row\.subject_id\)/,
    /subjectAssignments\.length \? \(/,
  ]);
});

test("teacher dashboard keeps timetable, broadcast and exam states accurate", () => {
  const file = "src/pages/teacher/TeacherDashboard.jsx";
  assertContains(file, [
    /function periodStatus\(period, now\)/,
    /setDashboardVersion\(\(version\) => version \+ 1\)/,
    /const status = periodStatus\(period, clock\)/,
    /styles\.tableScroll/,
    /broadcastsLoading/,
    /broadcastsError/,
    /refetchBroadcasts/,
    /const examsKnown = typeof examinationFlag === "boolean"/,
    /const examsFailed = meStatus === "error"/,
    /Exam availability will appear once school settings load\./,
    /Retry school settings/,
    /item\.is_class_teacher \? `\/teacher\/classes\/\$\{item\.class_id\}` : "\/teacher\/workspace"/,
  ]);
  assertContains("src/pages/teacher/TeacherDashboard.module.css", [
    /\.tableScroll \{/,
    /overflow-x: auto/,
  ]);
});

test("dashboard never presents a stale report as today after rollover", () => {
  assertContains("src/pages/teacher/TeacherDashboard.jsx", [
    /refetch: refetchDashboard/,
    /clearOnChange: true/,
    /clearOnError: true/,
    /Retry dashboard/,
    /setClock\(new Date\(\)\);[\s\S]*?\}, \[data\]/,
  ]);
});

test("failed settings loads are distinct from loading and retriable", () => {
  assertContains("src/context/AuthContext.jsx", [
    /const \[meStatus, setMeStatus\] = useState\("idle"\)/,
    /const retryMe = useCallback/,
    /setMeStatus\("loading"\)/,
    /setMeStatus\("success"\)/,
    /setMeStatus\("error"\)/,
    /isAuthenticated: !!user, meStatus, retryMe/,
  ]);
  assertContains("src/pages/teacher/TeacherDashboard.jsx", [
    /const \{ user, meStatus, retryMe \} = useAuth\(\)/,
    /School settings failed to load/,
    /onClick=\{retryMe\}/,
  ]);
});

test("teacher portal helpers normalise legacy array responses and ids", () => {
  assert.deepEqual(asArray(null), []);
  assert.deepEqual(asArray([1, 2]), [1, 2]);
  assert.equal(sameId(1, "1"), true);
  assert.equal(sameId(null, 1), false);
  assert.match(todayIso(), /^\d{4}-\d{2}-\d{2}$/);
});

test("marks session helpers expose only the workflow returned by the server", () => {
  const rows = examinationRows({
    examinations: [
      {
        exam_id: 7,
        name: "Half Yearly",
        exam_type: "Theory",
        academic_year: "2026-27",
        academic_period: "First Term",
        status: "published",
        sessions: [
          {
            session_id: 71,
            class_id: 3,
            subject_id: 5,
            workflow_status: "draft",
            can_enter: true,
            entered: 0,
          },
          {
            session_id: 72,
            workflow_status: "published",
            can_enter: false,
          },
        ],
      },
    ],
    summary: { total_examinations: 1 },
  });

  assert.equal(rows.length, 2);
  assert.deepEqual(
    rows.map((row) => [
      row.exam_id,
      row.session_id,
      row.exam_type,
      row.academic_year,
      row.academic_period,
      row.workflow_status,
    ]),
    [
      [7, 71, "Theory", "2026-27", "First Term", "draft"],
      [7, 72, "Theory", "2026-27", "First Term", "published"],
    ]
  );
  assert.equal(rows[0].max_marks, null);
  assert.equal(rows[0].passing_marks, null);
  assert.equal(canEnterSession(rows[0]), true);
  assert.equal(canEnterSession(rows[1]), false);
  assert.equal(sessionAction(rows[0]), "Enter Marks");
  assert.equal(sessionAction({ ...rows[0], entered: 4 }), "Continue Draft");
  assert.equal(sessionAction({ ...rows[0], workflow_status: "submitted" }), "Review Submission");
  assert.equal(sessionAction(rows[1]), "View Results");
});

test("marks filters and options come from server rows and catalogs", () => {
  const rows = [
    {
      exam_id: 1,
      session_id: 11,
      academic_year_id: 1,
      academic_period_id: 2,
      exam_type_id: 3,
      class_id: 4,
      subject_id: 5,
      examination_name: "Algebra Basics",
      exam_type: "Theory",
      academic_year: "2026-27",
      academic_period: "First Term",
      class_name: "8A",
      subject_name: "Maths",
      workflow_status: "draft",
    },
    {
      exam_id: 1,
      session_id: 12,
      academic_year_id: 1,
      academic_period_id: 2,
      exam_type_id: 3,
      class_id: 4,
      subject_id: 5,
      examination_name: "Physics Final",
      exam_type: "Practical",
      academic_year: "2026-27",
      academic_period: "First Term",
      class_name: "8A",
      subject_name: "Science",
      workflow_status: "published",
    },
  ];

  assert.deepEqual(
    catalogOptions(
      [
        { year_id: 1, name: "2026-27" },
        { year_id: 2, year_name: "2027-28" },
        { year_id: 2, name: "duplicate" },
      ],
      "year_id",
      ["name", "year_name"]
    ),
    [
      { value: "1", label: "2026-27" },
      { value: "2", label: "2027-28" },
    ]
  );
  assert.deepEqual(
    uniqueOptions(
      rows,
      (row) => row.workflow_status,
      (row) => row.workflow_status
    ),
    [
      { value: "draft", label: "draft" },
      { value: "published", label: "published" },
    ]
  );
  assert.deepEqual(
    filterExaminationRows(
      rows,
      { year_id: 1, period_id: 2, type_id: 3, class_id: 4, subject_id: 5, status: "draft" },
      "algebra"
    ).map((row) => row.session_id),
    [11]
  );
  assert.deepEqual(
    filterExaminationRows(rows, { status: "published" }, "physics").map((row) => row.session_id),
    [12]
  );
  assert.equal(filterExaminationRows(rows, {}, "missing").length, 0);
});

test("roster counters trust server summaries and explicit results only", () => {
  const counters = rosterCounters({
    max_marks: 50,
    students: [
      {
        student_id: 1,
        assessment_status: "present",
        score: 45,
        max_marks: 50,
        percentage: 90,
        grade: "A+",
        result: "pass",
      },
      {
        student_id: 2,
        assessment_status: "present",
        score: 22,
        max_marks: 50,
        percentage: 44,
        grade: "C",
        result_status: "failed",
      },
      { student_id: 3, assessment_status: "missing", score: 0 },
      { student_id: 4, assessment_status: "absent", mark_id: 9, score: null },
    ],
  });

  assert.deepEqual(counters, {
    total: 4,
    entered: 3,
    missing: 1,
    passed: 1,
    failed: 1,
    average: 67,
    highest: 90,
    lowest: 44,
  });

  assert.equal(
    rosterCounters({ students: [{ student_id: 3, assessment_status: "missing", score: 0 }] }).entered,
    0
  );
  const gradeOnly = rosterCounters({
    students: [
      { student_id: 1, score: 45, grade: "A+" },
      { student_id: 2, score: 10, grade: "F" },
    ],
  });
  assert.equal(gradeOnly.passed, null);
  assert.equal(gradeOnly.failed, null);
  assert.equal(gradeOnly.average, null);
  assert.equal(
    rosterCounters({ summary: { total: 30, entered: 20, missing: 10 }, students: [] }).total,
    30
  );
});

test("marks helpers label and distribute server values without inventing categories", () => {
  assert.equal(assessmentLabel("absent"), "Absent");
  assert.equal(assessmentLabel("weird_status"), "weird_status");
  assert.equal(assessmentLabel(null), "—");
  assert.deepEqual(
    distributionFromRows([{ grade: "A" }, { grade: "A" }, { grade: "B" }, { grade: null }], "grade"),
    [
      { label: "A", count: 2, pct: 67 },
      { label: "B", count: 1, pct: 33 },
    ]
  );
  assert.deepEqual(distributionFromRows([], "grade"), []);
  const request = { audit_trail: [{ action: "requested" }, { action: "reviewed" }] };
  assert.deepEqual(correctionAuditTrail(request), request.audit_trail);
  assert.deepEqual(
    correctionCounts([
      { status: "pending" },
      { status: "approved" },
      { status: "rejected" },
      { status: "pending" },
    ]),
    { total: 4, pending: 2, approved: 1, rejected: 1 }
  );
});

test("subject-role membership follows teaching assignments, not class-teacher flag", () => {
  assert.equal(hasTeachingAssignment({ subjects: [{ subject_id: 1 }] }), true);
  assert.equal(
    hasTeachingAssignment({
      is_class_teacher: true,
      subjects: [{ subject_id: 2 }],
    }),
    true,
  );
  assert.equal(hasTeachingAssignment({ is_class_teacher: true, subjects: [] }), false);
  assert.equal(hasTeachingAssignment({ is_class_teacher: false, subjects: null }), false);

  assertContains("src/pages/teacher/TeacherClasses.jsx", [
    /role === "subject" && !hasTeachingAssignment\(item\)/,
    /classes\.filter\(hasTeachingAssignment\)\.length/,
  ]);
  assertContains("src/pages/teacher/StudentDirectory.jsx", [
    /pageSizeOptions=\{PAGE_SIZES\}/,
  ]);
});

test("class and student screens use the JWT-scoped teacher APIs", () => {
  assertContains("src/api/people.js", [
    /teacherStudentsPage = \(params\) =>/,
    /client\.get\("\/teacher\/me\/students"/,
    /teacherStudentDetail = \(studentId, params\) =>/,
    /client\.get\(`\/teacher\/me\/students\/\$\{studentId\}`/,
  ]);
  assertContains("src/App.jsx", [
    /import TeacherClasses from "\.\/pages\/teacher\/TeacherClasses"/,
    /import StudentDirectory from "\.\/pages\/teacher\/StudentDirectory"/,
    /<Route path="classes" element=\{<TeacherClasses \/>\} \/>/,
    /<Route path="students" element=\{<StudentDirectory \/>\} \/>/,
    /<Route path="students\/:studentId" element=\{<StudentDirectory \/>\} \/>/,
  ]);
  assertContains("src/pages/teacher/TeacherClasses.jsx", [
    /reportsApi\.teacherDashboard\(\)/,
    /\/teacher\/students\?class_id=\$\{item\.class_id\}/,
    /clearOnChange: true/,
  ]);
  assertContains("src/pages/teacher/StudentDirectory.jsx", [
    /peopleApi\.teacherStudentsPage\(query\)/,
    /peopleApi\.teacherStudentDetail\(studentId\)/,
    /attendance_category/,
    /clearOnChange: true/,
    /clearOnError: true/,
  ]);
});

test("student profile is a deep-linkable teacher-safe drawer", () => {
  assertContains("src/pages/teacher/StudentDirectory.jsx", [
    /const \{ studentId \} = useParams\(\)/,
    /navigate\(`\/teacher\/students\/\$\{student.student_id\}\$\{location.search\}`\)/,
    /navigate\(`\/teacher\/students\$\{location.search\}`/,
    /<StudentProfileDrawer/,
  ]);
  assertContains("src/pages/teacher/StudentProfileDrawer.jsx", [
    /import RightDrawer from "\.\.\/\.\.\/components\/ui\/RightDrawer"/,
    /<RightDrawer open\s+className=\{styles\.drawerTheme\}/,
    /class_teacher_name/,
    /academic_year_name/,
    /subject\.ownership === "teaches"/,
    /attendance\.total_marked/,
  ]);
  const teacherCss = source("src/pages/teacher/TeacherPortal.module.css");
  assert.match(teacherCss, /\.scope,\s*\.drawerTheme\s*\{[\s\S]*?--tp-teal:\s*#006b7d;/);
  assert.match(teacherCss, /\.drawerTheme:global\(\[data-right-drawer-overlay\]\)/);
  assert.match(teacherCss, /\.drawerTheme :global\(\[data-right-drawer\]\)\s*\{[^}]*width:\s*min\(690px,\s*58vw\)/s);
  assert.match(teacherCss, /\.drawerTheme :global\(\[data-right-drawer\] > footer\)/);
  assert.match(teacherCss, /\.drawerTheme :global\(\.pill\.ok\)/);
  assert.doesNotMatch(teacherCss, /aside\[role="dialog"\]/, "stale SideDrawer selectors must be migrated to RightDrawer");
  const sensitive = [
    /parent/i,
    /aadhaar/i,
    /address/i,
    /contact/i,
    /certificate/i,
    /documents?/i,
    /message parent/i,
    /export students/i,
    /download csv/i,
    /StudentViewDrawer/,
  ];
  assertOmits("src/pages/teacher/StudentDirectory.jsx", sensitive);
  assertOmits("src/pages/teacher/StudentProfileDrawer.jsx", sensitive);
});

test("student read scope is broader than class monitoring but explicit", () => {
  assertContains("src/context/TeacherContext.jsx", [
    /function canMonitorClass\(classId\)/,
    /function canReadClassStudents\(classId\)/,
    /function canBrowseStudents\(\)/,
    /canReadClassStudents,/,
    /canBrowseStudents,/,
  ]);
  assertContains("src/components/layout/TeacherShell.jsx", [
    /label: "My Classes & Students"/,
    /to: "\/teacher\/classes"/,
    /to: "\/teacher\/students"/,
    /badge: unreadCount \|\| undefined/,
  ]);
  assertContains("src/pages/teacher/TeacherDashboard.jsx", [
    /to="\/teacher\/classes"/,
    /<PanelLink to="\/teacher\/students">Students<\/PanelLink>/,
    /item\.is_class_teacher \? `\/teacher\/classes\/\$\{item\.class_id\}` : "\/teacher\/workspace"/,
  ]);
});
