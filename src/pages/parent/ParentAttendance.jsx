import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CalendarX2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileText,
  MinusCircle,
  PieChart,
  Plus,
  Search,
  TrendingDown,
  TrendingUp,
  User,
  XCircle,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart as RechartsPieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import PageHeader from "../../components/ui/PageHeader";
import Card from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import Select from "../../components/ui/Select";
import EmptyState from "../../components/ui/EmptyState";
import { ErrorBanner, Spinner } from "../../components/ui/Primitives";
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

const MONTHS_FULL = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const STATUS = {
  Present: { tone: "present", Icon: CheckCircle2 },
  Absent: { tone: "absent", Icon: XCircle },
  "Half Day": { tone: "half", Icon: MinusCircle },
  Leave: { tone: "leave", Icon: CalendarDays },
};

const DISTRIBUTION = [
  { name: "Present", tone: "present", Icon: CheckCircle2 },
  { name: "Absent", tone: "absent", Icon: XCircle },
  { name: "Leave", tone: "leave", Icon: CalendarDays },
  { name: "Half Day", tone: "half", Icon: MinusCircle },
];

const CHART_COLORS = {
  Present: "var(--attendance-color-chart-present)",
  Absent: "var(--attendance-color-chart-absent)",
  "Half Day": "var(--attendance-color-chart-halfday)",
  Leave: "var(--attendance-color-chart-leave)",
};

const HISTORY_STATUSES = ["Present", "Absent", "Half Day", "Leave"];

const PAGE_SIZE_OPTIONS = [5, 10, 25];

const RING_RADIUS = 42;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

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

