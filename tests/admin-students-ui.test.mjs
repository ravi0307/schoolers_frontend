import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const component = readFileSync(new URL("../src/pages/admin/AdminStudents.jsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/pages/admin/AdminStudents.module.css", import.meta.url), "utf8");

test("students page renders a class filter next to the search box", () => {
  assert.match(component, /classFilter/);
  assert.match(component, /<FormField label="Class">/);
  assert.match(component, /aria-label="Filter by class"/);
  assert.match(component, /<option value="">All classes<\/option>/);
});

test("students page renders sortable headers for Name, Roll No, Class, and Gender", () => {
  for (const field of ["name", "roll_number", "class", "gender"]) {
    assert.match(component, new RegExp(`setSortField\\("${field}"\\)`), `sortable header for ${field} is missing`);
  }
  assert.match(component, /sortIconClass\(/);
  assert.match(component, /sortDir/);
  assert.match(component, /setSortDir/);
});

test("students page renders a Class column on each roster row", () => {
  assert.match(component, /classNameFor\(s\.class_id\)/);
  assert.match(component, /<td className=\{styles\.classCell\}>\{className\}<\/td>/);
});

test("students page header styles use tokens and hide the header on mobile", () => {
  assert.match(styles, /\.filterBar\s*\{/);
  assert.match(styles, /\.studentHeader\s*\{/);
  assert.match(styles, /\.headerCell\s*\{/);
  assert.match(styles, /\.sortAsc\s*\{/);
  assert.match(styles, /\.sortDesc\s*\{/);
  assert.match(styles, /@media \(max-width:\s*42rem\)/);
  assert.match(styles, /\.studentHeader\s*\{[\s\S]*display:\s*none/);
});

test("students page keeps existing pinned contracts intact", () => {
  assert.match(component, /usePagination\(/);
  assert.match(component, /pager\.pageItems\.map/);
  assert.match(component, /<Pagination[\s\S]*?total=\{pager\.total\}[\s\S]*?start=\{pager\.start\}[\s\S]*?end=\{pager\.end\}/);
  assert.match(component, /peopleApi\.listStudents/);
  assert.match(component, /academicsApi\.listClasses/);
  assert.match(component, /<Empty>No students match.<\/Empty>/);
});
