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
  assert.match(read("src/pages/admin/AdminRoutes.module.css"), /\.tableActions\s*\{[^}]*margin-inline-start:\s*auto/s);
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
    "src/pages/admin/AdminRoutes.jsx": "+ Add Route",
  };
  for (const [file, label] of Object.entries(headerPages)) {
    const src = read(file);
    assert.match(src, /<PageHeader\b/, `${file} should use the shared page header`);
    assert.match(src, /action=\{/, `${file} should place its primary action in the header`);
    assert.ok(src.includes(label), `${file} should keep its ${label} action`);
  }
});

test("moved header actions keep content-flow spacing out", () => {
  for (const file of [
    "src/pages/admin/AdminStudents.jsx",
    "src/pages/admin/AdminTeachers.jsx",
    "src/pages/admin/AdminClasses.jsx",
    "src/pages/admin/AdminSubjects.jsx",
    "src/pages/admin/AdminStaff.jsx",
    "src/pages/master/MasterSchools.jsx",
    "src/pages/admin/AdminRoutes.jsx",
  ]) {
    assert.doesNotMatch(read(file), /btn gold \$\{styles\.formCard\}/, `${file} should not use content-flow spacing in the header`);
  }
  assert.doesNotMatch(read("src/pages/admin/AdminTeachers.jsx"), /<button[^>]*marginTop[^>]*\+ Add Teacher/);
  assert.doesNotMatch(read("src/pages/master/MasterSchools.jsx"), /<button[^>]*marginTop[^>]*\+ Add School/);
  assert.doesNotMatch(read("src/pages/admin/AdminRoutes.jsx"), /<button[^>]*marginTop[^>]*\+ Add Route/);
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

test("create forms render directly below the page header or in RightDrawer", () => {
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

  const classes = read("src/pages/admin/AdminClasses.jsx");
  assert.match(classes, /\{formOpen && \(\s*<SideDrawer/);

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

  const students = read("src/pages/admin/AdminStudents.jsx");
  assert.match(students, /onClick=\{handleOpenAdd\}/);
  assert.match(students, /<StudentAddDrawer[\s\S]*?open=\{openAdd\}/);

  const staff = read("src/pages/admin/AdminStaff.jsx");
  assert.match(staff, /setFormOpen\(true\)/);
  assert.match(staff, /\{formOpen && \(\s*<SideDrawer/);
  assert.match(staff, /form="staff-form"/);

  const subjects = read("src/pages/admin/AdminSubjects.jsx");
  assert.match(subjects, /setFormOpen\(true\)/);
  assert.match(subjects, /\{formOpen && \(\s*<SideDrawer/);

  const routes = read("src/pages/admin/AdminRoutes.jsx");
  assert.match(routes, /<RightDrawer/);
  assert.match(routes, /setDrawerMode\("add-route"\)/);
  assert.match(routes, /setDrawerMode\("add-vehicle"\)/);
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
  assert.match(view, /formOpenProp \?\? internalFormOpen/);
  assert.match(view, /onFormOpenChange\?\.\(next\)/);
  assert.match(view, /if \(formOpenProp === undefined\) setInternalFormOpen\(next\)/);
  assert.match(view, /canUpload && formOpenProp === undefined &&/);
});

test("drawer actions use RightDrawer with the shared sticky footer", () => {
  const routes = read("src/pages/admin/AdminRoutes.jsx");
  assert.match(routes, /<RightDrawer/);
  assert.match(routes, /footer=\{drawerFooter\(\)\}/);
  assert.match(routes, /<Button key="route-cancel" variant="outline" onClick=\{handleRouteClose\}/);
  assert.match(routes, /form="route-form"/);
  assert.match(routes, /form="vehicle-form"/);
});