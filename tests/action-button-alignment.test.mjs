import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("shared action rows place their buttons at the right edge", () => {
  const globalCss = read("src/styles/global.css");
  for (const selector of [
    ".cta-row",
    ".table-actions",
    ".gallery-form-actions",
    ".image-upload-actions",
    ".add-period-toolbar",
    ".add-period-actions",
    ".confirm-actions",
    ".sr-actions",
  ]) {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    assert.match(
      globalCss,
      new RegExp(`${escaped}\\s*\\{[^}]*justify-content:\\s*flex-end`, "s"),
      `${selector} should right-align its action buttons`
    );
  }
  assert.match(globalCss, /\.web-content > \.btn:not\(\.block\)[\s\S]*?margin-inline-start:\s*auto/);
});

test("shared and responsive page action groups default to right alignment", () => {
  assert.match(read("src/components/ui/FormActions.jsx"), /align = "end"/);
  assert.match(read("src/components/ui/FormActions.module.css"), /\.end\s*\{[^}]*justify-content:\s*flex-end/s);
  assert.match(read("src/pages/admin/AdminStudents.module.css"), /\.actionGroup\s*\{[^}]*justify-content:\s*flex-end/s);
  assert.match(read("src/pages/admin/AdminStaff.module.css"), /\.staffActions\s*\{[^}]*justify-content:\s*flex-end/s);
  assert.match(read("src/pages/admin/AdminRoutes.module.css"), /\.tableActions\s*\{[^}]*justify-content:\s*flex-end/s);
  assert.match(read("src/pages/admin/AdminRoutes.module.css"), /\.footerRow\s*\{[^}]*justify-content:\s*flex-end/s);
});

