import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = (file) => fs.readFileSync(file, "utf8");
const sideDrawer = read("src/components/ui/SideDrawer.jsx");
const teacherBroadcasts = read("src/pages/teacher/TeacherBroadcasts.jsx");

test("SideDrawer Tab trap yields to confirmation dialogs above it", () => {
  // When a ConfirmDialog (Modal) is open above a SideDrawer, pressing Tab
  // should not be intercepted by the drawer's focus trap. This allows
  // keyboard users to navigate between Cancel and the confirm button.
  assert.match(
    sideDrawer,
    /otherModal[\s\S]*?active\.closest/,
    "Tab trap computes other modal from activeElement"
  );
  assert.match(
    sideDrawer,
    /confirm-overlay[\s\S]*?role=['"]dialog['"]/,
    "Tab trap checks for confirm-overlay or role=dialog"
  );
  assert.match(
    sideDrawer,
    /otherModal && otherModal !== panelRef\.current[\s\S]*?return/,
    "Tab trap yields to other dialogs when they own focus"
  );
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