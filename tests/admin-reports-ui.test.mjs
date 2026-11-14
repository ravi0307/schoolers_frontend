import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const page = fs.readFileSync("src/pages/admin/AdminReports.jsx", "utf8");
const styles = fs.readFileSync("src/pages/admin/AdminReports.module.css", "utf8");
const studentDialogStyles = fs.readFileSync(
  "src/components/reports/StudentReportDialog.module.css",
  "utf8"
);
const staffDialogStyles = fs.readFileSync(
  "src/components/reports/StaffReportDialog.module.css",
  "utf8"
);

test("reporting page uses tabbed layout with overview, students, staff, analytics", () => {
  assert.match(page, /import Tabs from "\.\.\/\.\.\/components\/ui\/Tabs"/);
  assert.match(page, /const \[activeTab, setActiveTab\] = useState\("overview"\)/);
  assert.match(page, /tabs=\{\[[\s\S]*overview[\s\S]*students[\s\S]*staff[\s\S]*analytics[\s\S]*\]\}/);
  assert.match(page, /activeTab === "overview"/);
  assert.match(page, /activeTab === "students"/);
  assert.match(page, /activeTab === "staff"/);
  assert.match(page, /activeTab === "analytics"/);
});

test("reporting page has global filters for academic year, date range, class, exam", () => {
  assert.match(page, /const \[academicYearId, setAcademicYearId\] = useState\(""\)/);
  assert.match(page, /const \[dateFrom, setDateFrom\] = useState\(""\)/);
  assert.match(page, /const \[dateTo, setDateTo\] = useState\(""\)/);
  assert.match(page, /const \[classId, setClassId\] = useState\(""\)/);
  assert.match(page, /const \[examId, setExamId\] = useState\(""\)/);
  assert.match(page, /Academic Year/);
  assert.match(page, /Date Range/);
  assert.match(page, /Class/);
  assert.match(page, /Exam/);
});