function monthKeyOf(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function monthShortLabel(key) {
  const [year, month] = String(key).split("-");
  const index = Number(month) - 1;
  return `${MONTHS[index] || month} ${year}`;
}

function monthLabel(key) {
  const [year, month] = String(key).split("-");
  const index = Number(month) - 1;
  return `${MONTHS_FULL[index] || month} ${year}`;
}

function formatDetailDate(key) {
  const date = keyToDate(key);
  if (Number.isNaN(date.getTime())) return key;
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

function weekdayOf(key) {
  const date = keyToDate(key);
  return Number.isNaN(date.getTime()) ? "" : WEEKDAYS[date.getDay()];
}

function formatPercent(value, digits = 1) {
  if (value === null || value === undefined) return "—";
  const number = Number(value);
  if (Number.isNaN(number)) return "—";
  return `${Number(number.toFixed(digits))}%`;
}

function formatSignedPercent(value) {
  const sign = value >= 0 ? "+" : "-";
  return `${sign}${Math.abs(value).toFixed(1)}%`;
}

function formatClock(value) {
  if (!value) return "—";
  const text = String(value).trim();
  if (!text) return "—";
  if (/am|pm/i.test(text)) return text;
  const match = text.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return text;
  const hours = Number(match[1]);
  const minutes = match[2];
  const suffix = hours >= 12 ? "PM" : "AM";
  const display = hours % 12 || 12;
  return `${String(display).padStart(2, "0")}:${minutes} ${suffix}`;
}

/**
 * A presentational band for an attendance percentage. This is not an academic
 * grade and is never written to a report or result — it only gives the ring a
 * quick visual label.
 */
function attendanceBand(value) {
  if (value === null || value === undefined) return "—";
  if (value >= 95) return "A+";
  if (value >= 90) return "A";
  if (value >= 85) return "A-";
  if (value >= 80) return "B+";
  if (value >= 75) return "B";
  if (value >= 70) return "C";
  return "D";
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

function countWorkingDays(start, end, holidayMap) {
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return 0;
  let count = 0;
  let cursor = new Date(start);
  while (cursor <= end) {
    if (!isWeekend(cursor) && !holidayMap.has(localDateKey(cursor))) count += 1;
    cursor = addDays(cursor, 1);
  }
  return count;
}

function StatusPill({ status }) {
  const config = STATUS[status];
  if (!config) {
    return <span className={styles.statusNeutral}>{status}</span>;
  }
  const Icon = config.Icon;
  return (
    <span className={styles.statusPill} data-tone={config.tone}>
      <Icon size={14} aria-hidden="true" />
      {status}
    </span>
  );
}

export default function ParentAttendance() {
  const { selectedChild } = useParentContext();

  const [yearId, setYearId] = useState("");
  const [calYear, setCalYear] = useState(() => new Date().getFullYear());
  const [calMonth, setCalMonth] = useState(() => new Date().getMonth());
  const [selectedKey, setSelectedKey] = useState("");
  const [pageSize, setPageSize] = useState(PAGE_SIZE_OPTIONS[0]);
  const [filters, setFilters] = useState({ month: "all", status: "all", search: "" });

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
    setFilters({ month: "all", status: "all", search: "" });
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
  const myLeaves = useMemo(
    () =>
      (leaveQuery.data || []).filter(
        (leave) => !selectedChild?.name || leave.requester_name === selectedChild.name
      ),
    [leaveQuery.data, selectedChild?.name]
  );
  const approvedLeaves = useMemo(
    () => myLeaves.filter((leave) => leave.status === "Approved"),
    [myLeaves]
  );
  const leaveMap = useMemo(() => buildLeaveMap(approvedLeaves), [approvedLeaves]);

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

  const isWorkingDay = useCallback(
    (key) => !holidayMap.has(key) && !isWeekend(keyToDate(key)),
    [holidayMap]
  );

  const summary = useMemo(() => {
    let present = 0;
    let absent = 0;
    let halfDays = 0;

    for (const row of attendanceRows) {
      const key = localDateKey(row.date);
      if (!key || !inYear(key) || !isWorkingDay(key)) continue;
      const status = normalizeStatus(row.status);
      if (!status) continue;
      // Approved leave explains an absence; it is counted once, as leave.
      if (status === "Absent" && leaveMap.has(key)) continue;
      if (status === "Present") present += 1;
      else if (status === "Absent") absent += 1;
      else if (status === "Half Day") halfDays += 1;
    }

    let leaveDays = 0;
    for (const key of leaveMap.keys()) {
      if (!inYear(key) || !isWorkingDay(key)) continue;
      const record = attendanceByDate.get(key);
      const recordStatus = normalizeStatus(record?.status);
      if (recordStatus === "Present" || recordStatus === "Half Day") continue;
      leaveDays += 1;
    }

    let workingDays = 0;
    if (currentYear?.start_date) {
      const start = toLocalDate(currentYear.start_date);
      const end = toLocalDate(currentYear.end_date || currentYear.start_date);
      const today = toLocalDate(new Date());
      const limit = end < today ? end : today;
      workingDays = countWorkingDays(start, limit, holidayMap);
    }

    const accountedDays = present + absent + halfDays + leaveDays;
    const attendanceDays = present + halfDays * 0.5;
    const percentage = workingDays > 0
      ? Math.min(100, (attendanceDays / workingDays) * 100)
      : null;
    const remainingDays = Math.max(0, workingDays - accountedDays);

    return {
      present,
      absent,
      halfDays,
      leaveDays,
      accountedDays,
      workingDays,
      remainingDays,
      percentage,
    };
  }, [attendanceRows, leaveMap, attendanceByDate, holidayMap, currentYear, inYear, isWorkingDay]);

  const monthlyData = useMemo(() => {
    const keys = new Set();
    for (const row of attendanceRows) {
      const key = localDateKey(row.date);
      if (key && inYear(key)) keys.add(key.slice(0, 7));
    }
    for (const key of leaveMap.keys()) {
      if (inYear(key)) keys.add(key.slice(0, 7));
    }

    const today = toLocalDate(new Date());
    const yearStart = currentYear?.start_date ? toLocalDate(currentYear.start_date) : null;
    const yearEnd = currentYear?.end_date ? toLocalDate(currentYear.end_date) : null;

    return [...keys].sort().map((key) => {
      let present = 0;
      let absent = 0;
      let halfDays = 0;
      let leaveDays = 0;

      for (const row of attendanceRows) {
        const rowKey = localDateKey(row.date);
        if (!rowKey || !rowKey.startsWith(key)) continue;
        if (!inYear(rowKey) || !isWorkingDay(rowKey)) continue;
        const status = normalizeStatus(row.status);
        if (!status) continue;
        if (status === "Absent" && leaveMap.has(rowKey)) continue;
        if (status === "Present") present += 1;
        else if (status === "Absent") absent += 1;
        else if (status === "Half Day") halfDays += 1;
      }

      for (const leaveKey of leaveMap.keys()) {
        if (!leaveKey.startsWith(key) || !inYear(leaveKey) || !isWorkingDay(leaveKey)) continue;
        const record = attendanceByDate.get(leaveKey);
        const recordStatus = normalizeStatus(record?.status);
        if (recordStatus === "Present" || recordStatus === "Half Day") continue;
        leaveDays += 1;
      }

      const [year, month] = key.split("-").map(Number);
      const monthStart = new Date(year, month - 1, 1);
      const monthEnd = new Date(year, month, 0);
      let rangeStart = monthStart;
      let rangeEnd = monthEnd < today ? monthEnd : today;
      if (yearStart && rangeStart < yearStart) rangeStart = yearStart;
      if (yearEnd && rangeEnd > yearEnd) rangeEnd = yearEnd;

      const workingDays = countWorkingDays(rangeStart, rangeEnd, holidayMap);
      const accounted = present + absent + halfDays + leaveDays;
      const percentage = workingDays > 0
        ? Math.min(100, ((present + halfDays * 0.5) / workingDays) * 100)
        : null;

      return {
        key,
        label: monthShortLabel(key),
        fullLabel: monthLabel(key),
        present,
        absent,
        halfDays,
        leaveDays,
        accounted,
        workingDays,
        percentage,
      };
    });
  }, [
    attendanceRows,
    leaveMap,
    attendanceByDate,
    holidayMap,
    currentYear?.start_date,
    currentYear?.end_date,
    inYear,
    isWorkingDay,
  ]);

  const chartMonths = useMemo(
    () => monthlyData.filter((month) => month.accounted > 0 && month.percentage !== null),
    [monthlyData]
  );

  const latestMonth = chartMonths.length ? chartMonths[chartMonths.length - 1] : null;
  const previousMonth = chartMonths.length > 1 ? chartMonths[chartMonths.length - 2] : null;
  const monthDelta = latestMonth && previousMonth
    ? latestMonth.percentage - previousMonth.percentage
    : null;

  const distribution = useMemo(() => {
    const counts = {
      Present: summary.present,
      Absent: summary.absent,
      Leave: summary.leaveDays,
      "Half Day": summary.halfDays,
    };
    return DISTRIBUTION
      .map((item) => ({
        ...item,
        value: counts[item.name],
        percent: summary.workingDays > 0
          ? ((counts[item.name] / summary.workingDays) * 100).toFixed(1)
          : "0.0",
      }))
      .filter((item) => item.value > 0);
  }, [summary]);

  const trendMin = useMemo(() => {
    if (!chartMonths.length) return 80;
    const lowest = Math.min(...chartMonths.map((month) => month.percentage));
    return Math.max(0, Math.floor(lowest / 10) * 10 - 10);
  }, [chartMonths]);

  const statusForDate = useCallback(
    (date) => {
      const key = localDateKey(date);
      if (holidayMap.has(key)) return "Holiday";
      const record = attendanceByDate.get(key);
      const status = normalizeStatus(record?.status);
      if (status === "Absent" && leaveMap.has(key)) return "Leave";
      if (status) return status;
      if (leaveMap.has(key)) return "Leave";
      const today = toLocalDate(new Date());
      if (date > today) return "Future";
      if (isWeekend(date)) return "Weekend";
      return "Not Marked";
    },
    [attendanceByDate, holidayMap, leaveMap]
  );

  const calendarDays = useMemo(() => {
    const today = toLocalDate(new Date());
    return buildMonthGrid(calYear, calMonth).map((date) => {
      const key = localDateKey(date);
      return {
        key,
        dayNumber: date.getDate(),
        inMonth: date.getMonth() === calMonth,
        isToday: key === localDateKey(today),
        status: statusForDate(date),
        record: attendanceByDate.get(key) || null,
        leave: leaveMap.get(key) || null,
      };
    });
  }, [calYear, calMonth, statusForDate, attendanceByDate, leaveMap]);

  const monthKey = `${calYear}-${String(calMonth + 1).padStart(2, "0")}`;

  // Keep an inline day detail visible: today when the month contains it, the
  // latest recorded day otherwise, and the first of the month as a fallback.
  useEffect(() => {
    if (selectedKey && selectedKey.startsWith(monthKey)) return;
    const todayKey = localDateKey(new Date());
    if (todayKey.startsWith(monthKey)) {
      setSelectedKey(todayKey);
      return;
    }
    const recorded = calendarDays
      .filter((day) => day.inMonth && (day.record || day.leave))
      .sort((a, b) => b.key.localeCompare(a.key))[0];
    setSelectedKey(recorded?.key || `${monthKey}-01`);
  }, [monthKey, calendarDays, selectedKey]);

  const calendarMonthOptions = useMemo(() => {
    const options = new Map();
    if (currentYear?.start_date && currentYear?.end_date) {
      const start = toLocalDate(currentYear.start_date);
      const end = toLocalDate(currentYear.end_date);
      if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
        let cursor = new Date(start.getFullYear(), start.getMonth(), 1);
        const last = new Date(end.getFullYear(), end.getMonth(), 1);
        while (cursor <= last && options.size < 24) {
          const key = monthKeyOf(cursor);
          options.set(key, monthLabel(key));
          cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
        }
      }
    }
    if (!options.size) {
      for (const month of monthlyData) options.set(month.key, month.label);
    }
    options.set(monthKey, monthLabel(monthKey));
    return [...options.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, label]) => ({ key, label }));
  }, [currentYear?.start_date, currentYear?.end_date, monthlyData, monthKey]);

  const selectedInfo = useMemo(() => {
    if (!selectedKey) return null;
    const date = keyToDate(selectedKey);
    const record = attendanceByDate.get(selectedKey) || null;
    const leave = leaveMap.get(selectedKey) || null;
    return {
      key: selectedKey,
      date,
      status: statusForDate(date),
      holiday: holidayMap.get(selectedKey) || null,
      leave,
      checkIn: record?.check_in ?? record?.check_in_time ?? null,
      checkOut: record?.check_out ?? record?.check_out_time ?? null,
      remarks: record?.remarks || leave?.reason || null,
      recordedBy: record?.recorded_by ?? record?.recorded_by_name ?? null,
    };
  }, [selectedKey, statusForDate, holidayMap, leaveMap, attendanceByDate]);

  const historyRows = useMemo(() => {
    const rows = [];
    for (const [key, row] of attendanceByDate.entries()) {
      if (!inYear(key)) continue;
      const status = normalizeStatus(row.status);
      if (!status) continue;
      const leave = status === "Absent" ? leaveMap.get(key) : null;
      rows.push({
        id: leave ? `leave-${leave.leave_id ?? "leave"}-${key}` : `attendance-${row.attendance_id ?? "row"}-${key}`,
        date: key,
        day: weekdayOf(key),
        status: leave ? "Leave" : status,
        checkIn: row.check_in ?? row.check_in_time ?? null,
        checkOut: row.check_out ?? row.check_out_time ?? null,
        remarks: row.remarks || leave?.reason || null,
        recordedBy: row.recorded_by ?? row.recorded_by_name ?? null,
      });
    }
    for (const [key, leave] of leaveMap.entries()) {
      if (!inYear(key) || attendanceByDate.has(key)) continue;
      if (!isWorkingDay(key)) continue;
      rows.push({
        id: `leave-${leave.leave_id ?? "leave"}-${key}`,
        date: key,
        day: weekdayOf(key),
        status: "Leave",
        checkIn: null,
        checkOut: null,
        remarks: leave.reason || null,
        recordedBy: null,
      });
    }
    rows.sort((a, b) => b.date.localeCompare(a.date));
    return rows;
  }, [attendanceByDate, leaveMap, inYear, isWorkingDay]);

  const historyMonthOptions = useMemo(
    () =>
      [...new Set(historyRows.map((row) => row.date.slice(0, 7)))]
        .sort()
        .reverse(),
    [historyRows]
  );

  const filteredRows = useMemo(() => {
    const query = filters.search.trim().toLowerCase();
    return historyRows.filter((row) => {
      if (filters.month !== "all" && !row.date.startsWith(filters.month)) return false;
      if (filters.status !== "all" && row.status !== filters.status) return false;
      if (query) {
        const haystack = `${row.date} ${row.day} ${row.status} ${row.remarks || ""}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [historyRows, filters]);

  const pager = usePagination(filteredRows, pageSize);

  const currentMonthEntry = monthlyData.find((month) => month.key === monthKey) || null;

  const insights = useMemo(() => {
    if (!chartMonths.length) {
      return [{
        label: "No attendance records",
        value: "Insights appear once the school marks this child's register.",
      }];
    }
    const best = chartMonths.reduce(
      (top, month) => (top === null || month.percentage > top.percentage ? month : top),
      null
    );
    const lowest = chartMonths.reduce(
      (bottom, month) => (bottom === null || month.percentage < bottom.percentage ? month : bottom),
      null
    );
    const items = [
      { label: "Best Attendance", value: `${best.fullLabel} (${formatPercent(best.percentage)})` },
      { label: "Lowest Attendance", value: `${lowest.fullLabel} (${formatPercent(lowest.percentage)})` },
    ];
    if (currentMonthEntry?.percentage !== null && currentMonthEntry?.percentage !== undefined) {
      items.push({ label: "Current Month", value: formatPercent(currentMonthEntry.percentage) });
    }
    if (monthDelta !== null) {
      const direction = monthDelta > 0 ? "Improving" : monthDelta < 0 ? "Declining" : "Steady";
      items.push({
        label: "Trend",
        value: monthDelta === 0
          ? direction
          : `${direction} (${formatSignedPercent(monthDelta)})`,
      });
    }
    return items;
  }, [chartMonths, currentMonthEntry, monthDelta]);

  const leaveCounts = useMemo(
    () => ({
      approved: myLeaves.filter((leave) => leave.status === "Approved").length,
      pending: myLeaves.filter((leave) => leave.status === "Pending").length,
      rejected: myLeaves.filter((leave) => leave.status === "Rejected").length,
    }),
    [myLeaves]
  );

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

  const handleMonthSelect = (key) => {
    const [year, month] = String(key).split("-").map(Number);
    if (!year || !month) return;
    setCalYear(year);
    setCalMonth(month - 1);
  };

  const updateFilter = (patch) => setFilters((current) => ({ ...current, ...patch }));

  const handleExport = useCallback(() => {
    if (!selectedChild) return;
    downloadAttendanceReport(
      {
        child: selectedChild,
        year: currentYear,
        summary: {
          percentage: summary.percentage,
          presentDays: summary.present,
          absentDays: summary.absent,
          halfDays: summary.halfDays,
          leaveDays: summary.leaveDays,
          markedDays: summary.accountedDays,
          workingDays: summary.workingDays,
        },
        months: monthlyData
          .filter((month) => month.accounted > 0)
          .map((month) => ({
            label: month.label,
            markedDays: month.accounted,
            present: month.present,
            absent: month.absent,
            halfDays: month.halfDays,
            leaveDays: month.leaveDays,
            percentage: month.percentage,
          })),
        records: historyRows,
      },
      { schoolName: selectedChild.school_name || "School" }
    );
  }, [selectedChild, currentYear, summary, monthlyData, historyRows]);

  const loading = yearsQuery.loading || attendanceQuery.loading;
  const error = yearsQuery.error || attendanceQuery.error;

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

  const percentage = summary.percentage;
  const ringProgress = percentage === null ? 0 : Math.max(0, Math.min(100, percentage));
  const ringOffset = RING_CIRCUMFERENCE - (ringProgress / 100) * RING_CIRCUMFERENCE;
  const absentPercent = summary.workingDays > 0
    ? (summary.absent / summary.workingDays) * 100
    : null;

  return (
    <div className={styles.page}>
      <PageHeader
        icon={<Clock size={22} aria-hidden="true" />}
        title="Attendance"
        subtitle={`Monitor ${selectedChild.name}'s daily attendance and attendance history.`}
        action={
          <div className={styles.headerControls}>
            <div className={styles.headerField}>
              <span className={styles.headerLabel}>Academic Year</span>
              <Select
                id="attendance-year"
                className={styles.headerSelect}
                aria-label="Academic year"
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
            <Button
              variant="outline"
              className={styles.downloadButton}
              onClick={handleExport}
              disabled={!historyRows.length}
            >
              <Download size={16} aria-hidden="true" />
              Download Report (PDF)
            </Button>
          </div>
        }
      />

      {loading ? <Spinner /> : null}
      <ErrorBanner message={error} />

      {!loading && !error ? (
        <>
          <div className={styles.summaryGrid}>
            <Card className={`${styles.summaryCard} ${styles.overallCard}`}>
              <div className={styles.overallRing}>
                <svg
                  viewBox="0 0 100 100"
                  className={styles.ring}
                  role="img"
                  aria-label={`Overall attendance ${formatPercent(percentage)}`}
                >
                  <circle
                    className={styles.ringTrack}
                    cx="50"
                    cy="50"
                    r={RING_RADIUS}
                    fill="none"
                    strokeWidth={9}
                  />
                  <circle
                    className={styles.ringValue}
                    cx="50"
                    cy="50"
                    r={RING_RADIUS}
                    fill="none"
                    strokeWidth={9}
                    strokeDasharray={RING_CIRCUMFERENCE}
                    strokeDashoffset={ringOffset}
                  />
                </svg>
                <span className={styles.ringText}>{formatPercent(percentage)}</span>
              </div>
              <div className={styles.overallMeta}>
                <span className={styles.statLabel}>Overall Attendance</span>
                <div className={styles.overallBadges}>
                  <span className={styles.gradeBadge} title="Attendance band">
                    {attendanceBand(percentage)}
                  </span>
                  {monthDelta !== null ? (
                    <span className={`${styles.deltaChip} ${monthDelta >= 0 ? styles.deltaUp : styles.deltaDown}`}>
                      {monthDelta >= 0
                        ? <TrendingUp size={14} aria-hidden="true" />
                        : <TrendingDown size={14} aria-hidden="true" />}
                      {formatSignedPercent(monthDelta)} vs last month
                    </span>
                  ) : null}
                </div>
              </div>
            </Card>

            <Card className={styles.summaryCard}>
              <div className={styles.statHeader}>
                <span className={`${styles.statIcon} ${styles.statIconPresent}`} aria-hidden="true">
                  <CalendarCheck2 size={20} />
                </span>
                <span className={styles.statLabel}>Present Days</span>
              </div>
              <strong className={styles.statValue}>{summary.present}</strong>
              <span className={styles.statDetail}>of {summary.workingDays} working days</span>
            </Card>

            <Card className={styles.summaryCard}>
              <div className={styles.statHeader}>
                <span className={`${styles.statIcon} ${styles.statIconAbsent}`} aria-hidden="true">
                  <CalendarX2 size={20} />
                </span>
                <span className={styles.statLabel}>Absent Days</span>
              </div>
              <strong className={styles.statValue}>{summary.absent}</strong>
              <span className={styles.statDetail}>({formatPercent(absentPercent)})</span>
            </Card>

            <Card className={styles.summaryCard}>
              <div className={styles.statHeader}>
                <span className={`${styles.statIcon} ${styles.statIconLeave}`} aria-hidden="true">
                  <CalendarClock size={20} />
                </span>
                <span className={styles.statLabel}>Leave Days</span>
              </div>
              <strong className={styles.statValue}>{summary.leaveDays}</strong>
              <span className={styles.statDetail}>
                Approved: {leaveCounts.approved} | Pending: {leaveCounts.pending}
              </span>
            </Card>

            <Card className={styles.summaryCard}>
              <div className={styles.statHeader}>
                <span className={`${styles.statIcon} ${styles.statIconWorking}`} aria-hidden="true">
                  <CalendarDays size={20} />
                </span>
                <span className={styles.statLabel}>Total Working Days</span>
              </div>
              <strong className={styles.statValue}>{summary.workingDays}</strong>
              <span className={styles.statDetail}>
                Marked: {summary.accountedDays} | Remaining: {summary.remainingDays}
              </span>
            </Card>
          </div>

          <div className={styles.dashboard}>
            <div className={styles.dashboardMain}>
              <Card className={styles.calendarCard}>
                <div className={styles.cardHeader}>
                  <h2 className={styles.cardTitle}>
                    <CalendarDays size={18} aria-hidden="true" />
                    Attendance Calendar
                  </h2>
                  <div className={styles.calendarNav}>
                    <Button
                      variant="subtle"
                      className={styles.navButton}
                      onClick={goToPreviousMonth}
                      aria-label="Previous month"
                    >
                      <ChevronLeft size={18} aria-hidden="true" />
                    </Button>
                    <Button
                      variant="subtle"
                      className={styles.navButton}
                      onClick={goToNextMonth}
                      aria-label="Next month"
                    >
                      <ChevronRight size={18} aria-hidden="true" />
                    </Button>
                    <Select
                      className={styles.monthSelect}
                      aria-label="Calendar month"
                      value={monthKey}
                      onChange={(event) => handleMonthSelect(event.target.value)}
                    >
                      {calendarMonthOptions.map((option) => (
                        <option key={option.key} value={option.key}>{option.label}</option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className={styles.calendarBody}>
                  <div className={styles.calendarMain}>
                    <div className={styles.calendarDayNames} aria-hidden="true">
                      {WEEKDAYS.map((day) => (
                        <span key={day} className={styles.calendarDayName}>{day}</span>
                      ))}
                    </div>
                    <div className={styles.calendarGrid}>
                      {calendarDays.map((day) => {
                        const config = STATUS[day.status];
                        const Icon = config?.Icon;
                        const classes = [
                          styles.calendarDay,
                          !day.inMonth ? styles.calendarDayOutside : "",
                          day.isToday ? styles.calendarDayToday : "",
                          selectedKey === day.key ? styles.calendarDaySelected : "",
                        ].filter(Boolean).join(" ");
                        return (
                          <button
                            key={day.key}
                            type="button"
                            className={classes}
                            data-status={day.status}
                            onClick={() => setSelectedKey(day.key)}
                            disabled={!day.inMonth}
                            aria-label={`${formatDetailDate(day.key)}: ${day.status}`}
                            aria-pressed={selectedKey === day.key}
                          >
                            <span className={styles.calendarDayNumber}>{day.dayNumber}</span>
                            {Icon ? <Icon className={styles.calendarDayIcon} size={15} aria-hidden="true" /> : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <aside className={styles.dayPanel} aria-live="polite">
                    {selectedInfo ? (
                      <>
                        <div className={styles.dayPanelHeader}>
                          <CalendarDays size={16} aria-hidden="true" />
                          <h3 className={styles.dayPanelTitle}>
                            {formatDetailDate(selectedInfo.key)} – Details
                          </h3>
                        </div>
                        <div className={styles.dayPanelStatus}>
                          <StatusPill status={selectedInfo.status} />
                        </div>
                        <dl className={styles.dayMeta}>
                          <div className={styles.dayMetaRow}>
                            <dt><Clock size={14} aria-hidden="true" /> Check-in</dt>
                            <dd>{formatClock(selectedInfo.checkIn)}</dd>
                          </div>
                          <div className={styles.dayMetaRow}>
                            <dt><Clock size={14} aria-hidden="true" /> Check-out</dt>
                            <dd>{formatClock(selectedInfo.checkOut)}</dd>
                          </div>
                          <div className={styles.dayMetaRow}>
                            <dt><FileText size={14} aria-hidden="true" /> Remarks</dt>
                            <dd>{selectedInfo.remarks || "—"}</dd>
                          </div>
                          <div className={styles.dayMetaRow}>
                            <dt><User size={14} aria-hidden="true" /> Recorded by</dt>
                            <dd>{selectedInfo.recordedBy || "—"}</dd>
                          </div>
                        </dl>
                        {selectedInfo.holiday ? (
                          <p className={styles.dayMetaNote}>
                            {selectedInfo.holiday.name || selectedInfo.holiday.occasion || "School holiday"}.
                            {" "}Holidays are excluded from attendance totals.
                          </p>
                        ) : null}
                        {selectedInfo.status === "Leave" ? (
                          <p className={styles.dayMetaNote}>
                            Approved leave is shown separately and is not counted as an absence.
                          </p>
                        ) : null}
                        {selectedInfo.status === "Future" ? (
                          <p className={styles.dayMetaNote}>
                            This date has not happened yet, so it is never counted as an absence.
                          </p>
                        ) : null}
                        {selectedInfo.status === "Weekend" ? (
                          <p className={styles.dayMetaNote}>
                            Weekends are not school days and are excluded from attendance totals.
                          </p>
                        ) : null}
                        {selectedInfo.status === "Not Marked" ? (
                          <p className={styles.dayMetaNote}>
                            The register has not been marked for this school day yet.
                          </p>
                        ) : null}
                      </>
                    ) : null}
                  </aside>
                </div>

                <div className={styles.legend}>
                  {Object.keys(STATUS).map((status) => {
                    const { tone, Icon } = STATUS[status];
                    return (
                      <span key={status} className={styles.legendItem} data-tone={tone}>
                        <Icon size={15} aria-hidden="true" />
                        {status}
                      </span>
                    );
                  })}
                  <span className={styles.legendItem} data-tone="holiday">
                    <CalendarDays size={15} aria-hidden="true" />
                    Holiday / Non-Working
                  </span>
                </div>
              </Card>

              <Card className={styles.historyCard}>
                <div className={styles.historyHeader}>
                  <h2 className={styles.cardTitle}>
                    <CalendarDays size={18} aria-hidden="true" />
                    Attendance History
                  </h2>
                  <div className={styles.historyFilters}>
                    <Select
                      className={styles.filterSelect}
                      aria-label="History month"
                      value={filters.month}
                      onChange={(event) => updateFilter({ month: event.target.value })}
                    >
                      <option value="all">All Months</option>
                      {historyMonthOptions.map((key) => (
                        <option key={key} value={key}>{monthLabel(key)}</option>
                      ))}
                    </Select>
                    <Select
                      className={styles.filterSelect}
                      aria-label="History status"
                      value={filters.status}
                      onChange={(event) => updateFilter({ status: event.target.value })}
                    >
                      <option value="all">All Status</option>
                      {HISTORY_STATUSES.map((status) => (
                        <option key={status} value={status}>{status}</option>
                      ))}
                    </Select>
                    <span className={styles.searchWrap}>
                      <Search size={16} className={styles.searchIcon} aria-hidden="true" />
                      <input
                        type="search"
                        className={styles.searchInput}
                        aria-label="Search attendance"
                        placeholder="Search by date or remarks..."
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
                        <th scope="col">Check-in</th>
                        <th scope="col">Check-out</th>
                        <th scope="col">Remarks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pager.pageItems.length === 0 ? (
                        <tr>
                          <td colSpan={6} className={styles.tableEmpty}>
                            No attendance records match these filters.
                          </td>
                        </tr>
                      ) : (
                        pager.pageItems.map((row) => (
                          <tr key={row.id}>
                            <td className={styles.tableDate}>{formatDetailDate(row.date)}</td>
                            <td className={styles.tableDay}>{row.day}</td>
                            <td><StatusPill status={row.status} /></td>
                            <td>{formatClock(row.checkIn)}</td>
                            <td>{formatClock(row.checkOut)}</td>
                            <td className={styles.tableRemarks}>{row.remarks || "—"}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <Pagination {...pager}
                  className={styles.historyPager}
                  pageSizeOptions={PAGE_SIZE_OPTIONS}
                  onPageSizeChange={setPageSize}
                  alwaysShow
                />
              </Card>
            </div>

            <div className={styles.dashboardSide}>
              <Card className={styles.panelCard}>
                <div className={styles.cardHeader}>
                  <h2 className={styles.cardTitle}>
                    <PieChart size={18} aria-hidden="true" />
                    Attendance Distribution
                  </h2>
                </div>
                {distribution.length ? (
                  <div className={styles.distributionBody}>
                    <div className={styles.donutWrap}>
                      <ResponsiveContainer width="100%" height="100%">
                        <RechartsPieChart>
                          {/* Neutral track keeps the ring legible while most
                              working days are still unmarked. */}
                          <Pie
                            data={[{
                              name: "Remaining",
                              value: Math.max(summary.workingDays - summary.accountedDays, 0),
                            }]}
                            dataKey="value"
                            innerRadius="62%"
                            outerRadius="92%"
                            startAngle={90}
                            endAngle={-270}
                            stroke="none"
                            isAnimationActive={false}
                            fill="var(--color-neutral-100)"
                          />
                          <Pie
                            data={distribution}
                            dataKey="value"
                            nameKey="name"
                            innerRadius="62%"
                            outerRadius="92%"
                            paddingAngle={2}
                            startAngle={90}
                            endAngle={-270}
                            stroke="none"
                          >
                            {distribution.map((slice) => (
                              <Cell key={slice.name} fill={CHART_COLORS[slice.name]} />
                            ))}
                          </Pie>
                          <Tooltip
                            formatter={(value, name) => [`${value} ${value === 1 ? "day" : "days"}`, name]}
                          />
                        </RechartsPieChart>
                      </ResponsiveContainer>
                      <div className={styles.donutCenter}>
                        <strong>{summary.workingDays}</strong>
                        <span>Working Days</span>
                      </div>
                    </div>
                    <ul className={styles.distributionLegend}>
                      {distribution.map((slice) => {
                        const SliceIcon = slice.Icon;
                        return (
                          <li key={slice.name} className={styles.distributionItem}>
                            <span className={styles.legendIcon} data-tone={slice.tone}>
                              <SliceIcon size={15} aria-hidden="true" />
                            </span>
                            <span className={styles.legendName}>{slice.name}</span>
                            <span className={styles.legendValue}>{slice.value}</span>
                            <span className={styles.legendPercent}>({slice.percent}%)</span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : (
                  <p className={styles.emptyText}>No attendance data to summarise yet.</p>
                )}
              </Card>

              <Card className={styles.panelCard}>
                <div className={styles.cardHeader}>
                  <h2 className={styles.cardTitle}>
                    <TrendingUp size={18} aria-hidden="true" />
                    Monthly Attendance Trend
                  </h2>
                  {latestMonth ? (
                    <span className={styles.latestBadge}>
                      {formatPercent(latestMonth.percentage)}
                    </span>
                  ) : null}
                </div>
                {chartMonths.length ? (
                  <div className={styles.chartBox}>
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={chartMonths}
                        margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="attendanceArea" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="var(--attendance-color-chart-present)" stopOpacity={0.28} />
                            <stop offset="100%" stopColor="var(--attendance-color-chart-present)" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fill: "var(--color-text-muted)", fontSize: 11 }}
                          tickLine={false}
                          axisLine={false}
                        />
                        <YAxis
                          domain={[trendMin, 100]}
                          tickFormatter={(value) => `${value}%`}
                          tick={{ fill: "var(--color-text-muted)", fontSize: 11 }}
                          tickLine={false}
                          axisLine={false}
                        />
                        <Tooltip formatter={(value) => [`${formatPercent(value)}`, "Attendance"]} />
                        <Area
                          type="monotone"
                          dataKey="percentage"
                          name="Attendance"
                          stroke="var(--attendance-color-chart-present)"
                          fill="url(#attendanceArea)"
                          strokeWidth={2}
                          dot={{ r: 3, fill: "var(--attendance-color-chart-present)", strokeWidth: 0 }}
                          activeDot={{ r: 5 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className={styles.emptyText}>No marked attendance to chart for this period.</p>
                )}
              </Card>

              <Card className={styles.panelCard}>
                <div className={styles.cardHeader}>
                  <h2 className={styles.cardTitle}>
                    <BarChart3 size={18} aria-hidden="true" />
                    Attendance Insights
                  </h2>
                </div>
                <ul className={styles.insightList}>
                  {insights.map((insight) => (
                    <li key={insight.label} className={styles.insightItem}>
                      <CheckCircle2 size={16} className={styles.insightIcon} aria-hidden="true" />
                      <span className={styles.insightLabel}>{insight.label}:</span>
                      <span className={styles.insightValue}>{insight.value}</span>
                    </li>
                  ))}
                </ul>
              </Card>

              <Card className={styles.panelCard}>
                <div className={styles.cardHeader}>
                  <h2 className={styles.cardTitle}>
                    <CalendarClock size={18} aria-hidden="true" />
                    Leave Requests
                  </h2>
                  <Link to="/parent/leave" className={styles.textLink}>
                    View All
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </div>
                <div className={styles.leaveCounts}>
                  <div className={styles.leaveCount} data-tone="approved">
                    <strong>{leaveCounts.approved}</strong>
                    <span>Approved</span>
                  </div>
                  <div className={styles.leaveCount} data-tone="pending">
                    <strong>{leaveCounts.pending}</strong>
                    <span>Pending</span>
                  </div>
                  <div className={styles.leaveCount} data-tone="rejected">
                    <strong>{leaveCounts.rejected}</strong>
                    <span>Rejected</span>
                  </div>
                </div>
                <Link to="/parent/leave" className={styles.leaveAction}>
                  <Plus size={16} aria-hidden="true" />
                  Apply for Leave
                </Link>
              </Card>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
