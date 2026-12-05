import { useApi } from "../../../hooks/useApi";
import * as reportsApi from "../../../api/reports";
import TeacherShell from "../../../components/layout/TeacherShell";
import { Spinner, ErrorBanner } from "../../../components/ui/Primitives";
import Card from "../../../components/ui/Card";
import PageHeader from "../../../components/ui/PageHeader";
import DataTable from "../../../components/ui/DataTable";
import { Activity, ArrowRight, CalendarDays, Wallet, ClipboardList, Trophy, Users, BookOpen, AlertCircle, CheckCircle2, XCircle, Clock, TrendingUp } from "lucide-react";
import styles from "./MyReports.module.css";

/** Mini KPI card linking to a sub-report */
function KpiCard({ icon: Icon, label, value, hint, to, tone = "teal" }) {
  return (
    <a href={to} className={styles.kpiCard} data-tone={tone}>
      <span className={styles.kpiTop}>
        <span className={styles.kpiIcon} data-tone={tone}>
          <Icon size={19} aria-hidden="true" />
        </span>
        <span className={styles.kpiLabel}>{label}</span>
      </span>
      <span className={styles.kpiValue}>{value}</span>
      <span className={styles.kpiHint}>
        {hint}
        <ArrowRight size={12} aria-hidden="true" />
      </span>
    </a>
  );
}

/** Status badge for attendance */
function AttendanceBadge({ status }) {
  const map = {
    Present: { cls: styles.badgePresent, label: "Present" },
    Absent: { cls: styles.badgeAbsent, label: "Absent" },
    "On leave": { cls: styles.badgeLeave, label: "On leave" },
  };
  const { cls, label } = map[status] || { cls: "", label: status };
  return <span className={`${styles.badge} ${cls}`}>{label}</span>;
}

/** Status badge for salary/leave */
function StatusBadge({ status }) {
  const map = {
    Paid: { cls: styles.badgePaid, label: "Paid" },
    Pending: { cls: styles.badgePending, label: "Pending" },
    Approved: { cls: styles.badgeApproved, label: "Approved" },
    Rejected: { cls: styles.badgeRejected, label: "Rejected" },
  };
  const { cls, label } = map[status] || { cls: "", label: status };
  return <span className={`${styles.badge} ${cls}`}>{label}</span>;
}

/** Format date for display */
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

