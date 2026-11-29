import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { asArray, hasTeachingAssignment, sameId, todayIso } from "../src/utils/teacherPortal.js";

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

test("attendance writes are scoped, draft-only and saved before submit", () => {
  const file = "src/pages/teacher/TeacherAttendanceWorkspace.jsx";
  const page = source(file);
  assertContains(file, [
    /attendanceApi\.saveAttendanceSession/,
    /attendanceApi\.submitAttendanceSession/,
    /attendanceApi\.requestAttendanceCorrection/,
    /row\.marked_by/,
    /workflow === "draft"/,
    /canTeachSubject\(classId, subjectId\)/,
    /clearOnChange: true, clearOnError: true/,
    /const sheetReady = !sheetLoading && !sheetError && sheet != null/,
    /const rosterReady = !studentsLoading && !studentsError && students != null/,
    /hasUnsavedStatuses/,
    /async function persistDraft\(\)/,
    /if \(hasUnsavedStatuses\) await persistDraft\(\);/,
    /disabled=\{saving\}/,
    /disabled=\{!canEdit \|\| saving\}/,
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
    /communicationApi\.teacherNotifications\(query\)/,
    /clearOnChange: true/,
    /const \{ unreadCount, refreshUnreadCount \} = useTeacherNotifications\(\);/,
    /refreshUnreadCount\?\.\(\)/,
    /const start = total \? \(page - 1\) \* PAGE_SIZE : 0;/,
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
  assert.match(page, /canSchoolBroadcast && <option value="school">/);
  assert.match(page, /scope === "school" && !canSchoolBroadcast/);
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
    /import SideDrawer from "\.\.\/\.\.\/components\/ui\/SideDrawer"/,
    /class_teacher_name/,
    /academic_year_name/,
    /subject\.ownership === "teaches"/,
    /attendance\.total_marked/,
  ]);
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
