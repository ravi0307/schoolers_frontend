/**
 * Staff Payroll tab.
 *
 * One row per staff member for the selected month: name, ID, role, the
 * recorded amount (or "—" when nothing was recorded), the date it was paid,
 * and a status badge. Search, role, month and status filters apply to that
 * month. Recording a payment opens the shared payment dialog; history shows
 * every recorded month for that person from the salary sheet.
 *
 * The figures are the ones the service stores: one recorded amount per person
 * per month. Nothing here invents an expected salary or a currency balance.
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
  Banknote,
  CheckCircle,
  Clock,
  Download,
  Eye,
  Pencil,
  Plus,
  Search,
  Users,
  XCircle,
} from "lucide-react";
import { downloadCsv } from "../../utils/csv";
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
import { monthLabel } from "../../utils/staffReport";
import { AccountPaymentDialog } from "./AccountPaymentDialog";
import { PaymentHistoryDialog } from "./PaymentHistoryDialog";
import styles from "./PayrollTab.module.css";

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "recorded", label: "Recorded" },
  { value: "unrecorded", label: "Not recorded" },
];

function initials(name) {
  return String(name || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "—";
}

/** A role chip colour that follows the role itself, not the row's status. */
function roleToneClass(role) {
  const value = String(role || "").toLowerCase();
  if (value.includes("teacher")) return styles.roleTeacher;
  if (value.includes("pilot")) return styles.rolePilot;
  if (value.includes("admin")) return styles.roleAdmin;
  if (value.includes("assistant")) return styles.roleAssistant;
  return styles.roleDefault;
}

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

export default function PayrollTab({ salarySheet, month, onMonthChange, onSaved }) {
  const months = useMemo(() => salarySheet?.months || [], [salarySheet]);
  const allRoles = uniqueValues(salarySheet, "designation");
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [pickerOpen, setPickerOpen] = useState(false);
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

  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageRows = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const pickerPeople = useMemo(() => rows.map((row) => ({
    id: row.staff_id,
    name: row.staff_name,
    label: String(row.staff_id),
    meta: [row.designation, `Staff ID ${row.staff_id}`].filter(Boolean).join(" · "),
    row,
  })), [rows]);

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
    for (const entryMonth of months) {
      const entry = {
        month: entryMonth,
        amount: row.amounts?.[entryMonth],
        paidOn: row.paid_on?.[entryMonth] || "",
        note: row.notes?.[entryMonth] || "",
      };
      if (entry.amount !== null && entry.amount !== undefined) entries.push(entry);
    }
    entries.sort((a, b) => b.month.localeCompare(a.month));
    setHistoryFor({
      id: row.staff_id,
      name: row.staff_name,
      staffId: row.staff_id,
      designation: row.designation || "",
      row,
      entries,
    });
  }, [months]);

  // The drawer can start the same record flow as the row action; closing it
  // first keeps only one surface open at a time.
  const recordFromHistory = useCallback(() => {
    if (!historyFor?.row) return;
    const row = historyFor.row;
    setHistoryFor(null);
    openPayment(row, historyTriggerRef.current);
  }, [historyFor, openPayment]);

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

  const hasFilters = hasActiveFilters({ query, role: roleFilter, status: statusFilter });

  return (
    <div className={styles.tab}>
      <div className={styles.statGrid}>
        <AccountsStatCard
          icon={Users}
          label="Total staff"
          value={formatCount(sheet.people)}
          sub="Active staff in this reporting window"
        />
        <AccountsStatCard
          icon={Banknote}
          label="Payroll amount"
          value={formatCurrency(stats.total)}
          sub={`Recorded for ${monthLabel(month)}`}
          tone="info"
        />
        <AccountsStatCard
          icon={CheckCircle}
          label="Staff paid"
          value={formatCount(stats.recorded)}
          sub={`${share(stats.recorded, stats.people)} of ${formatCount(stats.people)} staff`}
          tone="success"
        />
        <AccountsStatCard
          icon={Clock}
          label="Not recorded"
          value={formatCount(stats.unrecorded)}
          sub={`${share(stats.unrecorded, stats.people)} of staff have no entry`}
          tone="warn"
        />
      </div>

      <Card className={styles.filterCard}>
        <div className={styles.filterBar}>
          <div className={styles.searchField}>
            <span className={styles.searchWrap}>
              <Search size={16} aria-hidden="true" />
              <input
                id="payroll-search"
                className={styles.searchInput}
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(1);
                }}
                placeholder="Search staff by name or ID"
                aria-label="Search staff by name or ID"
              />
            </span>
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="payroll-role">Role</label>
            <Select
              id="payroll-role"
              className={styles.filterSelect}
              value={roleFilter}
              onChange={(event) => {
                setRoleFilter(event.target.value);
                setPage(1);
              }}
            >
              <option value="all">All roles</option>
              {allRoles.map((role) => (
                <option key={role} value={role}>{role}</option>
              ))}
            </Select>
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="payroll-month">Month</label>
            <Select
              id="payroll-month"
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
            <label className={styles.fieldLabel} htmlFor="payroll-status">Payment status</label>
            <Select
              id="payroll-status"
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
              Record salary payment
            </Button>
          </div>
        </div>
      </Card>

      <Card className={styles.tableCard}>
        <div className={styles.tableHeader}>
          <h3 className={styles.tableTitle}>
            <Users size={18} aria-hidden="true" className={styles.tableIcon} />
            Staff Payroll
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

        {!salarySheet && <EmptyState>Loading payroll…</EmptyState>}

        {salarySheet && (
          <>
            <div className={styles.tableWrap}>
              {!rows.length ? (
                <EmptyState>
                  {hasFilters ? `No staff match “${query.trim()}”.` : "No active staff yet."}
                </EmptyState>
              ) : (
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th scope="col">Staff name</th>
                      <th scope="col">Staff ID</th>
                      <th scope="col">Role</th>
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
                        <tr key={row.staff_id} className={styles.row}>
                          <td className={styles.personCell}>
                            <span className={styles.avatar} aria-hidden="true">
                              {initials(row.staff_name)}
                            </span>
                            <span className={styles.personName}>{row.staff_name}</span>
                          </td>
                          <td className={styles.idCell}>{row.staff_id}</td>
                          <td>
                            <span className={`${styles.roleChip} ${roleToneClass(row.designation)}`.trim()}>
                              {row.designation || "—"}
                            </span>
                          </td>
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
                                title={status === "recorded" ? "Correct this salary" : "Record salary"}
                                aria-label={`Record salary for ${row.staff_name}, ${shortMonth(month)}`}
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
                                aria-label={`Salary history for ${row.staff_name}`}
                              >
                                <Eye size={15} aria-hidden="true" />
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
          title="Record salary payment"
          searchLabel="Search staff by name or ID"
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
          kind="salary"
          month={month}
          recorded={paymentFor.recorded}
          onClose={() => setPaymentFor(null)}
          onSaved={handleSaved}
          mode="drawer"
        />
      )}
      {historyFor && (
        <PaymentHistoryDialog
          open
          person={historyFor}
          kind="salary"
          entries={historyFor.entries}
          onRecord={recordFromHistory}
          onClose={() => setHistoryFor(null)}
        />
      )}
    </div>
  );
}
