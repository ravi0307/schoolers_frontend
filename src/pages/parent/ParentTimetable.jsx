import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Calculator,
  CalendarCheck2,
  CalendarDays,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Coffee,
  Download,
  FlaskConical,
  Globe2,
  Info,
  Languages,
  Layers,
  Megaphone,
  Monitor,
  Palette,
  Play,
  Printer,
} from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import DatePicker from "../../components/ui/DatePicker";
import EmptyState from "../../components/ui/EmptyState";
import Select from "../../components/ui/Select";
import TimetableWeekHeader from "../../components/ui/TimetableWeekHeader";
import { useParentContext } from "../../context/ParentContext";
import { useApi } from "../../hooks/useApi";
import * as academicsApi from "../../api/academics";
import * as attendanceApi from "../../api/attendance";
import * as peopleApi from "../../api/people";
import * as timetableApi from "../../api/timetable";
import { ErrorBanner, Spinner } from "../../components/ui/Primitives";
import {
  startOfWeekIso,
  shiftWeekIso,
  formatWeekRange,
  formatWeekRangeLabel,
  buildWeekColumns,
  mergeWeekColumns,
  resolveEntryTimes,
  displayTime,
  toIsoDate,
  toTimeInput,
} from "../../utils/timetableFlow";
import {
  buildTimetablePdfModel,
  downloadTimetablePdf,
} from "../../utils/timetablePdf";
import styles from "./ParentTimetable.module.css";

// A class boundary only needs checking every half minute; re-rendering the
// whole page every second makes the grid feel sluggish for no visible gain.
const CLOCK_TICK_MS = 30_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const TONE_COUNT = 10;

// One recognisable glyph per subject, falling back to an open book.
const SUBJECT_ICON_MATCHERS = [
  [/math/i, Calculator],
  [/english/i, BookOpen],
  [/science/i, FlaskConical],
  [/social/i, Globe2],
  [/hindi/i, Languages],
  [/computer|ict|coding/i, Monitor],
  [/art|drawing|craft/i, Palette],
];

/** "09:40" / "09:40:00" -> minutes since midnight, or null when unparseable. */
function minutesFromTime(value) {
  if (!value) return null;
  const [hours, minutes] = String(value).split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  return hours * 60 + minutes;
}

/** "2026-11-24" -> "24 Nov" without going through the UTC timezone. */
function shortDate(isoDate) {
  if (!isoDate) return "";
  const [, month, day] = String(isoDate).split("-").map(Number);
  if (!month || !day) return String(isoDate);
  return `${day} ${MONTHS[month - 1]}`;
}

/** Shift an ISO date by whole days, staying in the local calendar. */
function addDaysIso(isoDate, days) {
  const [year, month, day] = String(isoDate || "").split("-").map(Number);
  if (!year || !month || !day) return "";
  return toIsoDate(new Date(year, month - 1, day + days));
}

/** A stable pastel tone per subject, so a colour never moves between weeks. */
function subjectToneClass(subjectId) {
  const numeric = Number(subjectId);
  const index = Number.isFinite(numeric) && numeric > 0 ? numeric % TONE_COUNT : 0;
  return styles[`tone${index}`];
}

function subjectIcon(name) {
  const value = String(name || "");
  for (const [matcher, Icon] of SUBJECT_ICON_MATCHERS) {
    if (matcher.test(value)) return Icon;
  }
  return BookOpen;
}

/** "08:00" + "08:45" -> "8:00 – 8:45 AM"; full suffixes when they differ. */
function compactClockRange(start, end) {
  if (!start || !end) return "";
  const startLabel = displayTime(start);
  const endLabel = displayTime(end);
  const startSuffix = startLabel.slice(-2);
  const endSuffix = endLabel.slice(-2);
  const strip = (value) => value.replace(/\s?(AM|PM)$/i, "").replace(/^0/, "");
  if (startSuffix === endSuffix) {
    return `${strip(startLabel)} – ${strip(endLabel)} ${endSuffix}`;
  }
  return `${startLabel} – ${endLabel}`;
}