export default function MyReportsDashboard() {
  const { data, loading, error } = useApi(() => reportsApi.myReportDashboard());

  if (loading) {
    return <TeacherShell><div className="scr-title">My Reports Dashboard</div><Spinner /></TeacherShell>;
  }
  if (error) {
    return <TeacherShell><div className="scr-title">My Reports Dashboard</div><ErrorBanner message={error} /></TeacherShell>;
  }
  if (!data) {
    return <TeacherShell><div className="scr-title">My Reports Dashboard</div><p>No report data found.</p></TeacherShell>;
  }

  const { attendance_summary, salary_summary, leave_summary, teaching_summary, name, role_title, today } = data;

  return (
    <TeacherShell>
      <PageHeader
        title="My Reports Dashboard"
        subtitle={`${name}${role_title ? ` — ${role_title}` : ""}`}
        icon={<Activity size={22} aria-hidden="true" />}
      />

      <div className="scr-container">
        {/* KPI strip */}
        <div className={styles.kpiGrid}>
          <KpiCard
            icon={CalendarDays}
            label="Attendance"
            value={attendance_summary?.attendance_percentage != null ? `${attendance_summary.attendance_percentage}%` : "—"}
            hint={`${attendance_summary?.present_days || 0} present / ${attendance_summary?.total_working_days || 0} days`}
            to="/teacher/reports/attendance"
            tone="blue"
          />
          <KpiCard
            icon={Wallet}
            label="Latest Salary"
            value={salary_summary?.latest_salary?.amount != null ? `₹${salary_summary.latest_salary.amount.toLocaleString()}` : "—"}
            hint={salary_summary?.latest_salary ? `Paid: ${formatDate(salary_summary.latest_salary.paid_on)}` : "No records"}
            to="/teacher/reports/salary"
            tone="green"
          />
          <KpiCard
            icon={ClipboardList}
            label="Leave Used"
            value={leave_summary?.used_leave_days || 0}
            hint={`${leave_summary?.pending_requests || 0} pending requests`}
            to="/teacher/reports/leave"
            tone="purple"
          />
          <KpiCard
            icon={Trophy}
            label="Teaching Load"
            value={teaching_summary?.weekly_periods || 0}
            hint={`${teaching_summary?.assigned_classes || 0} classes, ${teaching_summary?.assigned_subjects || 0} subjects`}
            to="/teacher/reports/teaching"
            tone="orange"
          />
        </div>

        {/* Attendance summary panel */}
        <Panel
          title="Attendance Overview"
          subtitle={`Period: ${attendance_summary?.total_working_days || 0} working days`}
          action={<a href="/teacher/reports/attendance" className="scr-link">View full report →</a>}
        >
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.75rem" }}>
            <Card className={styles.kpiCard} data-tone="blue">
              <div className={styles.kpiTop}>
                <span className={styles.kpiIcon} data-tone="blue"><CheckCircle2 size={19} aria-hidden="true" /></span>
                <span className={styles.kpiLabel}>Present</span>
              </div>
              <span className={styles.kpiValue}>{attendance_summary?.present_days || 0}</span>
              <span className={styles.kpiHint} data-tone="blue">days</span>
            </Card>
            <Card className={styles.kpiCard} data-tone="orange">
              <div className={styles.kpiTop}>
                <span className={styles.kpiIcon} data-tone="orange"><XCircle size={19} aria-hidden="true" /></span>
                <span className={styles.kpiLabel}>Absent</span>
              </div>
              <span className={styles.kpiValue}>{attendance_summary?.absent_days || 0}</span>
              <span className={styles.kpiHint} data-tone="orange">days</span>
            </Card>
            <Card className={styles.kpiCard} data-tone="purple">
              <div className={styles.kpiTop}>
                <span className={styles.kpiIcon} data-tone="purple"><Clock size={19} aria-hidden="true" /></span>
                <span className={styles.kpiLabel}>On Leave</span>
              </div>
              <span className={styles.kpiValue}>{attendance_summary?.approved_leave_days || 0}</span>
              <span className={styles.kpiHint} data-tone="purple">days</span>
            </Card>
            <Card className={styles.kpiCard} data-tone="green">
              <div className={styles.kpiTop}>
                <span className={styles.kpiIcon} data-tone="green"><TrendingUp size={19} aria-hidden="true" /></span>
                <span className={styles.kpiLabel}>Percentage</span>
              </div>
              <span className={styles.kpiValue}>{attendance_summary?.attendance_percentage != null ? `${attendance_summary.attendance_percentage}%` : "—"}</span>
              <span className={styles.kpiHint} data-tone="green">attendance rate</span>
            </Card>
          </div>
        </Panel>

        {/* Salary summary panel */}
        <Panel
          title="Salary Summary"
          subtitle={salary_summary?.total_paid != null ? `Total paid: ₹${salary_summary.total_paid.toLocaleString()}` : "No salary records"}
          action={<a href="/teacher/reports/salary" className="scr-link">View full report →</a>}
        >
          {salary_summary?.latest_salary ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.75rem" }}>
              <Card className={styles.kpiCard} data-tone="green">
                <div className={styles.kpiTop}>
                  <span className={styles.kpiIcon} data-tone="green"><Wallet size={19} aria-hidden="true" /></span>
                  <span className={styles.kpiLabel}>Latest Salary</span>
                </div>
                <span className={styles.kpiValue}>₹{salary_summary.latest_salary.amount.toLocaleString()}</span>
                <span className={styles.kpiHint} data-tone="green">
                  <StatusBadge status={salary_summary.latest_salary.status} />
                  {salary_summary.latest_salary.paid_on && ` · Paid ${formatDate(salary_summary.latest_salary.paid_on)}`}
                </span>
              </Card>
              <Card className={styles.kpiCard} data-tone="blue">
                <div className={styles.kpiTop}>
                  <span className={styles.kpiIcon} data-tone="blue"><BookOpen size={19} aria-hidden="true" /></span>
                  <span className={styles.kpiLabel}>Months on Record</span>
                </div>
                <span className={styles.kpiValue}>{salary_summary?.salary_history?.length || 0}</span>
                <span className={styles.kpiHint} data-tone="blue">payment entries</span>
              </Card>
              {salary_summary?.outstanding_months > 0 && (
                <Card className={styles.kpiCard} data-tone="orange">
                  <div className={styles.kpiTop}>
                    <span className={styles.kpiIcon} data-tone="orange"><AlertCircle size={19} aria-hidden="true" /></span>
                    <span className={styles.kpiLabel}>Outstanding Months</span>
                  </div>
                  <span className={styles.kpiValue}>{salary_summary.outstanding_months}</span>
                  <span className={styles.kpiHint} data-tone="orange">no payment recorded</span>
                </Card>
              )}
            </div>
          ) : (
            <div className={styles.empty}><CalendarDays size={28} aria-hidden="true" /><span>No salary records yet</span></div>
          )}
        </Panel>

        {/* Leave summary panel */}
        <Panel
          title="Leave Summary"
          subtitle={`${leave_summary?.pending_requests || 0} pending, ${leave_summary?.approved_requests || 0} approved, ${leave_summary?.rejected_requests || 0} rejected`}
          action={<a href="/teacher/reports/leave" className="scr-link">View full report →</a>}
        >
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.75rem" }}>
            <Card className={styles.kpiCard} data-tone="green">
              <div className={styles.kpiTop}>
                <span className={styles.kpiIcon} data-tone="green"><CheckCircle2 size={19} aria-hidden="true" /></span>
                <span className={styles.kpiLabel}>Approved</span>
              </div>
              <span className={styles.kpiValue}>{leave_summary?.approved_requests || 0}</span>
              <span className={styles.kpiHint} data-tone="green">requests</span>
            </Card>
            <Card className={styles.kpiCard} data-tone="orange">
              <div className={styles.kpiTop}>
                <span className={styles.kpiIcon} data-tone="orange"><Clock size={19} aria-hidden="true" /></span>
                <span className={styles.kpiLabel}>Pending</span>
              </div>
              <span className={styles.kpiValue}>{leave_summary?.pending_requests || 0}</span>
              <span className={styles.kpiHint} data-tone="orange">requests</span>
            </Card>
            <Card className={styles.kpiCard} data-tone="purple">
              <div className={styles.kpiTop}>
                <span className={styles.kpiIcon} data-tone="purple"><XCircle size={19} aria-hidden="true" /></span>
                <span className={styles.kpiLabel}>Rejected</span>
              </div>
              <span className={styles.kpiValue}>{leave_summary?.rejected_requests || 0}</span>
              <span className={styles.kpiHint} data-tone="purple">requests</span>
            </Card>
            <Card className={styles.kpiCard} data-tone="blue">
              <div className={styles.kpiTop}>
                <span className={styles.kpiIcon} data-tone="blue"><CalendarDays size={19} aria-hidden="true" /></span>
                <span className={styles.kpiLabel}>Days Used</span>
              </div>
              <span className={styles.kpiValue}>{leave_summary?.used_leave_days || 0}</span>
              <span className={styles.kpiHint} data-tone="blue">leave days</span>
            </Card>
          </div>
        </Panel>

        {/* Teaching summary panel */}
        <Panel
          title="Teaching Activity"
          subtitle={`${teaching_summary?.assigned_classes || 0} classes · ${teaching_summary?.assigned_subjects || 0} subjects`}
          action={<a href="/teacher/reports/teaching" className="scr-link">View full report →</a>}
        >
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.75rem" }}>
            <Card className={styles.kpiCard} data-tone="blue">
              <div className={styles.kpiTop}>
                <span className={styles.kpiIcon} data-tone="blue"><Users size={19} aria-hidden="true" /></span>
                <span className={styles.kpiLabel}>Assigned Classes</span>
              </div>
              <span className={styles.kpiValue}>{teaching_summary?.assigned_classes || 0}</span>
              <span className={styles.kpiHint} data-tone="blue">classes</span>
            </Card>
            <Card className={styles.kpiCard} data-tone="green">
              <div className={styles.kpiTop}>
                <span className={styles.kpiIcon} data-tone="green"><BookOpen size={19} aria-hidden="true" /></span>
                <span className={styles.kpiLabel}>Assigned Subjects</span>
              </div>
              <span className={styles.kpiValue}>{teaching_summary?.assigned_subjects || 0}</span>
              <span className={styles.kpiHint} data-tone="green">subjects</span>
            </Card>
            <Card className={styles.kpiCard} data-tone="purple">
              <div className={styles.kpiTop}>
                <span className={styles.kpiIcon} data-tone="purple"><CalendarDays size={19} aria-hidden="true" /></span>
                <span className={styles.kpiLabel}>Weekly Periods</span>
              </div>
              <span className={styles.kpiValue}>{teaching_summary?.weekly_periods || 0}</span>
              <span className={styles.kpiHint} data-tone="purple">periods</span>
            </Card>
            <Card className={styles.kpiCard} data-tone="orange">
              <div className={styles.kpiTop}>
                <span className={styles.kpiIcon} data-tone="orange"><Clock size={19} aria-hidden="true" /></span>
                <span className={styles.kpiLabel}>Est. Hours/Week</span>
              </div>
              <span className={styles.kpiValue}>{teaching_summary?.estimated_hours_week?.toFixed(1) || "0.0"}</span>
              <span className={styles.kpiHint} data-tone="orange">hours</span>
            </Card>
          </div>
        </Panel>

        {/* Recent daily attendance (last 7 days) */}
        {(attendance_summary?.days?.length || 0) > 0 && (
          <Panel title="Recent Attendance" subtitle={`Showing latest ${Math.min(7, attendance_summary.days.length)} days`}>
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
                  {attendance_summary.days.slice(0, 7).map((d, i) => (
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
          </Panel>
        )}
      </div>
    </TeacherShell>
  );
}