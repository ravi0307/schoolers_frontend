import { useCallback, useEffect, useRef, useState } from "react";
import { BadgeIndianRupee, Building2, CalendarClock, Eye, FileText, Receipt, Settings2, ShieldCheck, SlidersHorizontal, Wallet } from "lucide-react";
import MasterShell from "../../components/layout/MasterShell";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import PageHeader from "../../components/ui/PageHeader";
import { ErrorBanner, Spinner } from "../../components/ui/Primitives";
import * as billingApi from "../../api/billing";
import { apiErrorMessage } from "../../api/client";
import { BillingConfigDrawer, InvoiceCreateDrawer, InvoiceDetailsDrawer, SchoolBillingDrawer, SupplierSettingsDrawer } from "./BillingDrawers";
import styles from "./Billing.module.css";

const money = (value) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(Number(value || 0));
const date = (value) => value ? new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(`${value}T00:00:00`)) : "—";
const cards = [
  ["Total schools", "total_schools", Building2], ["Billing enabled", "billing_enabled_schools", ShieldCheck],
  ["Total invoices", "total_invoices", FileText], ["Total billed", "total_billed", Receipt],
  ["Collected", "amount_collected", Wallet], ["Outstanding", "outstanding_amount", BadgeIndianRupee],
  ["Overdue", "overdue_amount", CalendarClock],
];