/** "08:00" -> "08:00", "13:30" -> "01:30"; no meridiem, like the mockup grid. */
function paddedClock(value) {
  if (!value) return "";
  const [hours, minutes] = String(value).split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return "";
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${String(hour12).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/** Compact period-column range: "08:00 – 08:45". */
function periodClockRange(start, end) {
  const left = paddedClock(start);
  const right = paddedClock(end);
  return left && right ? `${left} – ${right}` : left || right || "";
}

function formatPercent(value) {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${Number.isInteger(value) ? value : value.toFixed(1)}%`;
}

function attendanceKind(status) {
  const value = String(status || "").toLowerCase();
  if (value.startsWith("present")) return "present";
  if (value.startsWith("half")) return "half";
  if (value.startsWith("leave")) return "leave";
  if (value.startsWith("absent")) return "absent";
  return "other";
}

function breakTitle(start) {
  const minutes = minutesFromTime(start);
  return minutes != null && minutes >= 11 * 60 && minutes < 15 * 60
    ? "Lunch Break"
    : "Break";
}

function PanelHead({ icon: Icon, title, meta, action }) {
  return (
    <div className={styles.panelHead}>
      <div className={styles.panelHeading}>
        <h2 className={styles.panelTitle}>
          <Icon aria-hidden="true" className={styles.panelIcon} />
          {title}
        </h2>
        {meta && <p className={styles.panelMeta}>{meta}</p>}
      </div>
      {action}
    </div>
  );
}

/** Full-width week toolbar: previous / date range / this week / next. */
function TimetableWeekToolbar({ weekStart, onChange, busy, isCurrentWeek }) {
  const [pickerValue, setPickerValue] = useState(weekStart);

  useEffect(() => {
    setPickerValue(weekStart);
  }, [weekStart]);

  function go(delta) {
    onChange(shiftWeekIso(weekStart, delta));
  }

  function onPickDate(value) {
    setPickerValue(value);
    if (value) onChange(startOfWeekIso(value));
  }

  return (
    <div className={styles.weekToolbar} role="group" aria-label="Select timetable week">
      <button
        type="button"
        className={styles.weekNav}
        onClick={() => go(-1)}
        disabled={busy}
      >
        <ChevronLeft aria-hidden="true" size={18} />
        <span>Previous Week</span>
      </button>

      <label className={styles.weekRange}>
        <CalendarDays aria-hidden="true" className={styles.weekRangeIcon} />
        <span className={styles.weekRangeText}>{formatWeekRange(weekStart)}</span>
        <ChevronDown aria-hidden="true" className={styles.weekRangeChevron} />
        <DatePicker
          className={styles.weekDateInput}
          type="date"
          value={pickerValue}
          onChange={(event) => onPickDate(event.target.value)}
          aria-label="Jump to week"
          triggerLabel="Open week calendar"
          tabIndex={-1}
          disabled={busy}
        />
      </label>

      {isCurrentWeek ? (
        <span className={`${styles.weekNav} ${styles.weekNavActive}`}>This Week</span>
      ) : (
        <button
          type="button"
          className={`${styles.weekNav} ${styles.weekNavActive}`}
          onClick={() => onChange(startOfWeekIso())}
          disabled={busy}
        >
          This Week
        </button>
      )}

      <button
        type="button"
        className={`${styles.weekNav} ${styles.weekNavEnd}`}
        onClick={() => go(1)}
        disabled={busy}
      >
        <span>Next Week</span>
        <ChevronRight aria-hidden="true" size={18} />
      </button>
    </div>
  );
}

export default function ParentTimetable() {
  const { selectedChild } = useParentContext();
  const classId = selectedChild?.class_id ?? null;
  const studentId = selectedChild?.student_id ?? null;

  const [weekStart, setWeekStart] = useState(() => startOfWeekIso());
  const [now, setNow] = useState(() => new Date());
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [yearId, setYearId] = useState("");
  const [view, setView] = useState("week");
  const [activeDay, setActiveDay] = useState("");
  const [showAllUpcoming, setShowAllUpcoming] = useState(false);
  const [showAllUpdates, setShowAllUpdates] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    return () => clearInterval(timer);
  }, []);

  const currentWeekStart = startOfWeekIso();
  const isCurrentWeek = weekStart === currentWeekStart;
  const todayIso = toIsoDate(new Date());
  // Monday = 0 ... Sunday = 6, matching the Monday-first week columns.
  const todayIndex = (new Date().getDay() + 6) % 7;
  const weekEndIso = addDaysIso(weekStart, 6);
  const previousWeekStart = shiftWeekIso(weekStart, -1);
  const previousWeekEnd = addDaysIso(weekStart, -1);

  // Tag each response so a failed request for another class/week cannot leave
  // the previous week's data feeding the dashboard, upcoming list or PDF.
  const timetableScope = `${classId}:${weekStart}`;
  const { data: weekResult, loading, error } = useApi(
    () =>
      classId
        ? timetableApi
            .classTimetableWeek(classId, weekStart)
            .then((result) => ({ scope: timetableScope, week: result }))
        : Promise.resolve({ scope: timetableScope, week: null }),
    [classId, weekStart]
  );
  const week = weekResult?.scope === timetableScope ? weekResult.week : null;

  const weekColumns = useMemo(
    () => mergeWeekColumns(buildWeekColumns(weekStart), week),
    [weekStart, week]
  );

  // Sunday only earns a column when the class actually uses it or the day is a
  // marked holiday, so a Mon–Sat school sees the familiar six-day grid.
  const visibleColumns = useMemo(
    () =>
      weekColumns.filter(
        (column) => column.day !== "Sun" || column.entries.length > 0 || column.isHoliday
      ),
    [weekColumns]
  );

  const { data: subjects } = useApi(() => academicsApi.listSubjects(), []);
  const { data: periods } = useApi(() => academicsApi.listPeriods(), []);
  const { data: teachers } = useApi(() => peopleApi.listTeachers(), []);
  const yearsQuery = useApi(() => academicsApi.listAcademicYears(), []);
  const years = useMemo(() => yearsQuery.data || [], [yearsQuery.data]);

  const selectedYear = useMemo(
    () =>
      years.find((year) => String(year.year_id) === String(yearId)) ||
      years.find((year) => year.is_active) ||
      years[0] ||
      null,
    [years, yearId]
  );

  useEffect(() => {
    if (!years.length) return;
    if (years.some((year) => String(year.year_id) === String(yearId))) return;
    const preferred = years.find((year) => year.is_active) || years[0];
    setYearId(String(preferred.year_id));
  }, [years, yearId]);

  const subjectNames = useMemo(
    () => new Map((subjects || []).map((item) => [String(item.subject_id), item.name])),
    [subjects]
  );

  const periodById = useMemo(
    () => new Map((periods || []).map((item) => [String(item.period_id), item])),
    [periods]
  );

  const teacherNames = useMemo(
    () => new Map((teachers || []).map((item) => [String(item.teacher_id), item.name])),
    [teachers]
  );

  // The timetable API returns recurring weekday entries with only ids and
  // times, so resolve names and concrete times once here instead of in JSX.
  const weekLessons = useMemo(() => {
    const lessons = [];

    weekColumns.forEach((column, dayIndex) => {
      column.entries.forEach((entry, index) => {
        // On a holiday, only explicit override entries actually run. Regular
        // rows stay on the admin board as paused and must not reach the parent
        // dashboard, upcoming list or schedule-updates panel.
        if (column.isHoliday && !entry.is_holiday_override) return;
        const [start, end] = resolveEntryTimes(entry, periodById);
        const startMinutes = minutesFromTime(start);
        const endMinutes = minutesFromTime(end);
        if (startMinutes == null || endMinutes == null) return;

        const period = periodById.get(String(entry.period_id));
        const [baseStart, baseEnd] = period?.period_time
          ? period.period_time.split(" - ").map(toTimeInput)
          : [];

        lessons.push({
          key: `${column.day}-${entry.entry_id ?? index}`,
          entry,
          column,
          dayIndex,
          date: column.date,
          start,
          end,
          startMinutes,
          endMinutes,
          baseStart: baseStart || null,
          baseEnd: baseEnd || null,
          isHolidayOverride: Boolean(column.isHoliday && entry.is_holiday_override),
          subject: entry.subject_id
            ? subjectNames.get(String(entry.subject_id)) || `Subject #${entry.subject_id}`
            : "Unassigned",
          teacher: entry.teacher_id
            ? teacherNames.get(String(entry.teacher_id)) || `Teacher #${entry.teacher_id}`
            : "",
        });
      });
    });

    return lessons.sort(
      (a, b) => a.dayIndex - b.dayIndex || a.startMinutes - b.startMinutes
    );
  }, [weekColumns, periodById, subjectNames, teacherNames]);

  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const todayLessons = useMemo(
    () => (isCurrentWeek ? weekLessons.filter((lesson) => lesson.dayIndex === todayIndex) : []),
    [isCurrentWeek, weekLessons, todayIndex]
  );

  const todayHoliday = isCurrentWeek ? weekColumns[todayIndex] : null;

  const todayBreakLessons = useMemo(
    () => todayLessons.filter((lesson) => !lesson.entry.subject_id),
    [todayLessons]
  );

  const subjectLessons = useMemo(
    () => weekLessons.filter((lesson) => lesson.entry.subject_id),
    [weekLessons]
  );

  // The five headline cards. Today is the default scope, but browsing another
  // week switches the counts to that week so the numbers never contradict the
  // grid underneath them.
  const kpi = useMemo(() => {
    const classes = isCurrentWeek
      ? todayLessons.filter((lesson) => lesson.entry.subject_id)
      : subjectLessons;

    const total = classes.length;
    const completed = classes.filter(
      (lesson) =>
        lesson.date < todayIso ||
        (lesson.date === todayIso && lesson.endMinutes <= nowMinutes)
    ).length;
    const next =
      subjectLessons.find(
        (lesson) =>
          lesson.date > todayIso ||
          (lesson.date === todayIso && lesson.startMinutes > nowMinutes)
      ) || null;

    const hoursSource = isCurrentWeek && todayLessons.length ? todayLessons : weekLessons;
    const bounds = hoursSource.reduce(
      (result, lesson) => ({
        start:
          result.startMinutes == null || lesson.startMinutes < result.startMinutes
            ? lesson.start
            : result.start,
        startMinutes:
          result.startMinutes == null || lesson.startMinutes < result.startMinutes
            ? lesson.startMinutes
            : result.startMinutes,
        end:
          result.endMinutes == null || lesson.endMinutes > result.endMinutes
            ? lesson.end
            : result.end,
        endMinutes:
          result.endMinutes == null || lesson.endMinutes > result.endMinutes
            ? lesson.endMinutes
            : result.endMinutes,
      }),
      { start: null, startMinutes: null, end: null, endMinutes: null }
    );
    const schoolStart = bounds.start;
    const schoolEnd = bounds.end;

    // In the current week, today's breaks are authoritative even when today
    // has no break at all; other weeks still summarise the whole week.
    const breakSource = isCurrentWeek
      ? todayBreakLessons
      : weekLessons.filter((lesson) => !lesson.entry.subject_id);
    const seen = new Set();
    const breaks = [];
    breakSource.forEach((lesson) => {
      const key = `${lesson.start}-${lesson.end}`;
      if (seen.has(key)) return;
      seen.add(key);
      breaks.push({ key, start: lesson.start, end: lesson.end });
    });

    return {
      total,
      completed,
      completionPercent: total ? Math.round((completed / total) * 100) : 0,
      next,
      schoolStart,
      schoolEnd,
      breaks,
      scope: isCurrentWeek ? "Today" : "This week",
    };
  }, [
    isCurrentWeek,
    todayLessons,
    subjectLessons,
    todayIso,
    nowMinutes,
    weekLessons,
    todayBreakLessons,
  ]);

  // Weekly attendance reads a two-week window in one request so the trend can
  // be compared against the week before without a second round trip.
  const attendanceScope = `${studentId}:${previousWeekStart}:${weekEndIso}`;
  const { data: attendanceResult } = useApi(
    () =>
      studentId
        ? attendanceApi
            .getAttendance(studentId, previousWeekStart, weekEndIso)
            .then((rows) => ({ scope: attendanceScope, rows }))
        : Promise.resolve(null),
    [studentId, previousWeekStart, weekEndIso]
  );
  const attendanceRows =
    attendanceResult?.scope === attendanceScope ? attendanceResult.rows : null;

  const attendanceStats = useMemo(() => {
    function measure(from, to) {
      let marked = 0;
      let present = 0;
      (attendanceRows || []).forEach((row) => {
        if (!row.date || row.date < from || row.date > to) return;
        const kind = attendanceKind(row.status);
        if (kind === "leave" || kind === "other") return;
        marked += 1;
        if (kind === "present") present += 1;
        else if (kind === "half") present += 0.5;
      });
      return marked ? Math.round((present / marked) * 1000) / 10 : null;
    }

    const current = measure(weekStart, weekEndIso);
    const previous = measure(previousWeekStart, previousWeekEnd);
    const delta =
      current != null && previous != null
        ? Math.round((current - previous) * 10) / 10
        : null;
    return { current, previous, delta };
  }, [attendanceRows, weekStart, weekEndIso, previousWeekStart, previousWeekEnd]);

  const attendanceTone =
    attendanceStats.current == null
      ? "muted"
      : attendanceStats.current >= 90
        ? "good"
        : attendanceStats.current >= 75
          ? "warn"
          : "bad";

  // A routine break is a period whose visible entries are all subject-less.
  // Computing it once keeps the grid, updates panel and PDF in agreement.
  const breakPeriodIds = useMemo(() => {
    const byPeriod = new Map();
    weekLessons.forEach((lesson) => {
      const id = String(lesson.entry.period_id);
      if (!byPeriod.has(id)) byPeriod.set(id, []);
      byPeriod.get(id).push(lesson);
    });
    return new Set(
      [...byPeriod.entries()]
        .filter(([, items]) => items.length > 0 && items.every((item) => !item.entry.subject_id))
        .map(([id]) => id)
    );
  }, [weekLessons]);

  // Real schedule changes: a slot moved away from its shared period row, or a
  // slot that exists but has no lesson assigned to it.
  const scheduleUpdates = useMemo(() => {
    const updates = [];

    weekLessons.forEach((lesson) => {
      if (!lesson.entry.subject_id) {
        // Scheduled breaks are expected; they are not schedule changes.
        if (breakPeriodIds.has(String(lesson.entry.period_id))) return;
        updates.push({
          key: lesson.key,
          type: "unassigned",
          title: "Unassigned Slot",
          detail: `${WEEKDAYS[lesson.dayIndex]}, ${shortDate(lesson.date)} · ${displayTime(lesson.start)} – ${displayTime(lesson.end)} has no lesson assigned.`,
          date: lesson.date,
        });
        return;
      }

      if (
        lesson.baseStart &&
        lesson.baseEnd &&
        (lesson.baseStart !== lesson.start || lesson.baseEnd !== lesson.end)
      ) {
        updates.push({
          key: lesson.key,
          type: "moved",
          title: "Class Rescheduled",
          detail: `${lesson.subject} (${WEEKDAYS[lesson.dayIndex]}, ${shortDate(lesson.date)}) moved to ${displayTime(lesson.start)} – ${displayTime(lesson.end)}.`,
          date: lesson.date,
        });
      }
    });

    return updates.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }, [weekLessons, breakPeriodIds]);

  // The next lessons that will actually run, in chronological order.
  const upcomingAll = useMemo(
    () =>
      subjectLessons
        .filter(
          (lesson) =>
            lesson.date > todayIso ||
            (lesson.date === todayIso && lesson.startMinutes > nowMinutes)
        )
        .map((lesson) => ({
          key: lesson.key,
          subject: lesson.subject,
          subjectId: lesson.entry.subject_id,
          day:
            lesson.date === todayIso
              ? "Today"
              : `${WEEKDAYS[lesson.dayIndex]}, ${shortDate(lesson.date)}`,
          time: `${displayTime(lesson.start)} – ${displayTime(lesson.end)}`,
          teacher: lesson.teacher,
        })),
    [subjectLessons, todayIso, nowMinutes]
  );
  const visibleUpcoming = showAllUpcoming ? upcomingAll : upcomingAll.slice(0, 3);
  const visibleUpdates = showAllUpdates ? scheduleUpdates : scheduleUpdates.slice(0, 2);

  // Period rows mirror the weekly grid: one line per shared period, with the
  // break row recognised by its subject-less entries.
  const periodRows = useMemo(() => {
    const rows = new Map();

    (periods || []).forEach((period) => {
      const [startRaw, endRaw] = String(period.period_time || "").split(" - ");
      const start = toTimeInput(startRaw || "");
      const end = toTimeInput(endRaw || "");
      rows.set(String(period.period_id), {
        id: String(period.period_id),
        start,
        end,
        startMinutes: minutesFromTime(start),
        timeLabel: String(period.period_time || ""),
      });
    });

    weekLessons.forEach((lesson) => {
      const id = String(lesson.entry.period_id);
      if (rows.has(id)) return;
      rows.set(id, {
        id,
        start: lesson.start,
        end: lesson.end,
        startMinutes: lesson.startMinutes,
        timeLabel: `${displayTime(lesson.start)} - ${displayTime(lesson.end)}`,
      });
    });

    return [...rows.values()]
      .filter((row) => row.start || row.end)
      .sort(
        (a, b) =>
          (a.startMinutes ?? Number.MAX_SAFE_INTEGER) -
          (b.startMinutes ?? Number.MAX_SAFE_INTEGER)
      )
      .map((row, index) => ({
        ...row,
        no: index + 1,
        isBreak: breakPeriodIds.has(row.id),
      }));
  }, [periods, weekLessons, breakPeriodIds]);

  useEffect(() => {
    setActiveDay((current) => {
      if (visibleColumns.some((column) => column.date === current)) return current;
      if (visibleColumns.some((column) => column.date === todayIso)) return todayIso;
      return visibleColumns[0]?.date || "";
    });
  }, [weekStart, visibleColumns, todayIso]);

  const activeColumn =
    visibleColumns.find((column) => column.date === activeDay) || visibleColumns[0] || null;
  const activeDayLessons = useMemo(
    () => weekLessons.filter((lesson) => lesson.date === activeColumn?.date),
    [weekLessons, activeColumn?.date]
  );

  const headerColumns = useMemo(
    () => visibleColumns.map((column) => ({ ...column, dateLabel: shortDate(column.date) })),
    [visibleColumns]
  );

  const renderTimeline = () => (
    <ol className={styles.timeline}>
      {todayLessons.map((lesson) => {
        const hasSubject = Boolean(lesson.entry.subject_id);
        const isLive =
          hasSubject && lesson.startMinutes <= nowMinutes && nowMinutes < lesson.endMinutes;
        const isDone = hasSubject && lesson.endMinutes <= nowMinutes;
        const state = !hasSubject ? "break" : isLive ? "live" : isDone ? "done" : "upcoming";
        const label = !hasSubject ? breakTitle(lesson.start) : lesson.subject;
        const BreakIcon = Coffee;

        return (
          <li key={lesson.key} className={styles.timelineItem} data-state={state}>
            <span className={styles.timelineMarker} data-state={state} aria-hidden="true">
              {state === "done" && <Check size={13} strokeWidth={3} />}
              {state === "live" && <Play size={12} fill="currentColor" strokeWidth={0} />}
              {state === "break" && <BreakIcon size={14} />}
              {state === "upcoming" && <span className={styles.markerDot} />}
            </span>
            <div className={styles.timelineBody}>
              <p className={styles.timelineTime}>
                {displayTime(lesson.start)} – {displayTime(lesson.end)}
              </p>
              <p className={styles.timelineSubject}>{label}</p>
              {lesson.teacher && state !== "break" && (
                <p className={styles.timelineMeta}>{lesson.teacher}</p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );

  const renderTodaySection = () => {
    if (!classId) {
      return <EmptyState>Choose a child from the top bar to see their timetable.</EmptyState>;
    }

    if (loading) {
      return <Spinner label="Loading today's schedule" />;
    }

    if (!isCurrentWeek) {
      return (
        <div className={styles.emptyBlock}>
          <EmptyState>Today&apos;s schedule is only shown for the current week.</EmptyState>
          <button
            type="button"
            className={styles.backToWeek}
            onClick={() => setWeekStart(startOfWeekIso())}
          >
            Back to this week
          </button>
        </div>
      );
    }

    if (!todayLessons.length) {
      return (
        <EmptyState>
          {todayHoliday?.isHoliday
            ? todayHoliday.holidayName || "The school is closed today."
            : "No classes are scheduled for today."}
        </EmptyState>
      );
    }

    return renderTimeline();
  };

  const renderWeeklyGrid = () => (
    <div className={styles.weekGridWrap}>
      <table className={styles.weekGrid}>
        <TimetableWeekHeader
          columns={headerColumns}
          weekStart={weekStart}
          caption="Period"
          showRange={false}
          todayDate={isCurrentWeek ? todayIso : ""}
        />
        <tbody>
          {periodRows.map((row) => (
            <tr key={row.id} className={row.isBreak ? styles.breakRow : undefined}>
              <th scope="row" className={styles.periodCell}>
                <span className={styles.periodLabel}>
                  {row.isBreak ? "Break" : `P${row.no}`}
                </span>
                <span className={styles.periodTime}>
                  {periodClockRange(row.start, row.end)}
                </span>
              </th>
              {visibleColumns.map((column) => {
                const isToday = isCurrentWeek && column.date === todayIso;
                const entry = column.entries.find(
                  (item) => String(item.period_id) === row.id
                );

                if (column.isHoliday && !entry?.is_holiday_override) {
                  return (
                    <td
                      key={column.day}
                      className={`${styles.dayCell} ${styles.dayCellHoliday} ${
                        isToday ? styles.dayCellToday : ""
                      }`}
                    >
                      <span className={styles.holidayChip}>
                        {column.holidayName || "Holiday"}
                      </span>
                    </td>
                  );
                }

                if (!entry) {
                  return (
                    <td
                      key={column.day}
                      className={`${styles.dayCell} ${isToday ? styles.dayCellToday : ""}`}
                    >
                      <span className={styles.emptyCell} aria-hidden="true">
                        –
                      </span>
                    </td>
                  );
                }

                const [entryStart, entryEnd] = resolveEntryTimes(entry, periodById);
                const entryStartMinutes = minutesFromTime(entryStart);
                const entryEndMinutes = minutesFromTime(entryEnd);
                const isLive =
                  isToday &&
                  entry.subject_id &&
                  entryStartMinutes != null &&
                  entryStartMinutes <= nowMinutes &&
                  nowMinutes < (entryEndMinutes ?? entryStartMinutes);

                if (!entry.subject_id) {
                  return (
                    <td
                      key={column.day}
                      className={`${styles.dayCell} ${isToday ? styles.dayCellToday : ""}`}
                    >
                      <span className={`${styles.subjectChip} ${styles.breakChip}`}>
                        <Coffee aria-hidden="true" className={styles.chipIcon} />
                        <span className={styles.chipText}>{breakTitle(entryStart)}</span>
                      </span>
                    </td>
                  );
                }

                const subject =
                  subjectNames.get(String(entry.subject_id)) || `Subject #${entry.subject_id}`;
                const teacher = entry.teacher_id
                  ? teacherNames.get(String(entry.teacher_id)) || `Teacher #${entry.teacher_id}`
                  : "";
                const Icon = subjectIcon(subject);

                return (
                  <td
                    key={column.day}
                    className={`${styles.dayCell} ${isToday ? styles.dayCellToday : ""}`}
                  >
                    <span
                      className={`${styles.subjectChip} ${subjectToneClass(entry.subject_id)} ${
                        isLive ? styles.chipLive : ""
                      } ${entry.is_holiday_override ? styles.overrideChip : ""}`}
                      title={`${subject}${entry.is_holiday_override ? " · Extra class" : ""} · ${compactClockRange(entryStart, entryEnd)}${
                        teacher ? ` · ${teacher}` : ""
                      }`}
                    >
                      <Icon aria-hidden="true" className={styles.chipIcon} />
                      <span className={styles.chipText}>{subject}</span>
                      {entry.is_holiday_override && (
                        <span className={styles.overrideMarker}>Extra</span>
                      )}
                      {isLive && <span className={styles.liveDot} aria-label="Happening now" />}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const renderDailyView = () => {
    if (!activeColumn) {
      return <EmptyState>No timetable published for this week.</EmptyState>;
    }

    return (
      <div className={styles.dailyView}>
        <div className={styles.dailyControls} role="group" aria-label="Choose a day">
          {visibleColumns.map((column) => {
            const isToday = isCurrentWeek && column.date === todayIso;
            const isActive = column.date === activeColumn.date;
            return (
              <button
                key={column.day}
                type="button"
                className={`${styles.dayChip} ${isActive ? styles.dayChipActive : ""} ${
                  isToday ? styles.dayChipToday : ""
                }`}
                onClick={() => setActiveDay(column.date)}
                aria-pressed={isActive}
              >
                <span className={styles.dayChipName}>{column.day}</span>
                <span className={styles.dayChipDate}>{shortDate(column.date)}</span>
              </button>
            );
          })}
        </div>

        {activeDayLessons.length === 0 && !activeColumn.isHoliday ? (
          <EmptyState>No timetable has been published for this class yet.</EmptyState>
        ) : activeDayLessons.length === 0 ? (
          <EmptyState>{activeColumn.holidayName || "The school is closed on this day."}</EmptyState>
        ) : (
          <>
            {activeColumn.isHoliday && (
              <p className={styles.holidayNotice}>
                {activeColumn.holidayName || "Holiday"} · showing scheduled extra classes only.
              </p>
            )}
            <ol className={styles.dailyList}>
              {activeDayLessons.map((lesson) => {
                const isDone =
                  lesson.entry.subject_id &&
                  (lesson.date < todayIso ||
                    (lesson.date === todayIso && lesson.endMinutes <= nowMinutes));
                const isLive =
                  lesson.entry.subject_id &&
                  lesson.date === todayIso &&
                  lesson.startMinutes <= nowMinutes &&
                  nowMinutes < lesson.endMinutes;
                const state = !lesson.entry.subject_id
                  ? "break"
                  : isLive
                    ? "live"
                    : isDone
                      ? "done"
                      : "upcoming";
                const SubjectIcon = lesson.entry.subject_id
                  ? subjectIcon(lesson.subject)
                  : Coffee;

                return (
                  <li key={lesson.key} className={styles.dailyRow}>
                    <span className={styles.dailyTime}>
                      {compactClockRange(lesson.start, lesson.end)}
                    </span>
                    <span className={styles.dailySubject}>
                      <span
                        className={`${styles.subjectChip} ${
                          lesson.entry.subject_id
                            ? subjectToneClass(lesson.entry.subject_id)
                            : styles.breakChip
                        } ${lesson.isHolidayOverride ? styles.overrideChip : ""}`}
                        title={`${lesson.subject}${lesson.isHolidayOverride ? " · Extra class" : ""} · ${compactClockRange(lesson.start, lesson.end)}${
                          lesson.teacher ? ` · ${lesson.teacher}` : ""
                        }`}
                      >
                        <SubjectIcon aria-hidden="true" className={styles.chipIcon} />
                        <span className={styles.chipText}>
                          {lesson.entry.subject_id ? lesson.subject : breakTitle(lesson.start)}
                        </span>
                        {lesson.isHolidayOverride && (
                          <span className={styles.overrideMarker}>Extra</span>
                        )}
                      </span>
                    </span>
                    <span className={styles.dailyTeacher}>{lesson.teacher || "—"}</span>
                    <span className={styles.statusPill} data-state={state}>
                      {state === "break"
                        ? "Break"
                        : state === "live"
                          ? "Now"
                          : state === "done"
                            ? "Done"
                            : "Upcoming"}
                    </span>
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </div>
    );
  };

  const handleYearChange = (event) => {
    const nextId = event.target.value;
    setYearId(nextId);
    const year = years.find((item) => String(item.year_id) === String(nextId));
    if (!year?.start_date) return;
    const today = toIsoDate(new Date());
    const insideYear = today >= year.start_date && today <= year.end_date;
    setWeekStart(startOfWeekIso(insideYear ? today : year.start_date));
  };

  const handleExportPdf = async () => {
    if (!visibleColumns.length) return;

    // Reuse the screen's period rows and numbering so the PDF matches the grid.
    const periodRowsForPdf = periodRows.map((row) => ({
      period_id: row.id,
      period_no: row.no,
      period_time: row.timeLabel,
    }));
    if (!periodRowsForPdf.length) return;

    setExportError("");
    setExporting(true);
    try {
      const model = buildTimetablePdfModel({
        className: selectedChild?.name || "Class",
        weekLabel: formatWeekRangeLabel(weekStart, visibleColumns.length),
        weekStart,
        columns: visibleColumns,
        rows: periodRowsForPdf,
        entryAt: (periodId, day) => {
          const column = visibleColumns.find((item) => item.day === day);
          const entry = column?.entries.find(
            (item) => String(item.period_id) === String(periodId)
          );
          // The grid hides paused rows on holidays; the PDF must agree.
          if (!entry || (column.isHoliday && !entry.is_holiday_override)) return null;
          return entry;
        },
        subjectName: (id) => subjectNames.get(String(id)) || `Subject #${id}`,
        teacherName: (id) => teacherNames.get(String(id)) || `Teacher #${id}`,
        entryTimeLabel: (entry, periodId) => {
          const [start, end] = resolveEntryTimes(entry, periodById);
          const base = String(periodById.get(String(periodId))?.period_time || "").split(" - ");
          const timeKey = (values) => values.map((value) => toTimeInput(value || "")).join("|");
          return timeKey([start, end]) !== timeKey(base) ? compactClockRange(start, end) : null;
        },
        periodLabel: (periodId) => {
          const row = periodRows.find((item) => item.id === String(periodId));
          return row?.no ?? null;
        },
      });

      await downloadTimetablePdf(model);
    } catch {
      setExportError("Could not export the timetable PDF. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  const todayLabel = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(now);

  const attendancePercent = attendanceStats.current;
  const ringTone = attendanceTone;
  const delta = attendanceStats.delta;
  const trendTone = delta == null || delta === 0 ? "flat" : delta > 0 ? "up" : "down";
  const nextLesson = kpi.next;
  const breakSummary = kpi.breaks.length
    ? `Breaks: ${kpi.breaks
        .slice(0, 2)
        .map((item) => compactClockRange(item.start, item.end))
        .join(", ")}`
    : "No breaks scheduled";

  return (
    <div className={styles.page}>
      <PageHeader
        className={styles.pageHeader}
        icon={<CalendarDays size={22} aria-hidden="true" />}
        title="Timetable"
        subtitle={
          selectedChild
            ? `View ${selectedChild.name}'s weekly class schedule and upcoming lessons.`
            : "Weekly class schedule and upcoming lessons"
        }
        action={
          <div className={styles.headerControls}>
            {years.length > 0 && (
              <div className={styles.headerField}>
                <span className={styles.headerLabel}>Academic Year</span>
                <Select
                  id="timetable-year"
                  className={styles.headerSelect}
                  aria-label="Academic year"
                  value={yearId || (selectedYear ? String(selectedYear.year_id) : "")}
                  onChange={handleYearChange}
                  disabled={yearsQuery.loading}
                  title="Changing the year jumps to the current week of that academic year"
                >
                  {years.map((year) => (
                    <option key={year.year_id} value={String(year.year_id)}>
                      {year.name || `${year.start_date?.slice(0, 4)} – ${year.end_date?.slice(0, 4)}`}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            <Button
              variant="outline"
              className={styles.headerButton}
              onClick={handleExportPdf}
              disabled={exporting || loading || !visibleColumns.length || !periodRows.length}
            >
              <Download size={16} aria-hidden="true" />
              {exporting ? "Preparing…" : "Download Timetable (PDF)"}
            </Button>
            <Button
              variant="outline"
              className={styles.headerButton}
              onClick={() => window.print()}
            >
              <Printer size={16} aria-hidden="true" />
              Print
            </Button>
          </div>
        }
      />

      {exportError && (
        <p className={styles.exportError} role="alert">
          {exportError}
        </p>
      )}

      <TimetableWeekToolbar
        weekStart={weekStart}
        onChange={setWeekStart}
        busy={loading}
        isCurrentWeek={isCurrentWeek}
      />

      <section className={styles.summaryRow} aria-label="This week at a glance">
        <article className={`${styles.summaryCard} ${styles.attendanceCard}`}>
          <div className={styles.ring} data-tone={ringTone}>
            <svg
              viewBox="0 0 42 42"
              className={styles.ringSvg}
              role="img"
              aria-label={`Weekly attendance ${formatPercent(attendancePercent)}`}
            >
              <circle className={styles.ringTrack} cx="21" cy="21" r="15.9155" pathLength="100" />
              <circle
                className={styles.ringFill}
                cx="21"
                cy="21"
                r="15.9155"
                fill="none"
                pathLength="100"
                strokeDasharray={`${attendancePercent == null ? 0 : attendancePercent} 100`}
                strokeDashoffset="25"
              />
            </svg>
            <span className={styles.ringText}>{formatPercent(attendancePercent)}</span>
          </div>
          <div className={styles.statBody}>
            <h2 className={styles.statLabel}>Weekly Attendance</h2>
            <p className={styles.statSubtle}>(so far)</p>
            <p className={styles.statTrend} data-tone={trendTone}>
              {delta == null
                ? "No previous week data"
                : `${delta > 0 ? "↑" : delta < 0 ? "↓" : "→"} ${
                    delta > 0 ? "+" : ""
                  }${delta}% vs last week`}
            </p>
          </div>
        </article>

        <article className={styles.summaryCard}>
          <span className={styles.statIcon} data-tone="blue" aria-hidden="true">
            <Layers size={20} />
          </span>
          <div className={styles.statBody}>
            <h2 className={styles.statLabel}>Total Classes</h2>
            <p className={styles.statValue}>{kpi.total}</p>
            <p className={styles.statDetail}>{kpi.scope}</p>
          </div>
        </article>

        <article className={styles.summaryCard}>
          <span className={styles.statIcon} data-tone="green" aria-hidden="true">
            <Check size={20} strokeWidth={3} />
          </span>
          <div className={styles.statBody}>
            <h2 className={styles.statLabel}>Completed</h2>
            <p className={styles.statValue}>{kpi.completed}</p>
            <p className={styles.statDetail}>({kpi.completionPercent}%)</p>
          </div>
        </article>

        <article className={styles.summaryCard}>
          <span className={styles.statIcon} data-tone="purple" aria-hidden="true">
            <Play size={18} fill="currentColor" strokeWidth={0} />
          </span>
          <div className={styles.statBody}>
            <h2 className={styles.statLabel}>Next Class</h2>
            <p className={styles.statValueSmall}>{nextLesson ? nextLesson.subject : "—"}</p>
            <p className={styles.statDetail}>
              {nextLesson
                ? `${nextLesson.date === todayIso ? "" : `${WEEKDAYS[nextLesson.dayIndex]} `}${compactClockRange(
                    nextLesson.start,
                    nextLesson.end
                  )}`
                : "No upcoming classes"}
            </p>
          </div>
        </article>

        <article className={styles.summaryCard}>
          <span className={styles.statIcon} data-tone="yellow" aria-hidden="true">
            <Clock3 size={20} />
          </span>
          <div className={styles.statBody}>
            <h2 className={styles.statLabel}>School Hours</h2>
            <p className={styles.statValueSmall}>
              {kpi.schoolStart && kpi.schoolEnd
                ? `${displayTime(kpi.schoolStart)} – ${displayTime(kpi.schoolEnd)}`
                : "—"}
            </p>
            <p className={styles.statDetail}>{breakSummary}</p>
          </div>
        </article>
      </section>

      <div className={styles.mainRow}>
        <Card className={styles.todayCard}>
          <PanelHead
            icon={CalendarDays}
            title={"Today's Schedule"}
            meta={todayLabel}
            action={
              <span className={styles.todayPill}>{isCurrentWeek ? "Today" : "This week"}</span>
            }
          />
          {renderTodaySection()}
        </Card>

        <Card className={styles.weeklyCard}>
          <div className={styles.weeklyHead}>
            <div className={styles.tabs} role="group" aria-label="Timetable view">
              <button
                type="button"
                aria-pressed={view === "week"}
                className={`${styles.tab} ${view === "week" ? styles.tabActive : ""}`}
                onClick={() => setView("week")}
              >
                Weekly View
              </button>
              <button
                type="button"
                aria-pressed={view === "day"}
                className={`${styles.tab} ${view === "day" ? styles.tabActive : ""}`}
                onClick={() => setView("day")}
              >
                Daily View
              </button>
            </div>
            <h2 className={styles.weeklyTitle}>
              <CalendarRange aria-hidden="true" className={styles.panelIcon} />
              {view === "week" ? "Weekly Timetable" : "Daily Timetable"}
            </h2>
          </div>

          {loading ? (
            <Spinner label="Loading weekly timetable" />
          ) : error ? (
            <ErrorBanner message={error} />
          ) : weekColumns.some((column) => column.entries.length > 0 || column.isHoliday) ? (
            view === "week" ? renderWeeklyGrid() : renderDailyView()
          ) : (
            <EmptyState>No timetable has been published for this class yet.</EmptyState>
          )}
        </Card>
      </div>

      <div className={styles.bottomRow}>
        <Card className={styles.panel}>
          <PanelHead
            icon={Clock3}
            title="Upcoming Classes"
            action={
              upcomingAll.length > 3 ? (
                <button
                  type="button"
                  className={styles.panelLink}
                  onClick={() => setShowAllUpcoming((value) => !value)}
                  aria-expanded={showAllUpcoming}
                >
                  {showAllUpcoming ? "Show less" : "View All"}
                  <ArrowRight aria-hidden="true" />
                </button>
              ) : null
            }
          />

          {upcomingAll.length === 0 ? (
            <EmptyState>No upcoming classes scheduled.</EmptyState>
          ) : (
            <ul className={styles.upcomingList}>
              {visibleUpcoming.map((item) => {
                const Icon = subjectIcon(item.subject);
                return (
                  <li key={item.key} className={styles.upcomingItem}>
                    <span
                      className={`${styles.upcomingIcon} ${subjectToneClass(item.subjectId)}`}
                      aria-hidden="true"
                    >
                      <Icon size={18} />
                    </span>
                    <span className={styles.upcomingCopy}>
                      <strong className={styles.upcomingSubject}>{item.subject}</strong>
                      <span className={styles.upcomingMeta}>
                        {item.day}, {item.time}
                        {item.teacher ? ` · ${item.teacher}` : ""}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card className={styles.panel}>
          <PanelHead
            icon={Megaphone}
            title="Schedule Updates"
            action={
              scheduleUpdates.length > 2 ? (
                <button
                  type="button"
                  className={styles.panelLink}
                  onClick={() => setShowAllUpdates((value) => !value)}
                  aria-expanded={showAllUpdates}
                >
                  {showAllUpdates ? "Show less" : "View All"}
                  <ArrowRight aria-hidden="true" />
                </button>
              ) : null
            }
          />

          {scheduleUpdates.length === 0 ? (
            <EmptyState>No schedule changes for this week.</EmptyState>
          ) : (
            <ul className={styles.updatesList}>
              {visibleUpdates.map((update) => {
                const Icon = update.type === "moved" ? CalendarCheck2 : Info;
                return (
                  <li key={update.key} className={styles.updateItem}>
                    <span
                      className={styles.updateIcon}
                      data-tone={update.type === "moved" ? "green" : "blue"}
                      aria-hidden="true"
                    >
                      <Icon size={18} />
                    </span>
                    <span className={styles.updateCopy}>
                      <strong className={styles.updateTitle}>{update.title}</strong>
                      <span className={styles.updateDetail}>{update.detail}</span>
                    </span>
                    <time className={styles.updateDate} dateTime={update.date}>
                      {shortDate(update.date)}
                    </time>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
