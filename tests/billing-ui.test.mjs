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

test("Billing drawers flatten API errors into strings instead of raw FastAPI detail arrays", async () => {
  const page = await read("../src/pages/master/BillingDrawers.jsx");
  assert.match(page, /import \{ apiErrorMessage \} from "\.\.\/\.\.\/api\/client";/);
  assert.doesNotMatch(page, /data\?\.detail \|\|/, "raw detail must not be stored in state");
  assert.doesNotMatch(page, /setError\(e\.response/, "errors must go through apiErrorMessage");
});

test("School billing view shows estimate, invoice tabs, and school payment history", async () => {
  const page = await read("../src/pages/master/BillingDashboard.jsx");
  const drawers = await read("../src/pages/master/BillingDrawers.jsx");
  const api = await read("../src/api/billing.js");
  assert.match(page, /student_count/);
  assert.match(page, /estimated_monthly_charge/);
  assert.match(drawers, /export function SchoolBillingDrawer/);
  assert.match(drawers, /label: "Payment History"/);
  assert.match(drawers, /billingApi\.getSchoolPayments/);
  assert.match(api, /\/billing\/schools\/\$\{schoolId\}\/payments/);
});

test("Invoice generation has review and success states and protects unsaved drawer input", async () => {
  const page = await read("../src/pages/master/BillingDrawers.jsx");
  const drawer = await read("../src/components/ui/RightDrawer.jsx");
  assert.match(page, /Next: Review calculation/);
  assert.match(page, /Invoice generated successfully/);
  assert.match(page, /Download PDF/);
  assert.match(page, /onBeforeClose/);
  assert.match(drawer, /beforeCloseRef\.current\?\.\(\) === false/);
});

test("Billing dashboard ignores superseded loads and keeps page changes", async () => {
  const page = await read("../src/pages/master/BillingDashboard.jsx");
  assert.match(page, /seq !== reloadSeq\.current/, "stale dashboard refreshes must not commit");
  assert.match(page, /seq !== invoiceSeq\.current/, "stale invoice lists must not commit");
  assert.match(page, /seq !== selectionSeq\.current/, "stale invoice selections must not commit");
  assert.match(page, /key === "page" \? \{\} : \{ page: 1 \}/, "explicit page changes must survive");
  assert.match(page, /selectionSeq\.current \+= 1/, "closing must invalidate pending selection reads");
  for (const state of ["loadError", "listError", "openError"]) {
    assert.ok(page.includes(state), `expected separate ${state} state`);
  }
});

test("Invoice creation is gated on a preview for the current school and period", async () => {
  const page = await read("../src/pages/master/BillingDrawers.jsx");
  assert.match(page, /previewFor === previewKey/, "submission requires a matching preview identity");
  assert.match(page, /const canSubmit = previewReady && Boolean\(form\.due_date\)/);
  assert.match(page, /disabled=\{!canSubmit \|\| saving\}/);
  assert.match(page, /if \(!reviewing \|\| saving \|\| !canSubmit\) return;/);
});

test("Drawer states distinguish loading and failure from empty results", async () => {
  const page = await read("../src/pages/master/BillingDrawers.jsx");
  assert.match(page, /configError\s*\? <div className=\{styles\.error\}/, "config load failure must render outside the form branch");
  assert.match(page, /setConfigAttempt\(\(n\) => n \+ 1\)/, "config load must be retryable");
  assert.match(page, /historyAttempt/, "payment history must be retryable");
  assert.match(page, /!history\.loading && !history\.error && !payments\.length/);
  assert.match(page, /!dirty && supplier/, "pristine supplier form adopts late data");
});

test("Invoice refresh is independent, retryable and pauses payment entry", async () => {
  const page = await read("../src/pages/master/BillingDashboard.jsx");
  const drawer = await read("../src/pages/master/BillingDrawers.jsx");
  assert.match(page, /setInvoiceRefreshing\(true\)/, "refresh state must be tracked");
  assert.match(page, /setInvoiceRefreshError\(apiErrorMessage\(e\)\)/, "refresh failures must surface");
  assert.match(page, /onRefresh=\{refreshSelectedInvoice\} refreshing=\{invoiceRefreshing\} refreshError=\{invoiceRefreshError\}/);
  assert.doesNotMatch(page, /await Promise\.all\(\[reload\(\), loadInvoices\(\)\]\)/, "details must not wait for summary reloads");
  assert.match(drawer, /const balanceStale = refreshing \|\| Boolean\(refreshError\);/);
  assert.match(drawer, /disabled=\{balanceStale \|\| saving \|\| !invoice\.outstanding_amount\}/);
  assert.match(drawer, /if \(balanceStale \|\| saving\) return;/);
  assert.match(drawer, /onClick=\{\(\) => onRefresh\(invoice\.invoice_id\)\}>Retry/);
});

test("Shared drawer sits below toasts and confirm dialogs and yields keyboard control to child overlays", async () => {
  const drawer = await read("../src/components/ui/RightDrawer.jsx");
  const css = await read("../src/components/ui/RightDrawer.module.css");
  assert.match(css, /\.overlay\s*\{[^}]*z-index:\s*var\(--z-drawer,\s*50\)/);
  assert.match(css, /\.header p\s*\{[^}]*overflow-wrap:\s*anywhere/);
  assert.match(drawer, /data-date-calendar="true"/);
  assert.match(drawer, /role="dialog"\]\[aria-modal="true"\]:not\(\[data-right-drawer\]\)/);
  assert.match(drawer, /role="alertdialog"\]\[aria-modal="true"\]/);
  assert.match(drawer, /if \(childOverlayOpen \|\| inChildOverlay\(active\) \|\| inChildOverlay\(target\)\) return;/);
  assert.match(drawer, /const scope = childOverlays\.at\(-1\) \|\| panelRef\.current;/);
});

