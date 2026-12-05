import { useApi } from "../../../hooks/useApi";
import * as reportsApi from "../../../api/reports";
import TeacherShell from "../../../components/layout/TeacherShell";
import { Spinner, ErrorBanner } from "../../../components/ui/Primitives";
import Card from "../../../components/ui/Card";
import PageHeader from "../../../components/ui/PageHeader";
import DataTable from "../../../components/ui/DataTable";
import { Wallet, AlertCircle, CheckCircle2, Clock, CalendarDays, Download, FileText } from "lucide-react";
import styles from "./MyReports.module.css";

function StatusBadge({ status }) {
  const map = {
    Paid: { cls: styles.badgePaid, label: "Paid" },
    Pending: { cls: styles.badgePending, label: "Pending" },
  };
  const { cls, label } = map[status] || { cls: "", label: status };
  return <span className={`${styles.badge} ${cls}`}>{label}</span>;
}

function formatDate(dateStr) {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function formatMonth(ym) {
  if (!ym) return "—";
  const [y, m] = String(ym).split("-");
  return new Date(Number(y), Number(m) - 1).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
}

function formatAmount(amount) {
  if (amount == null) return "—";
  return `₹${Number(amount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function Panel({ title, subtitle, action, children, className = "" }) {
  return (
    <section className={`${styles.panel} ${className}`.trim()}>
      <div className={styles.panelHead}>
        <div className={styles.panelCopy}>
          <h2 className={styles.panelTitle}>{title}</h2>
          {subtitle && <p className={styles.panelSub}>{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className={styles.panelBody}>{children}</div>
    </section>
  );
}

export default function MyReportsSalary() {
  const { data, loading, error } = useApi(() => reportsApi.myReportSalaryHistory());

  if (loading) {
    return <TeacherShell><div className="scr-title">Salary & Payslip Report</div><Spinner /></TeacherShell>;
  }
  if (error) {
    return <TeacherShell><div className="scr-title">Salary & Payslip Report</div><ErrorBanner message={error} /></TeacherShell>;
  }
  if (!data) {
    return <TeacherShell><div className="scr-title">Salary & Payslip Report</div><p>No report data found.</p></TeacherShell>;
  }

  const { latest_salary, salary_history, total_paid, outstanding_months } = data;

  return (
    <TeacherShell>
      <PageHeader
        title="Salary & Payslip Report"
        subtitle={`Total paid: ${formatAmount(total_paid)}${outstanding_months > 0 ? ` · ${outstanding_months} outstanding month${outstanding_months > 1 ? "s" : ""}` : ""}`}
        icon={<Wallet size={22} aria-hidden="true" />}
      />

      <div className="scr-container">
        {/* Latest salary card */}
        <Panel
          title="Latest Salary"
          subtitle={latest_salary ? `Month: ${formatMonth(latest_salary.month)}` : "No salary records"}
        >
          {latest_salary ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.75rem" }}>
              <Card className={styles.kpiCard} data-tone="green">
                <div className={styles.kpiTop}>
                  <span className={styles.kpiIcon} data-tone="green"><Wallet size={19} aria-hidden="true" /></span>
                  <span className={styles.kpiLabel}>Amount</span>
                </div>
                <span className={styles.kpiValue}>{formatAmount(latest_salary.amount)}</span>
                <span className={styles.kpiHint} data-tone="green">
                  <StatusBadge status={latest_salary.status} />
                  {latest_salary.paid_on && ` · Paid ${formatDate(latest_salary.paid_on)}`}
                </span>
              </Card>
              <Card className={styles.kpiCard} data-tone="blue">
                <div className={styles.kpiTop}>
                  <span className={styles.kpiIcon} data-tone="blue"><CalendarDays size={19} aria-hidden="true" /></span>
                  <span className={styles.kpiLabel}>Month</span>
                </div>
                <span className={styles.kpiValue}>{formatMonth(latest_salary.month)}</span>
                <span className={styles.kpiHint} data-tone="blue">salary period</span>
              </Card>
              {latest_salary.paid_on && (
                <Card className={styles.kpiCard} data-tone="purple">
                  <div className={styles.kpiTop}>
                    <span className={styles.kpiIcon} data-tone="purple"><CheckCircle2 size={19} aria-hidden="true" /></span>
                    <span className={styles.kpiLabel}>Paid On</span>
                  </div>
                  <span className={styles.kpiValue}>{formatDate(latest_salary.paid_on)}</span>
                  <span className={styles.kpiHint} data-tone="purple">payment date</span>
                </Card>
              )}
            </div>
          ) : (
            <div className={styles.empty}><Wallet size={28} aria-hidden="true" /><span>No salary records yet</span></div>
          )}
        </Panel>

        {/* Summary stats */}
        <Panel
          title="Salary History Summary"
          subtitle={`${salary_history?.length || 0} months on record · ${outstanding_months > 0 ? `${outstanding_months} month${outstanding_months > 1 ? "s" : ""} without payment record` : "All months accounted for"}`}
        >
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.75rem" }}>
            <Card className={styles.kpiCard} data-tone="green">
              <div className={styles.kpiTop}>
                <span className={styles.kpiIcon} data-tone="green"><Wallet size={19} aria-hidden="true" /></span>
                <span className={styles.kpiLabel}>Total Paid</span>
              </div>
              <span className={styles.kpiValue}>{formatAmount(total_paid)}</span>
              <span className={styles.kpiHint} data-tone="green">cumulative</span>
            </Card>
            <Card className={styles.kpiCard} data-tone="blue">
              <div className={styles.kpiTop}>
                <span className={styles.kpiIcon} data-tone="blue"><FileText size={19} aria-hidden="true" /></span>
                <span className={styles.kpiLabel}>Months Recorded</span>
              </div>
              <span className={styles.kpiValue}>{salary_history?.length || 0}</span>
              <span className={styles.kpiHint} data-tone="blue">payment entries</span>
            </Card>
            {outstanding_months > 0 && (
              <Card className={styles.kpiCard} data-tone="orange">
                <div className={styles.kpiTop}>
                  <span className={styles.kpiIcon} data-tone="orange"><AlertCircle size={19} aria-hidden="true" /></span>
                  <span className={styles.kpiLabel}>Outstanding Months</span>
                </div>
                <span className={styles.kpiValue}>{outstanding_months}</span>
                <span className={styles.kpiHint} data-tone="orange">no payment recorded</span>
              </Card>
            )}
          </div>
        </Panel>

        {/* Salary history table */}
        <Panel
          title="Salary History"
          subtitle={`Last ${salary_history?.length || 0} months (rolling 12-month window)`}
        >
          {salary_history?.length ? (
            <div className={styles.tableWrap}>
              <table className={styles.reportTable}>
                <thead>
                  <tr>
                    <th>Month</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th>Paid On</th>
                  </tr>
                </thead>
                <tbody>
                  {salary_history.map((s, i) => (
                    <tr key={i}>
                      <td>{formatMonth(s.month)}</td>
                      <td>{formatAmount(s.amount)}</td>
                      <td><StatusBadge status={s.status} /></td>
                      <td>{s.paid_on ? formatDate(s.paid_on) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className={styles.empty}><FileText size={28} aria-hidden="true" /><span>No salary history available</span></div>
          )}
        </Panel>
      </div>
    </TeacherShell>
  );
}