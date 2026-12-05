import { useApi } from "../../../hooks/useApi";
import * as reportsApi from "../../../api/reports";
import TeacherShell from "../../../components/layout/TeacherShell";
import { Spinner, ErrorBanner } from "../../../components/ui/Primitives";
import Card from "../../../components/ui/Card";
import PageHeader from "../../../components/ui/PageHeader";
import DataTable from "../../../components/ui/DataTable";
import { CalendarDays, CheckCircle2, XCircle, Clock, TrendingUp, Download } from "lucide-react";
import styles from "./MyReports.module.css";

function AttendanceBadge({ status }) {
  const map = {
    Present: { cls: styles.badgePresent, label: "Present" },
    Absent: { cls: styles.badgeAbsent, label: "Absent" },
    "On leave": { cls: styles.badgeLeave, label: "On leave" },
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

export default function MyReportsAttendance() {
  const { data, loading, error } = useApi(() => reportsApi.myReportAttendance());

  if (loading) {
    return <TeacherShell><div className="scr-title">Attendance Report</div><Spinner /></TeacherShell>;
  }
  if (error) {
    return <TeacherShell><div className="scr-title">Attendance Report</div><ErrorBanner message={error} /></TeacherShell>;
  }
  if (!data) {
    return <TeacherShell><div className="scr-title">Attendance Report</div><p>No report data found.</p></TeacherShell>;
  }

  const { total_working_days, present_days, absent_days, approved_leave_days, attendance_percentage, days } = data;

  return (
    <TeacherShell>
      <PageHeader
        title="Attendance Report"
        subtitle={`Period: ${total_working_days} working days`}
        icon={<CalendarDays size={22} aria-hidden="true" />}
      />

      <div className="scr-container">
        {/* Summary cards */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.75rem", marginBottom: "1.25rem" }}>
          <Card className={styles.kpiCard} data-tone="blue">
            <div className={styles.kpiTop}>
              <span className={styles.kpiIcon} data-tone="blue"><CheckCircle2 size={19} aria-hidden="true" /></span>
              <span className={styles.kpiLabel}>Present</span>
            </div>
            <span className={styles.kpiValue}>{present_days}</span>
            <span className={styles.kpiHint} data-tone="blue">days</span>
          </Card>
          <Card className={styles.kpiCard} data-tone="orange">
            <div className={styles.kpiTop}>
              <span className={styles.kpiIcon} data-tone="orange"><XCircle size={19} aria-hidden="true" /></span>
              <span className={styles.kpiLabel}>Absent</span>
            </div>
            <span className={styles.kpiValue}>{absent_days}</span>
            <span className={styles.kpiHint} data-tone="orange">days</span>
          </Card>
          <Card className={styles.kpiCard} data-tone="purple">
            <div className={styles.kpiTop}>
              <span className={styles.kpiIcon} data-tone="purple"><Clock size={19} aria-hidden="true" /></span>
              <span className={styles.kpiLabel}>On Leave</span>
            </div>
            <span className={styles.kpiValue}>{approved_leave_days}</span>
            <span className={styles.kpiHint} data-tone="purple">days</span>
          </Card>
          <Card className={styles.kpiCard} data-tone="green">
            <div className={styles.kpiTop}>
              <span className={styles.kpiIcon} data-tone="green"><TrendingUp size={19} aria-hidden="true" /></span>
              <span className={styles.kpiLabel}>Percentage</span>
            </div>
            <span className={styles.kpiValue}>{attendance_percentage != null ? `${attendance_percentage}%` : "—"}</span>
            <span className={styles.kpiHint} data-tone="green">attendance rate</span>
          </Card>
          <Card className={styles.kpiCard} data-tone="teal">
            <div className={styles.kpiTop}>
              <span className={styles.kpiIcon} data-tone="teal"><CalendarDays size={19} aria-hidden="true" /></span>
              <span className={styles.kpiLabel}>Total Working Days</span>
            </div>
            <span className={styles.kpiValue}>{total_working_days}</span>
            <span className={styles.kpiHint} data-tone="teal">days</span>
          </Card>
        </div>

        {/* Daily attendance table */}
        <Panel
          title="Daily Attendance"
          subtitle={`${days?.length || 0} days recorded`}
        >
          {days?.length ? (
            <div className={styles.tableWrap}>
              <table className={styles.reportTable}>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Status</th>
                    <th>Check-in</th>
                    <th>Check-out</th>
                    <th>Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {days.map((d, i) => (
                    <tr key={i}>
                      <td>{formatDate(d.date)}</td>
                      <td><AttendanceBadge status={d.status} /></td>
                      <td>{d.check_in || "—"}</td>
                      <td>{d.check_out || "—"}</td>
                      <td>{d.remarks || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className={styles.empty}><CalendarDays size={28} aria-hidden="true" /><span>No attendance records found</span></div>
          )}
        </Panel>
      </div>
    </TeacherShell>
  );
}