export default function BillingDashboard() {
  const [dashboard, setDashboard] = useState(null); const [schools, setSchools] = useState([]);
  const [supplier, setSupplier] = useState(null); const [list, setList] = useState({ items: [], total: 0, page: 1, page_size: 10 });
  const [filters, setFilters] = useState({ search: "", school_id: "", cycle: "", status: "", overdue: false, invoice_from: "", invoice_to: "", period_from: "", period_to: "", due_from: "", due_to: "", page: 1 });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(""); const [listError, setListError] = useState(""); const [openError, setOpenError] = useState("");
  const [configSchool, setConfigSchool] = useState(null); const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [supplierOpen, setSupplierOpen] = useState(false); const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [schoolDrawerId, setSchoolDrawerId] = useState(null);
  const [invoiceRefreshing, setInvoiceRefreshing] = useState(false); const [invoiceRefreshError, setInvoiceRefreshError] = useState("");

  // Request generations: only the most recent dashboard/invoice request may
  // commit, and the newest selection wins over any in-flight invoice read.
  const reloadSeq = useRef(0); const invoiceSeq = useRef(0);
  const selectionSeq = useRef(0); const selectedIdRef = useRef(null);
  const drawerOwnerRef = useRef(0);

  const reload = useCallback(async () => {
    const seq = ++reloadSeq.current;
    setLoading(true); setLoadError("");
    try {
      const [dashboardData, schoolData, supplierData] = await Promise.all([
        billingApi.getDashboard(), billingApi.listSchools(), billingApi.getSupplier(),
      ]);
      if (seq !== reloadSeq.current) return;
      setDashboard(dashboardData); setSchools(schoolData); setSupplier(supplierData);
    } catch (e) {
      if (seq !== reloadSeq.current) return;
      setLoadError(apiErrorMessage(e));
    } finally { if (seq === reloadSeq.current) setLoading(false); }
  }, []);
  useEffect(() => { reload(); }, [reload]);

  const loadInvoices = useCallback(async () => {
    const seq = ++invoiceSeq.current;
    try {
      const params = { ...filters, school_id: filters.school_id || undefined,
        cycle: filters.cycle || undefined, status: filters.status || undefined, overdue: filters.overdue || undefined, page_size: 10 };
      Object.keys(params).forEach((key) => { if (params[key] === "" || params[key] == null) delete params[key]; });
      const result = await billingApi.listInvoices(params);
      if (seq !== invoiceSeq.current) return;
      setList(result); setListError("");
    } catch (e) {
      if (seq !== invoiceSeq.current) return;
      setListError(apiErrorMessage(e));
    }
  }, [filters]);
  useEffect(() => { loadInvoices(); }, [loadInvoices]);
  const loadInvoicesRef = useRef(loadInvoices);
  loadInvoicesRef.current = loadInvoices;

  function updateFilter(key, value) { setFilters((f) => ({ ...f, [key]: value, ...(key === "page" ? {} : { page: 1 }) })); }
  const refreshSelectedInvoice = async (requestedId = selectedIdRef.current) => {
    // A payment may finish after its drawer has been closed. Refresh the page
    // summaries and invoice list immediately, even if there is no longer a
    // selected invoice to refresh in a drawer.
    reload(); loadInvoicesRef.current();
    const id = requestedId;
    if (id == null || selectedIdRef.current !== id) return;
    const seq = ++selectionSeq.current;
    setInvoiceRefreshing(true); setInvoiceRefreshError("");
    try {
      // Refresh the drawer's own snapshot first and independently: waiting for
      // the dashboard/list reloads would leave a stale balance visible (and
      // payable) for as long as those requests take.
      const data = await billingApi.getInvoice(id);
      if (seq !== selectionSeq.current || selectedIdRef.current !== id) return;
      setSelectedInvoice(data);
    } catch (e) {
      if (seq !== selectionSeq.current || selectedIdRef.current !== id) return;
      setInvoiceRefreshError(apiErrorMessage(e));
    } finally {
      if (seq === selectionSeq.current && selectedIdRef.current === id) setInvoiceRefreshing(false);
    }
  };
  const openDrawer = (kind, value = null) => {
    // A pending invoice GET must not claim modal ownership after another
    // drawer has opened. Keep all drawer state mutually exclusive as well.
    drawerOwnerRef.current += 1;
    selectionSeq.current += 1; selectedIdRef.current = null;
    setSelectedInvoice(null); setInvoiceRefreshing(false); setInvoiceRefreshError("");
    setConfigSchool(kind === "config" ? value : null);
    setSchoolDrawerId(null);
    setSupplierOpen(kind === "supplier"); setInvoiceOpen(kind === "create");
  };
  const openInvoice = async (id) => {
    const owner = ++drawerOwnerRef.current;
    const seq = ++selectionSeq.current;
    selectedIdRef.current = id; setOpenError("");
    setConfigSchool(null); setSupplierOpen(false); setInvoiceOpen(false); setSelectedInvoice(null);
    setSchoolDrawerId(null);
    try {
      const data = await billingApi.getInvoice(id);
      if (seq !== selectionSeq.current || selectedIdRef.current !== id || drawerOwnerRef.current !== owner) return;
      setSelectedInvoice(data); setOpenError("");
    } catch (e) {
      if (seq !== selectionSeq.current || drawerOwnerRef.current !== owner) return;
      setOpenError(apiErrorMessage(e));
    }
  };
  const closeDrawer = (owner) => {
    if (drawerOwnerRef.current !== owner) return;
    drawerOwnerRef.current += 1;
    // Invalidate any pending selection request so it cannot reopen the drawer.
    selectionSeq.current += 1; selectedIdRef.current = null;
    setSelectedInvoice(null); setInvoiceRefreshing(false); setInvoiceRefreshError("");
    setConfigSchool(null); setSupplierOpen(false); setInvoiceOpen(false);
    setSchoolDrawerId(null);
  };
  const openSchoolBilling = (school) => {
    drawerOwnerRef.current += 1;
    selectionSeq.current += 1; selectedIdRef.current = null;
    setSelectedInvoice(null); setInvoiceRefreshing(false); setInvoiceRefreshError("");
    setConfigSchool(null); setSupplierOpen(false); setInvoiceOpen(false); setSchoolDrawerId(String(school.school_id));
  };
  const openSchoolConfig = (school) => {
    setSchoolDrawerId(null);
    openDrawer("config", school);
  };
  const closeSchoolBilling = () => setSchoolDrawerId(null);
  const drawerOwner = drawerOwnerRef.current;
  const pageCount = Math.max(1, Math.ceil(list.total / list.page_size));
  const cycleBilledTotal = Object.values(dashboard?.cycle_summary || {}).reduce((sum, value) => sum + Number(value.amount || 0), 0);
  const schoolDrawer = schoolDrawerId == null
    ? null
    : schools.find((school) => String(school.school_id) === String(schoolDrawerId)) || null;

  return <MasterShell><main className={styles.page}>
    <PageHeader title="Billing & Invoices" subtitle="Manage school billing, invoices and payment history." icon={<BadgeIndianRupee size={22} />} action={<div className={styles.headerActions}>
      <Button variant="outline" onClick={() => openDrawer("supplier")}><Settings2 size={16} /> Supplier settings</Button>
      <Button onClick={() => openDrawer("create")}><Receipt size={16} /> Generate invoice</Button>
    </div>} />
    {loadError && <ErrorBanner message={loadError} />}
    {listError && <ErrorBanner message={listError} />}
    {openError && <ErrorBanner message={openError} />}
    {loading && !dashboard ? <Spinner /> : dashboard && <>
      <section className={styles.summaryGrid} aria-label="Billing summary">
        {cards.map(([label, key, Icon]) => <Card className={styles.summaryCard} key={key}><span className={styles.summaryIcon}><Icon size={19} /></span><span><small>{label}</small><strong>{key.includes("amount") || key === "total_billed" || key === "amount_collected" ? money(dashboard[key]) : dashboard[key] ?? 0}</strong></span></Card>)}
      </section>

      {!supplier?.configured && <div className={styles.setupNotice} role="status"><strong>Supplier billing details need setup.</strong> Add legal name, registered address and state before generating invoices.<Button variant="outline" onClick={() => openDrawer("supplier")}>Configure supplier</Button></div>}

      <section className={styles.contentGrid}>
        <Card className={styles.overviewCard}><div className={styles.sectionHeading}><div><h2>Billing overview</h2><p>Invoice totals grouped by billing cycle</p></div><SlidersHorizontal size={19} /></div>
          <div className={styles.cycleGrid}>{Object.entries(dashboard.cycle_summary || {}).map(([cycle, value]) => { const share = cycleBilledTotal ? Math.round(Number(value.amount || 0) / cycleBilledTotal * 100) : 0; return <div className={styles.cycleItem} key={cycle}><span>{cycle[0].toUpperCase() + cycle.slice(1)}</span><strong>{money(value.amount)}</strong><small>{value.count} invoices · {share}%</small><div className={styles.cycleMeter} role="img" aria-label={`${share}% of billed total`}><span style={{ width: `${share}%` }} /></div></div>; })}</div>
        </Card>
        <Card className={styles.schoolCard}><div className={styles.sectionHeading}><div><h2>School billing</h2><p>Configure each school’s cycle and rates</p></div></div>
          <div className={styles.tableWrap}><table className={styles.schoolTable}><thead><tr><th>School</th><th>Students</th><th>Rate / student</th><th>Cycle</th><th>Est. monthly</th><th>Status</th><th>Actions</th></tr></thead><tbody>
            {schools.map((school) => <tr key={school.school_id}><td><strong>{school.name}</strong><small>{school.city}, {school.state}</small></td><td>{school.student_count ?? "—"}</td><td>{money(school.per_student_monthly_rate)}</td><td>{school.billing_cycle}</td><td>{money(school.estimated_monthly_charge)}</td><td><span className={`${styles.status} ${school.billing_enabled ? styles.paid : styles.unpaid}`}>{school.billing_enabled ? "Enabled" : "Disabled"}</span></td><td><div className={styles.rowActions}><Button variant="outline" onClick={() => openSchoolBilling(school)} aria-label={`View billing for ${school.name}`}><Eye size={15} /> View</Button><Button variant="outline" onClick={() => openDrawer("config", school)} aria-label={`Configure billing for ${school.name}`}><Settings2 size={15} /> Configure</Button></div></td></tr>)}
            {schools.length === 0 && <tr><td colSpan="7" className={styles.empty}>No available schools.</td></tr>}
          </tbody></table></div>
        </Card>
      </section>

      <Card className={styles.invoiceCard}><div className={styles.sectionHeading}><div><h2>Invoices</h2><p>Search, filter and manage school invoices</p></div><FileText size={19} /></div>
        <div className={styles.filters}>
          <label className={styles.search}><span className={styles.srOnly}>Search invoices</span><input placeholder="Invoice number, school or GSTIN" value={filters.search} onChange={(e) => updateFilter("search", e.target.value)} /></label>
          <select aria-label="School filter" value={filters.school_id} onChange={(e) => updateFilter("school_id", e.target.value)}><option value="">All schools</option>{schools.map((s) => <option key={s.school_id} value={s.school_id}>{s.name}</option>)}</select>
          <select aria-label="Cycle filter" value={filters.cycle} onChange={(e) => updateFilter("cycle", e.target.value)}><option value="">All cycles</option><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="yearly">Yearly</option></select>
          <select aria-label="Payment status filter" value={filters.status} onChange={(e) => updateFilter("status", e.target.value)}><option value="">All statuses</option><option value="unpaid">Unpaid</option><option value="paid">Paid</option><option value="overdue">Overdue</option></select>
          <label className={styles.checkbox}><input type="checkbox" checked={filters.overdue} onChange={(e) => updateFilter("overdue", e.target.checked)} /> Overdue only</label>
          <div className={styles.dateFilters}>
            <label>Invoice date <input aria-label="Invoice date from" type="date" value={filters.invoice_from} onChange={(e) => updateFilter("invoice_from", e.target.value)} /><span>to</span><input aria-label="Invoice date to" type="date" value={filters.invoice_to} onChange={(e) => updateFilter("invoice_to", e.target.value)} /></label>
            <label>Billing period <input aria-label="Billing period from" type="date" value={filters.period_from} onChange={(e) => updateFilter("period_from", e.target.value)} /><span>to</span><input aria-label="Billing period to" type="date" value={filters.period_to} onChange={(e) => updateFilter("period_to", e.target.value)} /></label>
            <label>Due date <input aria-label="Due date from" type="date" value={filters.due_from} onChange={(e) => updateFilter("due_from", e.target.value)} /><span>to</span><input aria-label="Due date to" type="date" value={filters.due_to} onChange={(e) => updateFilter("due_to", e.target.value)} /></label>
          </div>
        </div>
        <div className={styles.tableWrap}><table className={styles.invoiceTable}><thead><tr><th>Invoice</th><th>School</th><th>Period</th><th>Cycle</th><th>Students</th><th>Taxable</th><th>GST</th><th>Final amount</th><th>Due date</th><th>Status</th><th><span className={styles.srOnly}>Actions</span></th></tr></thead><tbody>
          {list.items.map((invoice) => <tr key={invoice.invoice_id}><td><button className={styles.textAction} onClick={() => openInvoice(invoice.invoice_id)}>{invoice.invoice_number}</button><small>{date(invoice.invoice_date)}</small></td><td>{invoice.school_name}</td><td>{date(invoice.period_start)} – {date(invoice.period_end)}</td><td>{invoice.billing_cycle}</td><td>{invoice.student_count}</td><td>{money(invoice.taxable_amount)}</td><td>{money(invoice.total_gst)}</td><td>{money(invoice.total_amount)}</td><td>{date(invoice.due_date)}</td><td><span className={`${styles.status} ${styles[invoice.payment_status]}`}>{invoice.payment_status}</span></td><td><Button variant="outline" onClick={() => openInvoice(invoice.invoice_id)}>View</Button></td></tr>)}
          {!list.items.length && <tr><td colSpan="11" className={styles.empty}>No invoices match these filters.</td></tr>}
        </tbody></table></div>
        <div className={styles.pager}><span>Showing {list.items.length ? (list.page - 1) * list.page_size + 1 : 0}–{Math.min(list.page * list.page_size, list.total)} of {list.total} invoices</span><div><Button variant="outline" disabled={list.page <= 1} onClick={() => updateFilter("page", list.page - 1)}>Previous</Button><span>Page {list.page} of {pageCount}</span><Button variant="outline" disabled={list.page >= pageCount} onClick={() => updateFilter("page", list.page + 1)}>Next</Button></div></div>
      </Card>

      <section className={styles.contentGrid}><InvoiceListCard title="Upcoming due" invoices={dashboard.upcoming_due_invoices || []} onOpen={openInvoice} /><InvoiceListCard title="Overdue invoices" invoices={dashboard.overdue_invoices || []} onOpen={openInvoice} /></section>
    </>}
    {configSchool && <BillingConfigDrawer key={drawerOwner} school={configSchool} onClose={() => closeDrawer(drawerOwner)} onSaved={() => { reload(); closeDrawer(drawerOwner); }} />}
    {schoolDrawer && <SchoolBillingDrawer key={schoolDrawer.school_id} school={schoolDrawer} onClose={closeSchoolBilling} onConfigure={() => openSchoolConfig(schoolDrawer)} onOpenInvoice={(id) => { setSchoolDrawerId(null); openInvoice(id); }} />}
    {supplierOpen && <SupplierSettingsDrawer key={drawerOwner} supplier={supplier} onClose={() => closeDrawer(drawerOwner)} onSaved={() => { reload(); closeDrawer(drawerOwner); }} />}
    {invoiceOpen && <InvoiceCreateDrawer key={drawerOwner} schools={schools} onClose={() => closeDrawer(drawerOwner)} onCreated={() => { reload(); loadInvoicesRef.current(); }} onViewInvoice={(id) => { closeDrawer(drawerOwner); openInvoice(id); }} />}
    {selectedInvoice && <InvoiceDetailsDrawer key={drawerOwner} invoice={selectedInvoice} onClose={() => closeDrawer(drawerOwner)} onRefresh={refreshSelectedInvoice} refreshing={invoiceRefreshing} refreshError={invoiceRefreshError} />}
  </main></MasterShell>;
}

function InvoiceListCard({ title, invoices, onOpen }) {
  return <Card className={styles.dueCard}><div className={styles.sectionHeading}><h2>{title}</h2><CalendarClock size={19} /></div>{invoices.length ? invoices.map((invoice) => <div className={styles.dueRow} key={invoice.invoice_id}><div><button className={styles.textAction} onClick={() => onOpen(invoice.invoice_id)}>{invoice.invoice_number}</button><small>{invoice.school_name} · due {date(invoice.due_date)}</small></div><strong>{money(invoice.outstanding_amount)}</strong></div>) : <p className={styles.muted}>Nothing to show.</p>}</Card>;
}
