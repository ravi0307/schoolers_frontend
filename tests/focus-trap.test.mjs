import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = (file) => fs.readFileSync(file, "utf8");
const sideDrawer = read("src/components/ui/SideDrawer.jsx");
const teacherBroadcasts = read("src/pages/teacher/TeacherBroadcasts.jsx");

test("SideDrawer Tab trap follows the active nested confirmation dialog", () => {
  // The discard prompt is an alertdialog rendered inside the drawer panel. It
  // has no Tab trap of its own, so the shell must scope Tab to it instead of
  // cycling the whole panel, which would reach controls obscured by the overlay.
  assert.match(
    sideDrawer,
    /querySelector\("\[role='alertdialog'\]"\)/,
    "Tab trap looks for a nested alertdialog to scope"
  );
  assert.match(
    sideDrawer,
    /const scope = calendar \|\| nestedModal \|\| panelRef\.current;/,
    "Tab trap scopes to the nested dialog, then the panel"
  );
  assert.match(
    sideDrawer,
    /!panelRef\.current\?\.contains\(externalModal\)[\s\S]*?return;/,
    "Tab trap yields only to dialogs outside the drawer"
  );
});

test("discard prompts are alertdialogs inside the shared drawer", () => {
  for (const file of [
    "src/components/admin/StudentAddDrawer.jsx",
    "src/components/admin/StudentEditDrawer.jsx",
  ]) {
    const src = read(file);
    assert.match(src, /<SideDrawer[\s\S]*?<\/SideDrawer>/, `${file} renders a SideDrawer`);
    assert.match(
      src,
      /confirmOverlay\} role="alertdialog"/,
      `${file} marks its discard prompt as an alertdialog`
    );
  }
});

test("TeacherBroadcasts opens delete confirmation dialog for drafts", () => {
  // Verify the delete draft flow uses SideDrawer with a confirm dialog
  assert.match(
    teacherBroadcasts,
    /Delete draft/,
    "Delete draft button exists for teacher own drafts"
  );
  assert.match(
    teacherBroadcasts,
    /setDeleteTarget\(selected\)/,
    "Delete target is set when clicking delete draft"
  );
  assert.match(
    teacherBroadcasts,
    /<ConfirmDialog/,
    "ConfirmDialog is rendered for deletion confirmation"
  );
});