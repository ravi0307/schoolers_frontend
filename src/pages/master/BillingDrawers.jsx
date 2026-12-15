import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Printer, Save, Send } from "lucide-react";
import Button from "../../components/ui/Button";
import RightDrawer from "../../components/ui/RightDrawer";
import * as billingApi from "../../api/billing";
import { apiErrorMessage } from "../../api/client";
import styles from "./Billing.module.css";

const cycleMonths = { monthly: 1, quarterly: 3, yearly: 12 };
const localDate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const nextMonthStart = () => {
  const d = new Date(); const first = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  return `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, "0")}-01`;
};
const money = (value) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(Number(value || 0));

function Field({ label, children, className = "" }) {
  return <label className={`${styles.field} ${className}`}><span>{label}</span>{children}</label>;
}

export function BillingConfigDrawer({ school, onClose, onSaved }) {
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [configError, setConfigError] = useState(""); const [configAttempt, setConfigAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(null); const [previewError, setPreviewError] = useState(""); const [previewLoading, setPreviewLoading] = useState(false);
  useEffect(() => {
    let active = true;
    setConfigError("");
    billingApi.getConfig(school.school_id).then((data) => active && setForm({
      billing_cycle: data.billing_cycle, billing_months: data.billing_months,
      per_student_monthly_rate: String(data.per_student_monthly_rate),
      gst_rate: data.gst_rate_override == null ? "" : String(data.gst_rate_override),
      is_enabled: data.is_enabled, school_gstin: data.school_gstin || "",
    })).catch((e) => active && setConfigError(apiErrorMessage(e)));
    return () => { active = false; };
  }, [school.school_id, configAttempt]);
  useEffect(() => {
    if (!form) return undefined;
    let active = true; setPreviewLoading(true); setPreviewError("");
    const timer = setTimeout(() => billingApi.preview(school.school_id, {
      period_start: nextMonthStart(), billing_cycle: form.billing_cycle,
      billing_months: cycleMonths[form.billing_cycle],
      per_student_monthly_rate: Number(form.per_student_monthly_rate),
      ...(form.gst_rate === "" ? {} : { gst_rate: Number(form.gst_rate) }),
    }).then((data) => active && setPreview(data)).catch((e) => active && (setPreview(null), setPreviewError(apiErrorMessage(e)))).finally(() => active && setPreviewLoading(false)), 160);
    return () => { active = false; clearTimeout(timer); };
  }, [school.school_id, form]);
  function set(key, value) { setForm((current) => ({ ...current, [key]: value })); }
  async function submit(event) {
    event.preventDefault(); setError(""); setSaving(true);
    try {
      await billingApi.saveConfig(school.school_id, { ...form,
        billing_months: cycleMonths[form.billing_cycle],
        per_student_monthly_rate: Number(form.per_student_monthly_rate),
        gst_rate: form.gst_rate === "" ? null : Number(form.gst_rate),
      });
      onSaved();
    } catch (e) { setError(apiErrorMessage(e)); }
    finally { setSaving(false); }
  }
  return <RightDrawer open title={`Billing configuration · ${school.name}`} description="Changes take effect for a future billing period." onClose={onClose} size="wide" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" form="billing-config-form" loading={saving} disabled={!form}><Save size={16} /> Save configuration</Button></>}>
    {configError
      ? <div className={styles.error} role="alert"><p>Could not load billing settings.</p><p>{configError}</p><Button variant="outline" onClick={() => setConfigAttempt((n) => n + 1)}>Retry</Button></div>
      : !form ? <p className={styles.drawerLoading}>Loading configuration…</p> : <form id="billing-config-form" className={styles.drawerForm} onSubmit={submit}>
        {error && <div className={styles.error} role="alert">{error}</div>}
        <div className={styles.formGrid}>
          <Field label="Billing cycle"><select value={form.billing_cycle} onChange={(e) => set("billing_cycle", e.target.value)}><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="yearly">Yearly</option></select></Field>
          <Field label="Billing duration"><input value={`${cycleMonths[form.billing_cycle]} month${cycleMonths[form.billing_cycle] === 1 ? "" : "s"}`} readOnly /></Field>
          <Field label="Per-student monthly rate (INR)"><input required min="10" step="0.01" type="number" value={form.per_student_monthly_rate} onChange={(e) => set("per_student_monthly_rate", e.target.value)} /></Field>
          <Field label="GST rate override (%)"><input min="0" step="0.01" type="number" placeholder="Use supplier default" value={form.gst_rate} onChange={(e) => set("gst_rate", e.target.value)} /></Field>
          <Field label="School GSTIN"><input maxLength="15" autoCapitalize="characters" value={form.school_gstin} onChange={(e) => set("school_gstin", e.target.value.toUpperCase())} placeholder="Optional" /></Field>
        </div>
        <div className={styles.infoNote}>The minimum monthly charge is fixed at ₹1,000. The student count is read from active student records when an invoice is generated.</div>
        <label className={styles.checkbox}><input type="checkbox" checked={form.is_enabled} onChange={(e) => set("is_enabled", e.target.checked)} /> Billing enabled for this school</label>
        <section className={styles.previewBox}><h3>Next period preview</h3>{previewLoading && <p>Calculating…</p>}{previewError && <p className={styles.error} role="alert">{previewError}</p>}{preview && <dl>
          <div><dt>Students</dt><dd>{preview.student_count}</dd></div><div><dt>Monthly charge</dt><dd>{money(preview.monthly_charge)}</dd></div><div><dt>Taxable amount</dt><dd>{money(preview.taxable)}</dd></div><div><dt>{preview.gst_type === "intra" ? "CGST + SGST" : "IGST"}</dt><dd>{money(preview.total_gst)}</dd></div><div><dt>Total payable</dt><dd>{money(preview.total_amount)}</dd></div>
        </dl>}</section>
      </form>}
  </RightDrawer>;
}

const supplierForm = (supplier) => ({
  supplier_name: supplier?.supplier_name || "", supplier_address: supplier?.supplier_address || "",
  supplier_state: supplier?.supplier_state || "", supplier_state_code: supplier?.supplier_state_code || "",
  supplier_gstin: supplier?.supplier_gstin || "", default_gst_rate: String(supplier?.default_gst_rate ?? 18),
});

export function SupplierSettingsDrawer({ supplier, onClose, onSaved }) {
  const [form, setForm] = useState(() => supplierForm(supplier));
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState(""); const [saving, setSaving] = useState(false);
  // The dashboard can open this drawer before the supplier request resolves.
  // Adopt the loaded settings while the form is still pristine; never discard edits.
  useEffect(() => { if (!dirty && supplier) setForm(supplierForm(supplier)); }, [supplier, dirty]);
  function set(key, value) { setDirty(true); setForm((f) => ({ ...f, [key]: value })); }
  async function submit(event) { event.preventDefault(); setSaving(true); setError(""); try { await billingApi.saveSupplier({ ...form, default_gst_rate: Number(form.default_gst_rate), supplier_state_code: form.supplier_state_code || null, supplier_gstin: form.supplier_gstin || null }); onSaved(); } catch (e) { setError(apiErrorMessage(e)); } finally { setSaving(false); } }
  return <RightDrawer open title="Supplier & GST settings" description="Supplier identity is copied into every invoice snapshot." onClose={onClose} footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" form="supplier-form" loading={saving}><Save size={16} /> Save supplier</Button></>}>
    <form id="supplier-form" className={styles.drawerForm} onSubmit={submit}>
      {error && <div className={styles.error} role="alert">{error}</div>}
      <Field label="Supplier / legal business name"><input required maxLength="180" value={form.supplier_name} onChange={(e) => set("supplier_name", e.target.value)} /></Field>
      <Field label="Registered address"><textarea required rows="3" maxLength="500" value={form.supplier_address} onChange={(e) => set("supplier_address", e.target.value)} /></Field>
      <div className={styles.formGrid}><Field label="Registered state"><input required maxLength="80" value={form.supplier_state} onChange={(e) => set("supplier_state", e.target.value)} /></Field>
        <Field label="State code"><input pattern="[0-9]{2}" maxLength="2" value={form.supplier_state_code} onChange={(e) => set("supplier_state_code", e.target.value)} /></Field>
        <Field label="GSTIN"><input maxLength="15" autoCapitalize="characters" value={form.supplier_gstin} onChange={(e) => set("supplier_gstin", e.target.value.toUpperCase())} /></Field>
        <Field label="Default GST rate (%)"><input required min="0" step="0.01" type="number" value={form.default_gst_rate} onChange={(e) => set("default_gst_rate", e.target.value)} /></Field></div>
      <div className={styles.infoNote}>Invoices are blocked until supplier name, registered address and state are configured. Same-state GST uses CGST + SGST; interstate GST uses IGST.</div>
    </form>
  </RightDrawer>;
}

export function InvoiceCreateDrawer({ schools, initialSchool, onClose, onCreated }) {
  const [schoolId, setSchoolId] = useState(initialSchool ? String(initialSchool.school_id) : "");
  const [form, setForm] = useState({ billing_cycle: "monthly", per_student_monthly_rate: "10", gst_rate: "18", period_start: "", due_date: "" });
  const [preview, setPreview] = useState(null); const [error, setError] = useState("");
  const [loadingPreview, setLoadingPreview] = useState(false); const [saving, setSaving] = useState(false);
  const [config, setConfig] = useState({ loading: false, error: "", loaded: false, schoolId: "" });
  const [previewFor, setPreviewFor] = useState("");
  const selectedSchool = schools.find((s) => String(s.school_id) === schoolId);
  // Identity of the inputs a preview belongs to: a preview only vouches for
  // the school and period it was calculated for.
  const previewKey = schoolId && form.period_start ? `${schoolId}|${form.period_start}` : "";
  const previewReady = Boolean(preview) && previewKey !== "" && previewFor === previewKey;
  const canSubmit = previewReady && Boolean(form.due_date);

  useEffect(() => {
    if (!schoolId) { setConfig({ loading: false, error: "", loaded: false, schoolId: "" }); return undefined; }
    let active = true;
    setConfig({ loading: true, error: "", loaded: false, schoolId });
    billingApi.getConfig(schoolId).then((data) => {
      if (!active) return;
      setForm((f) => ({ ...f,
        billing_cycle: data.billing_cycle, per_student_monthly_rate: String(data.per_student_monthly_rate),
        gst_rate: String(data.gst_rate),
      }));
      setConfig({ loading: false, error: "", loaded: true, schoolId });
    }).catch((e) => active && setConfig({ loading: false, error: apiErrorMessage(e), loaded: false, schoolId }));
    return () => { active = false; };
  }, [schoolId]);

  useEffect(() => {
    if (!previewKey) { setPreview(null); setPreviewFor(""); setLoadingPreview(false); return undefined; }
    let active = true;
    // Drop the previous preview immediately so a stale calculation can never
    // authorise submission for a period that has not been previewed.
    setPreview(null); setPreviewFor(""); setLoadingPreview(true); setError("");
    const timer = setTimeout(() => billingApi.preview(schoolId, {
      period_start: form.period_start,
    }).then((data) => {
      if (!active) return;
      setPreview(data); setPreviewFor(previewKey);
    }).catch((e) => { if (active) setError(apiErrorMessage(e)); }).finally(() => active && setLoadingPreview(false)), 180);
    return () => { active = false; clearTimeout(timer); };
  }, [previewKey, schoolId, form.period_start]);

  async function submit(event) {
    event.preventDefault(); if (!canSubmit) return; setSaving(true); setError("");
    try { await billingApi.createInvoice({ school_id: Number(schoolId), period_start: form.period_start, due_date: form.due_date }); onCreated(); }
    catch (e) { setError(apiErrorMessage(e)); }
    finally { setSaving(false); }
  }
  const totals = useMemo(() => preview ? [
    ["Active students", preview.student_count], ["Student-based monthly charge", money(preview.student_charge)],
    ["Minimum monthly charge", money(preview.minimum)], ["Effective monthly charge", money(preview.monthly_charge)],
    ["Billing months", preview.billing_months], ["Taxable amount", money(preview.taxable)],
    [preview.gst_type === "intra" ? "CGST + SGST" : "IGST", money(preview.total_gst)], ["Total payable", money(preview.total_amount)],
  ] : [], [preview]);

  return <RightDrawer open title="Generate invoice" description="The server recalculates the billable student count and tax before saving." onClose={onClose} size="wide" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" form="invoice-create-form" loading={saving} disabled={!canSubmit}><Send size={16} /> Generate invoice</Button></>}>
    <form id="invoice-create-form" className={styles.drawerForm} onSubmit={submit}>
      {error && <div className={styles.error} role="alert">{error}</div>}
      <div className={styles.formGrid}>
        <Field label="School"><select required value={schoolId} onChange={(e) => setSchoolId(e.target.value)}><option value="">Select school</option>{schools.map((s) => <option value={s.school_id} key={s.school_id}>{s.name}</option>)}</select></Field>
        <Field label="Billing period start"><input type="date" required value={form.period_start} onChange={(e) => setForm((f) => ({ ...f, period_start: e.target.value }))} /></Field>
        <Field label="Due date"><input type="date" required value={form.due_date} onChange={(e) => setForm((f) => ({ ...f, due_date: e.target.value }))} /></Field>
      </div>
      {schoolId && config.loading && <p className={styles.muted}>Loading {selectedSchool?.name || "school"} billing settings…</p>}
      {schoolId && config.error && <p className={styles.error} role="alert">Could not load the saved billing settings for this school. {config.error}</p>}
      {selectedSchool && config.loaded && config.schoolId === schoolId && <p className={styles.muted}>{selectedSchool.name} · {selectedSchool.state} · {form.billing_cycle} · INR {form.per_student_monthly_rate}/student/month · GST {form.gst_rate}% · end date is derived from the saved billing cycle.</p>}
      <section className={styles.previewBox} aria-live="polite"><h3>Calculation preview</h3>
        {loadingPreview && <p>Calculating…</p>}
        {!previewReady && !loadingPreview && <p>Select a school and period start to calculate the invoice.</p>}
        {previewReady && preview && <><div className={styles.previewMeta}>{preview.school_name} · {preview.period_start} – {preview.period_end} · {preview.billing_cycle} · {preview.gst_type === "intra" ? "CGST + SGST" : "IGST"} at {preview.gst_rate}%</div><dl>{totals.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}{preview.gst_type === "intra" ? <><div><dt>CGST ({preview.cgst_rate}%)</dt><dd>{money(preview.cgst_amount)}</dd></div><div><dt>SGST ({preview.sgst_rate}%)</dt><dd>{money(preview.sgst_amount)}</dd></div></> : <div><dt>IGST ({preview.igst_rate}%)</dt><dd>{money(preview.igst_amount)}</dd></div>}</dl></>}
      </section>
    </form>
  </RightDrawer>;
}

export function InvoiceDetailsDrawer({ invoice, onClose, onRefresh, refreshing = false, refreshError = "" }) {
  const [payments, setPayments] = useState([]);
  const [history, setHistory] = useState({ loading: true, error: "" }); const [historyAttempt, setHistoryAttempt] = useState(0);
  const [error, setError] = useState("");
  const [amount, setAmount] = useState(String(invoice.outstanding_amount)); const [date, setDate] = useState(localDate());
  const [reference, setReference] = useState(""); const [remarks, setRemarks] = useState(""); const [saving, setSaving] = useState(false);
  const historyRequest = useRef(0);
  // A payment must never be recorded against a balance that is being refreshed
  // or that failed to refresh — the shown outstanding amount would be stale.
  const balanceStale = refreshing || Boolean(refreshError);
  useEffect(() => {
    const requestId = ++historyRequest.current;
    let active = true;
    setHistory({ loading: true, error: "" });
    billingApi.getPayments(invoice.invoice_id).then((r) => {
      if (!active || requestId !== historyRequest.current) return;
      setPayments(r.items); setHistory({ loading: false, error: "" });
    }).catch((e) => active && requestId === historyRequest.current && setHistory({ loading: false, error: apiErrorMessage(e) }));
    return () => { active = false; historyRequest.current += 1; };
  }, [invoice.invoice_id, invoice.amount_paid, historyAttempt]);
  async function recordPayment(event) {
    event.preventDefault(); if (balanceStale) return; setSaving(true); setError("");
    try { const result = await billingApi.addPayment(invoice.invoice_id, { amount: Number(amount), payment_date: date, payment_reference: reference || null, remarks: remarks || null }); historyRequest.current += 1; setHistory({ loading: false, error: "" }); setPayments(result.items); setAmount(""); setReference(""); setRemarks(""); onRefresh(invoice.invoice_id); }
    catch (e) { setError(apiErrorMessage(e)); }
    finally { setSaving(false); }
  }
  async function download() { try { const data = await billingApi.downloadInvoicePdf(invoice.invoice_id); const url = URL.createObjectURL(data); const a = document.createElement("a"); a.href = url; a.download = `${invoice.invoice_number.replaceAll("/", "-")}.pdf`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); } catch { setError("Could not download the invoice PDF."); } }
  async function print() { try { const html = await billingApi.getInvoicePrint(invoice.invoice_id); const url = URL.createObjectURL(new Blob([html], { type: "text/html" })); const win = window.open(url, "_blank"); if (win) win.addEventListener("load", () => win.print(), { once: true }); else setError("Allow pop-ups to print the invoice."); setTimeout(() => URL.revokeObjectURL(url), 60000); } catch { setError("Could not open the print view."); } }
  const rows = [["Invoice date", invoice.invoice_date], ["Billing period", `${invoice.period_start} – ${invoice.period_end}`], ["Cycle", invoice.billing_cycle], ["Active students", invoice.student_count], ["Rate per student / month", money(invoice.per_student_monthly_rate)], ["Minimum monthly charge", money(invoice.minimum_monthly_charge)], ["Taxable amount", money(invoice.taxable_amount)], ["GST", `${invoice.gst_type === "intra" ? "CGST + SGST" : "IGST"} · ${money(invoice.total_gst)}`], ["Total payable", money(invoice.total_amount)], ["Amount paid", money(invoice.amount_paid)], ["Outstanding", money(invoice.outstanding_amount)], ["Due date", invoice.due_date]];
  return <RightDrawer open title={invoice.invoice_number} description={`${invoice.school_name} · ${invoice.payment_status}`} onClose={onClose} size="wide" footer={<><Button variant="outline" onClick={print}><Printer size={16} /> Print</Button><Button onClick={download}><Download size={16} /> Download PDF</Button></>}>
    {error && <div className={styles.error} role="alert">{error}</div>}
    <section className={styles.invoiceIdentity}><div><h3>{invoice.school_snapshot.name}</h3><p>{invoice.school_snapshot.address}, {invoice.school_snapshot.city}, {invoice.school_snapshot.state} {invoice.school_snapshot.pincode}</p><p>GSTIN: {invoice.school_snapshot.gstin || "—"}</p></div><span className={`${styles.status} ${styles[invoice.payment_status]}`}>{invoice.payment_status}</span></section>
    <dl className={styles.detailsList}>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <section className={styles.paymentSection}><h3>Record payment</h3><p>Partial payments keep the invoice Unpaid until settled; past due invoices with a balance are Overdue.</p>
      {refreshing && <p role="status">Refreshing the invoice balance…</p>}
      {refreshError && <div className={styles.error} role="alert"><p>Could not refresh the invoice balance. Payment entry is paused until the current outstanding amount is loaded.</p><p>{refreshError}</p><Button variant="outline" onClick={() => onRefresh(invoice.invoice_id)}>Retry</Button></div>}
      <form className={styles.paymentForm} onSubmit={recordPayment}><Field label="Amount (INR)"><input required type="number" min="0.01" max={Number(invoice.outstanding_amount)} step="0.01" disabled={balanceStale} value={amount} onChange={(e) => setAmount(e.target.value)} /></Field><Field label="Payment date"><input type="date" required disabled={balanceStale} value={date} onChange={(e) => setDate(e.target.value)} /></Field><Field label="Reference / transaction ID"><input maxLength="120" disabled={balanceStale} value={reference} onChange={(e) => setReference(e.target.value)} /></Field><Field label="Remarks"><input maxLength="500" disabled={balanceStale} value={remarks} onChange={(e) => setRemarks(e.target.value)} /></Field><Button type="submit" loading={saving} disabled={balanceStale || !invoice.outstanding_amount}><Save size={16} /> Record payment</Button></form>
    </section>
    <section className={styles.paymentSection}><h3>Payment history</h3>
      {history.loading && <p>Loading payment history…</p>}
      {history.error && <div className={styles.error} role="alert"><p>Could not load payment history.</p><p>{history.error}</p><Button variant="outline" onClick={() => setHistoryAttempt((n) => n + 1)}>Retry</Button></div>}
      {payments.length > 0 && <ul className={styles.paymentHistory}>{payments.map((p) => <li key={p.payment_id}><strong>{money(p.amount)}</strong><span>{p.payment_date} · {p.payment_reference || "No reference"}</span>{p.remarks && <small>{p.remarks}</small>}</li>)}</ul>}
      {!history.loading && !history.error && !payments.length && <p>No payments have been recorded.</p>}
    </section>
  </RightDrawer>;
}