test("Shared drawer keeps focus inside when the focused control leaves the focus list", async () => {
  const drawer = await read("../src/components/ui/RightDrawer.jsx");
  assert.match(drawer, /const outside = !panelRef\.current\?\.contains\(active\);/);
  assert.match(drawer, /!items\.includes\(active\)/, "disabled active controls must not orphan focus inside the panel");
  assert.match(drawer, /data-right-drawer/);
  assert.match(drawer, /drawers\[drawers\.length - 1\] !== panelRef\.current/, "only the topmost open drawer handles keyboard input");
  assert.doesNotMatch(drawer, /drawers\.at\(/, "NodeList does not support Array.at");
});

test("Payment completion refreshes dashboard and invoices even after the detail drawer closes", async () => {
  const page = await read("../src/pages/master/BillingDashboard.jsx");
  const start = page.indexOf("const refreshSelectedInvoice = async");
  const end = page.indexOf("const openInvoice = async", start);
  const callback = page.slice(start, end);
  assert.match(callback, /reload\(\); loadInvoicesRef\.current\(\);[\s\S]*if \(id == null \|\| selectedIdRef\.current !== id\) return;/);
  assert.match(page, /loadInvoicesRef\.current = loadInvoices/);
  const drawers = await read("../src/pages/master/BillingDrawers.jsx");
  assert.match(drawers, /onRefresh\(invoice\.invoice_id\)/, "refresh must retain the invoice identity after unmount");
});

test("Opening a non-invoice drawer invalidates pending invoice reads and clears other drawers", async () => {
  const page = await read("../src/pages/master/BillingDashboard.jsx");
  assert.match(page, /const openDrawer = \(kind, value = null\) => \{[\s\S]*selectionSeq\.current \+= 1; selectedIdRef\.current = null;[\s\S]*setSupplierOpen\(kind === "supplier"\); setInvoiceOpen\(kind === "create"\)/);
  assert.match(page, /drawerOwnerRef\.current \+= 1/);
  assert.match(page, /if \(drawerOwnerRef\.current !== owner\) return/);
  assert.match(page, /onClick=\{\(\) => openDrawer\("supplier"\)\}/);
  assert.match(page, /onClick=\{\(\) => openDrawer\("create"\)\}/);
  assert.match(page, /onCreated=\{\(\) => \{ reload\(\); loadInvoicesRef\.current\(\); \}\}/);
});

test("Drawer reads are invalidated on payment and settings stay tied to their selected school", async () => {
  const drawers = await read("../src/pages/master/BillingDrawers.jsx");
  assert.match(drawers, /const historyRequest = useRef\(0\)/);
  assert.match(drawers, /historyRequest\.current \+= 1; setHistory\(\{ loading: false, error: "" \}\); setPayments\(result\.items\)/);
  assert.match(drawers, /config\.schoolId === schoolId/, "old school settings must not display while a new config loads");
});

test("Date filters fit before the 640px single-column breakpoint", async () => {
  const css = await read("../src/pages/master/Billing.module.css");
  assert.match(css, /\.dateFilters \{[^}]*repeat\(auto-fit, minmax\(min\(15rem, 100%\), 1fr\)\)/);
});

test("Invoice balance refresh status and recovery remain visible outside payment entry", async () => {
  const drawers = await read("../src/pages/master/BillingDrawers.jsx");
  const details = drawers.slice(drawers.indexOf("export function InvoiceDetailsDrawer"));
  assert.match(details, /\{balanceStale && <div className=\{styles\.balanceRefresh\}/);
  assert.match(details, /amounts shown above may be stale/);
  assert.match(details, /onClick=\{\(\) => onRefresh\(invoice\.invoice_id\)\}>Retry/);
  assert.match(details, /role=\{refreshError \? "alert" : "status"\}/);
});

test("Invoice generation locks its review snapshot while creation is pending", async () => {
  const drawers = await read("../src/pages/master/BillingDrawers.jsx");
  const create = drawers.slice(drawers.indexOf("export function InvoiceCreateDrawer"), drawers.indexOf("export function InvoiceDetailsDrawer"));
  assert.match(create, /if \(!reviewing \|\| saving \|\| !canSubmit\) return/);
  assert.match(create, /onBeforeClose=\{\(\) => !saving/);
  assert.match(create, /disabled=\{saving\} onClick=\{reviewing \? \(\) => setReviewing\(false\)/);
  assert.match(create, /disabled=\{reviewing \|\| saving\}/);
});

test("Payment submission cannot be canceled and confirmed discard resets the whole form", async () => {
  const drawers = await read("../src/pages/master/BillingDrawers.jsx");
  const details = drawers.slice(drawers.indexOf("export function InvoiceDetailsDrawer"));
  assert.match(details, /if \(balanceStale \|\| saving\) return/);
  assert.match(details, /function discardPayment\(\)[\s\S]*setAmount\(String\(invoice\.outstanding_amount\)\); setDate\(localDate\(\)\);[\s\S]*setReference\(""\); setRemarks\(""\); setError\(""\); setPaymentDirty\(false\); setRecording\(false\)/);
  assert.match(details, /function requestClose\(\)[\s\S]*if \(saving\) return false/);
  assert.match(details, /onBeforeClose=\{requestClose\}/);
  assert.match(details, /disabled=\{saving\} onClick=\{\(\) => \{ if \(!paymentDirty/);
  assert.match(details, /disabled=\{balanceStale \|\| saving\}/);
});

test("School billing ledger errors can retry or return to the last successful page", async () => {
  const drawers = await read("../src/pages/master/BillingDrawers.jsx");
  assert.match(drawers, /loadedList\.loaded && loadedList\.page === activePage && loadedList\.retry === ledgerRetry/);
  assert.match(drawers, /Retry this page/);
  assert.match(drawers, /Back to page \$\{loadedList\.page\}/);
  assert.match(drawers, /function showLoadedPage\(\)[\s\S]*setLedgerRetry\(loadedList\.retry \?\? 0\)[\s\S]*setInvoicePage\(loadedList\.page\)[\s\S]*setPaymentPage\(loadedList\.page\)/);
  assert.match(drawers, /invoiceList\.page - 1\) \* invoiceList\.page_size/);
  assert.match(drawers, /paymentList\.page - 1\) \* paymentList\.page_size/);
});

test("School billing drawer follows refreshed school rows and separates current from scheduled rates", async () => {
  const page = await read("../src/pages/master/BillingDashboard.jsx");
  const drawers = await read("../src/pages/master/BillingDrawers.jsx");
  assert.match(page, /const \[schoolDrawerId, setSchoolDrawerId\] = useState\(null\)/);
  assert.match(page, /schools\.find\(\(school\) => String\(school\.school_id\) === String\(schoolDrawerId\)\)/);
  assert.match(page, /onConfigure=\{\(\) => openSchoolConfig\(schoolDrawer\)\}/);
  assert.match(drawers, /Current per-student monthly rate[\s\S]*money\(school\.per_student_monthly_rate\)/);
  assert.match(drawers, /aria-label="Next billing configuration"/);
  assert.match(drawers, /Effective from \{config\.effective_from/);
  assert.match(drawers, /Billing enabled<\/dt><dd>\{config\.is_enabled \? "Yes" : "No"\}/);
});

test("Billing table styles are shared and right drawer actions wrap on small screens", async () => {
  const billingCss = await read("../src/pages/master/Billing.module.css");
  const drawerCss = await read("../src/components/ui/RightDrawer.module.css");
  assert.match(billingCss, /\.invoiceTable, \.schoolTable \{ width: 100%; border-collapse: collapse/);
  assert.match(billingCss, /\.invoiceTable th, \.schoolTable th/);
  assert.match(billingCss, /\.invoiceTable td, \.schoolTable td/);
  assert.match(drawerCss, /\.footer \{ display: flex; flex-wrap: wrap;/);
});
