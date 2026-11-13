import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const source = (file) => fs.readFileSync(path.resolve(file), "utf8");

test("notification detail drawer matches the accounts drawer geometry", () => {
  const page = source("src/pages/admin/AdminNotifications.jsx");
  const styles = source("src/pages/admin/AdminNotifications.module.css");

  // The drawer is a custom panel, not the shared centred Modal.
  assert.doesNotMatch(page, /import Modal from/);
  assert.match(page, /<aside\s+className=\{styles\.drawer\}/s);
  assert.match(page, /className=\{styles\.drawerBackdrop\}/);
  assert.match(page, /className=\{styles\.drawerTop\}/);
  assert.match(page, /className=\{styles\.drawerBody\}/);
  assert.match(page, /className=\{styles\.drawerFooter\}/);

  assert.match(styles, /\.drawerBackdrop\s*\{[^}]*background:\s*var\(--color-overlay-soft\)/s);
  assert.match(styles, /\.drawer\s*\{[^}]*position:\s*fixed/s);
  assert.match(styles, /\.drawer\s*\{[^}]*top:\s*0/s);
  assert.match(styles, /\.drawer\s*\{[^}]*right:\s*0/s);
  assert.match(styles, /\.drawer\s*\{[^}]*height:\s*100dvh/s);
  assert.match(styles, /\.drawer\s*\{[^}]*max-height:\s*100dvh/s);
  assert.match(styles, /\.drawer\s*\{[^}]*width:\s*min\(26rem,\s*100vw\)/s);
  assert.match(styles, /\.drawer\s*\{[^}]*border-left:\s*var\(--border-width-thin\)/s);
  assert.match(styles, /\.drawer\s*\{[^}]*border-radius:\s*0/s);
  assert.match(styles, /\.drawerTop\s*\{[^}]*flex:\s*0 0 auto/s);
  assert.match(styles, /\.drawerBody\s*\{[^}]*overflow-y:\s*auto/s);
  assert.match(styles, /\.drawerFooter\s*\{[^}]*flex:\s*0 0 auto/s);
  assert.match(styles, /@media \(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.drawer\s*\{\s*animation:\s*none/s);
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
