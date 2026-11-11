/**
 * Staff Payroll tab.
 *
 * One row per staff member for the selected month: name, ID, role, the
 * recorded amount (or "—" when nothing was recorded), the date it was paid,
 * and a status badge. Search, role and status filters apply to that month.
 * Recording a payment opens the shared payment dialog; history shows every
 * recorded month for that person from the salary sheet.
 */
import { useCallback, useMemo, useRef, useState } from "react";
import Button from "../../components/ui/Button";
import EmptyState from "../../components/ui/EmptyState";
import FormField from "../../components/ui/FormField";
import Select from "../../components/ui/Select";
import {
  downloadCsv,
} from "../../utils/csv";
import {
  buildPayrollCsv,
  filterPayrollRows,
  formatCurrency,
  formatCount,
  hasActiveFilters,
  monthStats,
  shortMonth,
  statusLabel,
  uniqueValues,
} from "../../utils/accountsOverview";
import { AccountPaymentDialog } from "./AccountPaymentDialog";
import { PaymentHistoryDialog } from "./PaymentHistoryDialog";
import styles from "./PayrollTab.module.css";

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

export default function PayrollTab({ salarySheet, month, onSaved }) {
  const months = salarySheet?.months || [];
  const allRoles = uniqueValues(salarySheet, "designation");
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [paymentFor, setPaymentFor] = useState(null);
  const [historyFor, setHistoryFor] = useState(null);
  const paymentTriggerRef = useRef(null);
  const historyTriggerRef = useRef(null);

  const rows = useMemo(
    () => filterPayrollRows(salarySheet, { query, role: roleFilter, status: statusFilter, month }),
    [salarySheet, query, roleFilter, statusFilter, month],
  );

  const stats = useMemo(() => monthStats(salarySheet, month), [salarySheet, month]);

  const openPayment = useCallback((row, trigger) => {
    paymentTriggerRef.current = trigger;
    setPaymentFor({
      id: row.staff_id,
      name: row.staff_name,
      label: String(row.staff_id),
      designation: row.designation || "",
    });
  }, []);

  const openHistory = useCallback((row, trigger) => {
    historyTriggerRef.current = trigger;
    const entries = [];
    for (const m of months) {
      const entry = {
        month: m,
        amount: row.amounts?.[m],
        paidOn: row.paid_on?.[m] || "",
        note: row.notes?.[m] || "",
      };
      if (entry.amount !== null && entry.amount !== undefined) entries.push(entry);
    }
    entries.sort((a, b) => b.month.localeCompare(a.month));
    setHistoryFor({ id: row.staff_id, name: row.staff_name, designation: row.designation || "", entries });
  }, [months]);

  const handleSaved = useCallback(() => {
    setPaymentFor(null);
    onSaved?.();
  }, [onSaved]);

  const handleExport = useCallback(() => {
    const { filename, csvRows } = buildPayrollCsv(rows, months, month);
    downloadCsv(filename, csvRows);
  }, [rows, months, month]);

  const hasFilters = hasActiveFilters({ query, role: roleFilter, status: statusFilter });

  return (
    <div className={styles.tab}>
      <div className={styles.header}>
        <h2 className={styles.title}>Staff Payroll</h2>
        <p className={styles.subtitle}>
          Recorded salary for {shortMonth(month)}. {formatCount(stats.recorded)} of {formatCount(stats.people)} staff recorded a payment this month.
        </p>
      </div>

      <div className={styles.controls}>
        <div className={styles.controlGroup}>
          <FormField id="payroll-search" label="Search staff by name or ID">
            <input
              id="payroll-search"
              className={styles.searchInput}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Name or staff ID"
            />
          </FormField>
        </div>

        <div className={styles.controlGroup}>
          <FormField id="payroll-role" label="Role">
            <Select
              id="payroll-role"
              className={styles.filterSelect}
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value)}
            >
              <option value="all">All roles</option>
              {allRoles.map((role) => (
                <option key={role} value={role}>{role}</option>
              ))}
            </Select>
          </FormField>
        </div>

        <div className={styles.controlGroup}>
          <FormField id="payroll-status" label="Status">
            <Select
              id="payroll-status"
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
            setRoleFilter("all");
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

      {!salarySheet && <EmptyState>Loading payroll…</EmptyState>}

      {salarySheet && (
        <div className={styles.tableWrap}>
          {!rows.length ? (
            <EmptyState>
              {hasFilters ? `No staff match “${query.trim()}”.` : "No active staff yet."}
            </EmptyState>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Staff</th>
                  <th scope="col">Staff ID</th>
                  <th scope="col">Role</th>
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
                    <tr key={row.staff_id} className={styles.row}>
                      <td className={styles.personCell}>
                        <div className={styles.person}>
                          <span className={styles.personName}>{row.staff_name}</span>
                          <span className={styles.personMeta}>{row.designation || ""}</span>
                        </div>
                      </td>
                      <td className={styles.idCell}>{row.staff_id}</td>
                      <td className={styles.roleCell}>{row.designation || "—"}</td>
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
                            title={status === "recorded" ? "Correct this salary" : "Record salary"}
                            aria-label={`Record salary for ${row.staff_name}, ${shortMonth(month)}`}
                          >
                            {status === "recorded" ? "Correct" : "Record"}
                          </Button>
                          <Button
                            variant="subtle"
                            onClick={(event) => openHistory(row, event.currentTarget)}
                            title="Payment history"
                            aria-label={`Salary history for ${row.staff_name}`}
                          >
                            History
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
          kind="salary"
          month={month}
          onClose={() => setPaymentFor(null)}
          onSaved={handleSaved}
        />
      )}
      {historyFor && (
        <PaymentHistoryDialog
          open
          person={historyFor}
          kind="salary"
          entries={historyFor.entries}
          onClose={() => setHistoryFor(null)}
        />
      )}
    </div>
  );
}
