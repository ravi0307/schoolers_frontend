import { useApi } from "../../../hooks/useApi";
import * as reportsApi from "../../../api/reports";
import TeacherShell from "../../../components/layout/TeacherShell";
import { Spinner, ErrorBanner } from "../../../components/ui/Primitives";
import Card from "../../../components/ui/Card";
import PageHeader from "../../../components/ui/PageHeader";
import DataTable from "../../../components/ui/DataTable";
import { ClipboardList, CheckCircle2, XCircle, Clock, CalendarDays, AlertCircle, FileText } from "lucide-react";
import styles from "./MyReports.module.css";

function StatusBadge({ status }) {
  const map = {
    Approved: { cls: styles.badgeApproved, label: "Approved" },
    Pending: { cls: styles.badgePending, label: "Pending" },
    Rejected: { cls: styles.badgeRejected, label: "Rejected" },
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

export default function MyReportsLeave() {
  const { data, loading, error } = useApi(() => reportsApi.myReportLeave());

  if (loading) {
    return <TeacherShell><div className="scr-title">Leave Report</div><Spinner /></TeacherShell>;
  }
  if (error) {
    return <TeacherShell><div className="scr-title">Leave Report</div><ErrorBanner message={error} /></TeacherShell>;
  }
  if (!data) {
    return <TeacherShell><div className="scr-title">Leave Report</div><p>No report data found.</p></TeacherShell>;
  }

  const { used_leave_days, pending_requests, approved_requests, rejected_requests, total_allocation, remaining_leave, history } = data;

  return (
    <TeacherShell>
      <PageHeader
        title="Leave Report"
        subtitle={`${history?.length || 0} requests on record`}
        icon={<ClipboardList size={22} aria-hidden="true" />}
      />

      <div className="scr-container">
        {/* Summary cards */}
        <Panel title="Leave Summary" subtitle="Your leave balances and request status">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.75rem" }}>
            <Card className={styles.kpiCard} data-tone="green">
              <div className={styles.kpiTop}>
                <span className={styles.kpiIcon} data-tone="green"><CheckCircle2 size={19} aria-hidden="true" /></span>
                <span className={styles.kpiLabel}>Approved Requests</span>
              </div>
              <span className={styles.kpiValue}>{approved_requests}</span>
              <span className={styles.kpiHint} data-tone="green">requests</span>
            </Card>
            <Card className={styles.kpiCard} data-tone="orange">
              <div className={styles.kpiTop}>
                <span className={styles.kpiIcon} data-tone="orange"><Clock size={19} aria-hidden="true" /></span>
                <span className={styles.kpiLabel}>Pending Requests</span>
              </div>
              <span className={styles.kpiValue}>{pending_requests}</span>
              <span className={styles.kpiHint} data-tone="orange">requests</span>
            </Card>
            <Card className={styles.kpiCard} data-tone="purple">
              <div className={styles.kpiTop}>
                <span className={styles.kpiIcon} data-tone="purple"><XCircle size={19} aria-hidden="true" /></span>
                <span className={styles.kpiLabel}>Rejected Requests</span>
              </div>
              <span className={styles.kpiValue}>{rejected_requests}</span>
              <span className={styles.kpiHint} data-tone="purple">requests</span>
            </Card>
            <Card className={styles.kpiCard} data-tone="blue">
              <div className={styles.kpiTop}>
                <span className={styles.kpiIcon} data-tone="blue"><CalendarDays size={19} aria-hidden="true" /></span>
                <span className={styles.kpiLabel}>Days Used</span>
              </div>
              <span className={styles.kpiValue}>{used_leave_days}</span>
              <span className={styles.kpiHint} data-tone="blue">leave days</span>
            </Card>
            {total_allocation != null && (
              <Card className={styles.kpiCard} data-tone="teal">
                <div className={styles.kpiTop}>
                  <span className={styles.kpiIcon} data-tone="teal"><FileText size={19} aria-hidden="true" /></span>
                  <span className={styles.kpiLabel}>Total Allocation</span>
                </div>
                <span className={styles.kpiValue}>{total_allocation}</span>
                <span className={styles.kpiHint} data-tone="teal">days/year</span>
              </Card>
            )}
            {remaining_leave != null && (
              <Card className={styles.kpiCard} data-tone="purple">
                <div className={styles.kpiTop}>
                  <span className={styles.kpiIcon} data-tone="purple"><AlertCircle size={19} aria-hidden="true" /></span>
                  <span className={styles.kpiLabel}>Remaining Leave</span>
                </div>
                <span className={styles.kpiValue}>{remaining_leave}</span>
                <span className={styles.kpiHint} data-tone="purple">days available</span>
              </Card>
            )}
          </div>
        </Panel>

        {/* Leave history table */}
        <Panel
          title="Leave History"
          subtitle={`Showing ${history?.length || 0} requests`}
        >
          {history?.length ? (
            <div className={styles.tableWrap}>
              <table className={styles.reportTable}>
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>From</th>
                    <th>To</th>
                    <th>Days</th>
                    <th>Applied</th>
                    <th>Status</th>
                    <th>Reason</th>
                    <th>Review Remark</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((h, i) => (
                    <tr key={i}>
                      <td>{h.leave_type || "—"}</td>
                      <td>{formatDate(h.from_date)}</td>
                      <td>{formatDate(h.to_date)}</td>
                      <td>
                        {h.from_date && h.to_date ? (
                          Math.ceil((new Date(h.to_date) - new Date(h.from_date)) / (1000 * 60 * 60 * 24)) + 1
                        ) : "—"}
                      </td>
                      <td>{h.applied_on ? formatDate(h.applied_on) : "—"}</td>
                      <td><StatusBadge status={h.status} /></td>
                      <td style={{ maxWidth: "200px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{h.reason || "—"}</td>
                      <td style={{ maxWidth: "200px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{h.review_remark || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className={styles.empty}><ClipboardList size={28} aria-hidden="true" /><span>No leave requests found</span></div>
          )}
        </Panel>
      </div>
    </TeacherShell>
  );
}