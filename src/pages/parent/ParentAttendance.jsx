import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CalendarX2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Info,
  Search,
  TrendingUp,
  X,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import PageHeader from "../../components/ui/PageHeader";
import Card from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import Select from "../../components/ui/Select";
import DatePicker from "../../components/ui/DatePicker";
import EmptyState from "../../components/ui/EmptyState";
import { ErrorBanner, Pill, Spinner } from "../../components/ui/Primitives";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import { useParentContext } from "../../context/ParentContext";
import { useApi } from "../../hooks/useApi";
import * as attendanceApi from "../../api/attendance";
import * as leaveApi from "../../api/leave";
import * as academicsApi from "../../api/academics";
import { localDateKey, toLocalDate } from "../../utils/parentDashboard";
import { downloadAttendanceReport } from "../../utils/attendanceReportPdf";
import styles from "./ParentAttendance.module.css";

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const STATUS = {
  Present: { tone: "ok", dotClass: "calendarStatusPresent", legendClass: "legendPresent" },
  Absent: { tone: "warn", dotClass: "calendarStatusAbsent", legendClass: "legendAbsent" },
  "Half Day": { tone: "info", dotClass: "calendarStatusHalfDay", legendClass: "legendHalfDay" },
  Leave: { tone: "info", dotClass: "calendarStatusLeave", legendClass: "legendLeave" },
  "Not Marked": { tone: "mute", dotClass: "calendarStatusNotMarked", legendClass: "legendNotMarked" },
};

const STATUS_FILTERS = ["Present", "Absent", "Half Day", "Leave"];

const CHART_COLORS = {
  Present: "var(--attendance-color-chart-present)",
  Absent: "var(--attendance-color-chart-absent)",
  "Half Day": "var(--attendance-color-chart-halfday)",
  Leave: "var(--attendance-color-chart-leave)",
};

