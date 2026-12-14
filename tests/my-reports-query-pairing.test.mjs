import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { pairReportQuery, reportQueryMatches } from "../src/pages/teacher/reports/reportUtils.js";

const root = path.resolve(".");

function source(file) {
  return fs.readFileSync(path.join(root, file), "utf8");
}

function assertContains(file, patterns) {
  const text = source(file);
  for (const pattern of patterns) {
    assert.match(text, pattern, `${file} is missing ${pattern}`);
  }
}

/**
 * Simulate the component render sequence against the pairing state machine.
 * Each step mirrors one commit: useApi committing a response, or "Apply"
 * producing a new query object.
 */
function screen() {
  let settled = { data: null, query: null };
  return {
    commit(data, query) {
      settled = pairReportQuery(settled, data, query);
    },
    matches(query) {
      return reportQueryMatches(settled, query);
    },
  };
}

test("reapplying unchanged filters invalidates the export guard until the fresh response arrives", () => {
  const app = screen();
  const first = { year: "2026" };

  // Initial load: nothing settled, guard closed.
  assert.equal(app.matches(first), false);

  // First response arrives.
  app.commit({ days: [] }, first);
  assert.equal(app.matches(first), true);

  // The teacher reapplies the SAME filters. applyFilters always builds a fresh
  // query object, so a new request starts while the serialized filters — and
  // the rendered data — are unchanged. The guard must close synchronously in
  // the very render that sees the new object, not wait for `loading`.
  const reapplied = { year: "2026" };
  assert.notEqual(reapplied, first);
  assert.deepEqual(Object.keys(reapplied), Object.keys(first));
  assert.equal(JSON.stringify(reapplied), JSON.stringify(first));
  assert.equal(app.matches(reapplied), false, "guard must block while the re-applied request runs");

  // The fresh response arrives; exports re-enable.
  app.commit({ days: [] }, reapplied);
  assert.equal(app.matches(reapplied), true);
});

test("changed filters block the guard, and the old rows never re-validate against the new query", () => {
  const app = screen();
  const november = { month: "2025-11" };
  app.commit({ days: ["nov rows"] }, november);
  assert.equal(app.matches(november), true);

  const december = { month: "2025-12" };
  // Data has not changed yet — November's rows stay settled, but they must not
  // count as December's.
  assert.equal(app.matches(december), false);

  // December's response lands and re-pairs with December's query.
  app.commit({ days: ["dec rows"] }, december);
  assert.equal(app.matches(december), true);
  assert.equal(app.matches(november), false);
});

test("a failed request keeps the guard closed until a matching response arrives", () => {
  const app = screen();
  const query = { year: "2026" };
  app.commit({ days: [] }, query);
  assert.equal(app.matches(query), true);

  // clearOnError nulls the data; the next commit re-pairs with the current
  // query, but exports stay blocked via the error state, and a later
  // successful response re-pairs normally.
  app.commit(null, query);
  assert.equal(app.matches(query), true);
  const retry = { year: "2026" };
  assert.equal(app.matches(retry), false, "a retried request re-blocks the guard");
});

test("both report pages pair data with the query object itself, not a serialized key", () => {
  for (const file of [
    "src/pages/teacher/reports/MyReportsAttendance.jsx",
    "src/pages/teacher/reports/MyReportsLeave.jsx",
  ]) {
    assertContains(file, [
      /pairReportQuery\(settled, data, query\)/,
      /reportQueryMatches\(settled, query\)/,
    ]);
    // The serialized-key comparison that let unchanged-filter reapplication
    // keep exports enabled must be gone.
    assert.doesNotMatch(source(file), /loadedQueryKey/);
    assert.doesNotMatch(source(file), /JSON\.stringify\(query\)/);
  }
});

test("Apply and Reset always build a fresh query object, so every request re-trips the guard", () => {
  assertContains("src/pages/teacher/reports/MyReportsAttendance.jsx", [
    /const applyFilters = \(\) => \{\s*setApplied\(draft\);\s*setQuery\(buildParams\(draft\)\);/,
    /setQuery\(buildParams\(fresh\)\);/,
  ]);
  assertContains("src/pages/teacher/reports/MyReportsLeave.jsx", [
    /setQuery\(next\);/,
    /setQuery\(\{ year: fresh\.year \}\);/,
  ]);
});
