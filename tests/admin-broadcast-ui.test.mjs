import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const page = fs.readFileSync("src/pages/admin/AdminBroadcast.jsx", "utf8");
const styles = fs.readFileSync("src/pages/admin/AdminBroadcast.module.css", "utf8");

test("admin broadcast page provides a responsive feed, filters, summary, and details workflow", () => {
  assert.match(page, /import styles from "\.\/AdminBroadcast\.module\.css"/);
  assert.doesNotMatch(page, /style=\{\{/);
  assert.doesNotMatch(page, /#[0-9a-fA-F]{3,8}\b/);
  assert.match(page, /className=\{styles\.broadcastList\}/);
  assert.match(page, /Posted by Me \/ School/);
  assert.match(page, /Received Broadcasts/);
  assert.match(page, /From Date/);
  assert.match(page, /To Date/);
  assert.match(page, /dangerouslySetInnerHTML=\{\{ __html: sanitizeRichText/);
  assert.match(page, /<footer className=\{styles\.pagination\}/);
  assert.match(page, /Showing \{pager\.start \+ 1\}–\{pager\.end\} of \{pager\.total\} broadcasts/);
  assert.match(page, /aria-label="Previous page"/);
  assert.match(page, /aria-label="Next page"/);
  assert.match(page, /usePagination\(visibleItems, 10\)/);
  assert.match(page, /pager\.pageCount > 1/);
  assert.match(page, /pager\.pageItems\.map\(renderBroadcastCard\)/);
  assert.doesNotMatch(page, /import Pagination, \{ usePagination \}/);
  assert.match(styles, /\.newBroadcastButton[\s\S]*?white-space:\s*nowrap/);
  assert.match(styles, /\.paginationControls[\s\S]*?justify-content:\s*flex-end/);
  assert.match(styles, /\.summaryCard[\s\S]*?background: var\(--color-surface-raised\)/);
  assert.match(styles, /\.broadcastCard[\s\S]*?background: var\(--color-surface\)/);
  assert.match(styles, /@media \(max-width: 48rem\)/);
});
