import assert from "node:assert/strict";
import test from "node:test";

import {
  buildSchoolCode,
  isDuplicateCodeError,
  randomCodeSuffix,
  schoolCodeBase,
  transliterateName,
} from "../src/utils/schoolCode.js";

test("school codes derive initials from Latin names", () => {
  assert.equal(schoolCodeBase("Green Valley Public School"), "GVPS");
  assert.equal(schoolCodeBase("St. Xavier's"), "SXS");
  assert.equal(schoolCodeBase("Delhi Public School, Dwarka"), "DPSD");
  // One-word names pad from the word itself, so a code is never a single letter.
  assert.equal(schoolCodeBase("Green Valley"), "GRE");
  assert.equal(schoolCodeBase("  "), "SCH");
});

test("Devanagari names keep their initials instead of falling back to SCH", () => {
  assert.equal(transliterateName("ज़ेनिथ स्कूल"), "zenith skool");
  assert.equal(schoolCodeBase("ज़ेनिथ स्कूल"), "ZEN");
  assert.equal(schoolCodeBase("फ़रीद पब्लिक स्कूल"), "FPS");
});

test("precomposed and decomposed nukta spellings produce the same code", () => {
  // फ़ (U+095A) and फ + nukta normalize to the same base-plus-nukta pair.
  assert.equal(schoolCodeBase("फ़रीद"), schoolCodeBase("फ\u093cरीद"));
  assert.equal(schoolCodeBase("फ़रीद"), "FRE");
  assert.equal(schoolCodeBase("फ़रीद"), "FRE");
  assert.equal(schoolCodeBase("ज़ीनत"), "ZEE");
});

test("accented Latin letters keep their word rather than splitting it", () => {
  // NFD splits É into E + combining acute; the mark must not act as a word break.
  assert.equal(transliterateName("École Nationale"), "Ecole Nationale");
  assert.equal(schoolCodeBase("École Nationale"), "ECO");
  assert.equal(schoolCodeBase("École Public School"), "EPS");
  assert.equal(
    schoolCodeBase("École Public School".normalize("NFD")),
    "EPS",
  );
});

test("generated codes stay unique against known codes and respect the length cap", () => {
  const code = buildSchoolCode("Green Valley", "ABCD", []);
  assert.equal(code, "GRE-ABCD");
  assert.equal(buildSchoolCode("Green Valley", "ABCD", ["GRE-ABCD"]), "GRE-ABCD2");
  assert.equal(buildSchoolCode("A Very Long School Name", "ABCD"), "AVLSN-ABCD");
  assert.ok(randomCodeSuffix().length === 4);
  assert.match(randomCodeSuffix(6), /^[A-HJ-NP-Z2-9]{6}$/);
});

test("only school-code conflicts are treated as retryable", () => {
  const withDetail = (status, detail) => ({ response: { status, data: { detail } } });
  assert.equal(isDuplicateCodeError(withDetail(409, "School code already exists")), true);
  assert.equal(isDuplicateCodeError(withDetail(400, "Duplicate school code")), true);
  assert.equal(isDuplicateCodeError(withDetail(409, "Database constraint violation")), true);
  assert.equal(isDuplicateCodeError(withDetail(409, "Email already registered")), false);
  assert.equal(isDuplicateCodeError(withDetail(422, "Invalid pincode")), false);
  assert.equal(isDuplicateCodeError({ response: { status: 500 } }), false);
});
