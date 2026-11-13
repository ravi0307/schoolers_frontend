/**
 * Student Fees tab.
 *
 * One row per student for the selected month: name, admission number, class,
 * the recorded amount (or "—"), the date it was paid, and a status badge.
 * Search covers name, ID and admission number; filters cover class, month and
 * status. Recording a payment opens the shared payment dialog (partial amounts
 * are just a smaller recorded figure — the service stores one amount per
 * student per month). History uses the student fee-history endpoint. Deposit
 * reuses the existing term-deposit flow where the business rules support it.
 */
import { useCallback, useMemo, useRef, useState } from "react";
import Card from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import EmptyState from "../../components/ui/EmptyState";
import Select from "../../components/ui/Select";
import AccountsStatCard from "./AccountsStatCard";
import AccountsPagination from "./AccountsPagination";
import PersonPickerDialog from "./PersonPickerDialog";
import {
  AlertCircle,
  Banknote,
  CheckCircle,
  Download,
  Eye,
  Pencil,
  Plus,
  Search,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";
import { downloadCsv } from "../../utils/csv";
import {
  buildFeeCsv,
  filterFeeRows,
  formatCurrency,
  formatCount,
  hasActiveFilters,
  monthStats,
  paidOnLabel,
  sheetStats,
  shortMonth,
  statusLabel,
  uniqueValues,
} from "../../utils/accountsOverview";
import { monthLabel } from "../../utils/staffReport";
import * as accountsApi from "../../api/accounts";
import { useApi } from "../../hooks/useApi";
import { AccountPaymentDialog } from "./AccountPaymentDialog";
import { PaymentHistoryDialog } from "./PaymentHistoryDialog";
import FeeDepositDialog from "./FeeDepositDialog";
import styles from "./FeesTab.module.css";

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "recorded", label: "Recorded" },
  { value: "unrecorded", label: "Not recorded" },
];

function share(part, whole) {
  if (!whole) return "0%";
  return `${((Number(part) / Number(whole)) * 100).toFixed(1)}%`;
}

function StatusBadge({ status }) {
  const recorded = status === "recorded";
  const Icon = recorded ? CheckCircle : XCircle;
  return (
    <span className={`${styles.statusBadge} ${recorded ? styles.statusPaid : styles.statusUnpaid}`}>
      <Icon size={13} aria-hidden="true" />
      {statusLabel(status)}
    </span>
  );
}