function normalizeStatus(status) {
  const value = String(status || "").toLowerCase();
  if (value === "present") return "Present";
  if (value === "absent") return "Absent";
  if (value === "half day" || value === "half_day" || value === "halfday") return "Half Day";
  if (value === "leave" || value === "on_leave" || value === "on leave") return "Leave";
  return null;
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function isWeekend(date) {
  const day = date.getDay();
  return day === 0 || day === 6;
}

function keyToDate(key) {
  return toLocalDate(key);
}

function monthLabel(key) {
  const [year, month] = String(key).split("-");
  const index = Number(month) - 1;
  return `${MONTHS[index] || month} ${year}`;
}

function holidayRange(holiday) {
  const start = holiday?.start_date || holiday?.holiday_date || holiday?.date || null;
  if (!start) return null;
  return { start, end: holiday?.end_date || start };
}

function buildHolidayMap(holidays) {
  const map = new Map();
  for (const holiday of holidays || []) {
    const range = holidayRange(holiday);
    if (!range) continue;
    let cursor = toLocalDate(range.start);
    const last = toLocalDate(range.end);
    if (Number.isNaN(cursor.getTime()) || Number.isNaN(last.getTime())) continue;
    while (cursor <= last) {
      map.set(localDateKey(cursor), holiday);
      cursor = addDays(cursor, 1);
    }
  }
  return map;
}

function buildLeaveMap(leaves) {
  const map = new Map();
  for (const leave of leaves || []) {
    if (!leave?.from_date || !leave?.to_date) continue;
    let cursor = toLocalDate(leave.from_date);
    const last = toLocalDate(leave.to_date);
    if (Number.isNaN(cursor.getTime()) || Number.isNaN(last.getTime())) continue;
    while (cursor <= last) {
      map.set(localDateKey(cursor), leave);
      cursor = addDays(cursor, 1);
    }
  }
  return map;
}

function buildMonthGrid(year, month) {
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const days = [];
  let cursor = addDays(first, -first.getDay());
  while (cursor <= last) {
    days.push(new Date(cursor));
    cursor = addDays(cursor, 1);
  }
  while (days.length % 7 !== 0) {
    days.push(new Date(cursor));
    cursor = addDays(cursor, 1);
  }
  return days;
}

function insightIcon(kind) {
  if (kind === "good") return CheckCircle2;
  if (kind === "warn") return AlertTriangle;
  if (kind === "trend") return TrendingUp;
  return Info;
}

function StatusPill({ status }) {
  const config = STATUS[status] || STATUS["Not Marked"];
  return <Pill tone={config.tone}>{status}</Pill>;
}

export default function ParentAttendance() {
  const { selectedChild } = useParentContext();

  const [yearId, setYearId] = useState("");
  const [calYear, setCalYear] = useState(() => new Date().getFullYear());
  const [calMonth, setCalMonth] = useState(() => new Date().getMonth());
  const [selectedKey, setSelectedKey] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [filters, setFilters] = useState({
    from: "",
    to: "",
    month: "all",
    status: "all",
    search: "",
  });

  const yearsQuery = useApi(() => academicsApi.listAcademicYears(), []);
  const years = useMemo(() => yearsQuery.data || [], [yearsQuery.data]);

  const currentYear = useMemo(() => {
    if (!years.length) return null;
    return years.find((year) => String(year.year_id) === String(yearId))
      || years.find((year) => year.is_active)
      || years[0];
  }, [years, yearId]);

  useEffect(() => {
    if (!years.length) return;
    const known = years.some((year) => String(year.year_id) === String(yearId));
    if (known) return;
    const preferred = years.find((year) => year.is_active) || years[0];
    setYearId(String(preferred.year_id));
  }, [years, yearId]);

  useEffect(() => {
    if (!currentYear?.start_date) return;
    const today = toLocalDate(new Date());
    const start = toLocalDate(currentYear.start_date);
    const end = toLocalDate(currentYear.end_date || currentYear.start_date);
    const focus = today >= start && today <= end ? today : start;
    if (Number.isNaN(focus.getTime())) return;
    setCalYear(focus.getFullYear());
    setCalMonth(focus.getMonth());
  }, [currentYear?.year_id, currentYear?.start_date, currentYear?.end_date]);

  // A filter chosen in one academic year should not silently hide every row
  // after the year changes, so clear the table view when the year moves.
  useEffect(() => {
    setFilters({ from: "", to: "", month: "all", status: "all", search: "" });
  }, [currentYear?.year_id]);

  const attendanceQuery = useApi(
    () => {
      if (!selectedChild) return Promise.resolve([]);
      return attendanceApi.getAttendance(
        selectedChild.student_id,
        currentYear?.start_date || undefined,
        currentYear?.end_date || undefined
      );
    },
    [selectedChild?.student_id, currentYear?.year_id, currentYear?.start_date, currentYear?.end_date]
  );
  const attendanceRows = useMemo(() => attendanceQuery.data || [], [attendanceQuery.data]);

  const holidaysQuery = useApi(() => academicsApi.listHolidays(), []);
  const holidayMap = useMemo(
    () => buildHolidayMap(holidaysQuery.data || []),
    [holidaysQuery.data]
  );

  const leaveQuery = useApi(
    () => (selectedChild ? leaveApi.listMine() : Promise.resolve([])),
    [selectedChild?.student_id]
  );
  const childLeaves = useMemo(
    () =>
      (leaveQuery.data || []).filter(
        (leave) =>
          leave.status === "Approved" &&
          (!selectedChild?.name || leave.requester_name === selectedChild.name)
      ),
    [leaveQuery.data, selectedChild?.name]
  );
  const leaveMap = useMemo(() => buildLeaveMap(childLeaves), [childLeaves]);

  const attendanceByDate = useMemo(() => {
    const map = new Map();
    for (const row of attendanceRows) {
      const key = localDateKey(row.date);
      if (!key || map.has(key)) continue;
      map.set(key, row);
    }
    return map;
  }, [attendanceRows]);

  const inYear = useCallback(
    (key) => {
      if (!currentYear?.start_date || !currentYear?.end_date) return true;
      return key >= currentYear.start_date && key <= currentYear.end_date;
    },
    [currentYear?.start_date, currentYear?.end_date]
  );

  const statusForDate = useCallback(
    (date) => {
      const key = localDateKey(date);
      if (holidayMap.has(key)) return "Holiday";
      if (leaveMap.has(key)) return "Leave";
      const record = attendanceByDate.get(key);
      const status = normalizeStatus(record?.status);
      if (status) return status;
      const today = toLocalDate(new Date());
      if (date > today) return "Future";
      if (isWeekend(date)) return "Weekend";
      return "Not Marked";
    },
    [attendanceByDate, holidayMap, leaveMap]
  );

  const summary = useMemo(() => {
    let present = 0;
    let absent = 0;
    let halfDays = 0;
    for (const row of attendanceRows) {
      const status = normalizeStatus(row.status);
      if (status === "Present") present += 1;
      else if (status === "Absent") absent += 1;
      else if (status === "Half Day") halfDays += 1;
    }

    let leaveDays = 0;
    for (const key of leaveMap.keys()) {
      if (!inYear(key)) continue;
      if (holidayMap.has(key)) continue;
      if (isWeekend(keyToDate(key))) continue;
      leaveDays += 1;
    }

    const markedDays = present + absent + halfDays;
    const percentage = markedDays
      ? Math.round(((present + halfDays * 0.5) / markedDays) * 100)
      : null;

    let workingDays = 0;
    if (currentYear?.start_date) {
      const start = toLocalDate(currentYear.start_date);
      const end = toLocalDate(currentYear.end_date || currentYear.start_date);
      const today = toLocalDate(new Date());
      const limit = end < today ? end : today;
      let cursor = new Date(start);
      while (cursor <= limit) {
        const key = localDateKey(cursor);
        if (!isWeekend(cursor) && !holidayMap.has(key)) workingDays += 1;
        cursor = addDays(cursor, 1);
      }
    }

    return {
      present,
      absent,
      halfDays,
      leaveDays,
      markedDays,
      percentage,
      workingDays,
    };
  }, [attendanceRows, leaveMap, holidayMap, currentYear, inYear]);

  const monthKeys = useMemo(() => {
    const keys = new Set();
    for (const row of attendanceRows) {
      const key = localDateKey(row.date);
      if (key) keys.add(key.slice(0, 7));
    }
    for (const key of leaveMap.keys()) {
      if (inYear(key)) keys.add(key.slice(0, 7));
    }
    return [...keys].sort();
  }, [attendanceRows, leaveMap, inYear]);

  const monthlyData = useMemo(() => {
    return monthKeys.map((key) => {
      let present = 0;
      let absent = 0;
      let halfDays = 0;
      let leaveDays = 0;
      for (const row of attendanceRows) {
        if (!localDateKey(row.date).startsWith(key)) continue;
        const status = normalizeStatus(row.status);
        if (status === "Present") present += 1;
        else if (status === "Absent") absent += 1;
        else if (status === "Half Day") halfDays += 1;
      }
      for (const leaveKey of leaveMap.keys()) {
        if (!leaveKey.startsWith(key)) continue;
        if (holidayMap.has(leaveKey)) continue;
        if (isWeekend(keyToDate(leaveKey))) continue;
        leaveDays += 1;
      }
      const markedDays = present + absent + halfDays;
      return {
        key,
        label: monthLabel(key),
        present,
        absent,
        halfDays,
        leaveDays,
        markedDays,
        percentage: markedDays
          ? Math.round(((present + halfDays * 0.5) / markedDays) * 100)
          : null,
      };
    });
  }, [monthKeys, attendanceRows, leaveMap, holidayMap]);

  const chartMonths = useMemo(
    () => monthlyData.filter((month) => month.markedDays > 0),
    [monthlyData]
  );

  const distribution = useMemo(() => {
    return [
      { name: "Present", value: summary.present },
      { name: "Absent", value: summary.absent },
      { name: "Half Day", value: summary.halfDays },
      { name: "Leave", value: summary.leaveDays },
    ].filter((slice) => slice.value > 0);
  }, [summary]);

  const historyRows = useMemo(() => {
    const rows = [];
    for (const [key, row] of attendanceByDate.entries()) {
      if (!inYear(key)) continue;
      const status = normalizeStatus(row.status) || "Not Marked";
      rows.push({
        id: `attendance-${row.attendance_id ?? key}`,
        date: key,
        day: WEEKDAYS[keyToDate(key).getDay()],
        status,
      });
    }
    for (const [key, leave] of leaveMap.entries()) {
      if (!inYear(key) || attendanceByDate.has(key)) continue;
      if (holidayMap.has(key) || isWeekend(keyToDate(key))) continue;
      rows.push({
        id: `leave-${leave.leave_id ?? key}`,
        date: key,
        day: WEEKDAYS[keyToDate(key).getDay()],
        status: "Leave",
      });
    }
    rows.sort((a, b) => b.date.localeCompare(a.date));
    return rows;
  }, [attendanceByDate, leaveMap, holidayMap, inYear]);

  const filteredRows = useMemo(() => {
    const query = filters.search.trim().toLowerCase();
    return historyRows.filter((row) => {
      if (filters.from && row.date < filters.from) return false;
      if (filters.to && row.date > filters.to) return false;
      if (filters.month !== "all" && !row.date.startsWith(filters.month)) return false;
      if (filters.status !== "all" && row.status !== filters.status) return false;
      if (query) {
        const haystack = `${row.date} ${row.day} ${row.status}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [historyRows, filters]);

  const pager = usePagination(filteredRows);

  const calendarDays = useMemo(() => {
    const today = toLocalDate(new Date());
    return buildMonthGrid(calYear, calMonth).map((date) => {
      const key = localDateKey(date);
      const status = statusForDate(date);
      return {
        key,
        date,
        dayNumber: date.getDate(),
        inMonth: date.getMonth() === calMonth,
        isToday: key === localDateKey(today),
        isFuture: date > today,
        isHoliday: status === "Holiday",
        status,
      };
    });
  }, [calYear, calMonth, statusForDate]);

  const selectedInfo = useMemo(() => {
    if (!selectedKey) return null;
    const date = keyToDate(selectedKey);
    const status = statusForDate(date);
    return {
      key: selectedKey,
      date,
      status,
      holiday: holidayMap.get(selectedKey) || null,
      leave: leaveMap.get(selectedKey) || null,
      record: attendanceByDate.get(selectedKey) || null,
    };
  }, [selectedKey, statusForDate, holidayMap, leaveMap, attendanceByDate]);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  const insights = useMemo(() => {
    const items = [];
    if (summary.percentage === null) {
      items.push({
        kind: "info",
        title: "No attendance marked yet",
        detail: "Records will appear here once the school marks this child's register.",
      });
    } else if (summary.percentage < 75) {
      items.push({
        kind: "warn",
        title: "Attendance below 75%",
        detail: `Currently at ${summary.percentage}%. Consider speaking with the class teacher about missed days.`,
      });
    } else if (summary.percentage >= 90) {
      items.push({
        kind: "good",
        title: "Excellent attendance",
        detail: `Currently at ${summary.percentage}%. This is a strong, consistent record.`,
      });
    } else {
      items.push({
        kind: "good",
        title: "Attendance is on track",
        detail: `Currently at ${summary.percentage}%, which meets the recommended 75% mark.`,
      });
    }

    if (summary.absent > 0) {
      items.push({
        kind: "info",
        title: `${summary.absent} absent ${summary.absent === 1 ? "day" : "days"} recorded`,
        detail: "Only school days with a marked register are counted, never holidays or future dates.",
      });
    }

    if (summary.leaveDays > 0) {
      items.push({
        kind: "info",
        title: `${summary.leaveDays} approved leave ${summary.leaveDays === 1 ? "day" : "days"}`,
        detail: "Approved leave is shown separately and is not treated as an absence.",
      });
    }

    const best = chartMonths.reduce(
      (top, month) => (top === null || month.percentage > top.percentage ? month : top),
      null
    );
    if (best && best.percentage !== null) {
      items.push({
        kind: "trend",
        title: `Best month: ${best.label}`,
        detail: `${best.percentage}% attendance across ${best.markedDays} marked ${best.markedDays === 1 ? "day" : "days"}.`,
      });
    }

    return items;
  }, [summary, chartMonths]);

  const goToPreviousMonth = () => {
    if (calMonth === 0) {
      setCalMonth(11);
      setCalYear((year) => year - 1);
    } else {
      setCalMonth((month) => month - 1);
    }
  };

  const goToNextMonth = () => {
    if (calMonth === 11) {
      setCalMonth(0);
      setCalYear((year) => year + 1);
    } else {
      setCalMonth((month) => month + 1);
    }
  };

  const openDay = (day) => {
    if (!day.inMonth) return;
    setSelectedKey(day.key);
    setDrawerOpen(true);
  };

  const updateFilter = (patch) => setFilters((current) => ({ ...current, ...patch }));

  const handleExport = useCallback(() => {
    if (!selectedChild) return;
    downloadAttendanceReport(
      {
        child: selectedChild,
        year: currentYear,
        summary,
        months: monthlyData.filter((month) => month.markedDays > 0 || month.leaveDays > 0),
        records: historyRows,
      },
      { schoolName: selectedChild.school_name || "School" }
    );
  }, [selectedChild, currentYear, summary, monthlyData, historyRows]);

  const loading = yearsQuery.loading || attendanceQuery.loading;
  const error = yearsQuery.error || attendanceQuery.error;
  const monthOptions = useMemo(
    () => [...new Set(monthlyData.map((month) => month.key))].sort(),
    [monthlyData]
  );

  if (!selectedChild) {
    return (
      <div className={styles.page}>
        <PageHeader
          title="Attendance"
          subtitle="Select a child to view their attendance record"
        />
        <Card className={styles.emptyCard}>
          <EmptyState>Choose a child from the header to see attendance.</EmptyState>
        </Card>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <PageHeader
        title="Attendance"
        subtitle={`${selectedChild.name}'s attendance record for the academic year`}
        action={
          <div className={styles.headerControls}>
            <div className={styles.headerField}>
              <label className={styles.headerLabel} htmlFor="attendance-year">Academic year</label>
              <Select
                id="attendance-year"
                className={styles.headerSelect}
                value={yearId}
                onChange={(event) => setYearId(event.target.value)}
                disabled={!years.length}
              >
                {years.map((year) => (
                  <option key={year.year_id} value={String(year.year_id)}>
                    {year.name || `${year.start_date?.slice(0, 4)} – ${year.end_date?.slice(0, 4)}`}
                  </option>
                ))}
              </Select>
            </div>
            <Button variant="outline" onClick={handleExport} disabled={!historyRows.length}>
              <Download size={16} aria-hidden="true" />
              Export PDF
            </Button>
          </div>
        }
      />

      {loading ? <Spinner /> : null}
      <ErrorBanner message={error} />

      {!loading && !error ? (
        <>
          <div className={styles.summaryGrid}>
            <Card className={`${styles.summaryCard} ${styles.summaryCardPresent}`}>
              <div className={styles.summaryCardTitle}>
                <span className={styles.summaryCardIcon}>
                  <CalendarCheck2 size={18} aria-hidden="true" />
                </span>
                Attendance percentage
              </div>
              <div className={styles.summaryCardValue}>
                {summary.percentage === null ? "—" : `${summary.percentage}%`}
              </div>
              <div className={styles.summaryCardDetail}>
                Based on {summary.markedDays} marked {summary.markedDays === 1 ? "day" : "days"}
              </div>
            </Card>

            <Card className={`${styles.summaryCard} ${styles.summaryCardPresent}`}>
              <div className={styles.summaryCardTitle}>
                <span className={styles.summaryCardIcon}>
                  <CheckCircle2 size={18} aria-hidden="true" />
                </span>
                Present days
              </div>
              <div className={styles.summaryCardValue}>{summary.present}</div>
              <div className={styles.summaryCardDetail}>Marked present</div>
            </Card>

            <Card className={`${styles.summaryCard} ${styles.summaryCardAbsent}`}>
              <div className={styles.summaryCardTitle}>
                <span className={styles.summaryCardIcon}>
                  <CalendarX2 size={18} aria-hidden="true" />
                </span>
                Absent days
              </div>
              <div className={styles.summaryCardValue}>{summary.absent}</div>
              <div className={styles.summaryCardDetail}>Marked absent</div>
            </Card>

            <Card className={`${styles.summaryCard} ${styles.summaryCardLeave}`}>
              <div className={styles.summaryCardTitle}>
                <span className={styles.summaryCardIcon}>
                  <CalendarClock size={18} aria-hidden="true" />
                </span>
                Leave days
              </div>
              <div className={styles.summaryCardValue}>{summary.leaveDays}</div>
              <div className={styles.summaryCardDetail}>Approved leave</div>
            </Card>

            <Card className={`${styles.summaryCard} ${styles.summaryCardNeutral}`}>
              <div className={styles.summaryCardTitle}>
                <span className={styles.summaryCardIcon}>
                  <CalendarDays size={18} aria-hidden="true" />
                </span>
                Total working days
              </div>
              <div className={styles.summaryCardValue}>{summary.workingDays}</div>
              <div className={styles.summaryCardDetail}>School days elapsed, excluding holidays</div>
            </Card>
          </div>

          <Card className={styles.calendarCard}>
            <div className={styles.calendarHeader}>
              <div>
                <h2 className={styles.calendarTitle}>{monthLabel(`${calYear}-${String(calMonth + 1).padStart(2, "0")}`)}</h2>
                <p className={styles.calendarSubtitle}>
                  Tap a date to see the register entry for that day
                </p>
              </div>
              <div className={styles.calendarNav}>
                <Button
                  variant="subtle"
                  className={styles.calendarNavButton}
                  onClick={goToPreviousMonth}
                  aria-label="Previous month"
                >
                  <ChevronLeft size={18} aria-hidden="true" />
                </Button>
                <Button
                  variant="subtle"
                  className={styles.calendarNavButton}
                  onClick={goToNextMonth}
                  aria-label="Next month"
                >
                  <ChevronRight size={18} aria-hidden="true" />
                </Button>
              </div>
            </div>

            <div className={styles.calendarDayNames} aria-hidden="true">
              {WEEKDAYS.map((day) => (
                <span key={day} className={styles.calendarDayName}>{day}</span>
              ))}
            </div>

            <div className={styles.calendarGrid}>
              {calendarDays.map((day) => {
                const classes = [
                  styles.calendarDay,
                  !day.inMonth ? styles.calendarDayOutside : "",
                  day.isToday ? styles.calendarDayToday : "",
                  day.isHoliday ? styles.calendarDayHoliday : "",
                  day.isFuture && !day.isHoliday ? styles.calendarDayFuture : "",
                  selectedKey === day.key && drawerOpen ? styles.calendarDaySelected : "",
                ].filter(Boolean).join(" ");

                const statusConfig = STATUS[day.status] || null;
                const showDot = Boolean(statusConfig) && day.status !== "Future" && day.status !== "Weekend";

                return (
                  <button
                    key={day.key}
                    type="button"
                    className={classes}
                    onClick={() => openDay(day)}
                    disabled={!day.inMonth}
                    aria-label={`${day.key}: ${day.status}`}
                    aria-pressed={selectedKey === day.key && drawerOpen}
                  >
                    <span className={styles.calendarDayNumber}>{day.dayNumber}</span>
                    {showDot ? (
                      <span
                        className={`${styles.calendarStatusDot} ${styles[statusConfig.dotClass]}`}
                        aria-hidden="true"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div className={styles.legend}>
              {Object.keys(STATUS).map((status) => (
                <span key={status} className={styles.legendItem}>
                  <span className={`${styles.legendDot} ${styles[STATUS[status].legendClass]}`} aria-hidden="true" />
                  {status}
                </span>
              ))}
              <span className={styles.legendItem}>
                <span className={`${styles.legendDot} ${styles.legendHoliday}`} aria-hidden="true" />
                Holiday
              </span>
            </div>
          </Card>

          <Card className={styles.sectionCard}>
            <div className={styles.sectionHeader}>
              <div>
                <h2 className={styles.sectionTitle}>Attendance history</h2>
                <p className={styles.sectionSubtitle}>
                  {filteredRows.length} {filteredRows.length === 1 ? "record" : "records"} in this view
                </p>
              </div>
            </div>

            <div className={styles.filterRow}>
              <div className={styles.filterField}>
                <label className={styles.filterLabel} htmlFor="attendance-from">From</label>
                <DatePicker
                  id="attendance-from"
                  type="date"
                  value={filters.from}
                  onChange={(event) => updateFilter({ from: event.target.value })}
                />
              </div>
              <div className={styles.filterField}>
                <label className={styles.filterLabel} htmlFor="attendance-to">To</label>
                <DatePicker
                  id="attendance-to"
                  type="date"
                  value={filters.to}
                  onChange={(event) => updateFilter({ to: event.target.value })}
                />
              </div>
              <div className={styles.filterField}>
                <label className={styles.filterLabel} htmlFor="attendance-month">Month</label>
                <Select
                  id="attendance-month"
                  value={filters.month}
                  onChange={(event) => updateFilter({ month: event.target.value })}
                >
                  <option value="all">All months</option>
                  {monthOptions.map((key) => (
                    <option key={key} value={key}>{monthLabel(key)}</option>
                  ))}
                </Select>
              </div>
              <div className={styles.filterField}>
                <label className={styles.filterLabel} htmlFor="attendance-status">Status</label>
                <Select
                  id="attendance-status"
                  value={filters.status}
                  onChange={(event) => updateFilter({ status: event.target.value })}
                >
                  <option value="all">All statuses</option>
                  {STATUS_FILTERS.map((status) => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </Select>
              </div>
              <div className={`${styles.filterField} ${styles.filterSearch}`}>
                <label className={styles.filterLabel} htmlFor="attendance-search">Search</label>
                <span className={styles.searchWrap}>
                  <Search size={16} className={styles.searchIcon} aria-hidden="true" />
                  <input
                    id="attendance-search"
                    type="search"
                    className={styles.searchInput}
                    placeholder="Date, day or status"
                    value={filters.search}
                    onChange={(event) => updateFilter({ search: event.target.value })}
                  />
                </span>
              </div>
            </div>

            <div className={styles.tableContainer}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Day</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {pager.pageItems.length === 0 ? (
                    <tr>
                      <td colSpan={3} className={styles.textCenter}>
                        No attendance records match these filters.
                      </td>
                    </tr>
                  ) : (
                    pager.pageItems.map((row) => (
                      <tr key={row.id}>
                        <td className={styles.tableDate}>{row.date}</td>
                        <td className={styles.tableDay}>{row.day}</td>
                        <td><StatusPill status={row.status} /></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <Pagination {...pager} />
          </Card>

          <section className={styles.trendsSection} aria-labelledby="attendance-trends-heading">
            <h2 className={styles.sectionHeading} id="attendance-trends-heading">Attendance trends</h2>
            <div className={styles.trendsGrid}>
              <Card className={styles.chartCard}>
                <h3 className={styles.chartTitle}>Monthly attendance percentage</h3>
                {chartMonths.length ? (
                  <ResponsiveContainer width="100%" height={220}>
                    <AreaChart data={chartMonths} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="attendanceArea" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--attendance-color-chart-present)" stopOpacity={0.28} />
                          <stop offset="100%" stopColor="var(--attendance-color-chart-present)" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                      <XAxis dataKey="label" tick={{ fill: "var(--color-text-muted)" }} />
                      <YAxis domain={[0, 100]} tickFormatter={(value) => `${value}%`} tick={{ fill: "var(--color-text-muted)" }} />
                      <Tooltip formatter={(value) => [`${value}%`, "Attendance"]} />
                      <Area
                        type="monotone"
                        dataKey="percentage"
                        name="Attendance"
                        stroke="var(--attendance-color-chart-present)"
                        fill="url(#attendanceArea)"
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <p className={`${styles.textCenter} ${styles.textMuted}`}>
                    No marked attendance to chart for this period.
                  </p>
                )}
              </Card>

              <Card className={styles.chartCard}>
                <h3 className={styles.chartTitle}>Attendance distribution</h3>
                {distribution.length ? (
                  <>
                    <ResponsiveContainer width="100%" height={220}>
                      <PieChart>
                        <Pie
                          data={distribution}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={54}
                          outerRadius={82}
                          paddingAngle={2}
                          label={({ name, percent }) => `${name} ${Math.round(percent * 100)}%`}
                        >
                          {distribution.map((slice) => (
                            <Cell key={slice.name} fill={CHART_COLORS[slice.name]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value, name) => [`${value} ${value === 1 ? "day" : "days"}`, name]} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className={styles.chartLegend}>
                      {distribution.map((slice) => (
                        <span key={slice.name} className={styles.chartLegendItem}>
                          <span
                            className={styles.chartLegendDot}
                            data-tone={slice.name}
                            aria-hidden="true"
                          />
                          {slice.name}: {slice.value}
                        </span>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className={`${styles.textCenter} ${styles.textMuted}`}>
                    No attendance data to summarise yet.
                  </p>
                )}
              </Card>
            </div>
          </section>

          <Card className={styles.insightsCard}>
            <h2 className={styles.insightsTitle}>Insights</h2>
            <div className={styles.insightList}>
              {insights.map((insight) => {
                const Icon = insightIcon(insight.kind);
                return (
                  <div key={insight.title} className={styles.insightItem}>
                    <span className={`${styles.insightIcon} ${styles[`insightIcon${insight.kind}`]}`}>
                      <Icon size={18} aria-hidden="true" />
                    </span>
                    <div className={styles.insightBody}>
                      <p className={styles.insightTitle}>{insight.title}</p>
                      <p className={styles.insightDetail}>{insight.detail}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </>
      ) : null}

      {drawerOpen && selectedInfo ? (
        <div
          className={styles.drawerOverlay}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDrawerOpen(false);
          }}
        >
          <div
            className={styles.drawerPanel}
            role="dialog"
            aria-modal="true"
            aria-label={`Attendance for ${selectedInfo.key}`}
          >
            <header className={styles.drawerHeader}>
              <div>
                <h2 className={styles.drawerTitle}>{selectedInfo.key}</h2>
                <p className={styles.drawerSubtitle}>
                  {selectedInfo.date.toLocaleDateString("en-GB", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </p>
              </div>
              <button
                type="button"
                className={styles.drawerClose}
                onClick={() => setDrawerOpen(false)}
                aria-label="Close day details"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </header>

            <div className={styles.drawerBody}>
              <div className={styles.drawerField}>
                <span className={styles.drawerLabel}>Status</span>
                <span className={styles.drawerStatus}>
                  <StatusPill status={selectedInfo.status} />
                </span>
              </div>

              {selectedInfo.holiday ? (
                <div className={styles.drawerField}>
                  <span className={styles.drawerLabel}>Holiday</span>
                  <span className={styles.drawerValue}>
                    {selectedInfo.holiday.name || selectedInfo.holiday.occasion || "School holiday"}
                  </span>
                </div>
              ) : null}

              {selectedInfo.leave ? (
                <div className={styles.drawerField}>
                  <span className={styles.drawerLabel}>Approved leave</span>
                  <span className={styles.drawerValue}>
                    {selectedInfo.leave.from_date} to {selectedInfo.leave.to_date}
                  </span>
                </div>
              ) : null}

              {selectedInfo.record ? (
                <div className={styles.drawerField}>
                  <span className={styles.drawerLabel}>Register entry</span>
                  <span className={styles.drawerValue}>
                    #{selectedInfo.record.attendance_id ?? "recorded"}
                  </span>
                </div>
              ) : null}

              {selectedInfo.status === "Future" ? (
                <p className={styles.drawerNote}>
                  This date has not happened yet, so it is never counted as an absence.
                </p>
              ) : null}

              {selectedInfo.status === "Weekend" ? (
                <p className={styles.drawerNote}>
                  Weekends are not school days and are excluded from attendance totals.
                </p>
              ) : null}

              {selectedInfo.status === "Holiday" ? (
                <p className={styles.drawerNote}>
                  School holidays are excluded from attendance totals and never treated as absences.
                </p>
              ) : null}

              {selectedInfo.status === "Not Marked" ? (
                <p className={styles.drawerNote}>
                  The register has not been marked for this school day yet.
                </p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
