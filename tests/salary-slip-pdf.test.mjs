import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  buildSalarySlipModel,
  salarySlipFilename,
} from "../src/utils/salarySlipPdf.js";

// The slip is generated from the same authorised /reports/staff/me response the
// page already reads. These tests pin the facts it may state: the net amount,
// the paid date when there is one, and an explicit refusal to invent a
// basic/allowance/deduction split that payroll does not store.

const STAFF = { name: "Meera Iyer", designation: "Maths teacher" };

test("a paid month produces a paid slip with the real amount and date", () => {
  const model = buildSalarySlipModel(
    { month: "2026-09", amount: 30000, paid_on: "2026-09-28", note: "Includes a bonus" },
    STAFF,
    { schoolName: "Greenfield" }
  );
  assert.equal(model.month, "Sep 2026");
  assert.equal(model.amount, "30,000");
  assert.equal(model.status, "Paid");
  assert.equal(model.paidOn, "28 Sep 2026");
  assert.equal(model.remark, "Includes a bonus");
  assert.equal(model.schoolName, "Greenfield");
  assert.match(model.note, /does not split them out/);
});

test("a record without a paid date is pending, not paid and not missing", () => {
  const model = buildSalarySlipModel(
    { month: "2026-09", amount: 30000, paid_on: null },
    STAFF
  );
  assert.equal(model.status, "Pending");
  assert.equal(model.paidOn, "Not paid yet");
  assert.equal(model.remark, "");
  // The net figure is still the real recorded amount.
  assert.equal(model.amount, "30,000");
});

test("the slip is named after the person and month", () => {
  assert.equal(
    salarySlipFilename({ month: "2026-09" }, { name: "Meera Iyer" }),
    "salary-slip-meera-iyer-2026-09.pdf"
  );
  assert.equal(salarySlipFilename({ month: "2026-09" }, null), "salary-slip-staff-2026-09.pdf");
});

test("the report page offers a slip only where a payment record exists", () => {
  const component = fs.readFileSync(
    path.resolve("src/components/profile/StaffSelfSummary.jsx"),
    "utf8"
  );
  assert.match(component, /downloadSalarySlip/);
  assert.match(component, /row\.record \? \(/);
  assert.match(component, /onClick=\{\(\) => onDownload\(row\)\}/);
  assert.match(component, /Download salary slip for/);
});
