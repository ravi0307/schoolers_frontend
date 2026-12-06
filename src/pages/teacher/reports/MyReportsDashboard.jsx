import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  Coins,
  Download,
  Eye,
  Layers,
  RotateCcw,
  TrendingUp,
  UserRoundCheck,
  Users,
  Wallet,
} from "lucide-react";
import TeacherShell from "../../../components/layout/TeacherShell";
import { useApi } from "../../../hooks/useApi";
import { useAuth } from "../../../context/AuthContext";
import * as reportsApi from "../../../api/reports";
import { useToast } from "../../../context/ToastContext";
import {
  Kpi,
  Panel,
  ReportPage,
  ReportSkeleton,
  ErrorState,
  EmptyReport,
  StatusBadge,
} from "./MyReportUI";
import { AttendanceTrendChart, DonutChart, CHART_COLORS } from "./MyReportCharts";
import {
  dateShort,
  exportPdf,
  exportSalaryPayslip,
  hoursCompact,
  inr,
  monthLabel,
  percent,
} from "./reportUtils";
import styles from "./MyReports.module.css";

function asObject(value) {
  return value && typeof value === "object" ? value : {};
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

const REPORT_ROUTES = {
  attendance: "/teacher/reports/attendance",
  salary: "/teacher/reports/salary",
  leave: "/teacher/reports/leave",
  teaching: "/teacher/reports/teaching",
};

const PERIOD_MONTHS = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

/**
 * Scope a day list to a "Nov 2025" style reporting period. Returns null when
 * the period cannot be parsed, so the caller never silently exports rows from
 * outside the advertised period.
 */
function daysInPeriod(days, period) {
  const match = /^([A-Za-z]{3})[a-z]*\s+(\d{4})$/.exec(String(period || "").trim());
  if (!match) return null;
  const month = PERIOD_MONTHS[match[1].toLowerCase()];
  if (!month) return null;
  const year = Number(match[2]);
  return days.filter((day) => {
    const m = /^(\d{4})-(\d{2})/.exec(String(day?.date || ""));
    return Boolean(m) && Number(m[1]) === year && Number(m[2]) === month;
  });
}

export default function MyReportsDashboard() {
  const navigate = useNavigate();
  const showToast = useToast();
  const { schoolName } = useAuth().user || {};
  const { data, loading, error, refetch } = useApi(() => reportsApi.myReportDashboard(), []);

  const view = useMemo(() => {
    const source = asObject(data);
    const attendance = asObject(source.attendance_summary);
    const salary = asObject(source.salary_summary);
    const leave = asObject(source.leave_summary);
    const teaching = asObject(source.teaching_summary);
    return {
      identity: {
        name: source.name || "Teacher",
        employee_id: source.employee_id,
        designation: source.designation || source.role_title,
        department: source.department,
        email: source.email,
        phone: source.phone,
      },
      today: source.today,
      attendance,
      salary,
      leave,
      teaching,
      recent: asArray(source.recent_reports),
      latestSalary: asObject(salary.latest_salary),
    };
  }, [data]);

  const { identity, attendance, leave, teaching, recent, latestSalary } = view;

  const hasSalary = Boolean(latestSalary.month);
  const salaryBreakdownKnown =
    latestSalary.gross_salary !== null && latestSalary.gross_salary !== undefined;

  const leaveDonut = [
    { name: "Approved", value: Number(leave.approved_requests || 0), color: CHART_COLORS.green },
    { name: "Pending", value: Number(leave.pending_requests || 0), color: CHART_COLORS.amber },
    { name: "Rejected", value: Number(leave.rejected_requests || 0), color: CHART_COLORS.red },
  ];
  const leaveTotalRequests = leaveDonut.reduce((sum, item) => sum + item.value, 0);

  const monthNow = useMemo(() => {
    const now = new Date();
    return monthLabel(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`);
  }, []);

  const downloadPayslip = async () => {
    if (!hasSalary) return;
    try {
      await exportSalaryPayslip({
        record: latestSalary,
        staff: identity,
        filename: `payslip-${latestSalary.month || "salary"}.pdf`,
        schoolName,
      });
      showToast("Payslip downloaded.");
    } catch {
      showToast("Could not download the payslip. Please try again.");
    }
  };

  const downloadRecent = async (row) => {
    try {
      const meta = [
        { label: "Teacher", value: identity.name },
        { label: "Employee ID", value: identity.employee_id || "—" },
        { label: "Reporting period", value: row.period || "—" },
      ];
      if (row.action === "attendance") {
        // The dashboard summary holds attendance from all months; scope the
        // PDF to the reporting period the recent-report row advertises.
        const periodDays = daysInPeriod(asArray(attendance.days), row.period);
        if (!periodDays) {
          showToast("Could not match this report to its period. Open the Attendance Report to download it.");
          return;
        }
        await exportPdf({
          filename: `attendance-report-${row.period || "period"}.pdf`,
          title: "My Attendance Report",
          subtitle: row.period,
          schoolName,
          meta,
          sections: [
            {
              heading: "Attendance details",
              columns: [
                { key: "date", label: "Date" },
                { key: "status", label: "Status" },
                { key: "check_in", label: "Check-in" },
                { key: "check_out", label: "Check-out" },
                { key: "hours", label: "Working hours" },
              ],
              rows: periodDays.map((day) => ({
                date: dateShort(day.date),
                status: day.status,
                check_in: day.check_in || "—",
                check_out: day.check_out || "—",
                hours: day.working_hours ?? "—",
              })),
            },
          ],
        });
      } else if (row.action === "salary") {
        await exportSalaryPayslip({ record: latestSalary, staff: identity, filename: "payslip.pdf", schoolName });
      } else if (row.action === "leave") {
        await exportPdf({
          filename: "leave-report.pdf",
          title: "My Leave Report",
          subtitle: row.period,
          schoolName,
          meta,
          sections: [
            {
              heading: "Leave history",
              columns: [
                { key: "type", label: "Leave type" },
                { key: "from", label: "From" },
                { key: "to", label: "To" },
                { key: "days", label: "Days" },
                { key: "status", label: "Status" },
              ],
              rows: asArray(leave.history).map((item) => ({
                type: item.leave_type || "—",
                from: dateShort(item.from_date),
                to: dateShort(item.to_date),
                days: item.days,
                status: item.status,
              })),
            },
          ],
        });
      } else if (row.action === "teaching") {
        await exportPdf({
          filename: "teaching-activity-report.pdf",
          title: "Teaching Activity & Workload",
          subtitle: row.period,
          schoolName,
          meta,
          sections: [
            {
              heading: "Teaching assignments",
              columns: [
                { key: "class", label: "Class" },
                { key: "subject", label: "Subject" },
                { key: "periods", label: "Weekly periods" },
                { key: "hours", label: "Scheduled hours" },
              ],
              rows: asArray(teaching.assignments).map((item) => ({
                class: item.class_name,
                subject: item.subject_name || "—",
                periods: item.weekly_periods,
                hours: item.scheduled_hours,
              })),
            },
          ],
        });
      }
      showToast("Report downloaded.");
    } catch {
      showToast("Could not export the report. Please try again.");
    }
  };

  return (
    <TeacherShell>
      <ReportPage
        title="My Reports Dashboard"
        subtitle="Overview of your personal records – attendance, salary, leave and teaching activity."
        icon={Activity}
        actions={
          <span className={`${styles.btn} ${styles.btnGhost}`}>
            <CalendarDays size={15} aria-hidden="true" />
            As of {view.today ? dateShort(view.today) : monthNow}
          </span>
        }
      >
        {loading && <ReportSkeleton kpis={6} />}

        {!loading && error && (
          <ErrorState message={error || "Could not load your reports dashboard."} />
        )}

        {!loading && !error && (
          <>
            <div className={`${styles.kpiGrid} ${styles.kpiGrid6}`}>
              <Kpi
                icon={CalendarDays}
                label="Attendance Percentage"
                value={percent(attendance.attendance_percentage)}
                meta={`${attendance.present_days || 0} of ${attendance.total_working_days || 0} working days`}
                tone="teal"
              />
              <Kpi
                icon={CheckCircle2}
                label="Present Days"
                value={attendance.present_days ?? 0}
                meta={`of ${attendance.total_working_days ?? 0} working days`}
                tone="green"
              />
              <Kpi
                icon={UserRoundCheck}
                label="Absent Days"
                value={attendance.absent_days ?? 0}
                meta="Marked absent"
                tone="red"
              />
              <Kpi
                icon={CalendarDays}
                label="Approved Leave Days"
                value={attendance.approved_leave_days ?? 0}
                meta="Paid / approved leave"
                tone="amber"
              />
              <Kpi
                icon={Wallet}
                label="Latest Salary"
                value={hasSalary ? inr(latestSalary.net_salary ?? latestSalary.amount, { decimals: 2 }) : "—"}
                meta={hasSalary ? monthLabel(latestSalary.month) : "No salary recorded"}
                tone="purple"
              />
              <Kpi
                icon={BookOpen}
                label="Teaching Periods"
                value={teaching.weekly_periods ?? 0}
                meta="per week"
                tone="blue"
              />
            </div>

            <div className={styles.panelGrid}>
              <Panel
                icon={TrendingUp}
                title="Attendance Trend"
                action={
                  <Link to="/teacher/reports/attendance" className={styles.panelLink}>
                    View Attendance Report <ArrowRight size={13} />
                  </Link>
                }
              >
                <div className={styles.chartBox}>
                  <AttendanceTrendChart data={asArray(attendance.trend_data)} height={248} />
                </div>
              </Panel>

              <Panel
                icon={Coins}
                title="Salary Overview"
                action={
                  <Link to="/teacher/reports/salary" className={styles.panelLink}>
                    View Salary Report <ArrowRight size={13} />
                  </Link>
                }
              >
                {hasSalary ? (
                  <>
                    <div className={styles.salaryHighlight}>
                      <div className={styles.salaryHighlightMain}>
                        <span className={styles.salaryBadge}>
                          <Coins size={18} />
                        </span>
                        <div>
                          <div className={styles.salaryMonth}>
                            {monthLabel(latestSalary.month)} (Latest)
                          </div>
                          <div className={styles.salaryNet}>
                            {inr(latestSalary.net_salary ?? latestSalary.amount, { decimals: 2 })}
                          </div>
                        </div>
                      </div>
                      <StatusBadge status={latestSalary.status} />
                    </div>

                    <div className={styles.salaryFacts}>
                      <div className={styles.factRow}>
                        <span className={styles.factLabel}>Gross Salary</span>
                        <span className={styles.factValue}>
                          {salaryBreakdownKnown ? inr(latestSalary.gross_salary, { decimals: 2 }) : "Not recorded"}
                        </span>
                      </div>
                      <div className={styles.factRow}>
                        <span className={styles.factLabel}>Total Deductions</span>
                        <span className={styles.factValue}>
                          {latestSalary.deductions != null ? inr(latestSalary.deductions, { decimals: 2 }) : "Not recorded"}
                        </span>
                      </div>
                      <div className={styles.factRow}>
                        <span className={styles.factLabel}>Net Salary</span>
                        <span className={styles.factValue}>
                          {inr(latestSalary.net_salary ?? latestSalary.amount, { decimals: 2 })}
                        </span>
                      </div>
                    </div>

                    <button type="button" className={styles.downloadBar} onClick={downloadPayslip}>
                      <Download size={16} />
                      <span>Download Latest Payslip ({monthLabel(latestSalary.month)})</span>
                      <ArrowRight size={15} />
                    </button>
                  </>
                ) : (
                  <EmptyReport
                    icon={Wallet}
                    title="No salary recorded yet"
                    description="Your salary and payslip will appear here once the school records a payment."
                  />
                )}
              </Panel>
            </div>

            <div className={styles.panelGridEven}>
              <Panel
                icon={CalendarDays}
                title="Leave Overview"
                action={
                  <Link to="/teacher/reports/leave" className={styles.panelLink}>
                    View Leave Report <ArrowRight size={13} />
                  </Link>
                }
              >
                <div className={styles.donutSplit}>
                  <DonutChart
                    data={leaveDonut}
                    height={190}
                    centerValue={leaveTotalRequests}
                    centerLabel="Requests"
                  />
                  <div className={styles.legend}>
                    <div className={styles.legendRow}>
                      <span className={styles.legendLabel}>
                        <span className={styles.legendDot} style={{ background: CHART_COLORS.green }} />
                        Approved Requests
                      </span>
                      <span className={styles.legendValue}>{leave.approved_requests ?? 0}</span>
                    </div>
                    <div className={styles.legendRow}>
                      <span className={styles.legendLabel}>
                        <span className={styles.legendDot} style={{ background: CHART_COLORS.amber }} />
                        Pending Requests
                      </span>
                      <span className={styles.legendValue}>{leave.pending_requests ?? 0}</span>
                    </div>
                    <div className={styles.legendRow}>
                      <span className={styles.legendLabel}>
                        <span className={styles.legendDot} style={{ background: CHART_COLORS.red }} />
                        Rejected Requests
                      </span>
                      <span className={styles.legendValue}>{leave.rejected_requests ?? 0}</span>
                    </div>
                    <div className={styles.legendRow}>
                      <span className={styles.legendLabel}>
                        <span className={styles.legendDot} style={{ background: CHART_COLORS.teal }} />
                        Used Leave
                      </span>
                      <span className={styles.legendValue}>{leave.used_leave_days ?? 0} days</span>
                    </div>
                  </div>
                </div>
                <div className={styles.panelFoot}>
                  <span>Leave allocation is managed by the school and is not shown here.</span>
                </div>
              </Panel>

              <Panel
                icon={Layers}
                title="Teaching Activity Summary"
                action={
                  <Link to="/teacher/reports/teaching" className={styles.panelLink}>
                    View Teaching Activity Report <ArrowRight size={13} />
                  </Link>
                }
              >
                <div className={styles.statStrip}>
                  <div className={styles.statItem}>
                    <span className={styles.statIcon}>
                      <Users size={16} />
                    </span>
                    <span className={styles.statValue}>{teaching.assigned_classes ?? 0}</span>
                    <span className={styles.statLabel}>Assigned Classes</span>
                  </div>
                  <div className={styles.statItem}>
                    <span className={styles.statIcon}>
                      <BookOpen size={16} />
                    </span>
                    <span className={styles.statValue}>{teaching.assigned_subjects ?? 0}</span>
                    <span className={styles.statLabel}>Assigned Subjects</span>
                  </div>
                  <div className={styles.statItem}>
                    <span className={styles.statIcon}>
                      <Clock size={16} />
                    </span>
                    <span className={styles.statValue}>{teaching.weekly_periods ?? 0}</span>
                    <span className={styles.statLabel}>Weekly Teaching Periods</span>
                  </div>
                  <div className={styles.statItem}>
                    <span className={styles.statIcon}>
                      <TrendingUp size={16} />
                    </span>
                    <span className={styles.statValue}>{hoursCompact(teaching.weekly_hours)}</span>
                    <span className={styles.statLabel}>Est. Teaching Hours / Week</span>
                  </div>
                </div>
              </Panel>
            </div>

            <div className={styles.panelGridWide}>
              <section className={styles.tableCard}>
                <header className={styles.tableHead}>
                  <div className={styles.tableHeadMain}>
                    <span className={styles.panelIcon}>
                      <ClipboardList size={16} />
                    </span>
                    <div>
                      <h2 className={styles.tableTitle}>Recent Reports</h2>
                      <p className={styles.tableSub}>Based on the latest records in each report.</p>
                    </div>
                  </div>
                </header>
                {recent.length ? (
                  <div className={styles.tableScroll}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Report</th>
                          <th>Period</th>
                          <th>Generated Date</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {recent.map((row) => (
                          <tr key={row.action || row.report}>
                            <td className={styles.cellStrong}>{row.report}</td>
                            <td className={styles.cellMuted}>{row.period}</td>
                            <td className={styles.cellMuted}>{dateShort(row.generated_date)}</td>
                            <td>
                              <div style={{ display: "flex", gap: "0.4rem" }}>
                                <button
                                  type="button"
                                  className={`${styles.btn} ${styles.btnSm}`}
                                  onClick={() => navigate(REPORT_ROUTES[row.action] || "/teacher/reports")}
                                >
                                  <Eye size={13} /> View
                                </button>
                                <button
                                  type="button"
                                  className={styles.btnIcon}
                                  onClick={() => downloadRecent(row)}
                                  aria-label={`Download ${row.report}`}
                                  title="Download"
                                >
                                  <Download size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <EmptyReport
                    icon={ClipboardList}
                    title="No reports available yet"
                    description="Your attendance, salary, leave and teaching reports will appear here once records exist."
                  />
                )}
              </section>

              <Panel icon={Activity} title="Quick Actions">
                <div style={{ display: "grid", gap: "0.55rem" }}>
                  {[
                    { to: "/teacher/reports/attendance", label: "View Attendance Report", icon: CalendarDays },
                    { to: "/teacher/reports/salary", label: "View Salary & Payslip Report", icon: Wallet },
                    { to: "/teacher/reports/leave", label: "View Leave Report", icon: ClipboardList },
                    { to: "/teacher/reports/teaching", label: "View Teaching Activity Report", icon: BookOpen },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link key={item.to} to={item.to} className={styles.downloadBar}>
                        <Icon size={17} />
                        <span>{item.label}</span>
                        <ArrowUpRight size={15} />
                      </Link>
                    );
                  })}
                </div>
              </Panel>
            </div>

            {!recent.length && !hasSalary && (
              <div className={styles.panelFoot}>
                <span>
                  Reports refresh from the school&apos;s attendance, payroll, leave and timetable records.
                </span>
                <button type="button" className={styles.btnIcon} onClick={refetch} aria-label="Refresh reports">
                  <RotateCcw size={14} />
                </button>
              </div>
            )}
          </>
        )}
      </ReportPage>
    </TeacherShell>
  );
}
