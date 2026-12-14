import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("Billing is routed inside the Master and Submaster protected portal", async () => {
  const app = await read("../src/App.jsx");
  const nav = await read("../src/components/layout/MasterShell.jsx");
  assert.match(app, /ProtectedRoute roles=\{\["master", "submaster"\]\}/);
  assert.match(app, /<Route path="billing" element=\{<BillingDashboard \/>\} \/>/);
  assert.match(nav, /to: "\/master\/billing".*label: "Billing"/);
});

test("Billing API exposes server-side preview, invoice, payment and PDF actions", async () => {
  const api = await read("../src/api/billing.js");
  assert.match(api, /client\.get\("\/billing\/dashboard"\)/);
  assert.match(api, /\/billing\/schools\/\$\{schoolId\}\/preview/);
  assert.match(api, /\/billing\/invoices\/\$\{id\}\/payments/);
  assert.match(api, /\/billing\/invoices\/\$\{id\}\/pdf/);
  assert.match(api, /responseType: "blob"/);
});

test("Invoice preview uses backend calculations and shared drawers", async () => {
  const page = await read("../src/pages/master/BillingDrawers.jsx");
  assert.match(page, /billingApi\.preview\(/);
  assert.match(page, /billingApi\.createInvoice\(/);
  assert.match(page, /<RightDrawer/);
  assert.match(page, /Generate invoice/);
  assert.match(page, /Record payment/);
});

test("Invoice listing exposes search, school, cycle, payment and date filters", async () => {
  const page = await read("../src/pages/master/BillingDashboard.jsx");
  for (const field of ["search", "school_id", "cycle", "status", "invoice_from", "period_from", "due_from", "overdue"]) {
    assert.ok(page.includes(field), `expected ${field} filter`);
  }
  assert.match(page, /InvoiceListCard title="Upcoming due"/);
  assert.match(page, /InvoiceListCard title="Overdue invoices"/);
});
