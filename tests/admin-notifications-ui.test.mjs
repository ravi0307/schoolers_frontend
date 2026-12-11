import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const source = (file) => fs.readFileSync(path.resolve(file), "utf8");

test("notification detail drawer delegates to the shared SideDrawer shell", () => {
  const page = source("src/pages/admin/AdminNotifications.jsx");
  const styles = source("src/pages/admin/AdminNotifications.module.css");

  // The detail panel is the shared right drawer, not a local clone or the
  // centred Modal.
  assert.ok(page.includes('import SideDrawer from "../../components/ui/SideDrawer"'));
  assert.doesNotMatch(page, /import Modal from/);
  assert.match(page, /<SideDrawer[\s\S]*?title="Notification Details"/s);
  assert.match(page, /size="compact"/);
  assert.doesNotMatch(page, /styles\.drawerBackdrop/);
  assert.doesNotMatch(page, /styles\.drawerFooter/);

  // Page-local styles keep only the detail rows; the shell owns the backdrop,
  // fixed positioning, sizing and animations.
  assert.match(styles, /\.notifDetailBody\s*\{/);
  assert.doesNotMatch(styles, /\.drawerBackdrop\s*\{/);
  assert.doesNotMatch(styles, /^\.drawer\s*\{/m);
});

test("admin notifications stylesheet has balanced blocks", () => {
  const styles = source("src/pages/admin/AdminNotifications.module.css");
  const withoutComments = styles.replace(/\/\*[\s\S]*?\*\//g, "");

  const opens = (withoutComments.match(/\{/g) || []).length;
  const closes = (withoutComments.match(/\}/g) || []).length;
  assert.equal(opens, closes, "every CSS block must be closed");

  // The base drawer rules must live at the top level, not inside a layout
  // media query. The reduced-motion animation opt-out is the only exception.
  const stack = [];
  let segment = "";
  let nestedDrawer = false;
  for (const char of withoutComments) {
    if (char === "{") {
      const selector = segment.trim();
      const insideLayoutMedia = stack.some((item) => item.startsWith("@media") && !item.includes("prefers-reduced-motion"));
      if (/^\.drawer\b/.test(selector) && insideLayoutMedia) {
        nestedDrawer = true;
      }
      stack.push(selector);
      segment = "";
    } else if (char === "}") {
      stack.pop();
      segment = "";
    } else if (char === ";") {
      segment = "";
    } else {
      segment += char;
    }
  }

  assert.equal(nestedDrawer, false, ".drawer rules must not be nested inside a media query");
});
