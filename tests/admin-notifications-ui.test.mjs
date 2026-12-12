import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const source = (file) => fs.readFileSync(path.resolve(file), "utf8");

test("notification detail drawer matches the accounts drawer geometry", () => {
  const page = source("src/pages/admin/AdminNotifications.jsx");

  // The drawer delegates to the shared right-side shell.
  assert.doesNotMatch(page, /import Modal from/);
  assert.match(page, /<SideDrawer/);
  assert.match(page, /title="Notification Details"/);
  assert.match(page, /closeLabel="Close notification details"/);
  assert.match(page, /footer=\{/);
  // The shell owns the panel, backdrop, header and animation; the page only
  // keeps the body layout.
  assert.match(page, /className=\{styles\.notifDetailBody\}/);
});

test("admin notifications stylesheet has balanced blocks", () => {
  const styles = source("src/pages/admin/AdminNotifications.module.css");
  const withoutComments = styles.replace(/\/\*[\s\S]*?\*\//g, "");

  const opens = (withoutComments.match(/\{/g) || []).length;
  const closes = (withoutComments.match(/\}/g) || []).length;
  assert.equal(opens, closes, "every CSS block must be closed");

  // The drawer shell lives in SideDrawer now; the page must not reintroduce a
  // competing panel, backdrop or close button.
  assert.doesNotMatch(withoutComments, /\.drawer\s*\{/);
  assert.doesNotMatch(withoutComments, /\.drawerBackdrop\s*\{/);
  assert.doesNotMatch(withoutComments, /\.closeButton\s*\{/);
});
