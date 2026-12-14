import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const component = readFileSync(new URL("../src/pages/admin/AdminStudents.jsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/pages/admin/AdminStudents.module.css", import.meta.url), "utf8");
const editDrawer = readFileSync(new URL("../src/components/admin/StudentEditDrawer.jsx", import.meta.url), "utf8");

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

// Regression: older student records may store Aadhaar values that are not
// 12 digits, including formatted ones like "7000 0000 105". An untouched
// value must be compared against the raw stored value (before normalization),
// so it is neither re-validated nor added to the PATCH.
test("edit drawer treats unchanged formatted legacy Aadhaar values as unchanged", () => {
  // Raw input vs raw stored value drives both validation and the PATCH.
  assert.match(
    editDrawer,
    /const aadhaarChanged = aadhaarNumber\.trim\(\) !== \(student\?\.aadhaar_number \?\? ""\)\.trim\(\);/,
  );
  // Validation runs on the raw changed input, before normalization, so
  // separator-only input like "----" cannot silently clear the value.
  assert.match(editDrawer, /if \(aadhaarChanged && !isValidAadhaar\(aadhaarNumber\)\)/);
  // The PATCH uses the same changed decision and sends the normalized value.
  assert.match(editDrawer, /if \(aadhaarChanged\) updates\.aadhaar_number = normalizeAadhaar\(aadhaarNumber\) \|\| null;/);
});
