import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const component = readFileSync(new URL("../src/pages/admin/AdminAccounts.jsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/pages/admin/AdminAccounts.module.css", import.meta.url), "utf8");
const globalStyles = readFileSync(new URL("../src/styles/global.css", import.meta.url), "utf8");
const tokens = readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8");

function tokenValue(name) {
  const match = tokens.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`));
  assert.ok(match, `missing color token ${name}`);
  return match[1];
}

function luminance(hex) {
  const channels = hex.slice(1).match(/../g).map((channel) => Number.parseInt(channel, 16) / 255);
  const linear = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

function contrast(foreground, background) {
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

test("accounts page uses the shared page header, light cards, and responsive controls", () => {
  assert.match(component, /AdminAccounts\.module\.css/);
  assert.match(component, /className=\{styles\.accounts\}/);
  assert.match(component, /<PageHeader/);
  assert.match(component, /<Card /);
  assert.match(component, /<Button/);
  assert.doesNotMatch(component, /style=\{\{/);
  assert.doesNotMatch(component, /style\.[a-zA-Z]+\s*=/);
  assert.match(styles, /\.accounts\s*\{/);
  assert.match(styles, /\.pageHeader\s*\{/);
  assert.match(styles, /\.tabs\s*\{/);
  assert.match(styles, /@media \(max-width:\s*40rem\)/);
  assert.doesNotMatch(styles, /!important|#[0-9a-fA-F]{3,8}/);
});

test("accounts text token pairs meet WCAG AA contrast", () => {
  const lightSurfaces = ["--color-surface", "--color-surface-raised"];
  const lightText = [
    "--color-text",
    "--color-text-muted",
    "--color-primary",
    "--color-success",
    "--color-warning",
    "--color-danger",
  ];
  for (const foreground of lightText) {
    for (const background of lightSurfaces) {
      const ratio = contrast(tokenValue(foreground), tokenValue(background));
      assert.ok(ratio >= 4.5, `${foreground} on ${background} is ${ratio.toFixed(2)}:1`);
    }
  }
  for (const foreground of ["--color-text-on-dark", "--color-text-muted-on-dark"]) {
    const ratio = contrast(tokenValue(foreground), tokenValue("--color-background"));
    assert.ok(ratio >= 4.5, `${foreground} on --color-background is ${ratio.toFixed(2)}:1`);
  }
});

test("the page header names Accounts with the required subtitle", () => {
  assert.match(component, /title="Accounts"/);
  assert.match(component, /Manage staff payroll, student fees and financial transactions/);
});

test("the header carries a shared period selector and an export action", () => {
  assert.match(component, /<MonthSelector/);
  assert.match(component, /label="reporting period"/);
  assert.match(component, /Export report/);
});

test("three tabs: Overview, Staff Payroll, Student Fees", () => {
  assert.match(component, /"overview"/);
  assert.match(component, /"payroll"/);
  assert.match(component, /"fees"/);
  assert.match(component, /Overview/);
  assert.match(component, /Staff Payroll/);
  assert.match(component, /Student Fees/);
  assert.match(component, /role="tab"/);
  assert.match(component, /aria-selected=/);
});

test("only one tab's table renders at a time", () => {
  // The Overview tab renders cards, not a table; the payroll and fee tabs each
  // render their own table behind a tab, so two enormous tables never show
  // simultaneously.
  assert.match(component, /<OverviewTab/);
  assert.match(component, /<PayrollTab/);
  assert.match(component, /<FeesTab/);
  assert.match(component, /activeTab === "overview"/);
  assert.match(component, /activeTab === "payroll"/);
  assert.match(component, /activeTab === "fees"/);
});

test("every tab reads the same shared reporting period", () => {
  // One anchor in the header, shared by every tab, so the figures always
  // describe the same period.
  assert.match(component, /const \[anchor, setAnchor\] = useState/);
  assert.match(component, /salarySheet\(windowMonths, periodAnchor\)/);
  assert.match(component, /feeSheet\(windowMonths, periodAnchor\)/);
  assert.equal(
    (component.match(/salarySheet\(windowMonths, periodAnchor\)/g) || []).length, 1,
    "salaries read the shared anchor once",
  );
  assert.equal(
    (component.match(/feeSheet\(windowMonths, periodAnchor\)/g) || []).length, 1,
    "fees read the shared anchor once",
  );
});

test("salary and fee windows use fallback of six months", () => {
  assert.match(component, /const FALLBACK_WINDOW_MONTHS = 6/);
  assert.match(component, /windowMonths/);
});

test("the page renders through AdminShell so it cannot lose the pinned school header", () => {
  assert.match(component, /AdminShell/);
});

test("export report builds the overview CSV from the sheets on screen", () => {
  assert.match(component, /buildOverviewCsv\(/);
  assert.match(component, /downloadCsv\(/);
  assert.match(component, /Export report/);
});

test("the period selector is not a typed month input", () => {
  // A native month input renders its own spinners and reads half-typed years as
  // real ones; the shared dropdown picker can only ever hold a valid month.
  assert.doesNotMatch(component, /type="month"/);
  assert.doesNotMatch(component, /type="date"/);
});

test("accounts and reporting remain clickable admin navigation links", () => {
  const shell = readFileSync(new URL("../src/components/layout/AdminShell.jsx", import.meta.url), "utf8");
  const accounts = shell.indexOf('to: "/admin/accounts"');
  const reports = shell.indexOf('to: "/admin/reports"');
  assert.ok(accounts !== -1 && reports !== -1);
  assert.ok(accounts < reports, "Accounts must stay before Reporting");
  assert.doesNotMatch(shell, /group:\s*"/);
});

test("both new admin pages are routed and reachable", () => {
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.match(app, /import AdminAccounts from "\.\/pages\/admin\/AdminAccounts"/);
  assert.match(app, /<Route path="accounts" element=\{\s*<FeatureRoute feature=\{\["fees_enabled", "salary_enabled"\]\}>\s*<AdminAccounts \/>\s*<\/FeatureRoute>\s*\}/);
  assert.match(app, /<Route path="reports" element=\{<AdminReports \/>\}/);
  assert.match(component, /AdminShell/, "AdminAccounts must render through AdminShell");
});

test("each accounts tab uses real backend values only", () => {
  // The backend stores one recorded amount per person per month. Nothing here
  // synthesises an expected salary, an expected fee, or a currency outstanding.
  const overview = readFileSync(new URL("../src/components/accounts/OverviewTab.jsx", import.meta.url), "utf8");
  assert.match(overview, /Recorded amounts only/);
  assert.match(overview, /Unrecorded person-months/);
  assert.doesNotMatch(component, /expectedSalary|expectedFee|outstandingBalance/);
  assert.doesNotMatch(overview, /expectedSalary|expectedFee|outstandingBalance/);
});

test("the overview tab reports recorded totals and unrecorded person-months", () => {
  const overview = readFileSync(new URL("../src/components/accounts/OverviewTab.jsx", import.meta.url), "utf8");
  assert.match(overview, /Total fee collection/);
  assert.match(overview, /Outstanding student fees/);
  assert.match(overview, /Total staff payroll/);
  assert.match(overview, /Staff salary paid/);
  assert.match(overview, /Pending salary payments/);
  assert.match(overview, /Monthly collection trend/);
  assert.match(overview, /Fee collection by class/);
  assert.match(overview, /Payroll by role/);
  assert.match(overview, /Recent transactions/);
});

test("the payroll tab searches by name and ID and filters by role and status", () => {
  const payroll = readFileSync(new URL("../src/components/accounts/PayrollTab.jsx", import.meta.url), "utf8");
  assert.match(payroll, /Search staff by name or ID/);
  assert.match(payroll, /Role/);
  assert.match(payroll, /Status/);
  assert.match(payroll, /Recorded/);
  assert.match(payroll, /Not recorded/);
  assert.match(payroll, /Staff ID/);
  assert.match(payroll, /Role/);
  assert.match(payroll, /Recorded amount/);
  assert.match(payroll, /Paid on/);
  assert.match(payroll, /Status/);
  assert.match(payroll, /Export/);
});

test("the fees tab searches by name, ID and admission number and filters by class and status", () => {
  const fees = readFileSync(new URL("../src/components/accounts/FeesTab.jsx", import.meta.url), "utf8");
  assert.match(fees, /Search by name, ID or admission number/);
  assert.match(fees, /Class/);
  assert.match(fees, /Status/);
  assert.match(fees, /Admission no/);
  assert.match(fees, /Class/);
  assert.match(fees, /Recorded amount/);
  assert.match(fees, /Paid on/);
  assert.match(fees, /Status/);
  assert.match(fees, /Deposit/);
  assert.match(fees, /History/);
});

test("the shared payment dialog validates amount greater than zero", () => {
  const dialog = readFileSync(new URL("../src/components/accounts/AccountPaymentDialog.jsx", import.meta.url), "utf8");
  const validation = readFileSync(new URL("../src/utils/accountsPayment.js", import.meta.url), "utf8");
  assert.match(dialog, /paymentProblem\(/);
  assert.match(validation, /must be greater than zero/);
  assert.match(dialog, /Record salary|Record fee/);
  assert.match(dialog, /Cancel/);
});

test("payment history uses the student fee-history endpoint", () => {
  const fees = readFileSync(new URL("../src/components/accounts/FeesTab.jsx", import.meta.url), "utf8");
  assert.match(fees, /studentFeeHistory\(/);
  const dialog = readFileSync(new URL("../src/components/accounts/PaymentHistoryDialog.jsx", import.meta.url), "utf8");
  assert.match(dialog, /role="dialog"/);
  assert.match(dialog, /aria-modal="true"/);
});

test("no hardcoded or fabricated financial figures anywhere", () => {
  // Currency figures must come from the backend response, never a literal.
  const literalMoney = component.match(/(?:₹|\$)[0-9,]/g);
  assert.ok(!literalMoney || literalMoney.length === 0, `no literal currency in page: ${literalMoney}`);
  const overview = readFileSync(new URL("../src/components/accounts/OverviewTab.jsx", import.meta.url), "utf8");
  assert.ok(!overview.match(/(?:₹|\$)[0-9,]/), "no literal currency in overview");
  const payroll = readFileSync(new URL("../src/components/accounts/PayrollTab.jsx", import.meta.url), "utf8");
  assert.ok(!payroll.match(/(?:₹|\$)[0-9,]/), "no literal currency in payroll");
  const fees = readFileSync(new URL("../src/components/accounts/FeesTab.jsx", import.meta.url), "utf8");
  assert.ok(!fees.match(/(?:₹|\$)[0-9,]/), "no literal currency in fees");
});

test("accounts stylesheet uses tokens and responsive breakpoints only", () => {
  assert.doesNotMatch(styles, /(?:^|\s)\d+px\b/);
  assert.doesNotMatch(styles, /!important/);
  assert.match(styles, /@media \(max-width:\s*40rem\)/);
  assert.doesNotMatch(globalStyles, /\.acct-/);
});