export default function FeesTab({ feeSheet, month, onMonthChange, onSaved }) {
  const months = useMemo(() => feeSheet?.months || [], [feeSheet]);
  const allClasses = uniqueValues(feeSheet, "class_name");
  const plans = useApi(() => accountsApi.feePlans(), []);
  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [paymentFor, setPaymentFor] = useState(null);
  const [historyFor, setHistoryFor] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [depositFor, setDepositFor] = useState(null);
  const paymentTriggerRef = useRef(null);
  const historyTriggerRef = useRef(null);
  const depositTriggerRef = useRef(null);

  const rows = useMemo(
    () => filterFeeRows(feeSheet, { query, className: classFilter, status: statusFilter, month }),
    [feeSheet, query, classFilter, statusFilter, month],
  );

  const stats = useMemo(() => monthStats(feeSheet, month), [feeSheet, month]);
  const sheet = useMemo(() => sheetStats(feeSheet), [feeSheet]);

  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageRows = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const pickerPeople = useMemo(() => rows.map((row) => ({
    id: row.student_id,
    name: row.student_name,
    label: row.admission_no || String(row.student_id),
    meta: [row.class_name, row.admission_no].filter(Boolean).join(" · "),
    row,
  })), [rows]);

  const openPayment = useCallback((row, trigger) => {
    paymentTriggerRef.current = trigger;
    setPaymentFor({
      id: row.student_id,
      name: row.student_name,
      label: row.admission_no || String(row.student_id),
      class_name: row.class_name || "",
      recorded: row.amounts?.[month] ?? null,
    });
  }, [month]);

  const openHistory = useCallback(async (row, trigger) => {
    historyTriggerRef.current = trigger;
    setHistoryLoading(true);
    try {
      const entries = await accountsApi.studentFeeHistory(row.student_id);
      setHistoryFor({
        id: row.student_id,
        name: row.student_name,
        class_name: row.class_name || "",
        admission_no: row.admission_no || "",
        row,
        entries: (entries || []).map((entry) => ({
          month: entry.month,
          amount: entry.amount,
          paidOn: entry.paid_on || "",
          note: entry.note || "",
        })),
      });
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const openDeposit = useCallback((row, trigger) => {
    depositTriggerRef.current = trigger;
    setDepositFor({
      studentId: row.student_id,
      name: row.student_name,
      secondary: [row.class_name, row.admission_no].filter(Boolean).join(" · "),
    });
  }, []);

  // The drawer's "Record payment" follows the same deposit flow as the row
  // action, so a term payment is split by the server in one place.
  const recordFromHistory = useCallback(() => {
    if (!historyFor?.row) return;
    const row = historyFor.row;
    setHistoryFor(null);
    openDeposit(row, historyTriggerRef.current);
  }, [historyFor, openDeposit]);

  const handlePaymentSaved = useCallback(() => {
    setPaymentFor(null);
    onSaved?.();
  }, [onSaved]);

  const handleDepositSaved = useCallback((_plan) => {
    setDepositFor(null);
    onSaved?.();
  }, [onSaved]);

  const handleExport = useCallback(() => {
    const { filename, csvRows } = buildFeeCsv(rows, months, month);
    downloadCsv(filename, csvRows);
  }, [rows, months, month]);

  const handleClear = useCallback(() => {
    setQuery("");
    setClassFilter("all");
    setStatusFilter("all");
    setPage(1);
  }, []);

  const handleMonthChange = useCallback((value) => {
    setPage(1);
    onMonthChange?.(value);
  }, [onMonthChange]);

  const handlePick = useCallback((person) => {
    setPickerOpen(false);
    openPayment(person.row, null);
  }, [openPayment]);

  const hasFilters = hasActiveFilters({ query, className: classFilter, status: statusFilter });

  return (
    <div className={styles.tab}>
      <div className={styles.statGrid}>
        <AccountsStatCard
          icon={Wallet}
          label="Fees recorded"
          value={formatCurrency(sheet.total)}
          sub={`${formatCount(sheet.monthCount)}-month window · recorded only`}
          tone="info"
        />
        <AccountsStatCard
          icon={Banknote}
          label="Collected this month"
          value={formatCurrency(stats.total)}
          sub={`Recorded for ${monthLabel(month)}`}
          tone="success"
        />
        <AccountsStatCard
          icon={CheckCircle}
          label="Students recorded"
          value={formatCount(stats.recorded)}
          sub={`${share(stats.recorded, stats.people)} of ${formatCount(stats.people)} students`}
          tone="success"
        />
        <AccountsStatCard
          icon={AlertCircle}
          label="Students with gaps"
          value={formatCount(sheet.peopleWithGaps)}
          sub={`${share(sheet.peopleWithGaps, sheet.people)} of students have a gap`}
          tone="warn"
        />
      </div>

      <Card className={styles.filterCard}>
        <div className={styles.filterBar}>
          <div className={styles.searchField}>
            <span className={styles.searchWrap}>
              <Search size={16} aria-hidden="true" />
              <input
                id="fees-search"
                className={styles.searchInput}
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(1);
                }}
                placeholder="Search by name, ID or admission number"
                aria-label="Search by name, ID or admission number"
              />
            </span>
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="fees-class">Class</label>
            <Select
              id="fees-class"
              className={styles.filterSelect}
              value={classFilter}
              onChange={(event) => {
                setClassFilter(event.target.value);
                setPage(1);
              }}
            >
              <option value="all">All classes</option>
              {allClasses.map((className) => (
                <option key={className} value={className}>{className}</option>
              ))}
            </Select>
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="fees-month">Month</label>
            <Select
              id="fees-month"
              className={styles.filterSelect}
              value={month}
              onChange={(event) => handleMonthChange(event.target.value)}
            >
              {months.map((item) => (
                <option key={item} value={item}>{monthLabel(item)}</option>
              ))}
            </Select>
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="fees-status">Payment status</label>
            <Select
              id="fees-status"
              className={styles.filterSelect}
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setPage(1);
              }}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </Select>
          </div>

          <div className={styles.filterActions}>
            {hasFilters && (
              <Button variant="subtle" onClick={handleClear}>
                Clear
              </Button>
            )}
            <Button
              variant="teal"
              onClick={() => setPickerOpen(true)}
              disabled={rows.length === 0}
            >
              <Plus size={16} aria-hidden="true" />
              Record fee payment
            </Button>
          </div>
        </div>
      </Card>

      <Card className={styles.tableCard}>
        <div className={styles.tableHeader}>
          <h3 className={styles.tableTitle}>
            <Users size={18} aria-hidden="true" className={styles.tableIcon} />
            Student Fees
            <span className={styles.tableCount}>({formatCount(stats.people)})</span>
          </h3>
          <div className={styles.tableActions}>
            <Button
              variant="outline"
              className={styles.exportButton}
              onClick={handleExport}
              disabled={rows.length === 0}
            >
              <Download size={15} aria-hidden="true" />
              Export
            </Button>
          </div>
        </div>

        {!feeSheet && <EmptyState>Loading fees…</EmptyState>}

        {feeSheet && (
          <>
            <div className={styles.tableWrap}>
              {!rows.length ? (
                <EmptyState>
                  {hasFilters ? `No students match “${query.trim()}”.` : "No active students yet."}
                </EmptyState>
              ) : (
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th scope="col">Student name</th>
                      <th scope="col">Admission no.</th>
                      <th scope="col">Class</th>
                      <th scope="col" className={styles.numeric}>Recorded amount</th>
                      <th scope="col">Paid on</th>
                      <th scope="col">Status</th>
                      <th scope="col" className={styles.actionsCol}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.map((row) => {
                      const entry = {
                        amount: row.amounts?.[month],
                        paidOn: row.paid_on?.[month] || "",
                        note: row.notes?.[month] || "",
                      };
                      const status = entry.amount === null || entry.amount === undefined ? "unrecorded" : "recorded";
                      return (
                        <tr key={row.student_id} className={styles.row}>
                          <td className={styles.studentCell}>
                            <span className={styles.studentName}>{row.student_name}</span>
                          </td>
                          <td className={styles.idCell}>{row.admission_no || "—"}</td>
                          <td className={styles.classCell}>{row.class_name || "—"}</td>
                          <td className={`${styles.amountCell} ${styles.numeric}`}>
                            {entry.amount === null || entry.amount === undefined ? (
                              <span className={styles.muted}>—</span>
                            ) : (
                              formatCurrency(entry.amount)
                            )}
                          </td>
                          <td className={styles.dateCell}>
                            {entry.paidOn ? paidOnLabel(entry.paidOn) : <span className={styles.muted}>—</span>}
                          </td>
                          <td className={styles.statusCell}>
                            <StatusBadge status={status} />
                          </td>
                          <td className={styles.actionsCell}>
                            <div className={styles.actions}>
                              <button
                                type="button"
                                className={styles.iconButton}
                                onClick={(event) => openPayment(row, event.currentTarget)}
                                title={status === "recorded" ? "Correct this fee" : "Record fee"}
                                aria-label={`Record fee for ${row.student_name}, ${shortMonth(month)}`}
                              >
                                {status === "recorded"
                                  ? <Pencil size={15} aria-hidden="true" />
                                  : <Plus size={15} aria-hidden="true" />}
                              </button>
                              <button
                                type="button"
                                className={styles.iconButton}
                                onClick={(event) => openHistory(row, event.currentTarget)}
                                title="Payment History"
                                aria-label={`Fee history for ${row.student_name}`}
                                disabled={historyLoading}
                              >
                                <Eye size={15} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className={styles.iconButton}
                                onClick={(event) => openDeposit(row, event.currentTarget)}
                                title={`Record a term deposit for ${row.student_name}`}
                                aria-label={`Deposit for ${row.student_name}`}
                                disabled={!plans.data}
                              >
                                <Wallet size={15} aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {rows.length > 0 && (
              <AccountsPagination
                page={currentPage}
                pageSize={pageSize}
                total={rows.length}
                onPageChange={setPage}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setPage(1);
                }}
              />
            )}
          </>
        )}
      </Card>

      {pickerOpen && (
        <PersonPickerDialog
          title="Record fee payment"
          searchLabel="Search by name, ID or admission number"
          people={pickerPeople}
          onClose={() => setPickerOpen(false)}
          onPick={handlePick}
          mode="drawer"
        />
      )}
      {paymentFor && (
        <AccountPaymentDialog
          open
          person={paymentFor}
          kind="fee"
          month={month}
          recorded={paymentFor.recorded}
          onClose={() => setPaymentFor(null)}
          onSaved={handlePaymentSaved}
          mode="drawer"
        />
      )}
      {historyFor && (
        <PaymentHistoryDialog
          open
          person={historyFor}
          kind="fee"
          entries={historyFor.entries}
          onRecord={recordFromHistory}
          onClose={() => setHistoryFor(null)}
        />
      )}
      {depositFor && plans.data && (
        <FeeDepositDialog
          student={depositFor}
          plans={plans.data.plans}
          anchor={month}
          busy={false}
          onClose={() => setDepositFor(null)}
          onSaved={handleDepositSaved}
          mode="drawer"
        />
      )}
      {depositFor && plans.error && (
        <div className={styles.errorBanner} role="alert">
          Could not load the deposit periods: {plans.error}
        </div>
      )}
    </div>
  );
}
