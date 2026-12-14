import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Filter,
  Percent,
  Printer,
  RotateCcw,
  Search,
  TrendingUp,
  UserRoundCheck,
  XCircle,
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
  Pagination,
  ReportPage,
  ReportSkeleton,
  SearchBox,
  StatusBadge,
} from "./MyReportUI";
import { DailyAttendanceChart, DonutChart, CHART_COLORS } from "./MyReportCharts";
import {
  dateShort,
  dayName,
  exportCsv,
  exportPdf,
  hoursToClock,
  pairReportQuery,
  percent,
  printPdf,
  reportQueryMatches,
  timeLabel,
} from "./reportUtils";
import styles from "./MyReports.module.css";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const PAGE_SIZE = 10;

function currentYear() {
  return new Date().getFullYear();
}

function currentMonth() {
  return String(new Date().getMonth() + 1);
}

function rangeBounds(range) {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const iso = (date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

  if (range === "this-month") return { date_from: iso(startOfMonth), date_to: iso(endOfMonth) };
  if (range === "last-month") {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0);
    return { date_from: iso(start), date_to: iso(end) };
  }
  if (range === "last-3-months") {
    const start = new Date(now.getFullYear(), now.getMonth() - 2, 1);
    return { date_from: iso(start), date_to: iso(endOfMonth) };
  }
  if (range === "this-year") {
    return { date_from: `${now.getFullYear()}-01-01`, date_to: `${now.getFullYear()}-12-31` };
  }
  return {};
}

function buildParams(draft) {
  // A date-range preset fully defines the period. Sending month/year bounds
  // alongside it makes the endpoint intersect both filters, so "Last month"
  // selected in January would combine January's month with December's bounds
  // and report an empty period.
  if (draft.range) return { ...rangeBounds(draft.range) };
  const params = {};
  if (draft.month) {
    params.year = draft.year || currentYear();
    params.month = `${params.year}-${String(Number(draft.month)).padStart(2, "0")}`;
  } else if (draft.year) {
    params.year = draft.year;
  }
  return params;
}

function periodLabel(draft) {
  if (draft.range) {
    const labels = {
      "this-month": "This Month",
      "last-month": "Last Month",
      "last-3-months": "Last 3 Months",
      "this-year": "This Year",
    };
    return labels[draft.range] || "Selected Period";
  }
  if (draft.month) {
    return `${MONTHS[Number(draft.month) - 1]} ${draft.year || currentYear()}`;
  }
  return draft.year ? `Year ${draft.year}` : "All time";
}

