import { useMemo, useState } from "react";
import {
  ArrowUpDown,
  BookOpen,
  CalendarDays,
  CalendarRange,
  ChevronDown,
  Clock,
  Layers,
  Timer,
  TrendingUp,
  Users,
  BarChart3,
} from "lucide-react";
import TeacherShell from "../../../components/layout/TeacherShell";
import { useApi } from "../../../hooks/useApi";
import { useAuth } from "../../../context/AuthContext";
import * as reportsApi from "../../../api/reports";
import { useToast } from "../../../context/ToastContext";
import {
  EmptyReport,
  ErrorState,
  ExportMenu,
  Kpi,
  Panel,
  ReportPage,
  ReportSkeleton,
  SearchBox,
} from "./MyReportUI";
import { WeekdayBarChart, DonutChart, CHART_COLORS } from "./MyReportCharts";
import {
  exportCsv,
  exportPdf,
  hoursCompact,
  printPdf,
} from "./reportUtils";
import styles from "./MyReports.module.css";

const TERMS = ["Term I", "Term II", "Term III"];
const DONUT_COLORS = [
  CHART_COLORS.teal,
  CHART_COLORS.blue,
  CHART_COLORS.purple,
  CHART_COLORS.amber,
  CHART_COLORS.green,
  CHART_COLORS.red,
];

function currentAcademicYear() {
  const now = new Date();
  const start = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return `${start} – ${start + 1}`;
}

function academicYearOptions() {
  const now = new Date();
  const start = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return [0, 1, 2, 3].map((offset) => `${start - offset} – ${start - offset + 1}`);
}

function sortAssignments(rows, sort) {
  const sorted = [...rows].sort((a, b) => {
    if (sort.key === "weekly_periods") return (a.weekly_periods || 0) - (b.weekly_periods || 0);
    if (sort.key === "scheduled_hours") return (a.scheduled_hours || 0) - (b.scheduled_hours || 0);
    if (sort.key === "subject_name") {
      return String(a.subject_name || "").localeCompare(String(b.subject_name || ""));
    }
    return String(a.class_name || "").localeCompare(String(b.class_name || ""));
  });
  return sort.dir === "asc" ? sorted : sorted.reverse();
}