test("primary Add actions live in the page header action slot", () => {
  const headerPages = {
    "src/pages/staff/StaffGallery.jsx": "Add to Gallery",
    "src/pages/teacher/TeacherGallery.jsx": "Add to Gallery",
    "src/pages/admin/AdminGallery.jsx": "Add to Gallery",
    "src/pages/admin/AdminBroadcast.jsx": "New Broadcast",
    "src/pages/admin/AdminStudents.jsx": "Add Student",
    "src/pages/admin/AdminTeachers.jsx": "Add Teacher",
    "src/pages/admin/AdminClasses.jsx": "Add Class",
    "src/pages/admin/AdminSubjects.jsx": "Add Subject",
    "src/pages/admin/AdminStaff.jsx": "Add Staff",
    "src/pages/master/MasterSchools.jsx": "Add School",
  };
  for (const [file, label] of Object.entries(headerPages)) {
    const src = read(file);
    assert.match(src, /<PageHeader\b/, `${file} should use the shared page header`);
    assert.match(src, /action=\{/, `${file} should place its primary action in the header`);
    assert.ok(src.includes(label), `${file} should keep its ${label} action`);
  }
});

test("moved header actions keep content-flow spacing out", () => {
  // The old content-flow toggles carried layout margins that would offset
  // buttons placed inside the header action slot.
  for (const file of [
    "src/pages/admin/AdminStudents.jsx",
    "src/pages/admin/AdminTeachers.jsx",
    "src/pages/admin/AdminClasses.jsx",
    "src/pages/admin/AdminSubjects.jsx",
    "src/pages/admin/AdminStaff.jsx",
    "src/pages/master/MasterSchools.jsx",
  ]) {
    assert.doesNotMatch(read(file), /btn gold \$\{styles\.formCard\}/, `${file} should not use content-flow spacing in the header`);
  }
  assert.doesNotMatch(read("src/pages/admin/AdminTeachers.jsx"), /<button[^>]*marginTop[^>]*\+ Add Teacher/);
  assert.doesNotMatch(read("src/pages/master/MasterSchools.jsx"), /<button[^>]*marginTop[^>]*\+ Add School/);
});

test("gallery upload toggle is controlled from the page header", () => {
  const view = read("src/components/gallery/GalleryView.jsx");
  assert.match(view, /formOpenProp \?\? internalFormOpen/);
  assert.match(view, /formOpenProp === undefined/);
  for (const file of [
    "src/pages/staff/StaffGallery.jsx",
    "src/pages/teacher/TeacherGallery.jsx",
    "src/pages/admin/AdminGallery.jsx",
  ]) {
    assert.match(read(file), /formOpen=\{formOpen\}/, `${file} should drive the gallery form state`);
    assert.match(read(file), /onFormOpenChange=\{setFormOpen\}/, `${file} should receive gallery form changes`);
  }
  // The parent gallery stays read-only with no header action.
  const parent = read("src/pages/parent/ParentGallery.jsx");
  assert.doesNotMatch(parent, /action=\{/);
  assert.doesNotMatch(parent, /canUpload/);
});

test("shared page header aligns actions right and stacks on narrow screens", () => {
  const css = read("src/components/ui/PageHeader.module.css");
  assert.match(css, /\.header\s*\{[^}]*justify-content:\s*space-between/s);
  assert.match(css, /\.header\s*\{[^}]*flex-wrap:\s*wrap/s);
  assert.match(css, /@media\s*\(max-width:\s*40rem\)[\s\S]*?\.header\s*\{[^}]*flex-direction:\s*column/s);
  assert.match(css, /\.action\s*\{[^}]*min-width:\s*0/s);
});

test("create forms render directly below the page header", () => {
  // The primary action lives in the header, so its form must open just
  // beneath it instead of at the bottom of the page content.
  // NOTE: MasterSchools opens onboarding in a right-side drawer instead of an inline form.
  for (const file of [
    "src/pages/admin/AdminBroadcast.jsx",
    "src/pages/teacher/TeacherBroadcast.jsx",
    "src/pages/admin/AdminTeachers.jsx",
  ]) {
    const src = read(file);
    assert.match(
      src,
      /\/>\s*\{formOpen && \(\s*<form/,
      `${file} should render its create form immediately below the page header`
    );
  }

  // Classes opens its create form in the shared right-side drawer.
  const classes = read("src/pages/admin/AdminClasses.jsx");
  assert.match(classes, /\{formOpen && \(\s*<RightDrawer/);

  // MasterSchools opens onboarding in a right-side drawer, with a route alias
  // that preserves the same drawer for direct links.
  const masterSchools = read("src/pages/master/MasterSchools.jsx");
  assert.doesNotMatch(masterSchools, /formOpen/);
  assert.match(masterSchools, /onClick=\{\(\) => setAddSchoolOpen\(true\)\}/);
  assert.match(
    masterSchools,
    /\{addOpen && \([\s\S]*?<MasterSchoolOnboard[\s\S]*?onClose=\{closeAddSchool\}/
  );
  assert.match(
    masterSchools,
    /\{schoolId && \([\s\S]*?<MasterSchoolDetail[\s\S]*?schoolId=\{schoolId\}[\s\S]*?onClose=\{closeSchoolDetails\}/
  );
  assert.match(
    read("src/App.jsx"),
    /path="schools\/new" element=\{<MasterSchools initialAddSchoolOpen \/>}/
  );
  assert.match(
    read("src/App.jsx"),
    /path="schools\/:schoolId" element=\{<MasterSchools \/>}/
  );

  // Student, Staff, and Subject open their create form in an overlay (a
  // drawer or a modal) driven from the same header action slot, so the form
  // is still reachable from the header without an inline duplicate.
  const students = read("src/pages/admin/AdminStudents.jsx");
  assert.match(students, /onClick=\{handleOpenAdd\}/);
  assert.match(students, /<StudentAddDrawer[\s\S]*?open=\{openAdd\}/);

  const staff = read("src/pages/admin/AdminStaff.jsx");
  assert.match(staff, /setFormOpen\(true\)/);
  assert.match(staff, /\{formOpen && \(\s*<RightDrawer/);
  assert.match(staff, /form="staff-form"/);

  const subjects = read("src/pages/admin/AdminSubjects.jsx");
  assert.match(subjects, /setFormOpen\(true\)/);
  assert.match(subjects, /\{formOpen && \(\s*<RightDrawer/);
});

test("route create form opens in the shared right-side drawer", () => {
  // Add Route is driven from the Routes section head, but the form lives in
  // the shared RightDrawer instead of expanding inline inside the card.
  const src = read("src/pages/admin/AdminRoutes.jsx");
  const drawers = read("src/pages/admin/TransportDrawers.jsx");
  assert.match(src, /\+ Add Route/);
  assert.match(src, /<RouteDrawer/);
  assert.match(src, /<VehicleDrawer/);
  assert.match(src, /setRouteDrawer\(\{ mode: "add" \}\)/);
  assert.match(drawers, /import RightDrawer from "\.\.\/\.\.\/components\/ui\/RightDrawer"/);
  assert.match(drawers, /<RightDrawer/);
  assert.match(drawers, /"Add Route"/);
  assert.match(drawers, /"Add Vehicle"/);
});

test("gallery upload form renders before the media cards", () => {
  const view = read("src/components/gallery/GalleryView.jsx");
  assert.ok(
    view.indexOf("gallery-form") !== -1 && view.indexOf("gallery-form") < view.indexOf("pager.pageItems.map"),
    "gallery upload form should sit above the media cards, just below the header action"
  );
});

test("gallery form state stays in sync in both controlled and uncontrolled modes", () => {
  const view = read("src/components/gallery/GalleryView.jsx");
  // Controlled pages own the state; the view mirrors the prop otherwise.
  assert.match(view, /formOpenProp \?\? internalFormOpen/);
  // State updates always notify the parent when one is attached.
  assert.match(view, /onFormOpenChange\?\.\(next\)/);
  // Internal state only advances when no parent controls the form.
  assert.match(view, /if \(formOpenProp === undefined\) setInternalFormOpen\(next\)/);
  // The in-content toggle exists solely for uncontrolled callers.
  assert.match(view, /canUpload && formOpenProp === undefined &&/);
});

test("header actions hide while their own form is open", () => {
  // Avoids showing the Add button twice (header plus an open form below it).
  // Student and Staff open an overlay instead, so there is no inline second
  // button and the header action can stay put.
  // NOTE: MasterSchools opens onboarding in a drawer instead of an inline form.
  for (const file of [
    "src/pages/admin/AdminBroadcast.jsx",
    "src/pages/admin/AdminTeachers.jsx",
    "src/pages/admin/AdminClasses.jsx",
  ]) {
    assert.match(
      read(file),
      /action=\{!formOpen && \(/,
      `${file} should hide its header action while the form is open`
    );
  }
  // MasterSchools has no inline form - opens a right-side drawer
  assert.doesNotMatch(read("src/pages/master/MasterSchools.jsx"), /formOpen/);
  assert.doesNotMatch(read("src/pages/admin/AdminStudents.jsx"), /action=\{!formOpen && \(/);
  assert.doesNotMatch(read("src/pages/admin/AdminStaff.jsx"), /action=\{!formOpen && \(/);
  assert.doesNotMatch(read("src/pages/admin/AdminSubjects.jsx"), /action=\{!formOpen && \(/);
});