test("reporting page fetches dashboard with filter params", () => {
  assert.match(page, /const filterParams = useMemo\(\(\) => \(\{/, "filter params memoized");
  assert.match(page, /const dashboard = useApi\([\s\S]*reportsApi\.dashboard\(filterParams\)/, "dashboard API called");
  assert.match(page, /academic_year_id: academicYearId/);
  assert.match(page, /date_from: dateFrom/);
  assert.match(page, /date_to: dateTo/);
  assert.match(page, /class_id: classId/);
  assert.match(page, /exam_id: examId/);
});

test("overview tab shows summary cards with real data", () => {
  assert.match(page, /SummaryCard/);
  assert.match(page, /Total Students/);
  assert.match(page, /Total Staff/);
  assert.match(page, /Average Student Attendance/);
  assert.match(page, /Average Academic Performance/);
  assert.match(page, /Total Classes/);
  // Support both old and new backend field names - check for fallback patterns
  assert.match(page, /dashboard\.data\.students \?\? dashboard\.data\.total_students/);
  assert.match(page, /avg_student_attendance_pct/);
  assert.match(page, /avg_academic_performance_pct/);
});

test("student reports tab has server-paginated sortable table", () => {
  assert.match(page, /const studentReports = useApi\([\s\S]*reportsApi\.studentReports/, "student reports API");
  assert.match(page, /listQuery\(\{/, "listQuery helper used");
  assert.match(page, /studentPage/, "pagination state");
  assert.match(page, /studentPageSize/, "page size state");
  assert.match(page, /studentSort/, "sort state");
  assert.match(page, /studentOrder/, "order state");
  assert.match(page, /renderSortableHeader/, "sortable headers");
  assert.match(page, /Pagination/, "pagination component");
});

test("student table columns match requirements", () => {
  assert.match(page, /Student/, "student column");
  assert.match(page, /Admission No/, "admission no column");
  assert.match(page, /Class/, "class column");
  assert.match(page, /Gender/, "gender column");
  assert.match(page, /Attendance/, "attendance column");
  assert.match(page, /Academic Performance/, "academic performance column");
  assert.match(page, /Action/, "action column");
  assert.match(page, /percentage\(student\.attendance_present, student\.attendance_marked\)/, "attendance percentage helper");
});

test("staff reports tab has server-paginated sortable table", () => {
  assert.match(page, /const staffReports = useApi\([\s\S]*reportsApi\.staffReports/, "staff reports API");
  assert.match(page, /staffPage/, "pagination state");
  assert.match(page, /staffSort/, "sort state");
  assert.match(page, /staffOrder/, "order state");
  assert.match(page, /renderSortableHeader/, "sortable headers");
});

test("staff table columns match requirements", () => {
  assert.match(page, /Staff Name/, "staff name column");
  assert.match(page, /Designation/, "designation column");
  assert.match(page, /Contact/, "contact column");
  assert.match(page, /Attendance/, "attendance column");
  assert.match(page, /Salary Status/, "salary status column");
  assert.match(page, /Action/, "action column");
});

test("analytics tab shows analytics sections with links to source modules", () => {
  assert.match(page, /Student Distribution/, "student distribution");
  assert.match(page, /Attendance Trends/, "attendance trends");
  assert.match(page, /Academic Performance/, "academic performance");
  assert.match(page, /Staff Distribution/, "staff distribution");
  assert.match(page, /Financial Summary/, "financial summary");
  assert.match(page, /View in Students module/, "students link");
  assert.match(page, /View in Attendance module/, "attendance link");
  assert.match(page, /View in Exam Results module/, "exam results link");
  assert.match(page, /View in Staff module/, "staff link");
  assert.match(page, /View in Accounts module/, "accounts link");
});

test("page uses reporting utils for formatting", () => {
  assert.match(page, /import.*from "\.\.\/\.\.\/utils\/reporting"/);
  assert.match(page, /formatCount/);
  assert.match(page, /formatAmount/);
  assert.match(page, /percentage/);
  assert.match(page, /defaultYearOption/);
  assert.match(page, /defaultDateRange/);
  assert.match(page, /listQuery/);
  assert.match(page, /hasValue/);
  assert.match(page, /capitalize/);
});

test("dialogs receive school branding for PDF", () => {
  assert.match(page, /import \{ useAuth \} from "\.\.\/\.\.\/context\/AuthContext"/);
  assert.match(page, /const \{ user \} = useAuth\(\);/);
  assert.match(page, /schoolName.*user\?\.schoolName/);
  assert.match(page, /schoolLogoUrl.*user\?\.schoolLogoUrl/);
  assert.match(page, /schoolName=\{schoolName\}/);
  assert.match(page, /schoolLogoUrl=\{schoolLogoUrl\}/);
});

test("styles use design tokens and responsive layout", () => {
  assert.match(styles, /var\(--space-/);
  assert.match(styles, /var\(--color-/);
  assert.match(styles, /var\(--radius-/);
  assert.match(styles, /var\(--shadow-/);
  assert.match(styles, /@media \(max-width: 768px\)/);
  assert.match(styles, /@media \(max-width: 480px\)/);
  assert.match(styles, /grid-template-columns: repeat\(auto-fit, minmax/);
  assert.match(styles, /overflow-x: auto/);
});

test("student and staff report details open as right-side drawers", () => {
  for (const [name, css] of [
    ["student", studentDialogStyles],
    ["staff", staffDialogStyles],
  ]) {
    assert.match(css, /\.overlay\s*\{[^}]*justify-content: flex-end/, `${name} overlay anchors right`);
    assert.match(css, /\.overlay\s*\{[^}]*align-items: stretch/, `${name} overlay stretches full height`);
    assert.match(css, /\.dialog\s*\{[^}]*height: 100dvh/, `${name} dialog is full height`);
    assert.match(css, /\.dialog\s*\{[^}]*border-radius: 0/, `${name} dialog is flush with the edge`);
    assert.match(css, /@keyframes drawerIn/, `${name} dialog slides in`);
    assert.match(css, /@media \(prefers-reduced-motion: reduce\)/, `${name} respects reduced motion`);
  }
});