export default function MyReportsTeaching() {
  const showToast = useToast();
  const { schoolName } = useAuth().user || {};
  const [academicYear, setAcademicYear] = useState(currentAcademicYear());
  const [term, setTerm] = useState("Term II");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState({ key: "class_name", dir: "asc" });

  const query = useMemo(() => {
    const params = {};
    if (academicYear) params.academic_year = academicYear;
    if (term) params.term = term;
    return params;
  }, [academicYear, term]);

  const { data, loading, error } = useApi(
    () => reportsApi.myReportTeaching(query),
    [query],
    { clearOnError: true },
  );

  const view = data && typeof data === "object" ? data : {};
  const assignments = useMemo(
    () => (Array.isArray(view.assignments) ? view.assignments : []),
    [view.assignments],
  );
  const byWeekday = useMemo(
    () => (Array.isArray(view.by_weekday) ? view.by_weekday : []),
    [view.by_weekday],
  );
  const bySubject = useMemo(
    () => (Array.isArray(view.by_subject) ? view.by_subject : []),
    [view.by_subject],
  );

  const identity = { name: view.name, employee_id: view.employee_id };

  const exportBlocked = Boolean(loading || error);

  const filtered = useMemo(() => {
    const term2 = search.trim().toLowerCase();
    const rows = term2
      ? assignments.filter((item) =>
          `${item.class_name} ${item.subject_name || ""}`.toLowerCase().includes(term2),
        )
      : assignments;
    return sortAssignments(rows, sort);
  }, [assignments, search, sort]);

  const totalPeriods = view.total_scheduled_periods ?? view.weekly_periods ?? 0;
  const totalHours = view.weekly_hours ?? view.estimated_hours_week ?? 0;

  const filteredTotalPeriods = filtered.reduce((sum, item) => sum + (item.weekly_periods || 0), 0);
  const filteredTotalHours = filtered.reduce((sum, item) => sum + (item.scheduled_hours || 0), 0);

  const donutData = bySubject.map((item) => ({
    name: item.subject,
    value: item.periods,
    percentage: item.percentage,
  }));

  const exportRows = filtered.map((item) => ({
    className: item.class_name,
    subject: item.subject_name || "—",
    periods: item.weekly_periods,
    hours: hoursCompact(item.scheduled_hours),
  }));

  const meta = [
    { label: "Teacher", value: identity.name || "—" },
    { label: "Employee ID", value: identity.employee_id || "—" },
    { label: "Academic year", value: academicYear },
    { label: "Term", value: term },
    { label: "Weekly periods (filtered)", value: filteredTotalPeriods },
    { label: "Weekly hours (filtered)", value: hoursCompact(filteredTotalHours) },
  ];
  const sections = [
    {
      heading: "Teaching assignments",
      columns: [
        { key: "className", label: "Class" },
        { key: "subject", label: "Subject" },
        { key: "periods", label: "Weekly periods" },
        { key: "hours", label: "Scheduled hours" },
      ],
      rows: exportRows,
    },
  ];

  const handlePdf = async () => {
    if (!exportRows.length) {
      showToast("No teaching assignments to export.");
      return;
    }
    try {
      await exportPdf({
        filename: "teaching-activity-report.pdf",
        title: "Teaching Activity & Workload",
        subtitle: `${academicYear} · ${term}`,
        schoolName,
        meta,
        sections,
      });
      showToast("Teaching activity PDF downloaded.");
    } catch {
      showToast("Could not export the PDF. Please try again.");
    }
  };

  const handleExcel = () => {
    if (!exportRows.length) {
      showToast("No teaching assignments to export.");
      return;
    }
    exportCsv(
      "teaching-activity-report.csv",
      [
        { key: "className", label: "Class" },
        { key: "subject", label: "Subject" },
        { key: "periods", label: "Weekly Periods" },
        { key: "hours", label: "Scheduled Hours" },
      ],
      exportRows,
    );
    showToast("Teaching activity Excel (CSV) downloaded.");
  };

  const handlePrint = async () => {
    if (!exportRows.length) {
      showToast("No teaching assignments to print.");
      return;
    }
    try {
      await printPdf({ title: "Teaching Activity & Workload", subtitle: `${academicYear} · ${term}`, schoolName, meta, sections });
    } catch {
      showToast("Could not open the print window.");
    }
  };

  const toggleSort = (key) => {
    setSort((prev) => ({
      key,
      dir: prev.key === key && prev.dir === "asc" ? "desc" : "asc",
    }));
  };

  return (
    <TeacherShell>
      <ReportPage
        title="Teaching Activity & Workload Report"
        subtitle="Your assigned classes, subjects and teaching workload for the selected period."
        icon={BarChart3}
        actions={
          <div className={styles.headerFilters}>
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor="ta-year">Academic Year</label>
              <div className={styles.selectWrap}>
                <CalendarRange className={styles.selectIcon} size={15} />
                <select
                  id="ta-year"
                  className={styles.select}
                  value={academicYear}
                  onChange={(event) => setAcademicYear(event.target.value)}
                  title="Timetable is a current weekly template."
                >
                  {academicYearOptions().map((value) => (
                    <option key={value} value={value}>{value}</option>
                  ))}
                </select>
                <ChevronDown className={styles.selectChevron} size={15} />
              </div>
            </div>
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor="ta-term">Term</label>
              <div className={styles.selectWrap}>
                <CalendarDays className={styles.selectIcon} size={15} />
                <select
                  id="ta-term"
                  className={styles.select}
                  value={term}
                  onChange={(event) => setTerm(event.target.value)}
                  title="Timetable is a current weekly template."
                >
                  {TERMS.map((value) => (
                    <option key={value} value={value}>{value}</option>
                  ))}
                </select>
                <ChevronDown className={styles.selectChevron} size={15} />
              </div>
            </div>
          </div>
        }
      >
        {loading && <ReportSkeleton kpis={5} />}

        {!loading && error && <ErrorState message={error} />}

        {!loading && !error && (
          <>
            <div className={`${styles.kpiGrid} ${styles.kpiGrid5}`}>
              <Kpi icon={Users} label="Assigned Classes" value={view.assigned_classes ?? 0} tone="teal" />
              <Kpi icon={BookOpen} label="Assigned Subjects" value={view.assigned_subjects ?? 0} tone="blue" />
              <Kpi icon={Layers} label="Weekly Teaching Periods" value={totalPeriods} tone="amber" />
              <Kpi icon={Timer} label="Weekly Teaching Hours" value={hoursCompact(totalHours)} tone="purple" />
              <Kpi icon={CalendarDays} label="Total Scheduled Periods" value={view.total_scheduled_periods ?? totalPeriods} tone="teal" />
            </div>

            <div className={styles.panelGridEven}>
              <Panel
                icon={TrendingUp}
                title="Teaching Periods by Weekday"
                action={
                  <span className={`${styles.badge} ${styles.badgeTeal}`}>Total: {totalPeriods} Periods</span>
                }
              >
                <div className={styles.chartBox}>
                  <WeekdayBarChart data={byWeekday} height={248} />
                </div>
              </Panel>

              <Panel icon={BookOpen} title="Subject-wise Teaching Distribution">
                {donutData.length ? (
                  <div className={styles.donutSplit}>
                    <DonutChart
                      data={donutData}
                      height={200}
                      centerValue={totalPeriods}
                      centerLabel="Periods"
                      colors={DONUT_COLORS}
                    />
                    <div className={styles.legend}>
                      {bySubject.map((item, index) => (
                        <div key={item.subject} className={styles.legendRow}>
                          <span className={styles.legendLabel}>
                            <span
                              className={styles.legendDot}
                              style={{ background: DONUT_COLORS[index % DONUT_COLORS.length] }}
                            />
                            {item.subject}
                          </span>
                          <span className={styles.legendValue}>
                            {item.periods} Periods ({item.percentage}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <EmptyReport
                    icon={BookOpen}
                    title="No subject distribution"
                    description="Timetable assignments will be summarized by subject here."
                  />
                )}
              </Panel>
            </div>

            <section className={styles.tableCard}>
              <header className={styles.tableHead}>
                <div className={styles.tableHeadMain}>
                  <span className={styles.panelIcon}>
                    <Layers size={16} />
                  </span>
                  <div>
                    <h2 className={styles.tableTitle}>Teaching Assignments</h2>
                    <p className={styles.tableSub}>
                      Scheduled from your current weekly timetable; break periods are excluded.
                    </p>
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
                  <SearchBox value={search} onChange={setSearch} placeholder="Search by class or subject..." />
                  <ExportMenu onPdf={handlePdf} onExcel={handleExcel} onPrint={handlePrint} disabled={exportBlocked} />
                </div>
              </header>

              {assignments.length === 0 ? (
                <EmptyReport
                  icon={Layers}
                  title="No teaching assignments"
                  description="Your timetable has no class or subject assignments for the selected period."
                />
              ) : filtered.length === 0 ? (
                <EmptyReport
                  icon={Layers}
                  title="No matching assignments"
                  description="No assignment matches your search. Try another class or subject."
                />
              ) : (
                <>
                  <div className={styles.tableScroll}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>
                            <button type="button" className={styles.thSort} onClick={() => toggleSort("class_name")}>
                              Class <ArrowUpDown size={12} />
                            </button>
                          </th>
                          <th>
                            <button type="button" className={styles.thSort} onClick={() => toggleSort("subject_name")}>
                              Subject <ArrowUpDown size={12} />
                            </button>
                          </th>
                          <th>
                            <button type="button" className={styles.thSort} onClick={() => toggleSort("weekly_periods")}>
                              Weekly Periods <ArrowUpDown size={12} />
                            </button>
                          </th>
                          <th>
                            <button type="button" className={styles.thSort} onClick={() => toggleSort("scheduled_hours")}>
                              Scheduled Hours <ArrowUpDown size={12} />
                            </button>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {filtered.map((item) => (
                          <tr key={`${item.class_id}-${item.subject_id}`}>
                            <td className={styles.cellStrong}>{item.class_name}</td>
                            <td>{item.subject_name || "—"}</td>
                            <td>{item.weekly_periods}</td>
                            <td>{hoursCompact(item.scheduled_hours)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className={styles.totalRow}>
                          <td colSpan={2}>Total</td>
                          <td>{filtered.reduce((sum, item) => sum + (item.weekly_periods || 0), 0)}</td>
                          <td>
                            {hoursCompact(
                              filtered.reduce((sum, item) => sum + (item.scheduled_hours || 0), 0),
                            )}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                  <div className={styles.panelFoot}>
                    <span>
                      <Clock size={13} style={{ verticalAlign: "middle", marginRight: 4 }} />
                      Hours are calculated from recorded period durations. Completed lessons are not tracked.
                    </span>
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </ReportPage>
    </TeacherShell>
  );
}
