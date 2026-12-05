import { useApi } from "../../../hooks/useApi";
import * as reportsApi from "../../../api/reports";
import TeacherShell from "../../../components/layout/TeacherShell";
import { Spinner, ErrorBanner } from "../../../components/ui/Primitives";
import Card from "../../../components/ui/Card";
import PageHeader from "../../../components/ui/PageHeader";
import DataTable from "../../../components/ui/DataTable";
import { Trophy, Users, BookOpen, CalendarDays, Clock, FileText } from "lucide-react";
import styles from "./MyReports.module.css";

function formatTime(timeStr) {
  if (!timeStr) return "—";
  // timeStr could be "HH:MM:SS" or "HH:MM"
  const parts = String(timeStr).split(":");
  if (parts.length >= 2) {
    const h = Number(parts[0]);
    const m = parts[1];
    const ampm = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 || 12;
    return `${h12}:${m} ${ampm}`;
  }
  return timeStr;
}

function formatDay(day) {
  const map = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" };
  return map[day] || day;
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

export default function MyReportsTeaching() {
  const { data, loading, error } = useApi(() => reportsApi.myReportTeaching());

  if (loading) {
    return <TeacherShell><div className="scr-title">Teaching Activity Report</div><Spinner /></TeacherShell>;
  }
  if (error) {
    return <TeacherShell><div className="scr-title">Teaching Activity Report</div><ErrorBanner message={error} /></TeacherShell>;
  }
  if (!data) {
    return <TeacherShell><div className="scr-title">Teaching Activity Report</div><p>No report data found.</p></TeacherShell>;
  }

  const { assigned_classes, assigned_subjects, weekly_periods, estimated_hours_week, rows } = data;

  return (
    <TeacherShell>
      <PageHeader
        title="Teaching Activity Report"
        subtitle={`${assigned_classes} classes · ${assigned_subjects} subjects · ${weekly_periods} periods/week`}
        icon={<Trophy size={22} aria-hidden="true" />}
      />

      <div className="scr-container">
        {/* Summary cards */}
        <Panel title="Teaching Summary" subtitle="Your current teaching workload">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.75rem" }}>
            <Card className={styles.kpiCard} data-tone="blue">
              <div className={styles.kpiTop}>
                <span className={styles.kpiIcon} data-tone="blue"><Users size={19} aria-hidden="true" /></span>
                <span className={styles.kpiLabel}>Assigned Classes</span>
              </div>
              <span className={styles.kpiValue}>{assigned_classes}</span>
              <span className={styles.kpiHint} data-tone="blue">classes</span>
            </Card>
            <Card className={styles.kpiCard} data-tone="green">
              <div className={styles.kpiTop}>
                <span className={styles.kpiIcon} data-tone="green"><BookOpen size={19} aria-hidden="true" /></span>
                <span className={styles.kpiLabel}>Assigned Subjects</span>
              </div>
              <span className={styles.kpiValue}>{assigned_subjects}</span>
              <span className={styles.kpiHint} data-tone="green">subjects</span>
            </Card>
            <Card className={styles.kpiCard} data-tone="purple">
              <div className={styles.kpiTop}>
                <span className={styles.kpiIcon} data-tone="purple"><CalendarDays size={19} aria-hidden="true" /></span>
                <span className={styles.kpiLabel}>Weekly Periods</span>
              </div>
              <span className={styles.kpiValue}>{weekly_periods}</span>
              <span className={styles.kpiHint} data-tone="purple">periods/week</span>
            </Card>
            <Card className={styles.kpiCard} data-tone="orange">
              <div className={styles.kpiTop}>
                <span className={styles.kpiIcon} data-tone="orange"><Clock size={19} aria-hidden="true" /></span>
                <span className={styles.kpiLabel}>Est. Hours/Week</span>
              </div>
              <span className={styles.kpiValue}>{estimated_hours_week?.toFixed(1) || "0.0"}</span>
              <span className={styles.kpiHint} data-tone="orange">hours</span>
            </Card>
          </div>
        </Panel>

        {/* Weekly schedule table */}
        <Panel
          title="Weekly Schedule"
          subtitle={`${rows?.length || 0} timetable entries`}
        >
          {rows?.length ? (
            <div className={styles.tableWrap}>
              <table className={styles.reportTable}>
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>Period</th>
                    <th>Time</th>
                    <th>Class</th>
                    <th>Subject</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i}>
                      <td>{formatDay(r.day_of_week)}</td>
                      <td>{r.period_no != null ? `Period ${r.period_no}` : "—"}</td>
                      <td>
                        {r.start_time && r.end_time
                          ? `${formatTime(r.start_time)} – ${formatTime(r.end_time)}`
                          : "—"}
                      </td>
                      <td>{r.class_name || (r.class_id ? `Class #${r.class_id}` : "—")}</td>
                      <td>{r.subject_name || (r.subject_id ? `Subject #${r.subject_id}` : "—")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className={styles.empty}><FileText size={28} aria-hidden="true" /><span>No timetable entries found</span></div>
          )}
        </Panel>

        {/* Classes breakdown */}
        {rows?.length && (
          <Panel
            title="Classes & Subjects Breakdown"
            subtitle="Your teaching assignments grouped by class"
          >
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "0.75rem" }}>
              {Object.entries(
                rows.reduce((acc, r) => {
                  const key = r.class_id;
                  if (!acc[key]) {
                    acc[key] = { class_id: r.class_id, class_name: r.class_name, subjects: new Set(), periods: 0 };
                  }
                  if (r.subject_id) acc[key].subjects.add(r.subject_name || `Subject #${r.subject_id}`);
                  acc[key].periods++;
                  return acc;
                }, {})
              ).map(([classId, info]) => (
                <Card key={classId} className={styles.kpiCard} data-tone="teal" style={{ flexDirection: "column", alignItems: "flex-start" }}>
                  <div style={{ fontWeight: 700, color: "var(--td-navy)", marginBottom: "0.25rem" }}>
                    {info.class_name || `Class #${classId}`}
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "var(--td-muted)", marginBottom: "0.25rem" }}>
                    {info.periods} period{info.periods !== 1 ? "s" : ""} / week
                  </div>
                  <div style={{ fontSize: "0.7rem", color: "var(--td-teal)", display: "flex", flexWrap: "wrap", gap: "0.25rem" }}>
                    {Array.from(info.subjects).map((s, si) => (
                      <span key={si} style={{ background: "var(--td-teal-soft)", padding: "0.1rem 0.4rem", borderRadius: "999px" }}>
                        {s}
                      </span>
                    ))}
                  </div>
                </Card>
              ))}
            </div>
          </Panel>
        )}
      </div>
    </TeacherShell>
  );
}