export default function MyReportsAttendance() {
  const showToast = useToast();
  const { schoolName } = useAuth().user || {};
  const initialFilters = { month: currentMonth(), year: String(currentYear()), range: "" };
  const [draft, setDraft] = useState(initialFilters);
  // Filters that are actually in effect. Labels and exports must reflect this
  // snapshot, not `draft`, so typing a new filter without pressing Apply can
  // never describe a period the data does not cover.
  const [applied, setApplied] = useState(initialFilters);
  const [query, setQuery] = useState(() => buildParams(initialFilters));
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const { data, loading, error } = useApi(
    () => reportsApi.myReportAttendance(query),
    [query],
    { clearOnError: true },
  );

  // Pair the loaded data with the query that produced it (see
  // pairReportQuery). Between "Apply" creating a new query object — even when
  // the serialized filters are unchanged — and the matching response arriving,
  // the new period label must not paint with the previous period's rows and
  // exports must stay disabled.
  const [settled, setSettled] = useState({ data: null, query: null });
  if (data !== settled.data) {
    setSettled(pairReportQuery(settled, data, query));
  }
  const dataMatchesQuery = reportQueryMatches(settled, query);

  const summary = data && typeof data === "object" ? data : {};
  const days = useMemo(() => (Array.isArray(summary.days) ? summary.days : []), [summary.days]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return days;
    return days.filter((day) => {
      const haystack = `${dateShort(day.date)} ${dayName(day.date)} ${day.status}`.toLowerCase();
      return haystack.includes(term);
    });
  }, [days, search]);

  useEffect(() => {
    setPage(1);
  }, [search, query]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const activePeriod = periodLabel(applied);

  const donutData = [
    { name: "Present Days", value: summary.present_days || 0, color: CHART_COLORS.teal },
    { name: "Absent Days", value: summary.absent_days || 0, color: CHART_COLORS.red },
    { name: "Approved Leave Days", value: summary.approved_leave_days || 0, color: CHART_COLORS.amber },
  ];
  const donutTotal = donutData.reduce((sum, item) => sum + item.value, 0);

  const exportRows = filtered.map((day) => ({
    date: dateShort(day.date),
    day: dayName(day.date),
    checkIn: timeLabel(day.check_in),
    checkOut: timeLabel(day.check_out),
    hours: hoursToClock(day.working_hours),
    status: day.status,
  }));

  const meta = [
    { label: "Reporting period", value: activePeriod },
    { label: "Attendance", value: percent(summary.attendance_percentage) },
    { label: "Present days", value: summary.present_days ?? 0 },
    { label: "Absent days", value: summary.absent_days ?? 0 },
    { label: "Approved leave days", value: summary.approved_leave_days ?? 0 },
  ];
  const sections = [
    {
      heading: "Attendance details",
      columns: [
        { key: "date", label: "Date" },
        { key: "day", label: "Day" },
        { key: "checkIn", label: "Check-in" },
        { key: "checkOut", label: "Check-out" },
        { key: "hours", label: "Working hours" },
        { key: "status", label: "Status" },
      ],
      rows: exportRows,
    },
  ];

  // Export/print also block while the rendered data does not yet belong to the
  // applied query (e.g. the open popover surviving a keyboard Apply).
  const exportBlocked = Boolean(loading || error || !dataMatchesQuery);
  const showContent = !loading && !error && dataMatchesQuery;

  const handlePdf = async () => {
    if (exportBlocked) return;
    if (!exportRows.length) {
      showToast("No attendance rows to export for the selected period.");
      return;
    }
    try {
      await exportPdf({
        filename: `attendance-report-${query.month || query.year || "all"}.pdf`,
        title: "My Attendance Report",
        subtitle: activePeriod,
        schoolName,
        meta,
        sections,
      });
      showToast("Attendance PDF downloaded.");
    } catch {
      showToast("Could not export the PDF. Please try again.");
    }
  };

  const handleExcel = () => {
    if (exportBlocked) return;
    if (!exportRows.length) {
      showToast("No attendance rows to export for the selected period.");
      return;
    }
    exportCsv(
      `attendance-report-${query.month || query.year || "all"}.csv`,
      [
        { key: "date", label: "Date" },
        { key: "day", label: "Day" },
        { key: "checkIn", label: "Check-in" },
        { key: "checkOut", label: "Check-out" },
        { key: "hours", label: "Working hours" },
        { key: "status", label: "Status" },
      ],
      exportRows,
    );
    showToast("Attendance Excel (CSV) downloaded.");
  };

  const handlePrint = async () => {
    if (exportBlocked) return;
    if (!exportRows.length) {
      showToast("No attendance rows to print for the selected period.");
      return;
    }
    try {
      await printPdf({
        title: "My Attendance Report",
        subtitle: activePeriod,
        schoolName,
        meta,
        sections,
      });
    } catch {
      showToast("Could not open the print window.");
    }
  };

  const applyFilters = () => {
    setApplied(draft);
    setQuery(buildParams(draft));
  };

  const resetFilters = () => {
    const fresh = { month: currentMonth(), year: String(currentYear()), range: "" };
    setDraft(fresh);
    setApplied(fresh);
    setQuery(buildParams(fresh));
    setSearch("");
  };

  return (
    <TeacherShell>
      <ReportPage
        title="My Attendance Report"
        subtitle="View your personal staff attendance records, working days and attendance summary."
        icon={CalendarDays}
        actions={
          <>
            <ExportMenu onPdf={handlePdf} onExcel={handleExcel} onPrint={handlePrint} disabled={exportBlocked} />
            <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={handlePrint} disabled={exportBlocked}>
              <Printer size={15} /> Print Report
            </button>
          </>
        }
      >
        <div className={styles.toolbar}>
          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="att-month">Month</label>
            <div className={styles.selectWrap}>
              <CalendarDays className={styles.selectIcon} size={15} />
              <select
                id="att-month"
                className={styles.select}
                value={draft.month}
                onChange={(event) => setDraft((prev) => ({ ...prev, month: event.target.value }))}
              >
                <option value="">All Months</option>
                {MONTHS.map((label, index) => (
                  <option key={label} value={String(index + 1)}>{label}</option>
                ))}
              </select>
              <ChevronDown className={styles.selectChevron} size={15} />
            </div>
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="att-year">Year</label>
            <div className={styles.selectWrap}>
              <CalendarDays className={styles.selectIcon} size={15} />
              <select
                id="att-year"
                className={styles.select}
                value={draft.year}
                onChange={(event) => setDraft((prev) => ({ ...prev, year: event.target.value }))}
              >
                {[0, 1, 2, 3, 4].map((offset) => {
                  const year = currentYear() - offset;
                  return <option key={year} value={String(year)}>{year}</option>;
                })}
              </select>
              <ChevronDown className={styles.selectChevron} size={15} />
            </div>
          </div>

          <div className={`${styles.field} ${styles.fieldGrow}`}>
            <label className={styles.fieldLabel} htmlFor="att-range">Date Range</label>
            <div className={styles.selectWrap}>
              <CalendarDays className={styles.selectIcon} size={15} />
              <select
                id="att-range"
                className={styles.select}
                value={draft.range}
                onChange={(event) => setDraft((prev) => ({ ...prev, range: event.target.value }))}
              >
                <option value="">All dates</option>
                <option value="this-month">This month</option>
                <option value="last-month">Last month</option>
                <option value="last-3-months">Last 3 months</option>
                <option value="this-year">This year</option>
              </select>
              <ChevronDown className={styles.selectChevron} size={15} />
            </div>
          </div>

          <div className={styles.toolbarActions}>
            <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={applyFilters}>
              <Filter size={15} /> Apply Filters
            </button>
            <button type="button" className={styles.btn} onClick={resetFilters}>
              <RotateCcw size={15} /> Reset
            </button>
          </div>
        </div>

        {!error && !showContent && <ReportSkeleton kpis={5} />}

        {error && <ErrorState message={error} />}

        {showContent && (
          <>
            <div className={`${styles.kpiGrid} ${styles.kpiGrid5}`}>
              <Kpi icon={CalendarDays} label="Total Working Days" value={summary.total_working_days ?? 0} meta={activePeriod} tone="blue" />
              <Kpi icon={CheckCircle2} label="Present Days" value={summary.present_days ?? 0} tone="green" />
              <Kpi icon={XCircle} label="Absent Days" value={summary.absent_days ?? 0} tone="red" />
              <Kpi icon={CalendarDays} label="Approved Leave Days" value={summary.approved_leave_days ?? 0} tone="amber" />
              <Kpi icon={Percent} label="Attendance Percentage" value={percent(summary.attendance_percentage)} tone="teal" />
            </div>

            <div className={styles.panelGridEven}>
              <Panel
                icon={TrendingUp}
                title="Attendance Trend"
                subtitle={`Your daily attendance status for ${activePeriod}.`}
              >
                <div className={styles.chartBox}>
                  <DailyAttendanceChart days={days} height={248} />
                </div>
                <div className={styles.panelFoot} style={{ justifyContent: "center", gap: "1rem" }}>
                  <span className={styles.legendLabel}>
                    <span className={styles.legendDot} style={{ background: CHART_COLORS.teal }} /> Present
                  </span>
                  <span className={styles.legendLabel}>
                    <span className={styles.legendDot} style={{ background: CHART_COLORS.red }} /> Absent
                  </span>
                  <span className={styles.legendLabel}>
                    <span className={styles.legendDot} style={{ background: CHART_COLORS.amber }} /> Leave
                  </span>
                </div>
              </Panel>

              <Panel icon={UserRoundCheck} title="Attendance Summary">
                <div className={styles.donutSplit}>
                  <DonutChart
                    data={donutData}
                    height={190}
                    centerValue={percent(summary.attendance_percentage)}
                    centerLabel="Attendance"
                  />
                  <div className={styles.legend}>
                    {donutData.map((item) => (
                      <div key={item.name} className={styles.legendRow}>
                        <span className={styles.legendLabel}>
                          <span className={styles.legendDot} style={{ background: item.color }} />
                          {item.name}
                        </span>
                        <span className={styles.legendValue}>
                          {item.value}
                          {donutTotal ? ` (${Math.round((item.value / donutTotal) * 100)}%)` : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className={styles.panelFoot}>
                  <span>Total Working Days</span>
                  <span className={styles.cellStrong}>{summary.total_working_days ?? 0}</span>
                </div>
              </Panel>
            </div>

            <section className={styles.tableCard}>
              <header className={styles.tableHead}>
                <div className={styles.tableHeadMain}>
                  <span className={styles.panelIcon}>
                    <CalendarDays size={16} />
                  </span>
                  <div>
                    <h2 className={styles.tableTitle}>Attendance Details</h2>
                    <p className={styles.tableSub}>
                      Your daily check-in, check-out and working hours for the selected period.
                    </p>
                  </div>
                </div>
                <SearchBox value={search} onChange={setSearch} placeholder="Search by date or status..." />
              </header>

              {days.length === 0 ? (
                <EmptyReport
                  icon={CalendarDays}
                  title="No attendance records"
                  description="There are no attendance rows for the selected period. Holidays and weekly offs are not treated as absences."
                />
              ) : filtered.length === 0 ? (
                <EmptyReport
                  icon={Search}
                  title="No matching rows"
                  description="No attendance record matches your search. Try a different date or status."
                />
              ) : (
                <>
                  <div className={styles.tableScroll}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Day</th>
                          <th>Check-in</th>
                          <th>Check-out</th>
                          <th>Working Hours</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pageRows.map((day) => (
                          <tr key={day.date}>
                            <td className={styles.cellStrong}>{dateShort(day.date)}</td>
                            <td className={styles.cellMuted}>{dayName(day.date)}</td>
                            <td>{timeLabel(day.check_in)}</td>
                            <td>{timeLabel(day.check_out)}</td>
                            <td>{hoursToClock(day.working_hours)}</td>
                            <td><StatusBadge status={day.status} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    page={currentPage}
                    pageCount={pageCount}
                    total={filtered.length}
                    pageSize={PAGE_SIZE}
                    onPage={setPage}
                  />
                </>
              )}
            </section>
          </>
        )}
      </ReportPage>
    </TeacherShell>
  );
}
