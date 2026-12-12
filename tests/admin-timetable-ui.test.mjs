import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

/**
 * UI contract for the Manage Timetable redesign.
 *
 * These read the page source rather than a rendered DOM, so they pin the
 * decisions that are easy to lose in a refactor: the page shows real classes
 * and real periods, a cell opens one drawer, the drawer never invents a room
 * field (the model has none), and every control either calls a real API or is
 * absent. Nothing here asserts a mock or a placeholder.
 */

const page = fs.readFileSync("src/pages/admin/AdminTimetable.jsx", "utf8");
const styles = fs.readFileSync(
  "src/pages/admin/AdminTimetable.module.css",
  "utf8",
);
const sideDrawerCss = fs.readFileSync(
  "src/components/ui/SideDrawer.module.css",
  "utf8",
);

test("header carries the title, subtitle and week controls", () => {
  assert.match(page, /title="Manage Timetable"/);
  assert.match(
    page,
    /subtitle="Manage weekly class schedules, subjects and periods\."/,
  );
  // One week-navigation control: back/forward arrows around the range pill,
  // plus Today. The range pill itself is the date picker.
  assert.match(page, /aria-label="Previous week"/);
  assert.match(page, /aria-label="Next week"/);
  assert.match(page, /aria-label="Jump to week"/);
  assert.match(page, />\s*Today\s*</);
  assert.match(page, /shiftWeekIso\(weekStart, -1\)/);
  assert.match(page, /shiftWeekIso\(weekStart, 1\)/);
  // The visible range uses the same formatter as the tests and the PDF.
  assert.match(page, /formatWeekRangeLabel\(weekStart/);
  assert.match(page, /formatWeekRange\(weekStart\)/);
});

test("four KPI cards report real totals for the selected scope", () => {
  [/"Total Classes"/, /"Total Periods \(Per Week\)"/, /"Scheduled Periods"/, /"Unassigned Periods"/].forEach(
    (label) => assert.match(page, label),
  );
  // Every number is derived from the loaded week overview, never typed in.
  assert.match(page, /value: weekOverview\.classes/);
  assert.match(page, /value: weekOverview\.totalPeriods/);
  assert.match(page, /value: weekOverview\.scheduled/);
  assert.match(page, /value: weekOverview\.unassigned/);
  assert.match(page, /const weekOverview = useMemo/);
  assert.match(page, /totalPeriods: slots/);
  assert.match(page, /styles\.kpiRow/);
  assert.match(page, /styles\.kpiCard/);
  // The KPI row sits between the header and the class selector.
  const kpi = page.indexOf("styles.kpiRow");
  const classes = page.indexOf("styles.classSection", kpi);
  assert.ok(kpi > 0 && classes > kpi, "KPI cards follow the header and precede the class rail");
});

test("academic year selector scopes the page and is populated from the API", () => {
  assert.match(page, /academicsApi\.listAcademicYears\(\)/);
  assert.match(page, /aria-label="Academic year"/);
  assert.match(page, /year\.is_active/);
});

test("class selector is searchable and shows teacher and slot counts", () => {
  assert.match(page, /academicsApi\.listClasses\(\)/);
  assert.match(page, /placeholder="Search class by name…"/);
  assert.match(page, /aria-label="Search classes"/);
  assert.match(page, /Teacher: /);
  assert.match(page, /No class teacher assigned/);
  assert.match(page, /aria-pressed=\{selected\}/);
  assert.match(page, /styles\.classCardSelected/);
});

test("class selector has Classes/Overview tabs and a scrollable rail", () => {
  const css = styles;

  // Tabs swap the rail for a data-driven overview without leaving the panel.
  assert.match(page, /role="tablist"/);
  assert.match(page, /role="tab"/);
  assert.match(page, /aria-selected=\{classTab === "classes"\}/);
  assert.match(page, /aria-selected=\{classTab === "overview"\}/);
  assert.match(page, /styles\.classOverview/);
  assert.match(page, /Coverage by class/);
  assert.match(page, /weekOverview/);
  // Overview rows reuse the real class summary and open that class.
  assert.match(page, /selectClass\(row\.classId\)/);

  // The rail is a carousel: arrows are rendered at both ends and disabled at
  // the edges instead of disappearing, so the layout never shifts.
  assert.match(page, /styles\.railArrow/);
  assert.match(page, /aria-label="Scroll classes left"/);
  assert.match(page, /aria-label="Scroll classes right"/);
  assert.match(page, /disabled=\{!railEdges\.left\}/);
  assert.match(page, /disabled=\{!railEdges\.right\}/);
  assert.match(css, /\.classRail\s*\{[\s\S]*?overflow-x:\s*auto/);
  assert.match(css, /\.classRail\s*\{[\s\S]*?scroll-snap-type:\s*x mandatory/);

  // Page actions live in the selector toolbar, not buried in the footer.
  assert.match(page, /Copy From Class/);
  assert.match(page, /Export PDF/);
  assert.match(page, /styles\.toolButton/);
});

test("the grid is built from the shared period list and real week entries", () => {
  assert.match(page, /academicsApi\.listPeriods\(\)/);
  assert.match(page, /timetableApi\.classTimetableWeek\(selectedClassId, weekStart\)/);
  assert.match(page, /const periodRows = useMemo/);
  assert.match(page, /const entryByCell = useMemo/);
  assert.match(page, /<table className=\{styles\.grid\}>/);
  assert.match(page, /entryByCell\.get\(\s*`\$\{column\.day\}\|\$\{row\.period_id\}`/);
  assert.match(page, /styles\.emptySlot/);
  assert.match(page, /styles\.lessonSubject/);
  assert.match(page, /styles\.lessonTime/);
});

test("a day-wide break becomes one banded row, not a lesson", () => {
  // A period is only a break when every loaded class leaves it unassigned.
  assert.match(page, /const globalBreakPeriods = useMemo/);
  assert.match(page, /value\.hasEntry && value\.allEmpty/);
  assert.match(page, /if \(globalBreakPeriods\.has\(String\(row\.period_id\)\)\)/);
  assert.match(page, /const displayPeriodNumber = useMemo/);
  assert.match(page, /styles\.breakRow/);
  assert.match(page, /styles\.breakBand/);
  assert.match(page, /breakLabel\(row\.period_time\)/);
  // Breaks are not numbered as teaching periods, so P1…P8 reads continuously.
  assert.match(page, /displayPeriodNumber\.get\(String\(row\.period_id\)\)/);
});

test("class cards keep numeric order so Grade 2 precedes Grade 10", () => {
  assert.match(page, /localeCompare\(String\(b\.name \|\| ""\), undefined, \{/);
  assert.match(page, /numeric: true/);
});

test("Sunday only appears when the class actually uses it", () => {
  assert.match(page, /const hasSunday = useMemo/);
  assert.match(page, /column\.day !== "Sun" \|\| hasSunday/);
  assert.match(page, /TIMETABLE_DAYS/);
});

test("clicking a cell opens one drawer for add and edit", () => {
  assert.match(page, /function openCell\(column, row\)/);
  assert.match(page, /mode: "edit"/);
  assert.match(page, /mode: "create"/);
  assert.match(page, /<SideDrawer/);
  assert.match(page, /form="timetable-period-form"/);
  assert.match(page, /Save Changes/);
  assert.match(page, /Add Period/);
  assert.match(page, />\s*Cancel\s*</);
});

test("the drawer describes the real model and has no room field", () => {
  assert.match(page, /htmlFor="tt-class"/);
  assert.match(page, /htmlFor="tt-day"/);
  assert.match(page, /htmlFor="tt-subject"/);
  assert.match(page, /htmlFor="tt-teacher"/);
  assert.match(page, /htmlFor="tt-start"/);
  assert.match(page, /htmlFor="tt-end"/);
  assert.doesNotMatch(page, /\bRoom\b/);
  assert.doesNotMatch(page, /room_id/);
});

test("the period drawer makes slot type and required fields explicit", () => {
  // Slot type is derived from the real model: a subject makes a lesson, an
  // empty slot is non-teaching, and a globally empty period is a break.
  assert.match(page, /const drawerSlotType =/);
  assert.match(page, /drawerIsBreak/);
  assert.match(page, /globalBreakPeriods\.has\(String\(drawer\.periodId\)\)/);
  assert.match(page, /styles\.slotBadge/);
  assert.match(page, /styles\.slotLesson/);
  assert.match(page, /styles\.slotBreak/);
  assert.match(page, /styles\.slotNonTeaching/);

  // Lessons require a teacher; break/non-teaching slots disable the field.
  assert.match(page, /Choose a teacher for this lesson/);
  assert.match(page, /disabled=\{!drawer\.subjectId\}/);
  assert.match(page, /No subject — non-teaching slot/);
  assert.match(page, /Saving removes this lesson/);

  // Required marks and icons are present on every labelled field.
  assert.match(page, /styles\.requiredMark/);
  assert.match(page, /styles\.fieldIcon/);
  assert.match(page, /<GraduationCap size=\{17\}/);
  assert.match(page, /<ListOrdered size=\{17\}/);
  assert.match(page, /<UserRound size=\{17\}/);

  // Read-only period label reads P4 (4th Period) for real period numbers.
  assert.match(page, /function ordinalPeriodLabel\(periodNo\)/);
  assert.match(page, /ordinalPeriodLabel\(drawerPeriod\?\.period_no\)/);

  // The body scrolls while the footer stays put and clears the mobile safe area.
  // Full-bleed width on small screens is owned by the shared SideDrawer shell.
  assert.match(styles, /\.drawerBody\s*\{[\s\S]*?overflow-y:\s*auto/);
  assert.match(styles, /\.drawerFooter\s*\{[\s\S]*?border-top/);
  assert.match(styles, /env\(safe-area-inset-bottom/);
  assert.match(sideDrawerCss, /@media \(max-width: 40rem\)\s*\{[\s\S]*?\.panel(,\s*\.panel\.wide)?\s*\{[\s\S]*?width:\s*100vw/);
});

test("editing reuses the existing entry and never creates a duplicate", () => {
  assert.match(page, /drawer\.mode === "edit" && drawer\.entry/);
  assert.match(page, /timetableApi\.updateEntry\(\s*drawer\.entry\.entry_id,/);
  assert.match(page, /buildUpdateEntryPayload\(/);
  // Filling an empty cell reuses the shared period row instead of inventing one.
  assert.match(page, /periodId: drawer\.mode === "create" \? drawer\.periodId : null/);
  assert.match(page, /buildCreatePeriodPayload\(/);
  assert.match(page, /timetableApi\.createWeekPeriod\(/);
});

test("client-side validation blocks a duplicate, an overlap and a busy teacher", () => {
  assert.match(page, /const findClassConflict = useCallback/);
  assert.match(page, /const isTeacherBusy = useCallback/);
  assert.match(page, /This class already has/);
  assert.match(page, /is already teaching another class at this time/);
  assert.match(page, /isValidTimeRange\(drawer\.start, drawer\.end\)/);
  assert.match(page, /The end time must be later than the start time/);
  // A server 409 still surfaces in the drawer rather than failing silently.
  assert.match(page, /setFormError\(apiErrorMessage\(err\)\)/);
});

test("delete asks for confirmation and calls the entry endpoint", () => {
  assert.match(page, /function confirmDelete\(\)/);
  assert.match(page, /title="Delete this period\?"/);
  assert.match(page, /timetableApi\.deleteEntry\(deleteTarget\.entry_id\)/);
  assert.match(page, /onConfirm=\{confirmDelete\}/);
});

test("clear schedule is confirmed and only clears this class", () => {
  assert.match(page, /timetableApi\.clearClassSchedule\(selectedClassId\)/);
  assert.match(page, /title="Clear the weekly schedule\?"/);
  assert.match(page, /Shared period rows and other classes are not affected/);
  assert.match(page, /styles\.drawerDelete/);
});

test("copy from class calls the copy endpoint and reports what it skipped", () => {
  assert.match(page, /timetableApi\.copyClassSchedule\(/);
  assert.match(page, /Copy timetable from another class/);
  assert.match(page, /skipped_existing/);
  assert.match(page, /skipped_conflicts/);
  assert.match(page, /teacher_cleared/);
});

test("print and PDF are real actions", () => {
  assert.match(page, /window\.print\(\)/);
  assert.match(page, /downloadTimetablePdf\(model\)/);
  assert.match(page, /buildTimetablePdfModel\(/);
  assert.match(styles, /@media print/);
  assert.match(styles, /\.noPrint\s*\{/);
});

test("the page does not offer actions the model cannot support", () => {
  // Entries are a recurring weekly template, so "copy last week" would be a
  // no-op dressed as a feature.
  assert.doesNotMatch(page, /copyPreviousWeek/);
  assert.doesNotMatch(page, /copy-previous/i);
  assert.doesNotMatch(page, /\bRoom\b/);
});

test("mobile uses a day selector and stacked period cards", () => {
  assert.match(page, /aria-label="Choose a day"/);
  assert.match(page, /styles\.mobileDayButton/);
  assert.match(page, /styles\.mobilePeriodCard/);
  assert.match(page, /styles\.mobileEmptyLabel/);
  // Breaks stay breaks on the compact view instead of turning into an
  // unassigned lesson the teacher could accidentally fill.
  assert.match(page, /styles\.mobileBreak/);
  assert.match(page, /mobilePeriodLabel/);
  assert.match(styles, /@media \(max-width: 48rem\)/);
  assert.match(styles, /\.mobileGrid\s*\{[\s\S]*display: none;/);
});

test("the subject legend moves below the grid with an Empty chip", () => {
  // The footer is the legend: every subject that appears in loaded timetables
  // keeps its stable colour, and Empty shows what a blank cell looks like.
  const footer = page.indexOf("styles.timetableFooter");
  const legend = page.indexOf("Subject Colours:", footer);
  assert.ok(footer > 0 && legend > footer, "legend must render after the timetable grid");
  assert.match(page, /Subject Colours:/);
  assert.match(page, /legendSubjects\.map/);
  assert.match(page, /styles\.legendChip/);
  assert.match(page, /styles\.legendEmpty/);
  assert.match(page, />\s*Empty\s*</);
  assert.match(page, /const legendSubjects = useMemo/);
  // Only subjects present in the loaded week earn a chip.
  assert.match(page, /classTimetables/);
  assert.match(page, /ids\.has\(subject\.subject_id\)/);
});

test("add period and clear schedule live in the timetable card header", () => {
  const head = page.indexOf("styles.timetableHead");
  const actions = page.slice(head, head + 2600);
  assert.match(actions, /styles\.timetableActions/);
  assert.match(actions, /onClick=\{openNewPeriod\}/);
  assert.match(actions, /Add Period/);
  assert.match(actions, /onClick=\{\(\) => setClearOpen\(true\)\}/);
  assert.match(actions, /Clear Schedule/);
  assert.doesNotMatch(actions, /Copy From Class/);
  assert.doesNotMatch(actions, /Export PDF/);
});

test("loading, empty and error states are all handled", () => {
  assert.match(page, /LoadingState label="Loading classes…"/);
  assert.match(page, /LoadingState label="Loading timetable…"/);
  assert.match(page, /No classes available\. Create a class first\./);
  assert.match(page, /No periods defined yet\. Use Add Period to create the first one\./);
  assert.match(page, /<ErrorBanner message=\{weekError\} \/>/);
});

test("the legend assigns one stable tone per subject", () => {
  assert.match(page, /function subjectTone\(subjectId\)/);
  assert.match(page, /styles\[`tone\$\{index\}`\]/);
  for (let tone = 0; tone < 10; tone += 1) {
    assert.match(styles, new RegExp(`\\.tone${tone}\\s*\\{`));
  }
  assert.match(styles, /--tt-tone-bg/);
});
