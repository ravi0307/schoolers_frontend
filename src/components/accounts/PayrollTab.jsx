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
import Card from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import EmptyState from "../../components/ui/EmptyState";
import Select from "../../components/ui/Select";
import AccountsStatCard from "./AccountsStatCard";
import {
  Banknote,
  CheckCircle,
  Clock,
  Search,
  Users,
} from "lucide-react";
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
  paidOnLabel,
  sheetStats,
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
    <span className={`${styles.statusBadge} ${recorded ? styles.statusPaid : styles.statusUnpaid}`}>
      <span className={styles.statusDot} aria-hidden="true" />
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
  const sheet = useMemo(() => sheetStats(salarySheet), [salarySheet]);

  const openPayment = useCallback((row, trigger) => {
    paymentTriggerRef.current = trigger;
    setPaymentFor({
      id: row.staff_id,
      name: row.staff_name,
      label: String(row.staff_id),
      designation: row.designation || "",
      recorded: row.amounts?.[month] ?? null,
    });
  }, [month]);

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

  const handleClear = useCallback(() => {
    setQuery("");
    setRoleFilter("all");
    setStatusFilter("all");
  }, []);

  const hasFilters = hasActiveFilters({ query, role: roleFilter, status: statusFilter });

  return (
    <div className={styles.tab}>
      <div className={styles.header}>
        <div>
          <h2 className={styles.title}>Staff Payroll</h2>
          <p className={styles.subtitle}>
            Recorded salary for {shortMonth(month)}. {formatCount(stats.recorded)} of {formatCount(stats.people)} staff recorded a payment this month.
          </p>
        </div>
      </div>

      <div className={styles.statGrid}>
        <AccountsStatCard
          icon={Users}
          label="Staff on roll"
          value={formatCount(sheet.people)}
          sub="Active staff in this reporting window"
        />
        <AccountsStatCard
          icon={Banknote}
          label={`Payroll recorded · ${shortMonth(month)}`}
          value={formatCurrency(stats.total)}
          sub={`${formatCount(stats.recorded)} recorded salary entries`}
        />
        <AccountsStatCard
          icon={CheckCircle}
          label="Paid this month"
          value={formatCount(stats.recorded)}
          sub={`of ${formatCount(stats.people)} staff`}
          tone="success"
        />
        <AccountsStatCard
          icon={Clock}
          label="Not recorded"
          value={formatCount(stats.unrecorded)}
          sub={`of ${formatCount(stats.people)} staff have no entry`}
          note="Counts unrecorded person-months, not a currency balance."
          tone="warn"
        />
      </div>

      <Card className={styles.filterCard}>
        <div className={styles.filterBar}>
          <div className={styles.searchField}>
            <label className={styles.fieldLabel} htmlFor="payroll-search">
              Search staff by name or ID
            </label>
            <span className={styles.searchWrap}>
              <Search size={16} aria-hidden="true" />
              <input
                id="payroll-search"
                className={styles.searchInput}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Name or staff ID"
              />
            </span>
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="payroll-role">Role</label>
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
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="payroll-status">Status</label>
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
          </div>

          <div className={styles.filterActions}>
            {hasFilters && (
              <Button variant="subtle" onClick={handleClear}>
                Clear filters
              </Button>
            )}
            <Button variant="outline" onClick={handleExport} disabled={rows.length === 0}>
              Export
            </Button>
          </div>
        </div>
      </Card>

      <Card className={styles.tableCard}>
        <div className={styles.tableHeader}>
          <div>
            <h3 className={styles.tableTitle}>Staff payroll</h3>
            <p className={styles.tableSub}>
              {formatCount(rows.length)} of {formatCount(stats.people)} staff · {shortMonth(month)}
            </p>
          </div>
          <span className={styles.periodChip}>{shortMonth(month)}</span>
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
                          <span className={styles.avatar} aria-hidden="true">
                            {row.staff_name?.slice(0, 1).toUpperCase()}
                          </span>
                          <div className={styles.person}>
                            <span className={styles.personName}>{row.staff_name}</span>
                            <span className={styles.personMeta}>{row.designation || "Role not set"}</span>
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
                          {entry.paidOn ? paidOnLabel(entry.paidOn) : <span className={styles.muted}>—</span>}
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

        {salarySheet && rows.length > 0 && (
          <div className={styles.tableFoot}>
            <span>Showing {formatCount(rows.length)} of {formatCount(stats.people)} staff</span>
            <span className={styles.footSummary}>
              Recorded this month: <strong>{formatCurrency(stats.total)}</strong>
            </span>
          </div>
        )}
      </Card>

      {paymentFor && (
        <AccountPaymentDialog
          open
          person={paymentFor}
          kind="salary"
          month={month}
          recorded={paymentFor.recorded}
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
