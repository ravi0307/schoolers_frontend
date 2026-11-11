/**
 * Student Fees tab.
 *
 * One row per student for the selected month: name, admission number, class,
 * the recorded amount (or "—"), the date it was paid, and a status badge.
 * Search covers name, ID and admission number; filters cover class and status.
 * Recording a payment opens the shared payment dialog (partial amounts are just
 * a smaller recorded figure — the service stores one amount per student per
 * month). History uses the student fee-history endpoint. Deposit reuses the
 * existing term-deposit flow where the business rules support it.
 */
import { useCallback, useMemo, useRef, useState } from "react";
import Button from "../../components/ui/Button";
import EmptyState from "../../components/ui/EmptyState";
import FormField from "../../components/ui/FormField";
import Select from "../../components/ui/Select";
import { downloadCsv } from "../../utils/csv";
import {
  buildFeeCsv,
  filterFeeRows,
  formatCurrency,
  formatCount,
  hasActiveFilters,
  monthStats,
  shortMonth,
  statusLabel,
  uniqueValues,
} from "../../utils/accountsOverview";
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

function StatusBadge({ status }) {
  const recorded = status === "recorded";
  return (
    <span className={styles.statusBadge}>
      <span
        className={styles.statusDot}
        style={{
          background: recorded ? "var(--color-success)" : "var(--color-text-muted)",
        }}
        aria-hidden="true"
      />
      {statusLabel(status)}
    </span>
  );
}

export default function FeesTab({ feeSheet, month, onSaved }) {
  const months = feeSheet?.months || [];
  const allClasses = uniqueValues(feeSheet, "class_name");
  const plans = useApi(() => accountsApi.feePlans(), []);
  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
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

  const openPayment = useCallback((row, trigger) => {
    paymentTriggerRef.current = trigger;
    setPaymentFor({
      id: row.student_id,
      name: row.student_name,
      label: row.admission_no || String(row.student_id),
      class_name: row.class_name || "",
    });
  }, []);

  const openHistory = useCallback(async (row, trigger) => {
    historyTriggerRef.current = trigger;
    setHistoryLoading(true);
    try {
      const entries = await accountsApi.studentFeeHistory(row.student_id);
      setHistoryFor({
        id: row.student_id,
        name: row.student_name,
        class_name: row.class_name || "",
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

  const handleDepositSaved = useCallback((_plan) => {
    setDepositFor(null);
    onSaved?.();
  }, [onSaved]);

  const handleExport = useCallback(() => {
    const { filename, csvRows } = buildFeeCsv(rows, months, month);
    downloadCsv(filename, csvRows);
  }, [rows, months, month]);

  const hasFilters = hasActiveFilters({ query, className: classFilter, status: statusFilter });

  return (
    <div className={styles.tab}>
      <div className={styles.header}>
        <h2 className={styles.title}>Student Fees</h2>
        <p className={styles.subtitle}>
          Recorded fees for {shortMonth(month)}. {formatCount(stats.recorded)} of {formatCount(stats.people)} students recorded a payment this month.
        </p>
      </div>

      <div className={styles.controls}>
        <div className={styles.controlGroup}>
          <FormField id="fees-search" label="Search by name, ID or admission number">
            <input
              id="fees-search"
              className={styles.searchInput}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Name / ID / admission no."
            />
          </FormField>
        </div>

        <div className={styles.controlGroup}>
          <FormField id="fees-class" label="Class">
            <Select
              id="fees-class"
              className={styles.filterSelect}
              value={classFilter}
              onChange={(event) => setClassFilter(event.target.value)}
            >
              <option value="all">All classes</option>
              {allClasses.map((className) => (
                <option key={className} value={className}>{className}</option>
              ))}
            </Select>
          </FormField>
        </div>

        <div className={styles.controlGroup}>
          <FormField id="fees-status" label="Status">
            <Select
              id="fees-status"
              className={styles.filterSelect}
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </Select>
          </FormField>
        </div>

        {hasFilters && (
          <Button variant="outline" onClick={() => {
            setQuery("");
            setClassFilter("all");
            setStatusFilter("all");
          }}>
            Clear filters
          </Button>
        )}

        <div className={`${styles.controlGroup} ${styles.controlExport}`}>
          <Button variant="outline" onClick={handleExport} disabled={rows.length === 0}>
            Export
          </Button>
        </div>
      </div>

      {!feeSheet && <EmptyState>Loading fees…</EmptyState>}

      {feeSheet && (
        <div className={styles.tableWrap}>
          {!rows.length ? (
            <EmptyState>
              {hasFilters ? `No students match “${query.trim()}”.` : "No active students yet."}
            </EmptyState>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Student</th>
                  <th scope="col">Admission no.</th>
                  <th scope="col">Class</th>
                  <th scope="col" className={styles.numeric}>Recorded amount</th>
                  <th scope="col" className={styles.numeric}>Paid on</th>
                  <th scope="col" className={styles.numeric}>Status</th>
                  <th scope="col" className={styles.actionsCol}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const entry = {
                    amount: row.amounts?.[month],
                    paidOn: row.paid_on?.[month] || "",
                    note: row.notes?.[month] || "",
                  };
                  const status = entry.amount === null || entry.amount === undefined ? "unrecorded" : "recorded";
                  return (
                    <tr key={row.student_id} className={styles.row}>
                      <td className={styles.personCell}>
                        <div className={styles.person}>
                          <span className={styles.personName}>{row.student_name}</span>
                          <span className={styles.personMeta}>{row.class_name || ""}</span>
                        </div>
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
                      <td className={`${styles.dateCell} ${styles.numeric}`}>
                        {entry.paidOn || <span className={styles.muted}>—</span>}
                      </td>
                      <td className={`${styles.statusCell} ${styles.numeric}`}>
                        <StatusBadge status={status} />
                      </td>
                      <td className={styles.actionsCell}>
                        <div className={styles.actions}>
                          <Button
                            variant="outline"
                            onClick={(event) => openPayment(row, event.currentTarget)}
                            title={status === "recorded" ? "Correct this fee" : "Record fee"}
                            aria-label={`Record fee for ${row.student_name}, ${shortMonth(month)}`}
                          >
                            {status === "recorded" ? "Correct" : "Record"}
                          </Button>
                          <Button
                            variant="subtle"
                            onClick={(event) => openHistory(row, event.currentTarget)}
                            title="Payment history"
                            aria-label={`Fee history for ${row.student_name}`}
                            disabled={historyLoading}
                          >
                            History
                          </Button>
                          <Button
                            variant="outline"
                            onClick={(event) => openDeposit(row, event.currentTarget)}
                            title={`Record a term deposit for ${row.student_name}`}
                            aria-label={`Deposit for ${row.student_name}`}
                            disabled={!plans.data}
                          >
                            Deposit
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {paymentFor && (
        <AccountPaymentDialog
          open
          person={paymentFor}
          kind="fee"
          month={month}
          onClose={() => setPaymentFor(null)}
        />
      )}
      {historyFor && (
        <PaymentHistoryDialog
          open
          person={historyFor}
          kind="fee"
          entries={historyFor.entries}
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
