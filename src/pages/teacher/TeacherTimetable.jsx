import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  BookOpen,
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  Printer,
  Search,
  UsersRound,
} from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import Tabs from "../../components/ui/Tabs";
import Select from "../../components/ui/Select";
import DatePicker from "../../components/ui/DatePicker";
import SideDrawer from "../../components/ui/SideDrawer";
import TimetableWeekHeader from "../../components/ui/TimetableWeekHeader";
import WeekSelector from "../../components/ui/WeekSelector";
import LoadingState from "../../components/ui/LoadingState";
import EmptyState from "../../components/ui/EmptyState";
import { ErrorBanner } from "../../components/ui/Primitives";
import { apiErrorMessage } from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import { useTeacherContext } from "../../context/TeacherContext";
import { useApi } from "../../hooks/useApi";
import * as academicsApi from "../../api/academics";
import * as peopleApi from "../../api/people";
import * as timetableApi from "../../api/timetable";
import {
  buildWeekColumns,
  displayTime,
  formatHolidayDate,
  formatWeekRange,
  formatWeekRangeLabel,
  mergeWeekColumns,
  startOfWeekIso,
  toIsoDate,
  toTimeInput,
} from "../../utils/timetableFlow";
import {
  buildTimetablePdfModel,
  downloadTimetablePdf,
} from "../../utils/timetablePdf";
import {
  addDaysIso,
  buildTeacherPeriodRows,
  computeTeacherWorkload,
  entryDurationMinutes,
  formatDuration,
  intervalForEntry,
  matchesTeacherFilters,
  teacherEntryStatus,
} from "../../utils/teacherTimetable";
import styles from "./TeacherTimetable.module.css";

const CLOCK_TICK_MS = 30_000;
const TONE_COUNT = 10;
const DAY_NAMES = {
  Mon: "Monday",
  Tue: "Tuesday",
  Wed: "Wednesday",
  Thu: "Thursday",
  Fri: "Friday",
  Sat: "Saturday",
  Sun: "Sunday",
};
const TABS = [
  { id: "mine", label: "My Timetable", icon: CalendarDays },
  { id: "daily", label: "Daily Schedule", icon: Clock3 },
  { id: "class", label: "Class Timetable", icon: UsersRound },
  { id: "workload", label: "Workload", icon: BarChart3 },
];

function toneClass(subjectId) {
  const numeric = Number(subjectId);
  const index = Number.isFinite(numeric) && numeric > 0 ? numeric % TONE_COUNT : 0;
  return styles[`tone${index}`];
}

function periodClock(row) {
  const [start = "", end = ""] = String(row?.period_time || "").split(" - ");
  if (!start || !end) return row?.period_time || "—";
  return `${displayTime(start)} – ${displayTime(end)}`;
}

function statusState(status) {
  const value = String(status || "").toLowerCase();
  if (value === "current") return "live";
  if (value === "earlier") return "earlier";
  if (value === "free") return "free";
  if (value === "holiday") return "holiday";
  if (value === "upcoming") return "upcoming";
  return "scheduled";
}

function entryClock(entry) {
  const start = toTimeInput(entry?.period_start_time);
  const end = toTimeInput(entry?.period_end_time);
  return start && end ? `${displayTime(start)} – ${displayTime(end)}` : "";
}

function RequestError({ message, onRetry }) {
  return (
    <div className={styles.requestError}>
      <ErrorBanner message={message} />
      <button type="button" className={styles.retryButton} onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}

function EntryCard({ entry, subject, teacher, status, compact = false, periodNo, onClick }) {
  const clock = entryClock(entry);
  const resolvedPeriodNo = periodNo ?? entry.period_no;
  const compactTiming = [
    resolvedPeriodNo != null ? `P${resolvedPeriodNo}` : "P–",
    clock || "Time not configured",
  ].join(" · ");
  return (
    <button
      type="button"
      className={`${styles.entryCard} ${toneClass(entry.subject_id)} ${compact ? styles.entryCardCompact : ""}`}
      data-status={statusState(status)}
      onClick={onClick}
      aria-label={`${subject}, ${teacher}, ${status}`}
    >
      <span className={styles.entryTop}>
        <BookOpen aria-hidden="true" size={compact ? 12 : 14} />
        <span className={styles.entrySubject}>{subject}</span>
        {status === "Current" && <span className={styles.liveDot} aria-hidden="true" />}
      </span>
      {compact && <span className={styles.entryTiming}>{compactTiming}</span>}
      <span className={styles.entryMeta}>{teacher}</span>
      {!compact && entry.class_name && <span className={styles.entryMeta}>{entry.class_name}</span>}
      {status === "Current" && <span className={styles.currentTag}>Current</span>}
    </button>
  );
}

/**
 * The teacher's own week: real period rows down the side, real calendar days
 * across the top, and only assigned slots in the coloured cards.
 */
function TeacherWeekGrid({
  columns,
  rows,
  weekStart,
  today,
  now,
  entryAt,
  unfilteredEntryAt,
  subjectName,
  teacherName,
  onOpen,
}) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.grid}>
        <TimetableWeekHeader
          columns={columns}
          weekStart={weekStart}
          caption="Period / Time"
          todayDate={today}
        />
        <tbody>
          {rows.map((row) => (
            <tr key={row.period_id}>
              <th scope="row" className={styles.periodCell}>
                <span className={styles.periodNo}>
                  {row.period_no != null ? `P${row.period_no}` : "P–"}
                </span>
                <span className={styles.periodTime}>{periodClock(row)}</span>
              </th>
              {columns.map((column) => {
                const entry = entryAt(row.period_id, column.day);
                const assignedEntry = entry || unfilteredEntryAt(row.period_id, column.day);
                const status = teacherEntryStatus(entry, now);
                return (
                  <td
                    key={column.day}
                    className={styles.dayCell}
                    data-today={column.date === today ? "true" : undefined}
                    data-holiday={column.isHoliday ? "true" : undefined}
                  >
                    {entry ? (
                      <EntryCard
                        entry={entry}
                        subject={subjectName(entry)}
                        teacher={teacherName(entry)}
                        status={status}
                        onClick={() => onOpen(entry)}
                      />
                    ) : assignedEntry ? (
                      <span
                        className={styles.filteredSlot}
                        aria-label={assignedEntry.is_active_on_date === false ? "Holiday" : "Lesson hidden by filters"}
                      >
                        {assignedEntry.is_active_on_date === false ? "Holiday" : "Filtered out"}
                      </span>
                    ) : (
                      <span className={styles.freeSlot}>Free</span>
                    )}
                    {column.isHoliday && (
                      <span className={styles.holidayNote}>
                        {column.holidayName || "Holiday"}
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Class timetable is also read-only. It keeps the shared header/body corner
 * contract so holiday columns line up exactly with their day labels.
 */
function ClassTimetableGrid({
  weekColumns,
  weekStart,
  today,
  subjectName,
  teacherName,
  periodNumber,
  onOpen,
}) {
  return (
    <div className={styles.tableWrap}>
      <table className={`${styles.grid} ${styles.classGrid}`}>
        <TimetableWeekHeader columns={weekColumns} weekStart={weekStart} todayDate={today} />
        <tbody>
          <tr>
            {/* Matches the header caption column so holiday notes stay aligned. */}
            <td className="timetable-week-corner" />
            {weekColumns.map((column) => (
              <td
                key={column.day}
                className={column.isHoliday ? "timetable-day-holiday" : undefined}
                data-today={column.date === today ? "true" : undefined}
              >
                {column.entries.map((entry) => (
                  <EntryCard
                    key={entry.entry_id}
                    entry={entry}
                    subject={subjectName(entry)}
                    teacher={teacherName(entry)}
                    status={teacherEntryStatus(entry)}
                    compact
                    periodNo={periodNumber(entry)}
                    onClick={() => onOpen(entry)}
                  />
                ))}
                {column.isHoliday && (
                  <span className={styles.holidayNote}>
                    {column.holidayName || "Holiday"}
                  </span>
                )}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function StatusChips({ counts }) {
  return (
    <div className={styles.chipRow} aria-label="Daily schedule summary">
      <span className={styles.statusChip} data-state="scheduled">
        Scheduled <strong>{counts.scheduled}</strong>
      </span>
      <span className={styles.statusChip} data-state="live">
        Current <strong>{counts.current}</strong>
      </span>
      <span className={styles.statusChip} data-state="upcoming">
        Upcoming <strong>{counts.upcoming}</strong>
      </span>
      <span className={styles.statusChip} data-state="earlier">
        Earlier <strong>{counts.earlier}</strong>
      </span>
      <span className={styles.statusChip} data-state="free">
        Free <strong>{counts.free}</strong>
      </span>
    </div>
  );
}

function DailyTimeline({ dayData, rows, today, now, entryAt, subjectName, teacherName, onOpen }) {
  const entries = Array.isArray(dayData?.entries) ? dayData.entries : [];
  const assigned = entries.filter((entry) => entry?.subject_id != null);
  const timelineRows = rows.map((row) => {
    const entry = entryAt(row.period_id);
    const status = dayData?.is_holiday && !entry ? "Holiday" : teacherEntryStatus(entry, now);
    return { row, entry, status };
  });
  const countStatus = (status) => timelineRows.filter((item) => item.status === status).length;
  const counts = {
    scheduled: assigned.length,
    current: countStatus("Current"),
    upcoming: countStatus("Upcoming"),
    earlier: countStatus("Earlier"),
    free: countStatus("Free"),
  };
  const dayLabel = DAY_NAMES[dayData?.day_of_week] || dayData?.day_of_week || "";

  return (
    <div className={styles.dailyBody}>
      <StatusChips counts={counts} />
      <div className={styles.dayHeading}>
        <div>
          <h3>{dayLabel || "Selected day"}</h3>
          <p>{formatHolidayDate(dayData?.date || today)}</p>
        </div>
        {dayData?.is_holiday && (
          <span className={styles.holidayPill}>{dayData.holiday_name || "Holiday"}</span>
        )}
      </div>
      {!!dayData?.academic_events?.length && (
        <div className={styles.eventList} aria-label="Academic events">
          {dayData.academic_events.map((event) => (
            <span key={event.event_id} className={styles.eventChip}>
              {event.title}
            </span>
          ))}
        </div>
      )}
      {!rows.length ? (
        <EmptyState>No periods are configured for this day.</EmptyState>
      ) : (
        <ol className={styles.timeline}>
          {timelineRows.map(({ row, entry, status }) => {
            return (
              <li key={row.period_id} className={styles.timelineRow} data-status={statusState(status)}>
                <span className={styles.timelineTime}>{periodClock(row)}</span>
                <span className={styles.timelineMarker} aria-hidden="true" />
                <div className={styles.timelineBody}>
                  <span className={styles.timelinePeriod}>
                    {row.period_no != null ? `P${row.period_no}` : "Period"}
                  </span>
                  {entry ? (
                    <EntryCard
                      entry={entry}
                      subject={subjectName(entry)}
                      teacher={teacherName(entry)}
                      status={status}
                      onClick={() => onOpen(entry)}
                    />
                  ) : (
                    <span className={styles.timelineFree}>
                      {dayData?.is_holiday ? "Holiday" : "Free"}
                    </span>
                  )}
                </div>
                <span className={styles.statusPill} data-status={statusState(status)}>
                  {status}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

function WorkloadView({ workload }) {
  const max = Math.max(1, ...workload.daily.map((item) => item.periods));
  const chartWidth = 520;
  const chartHeight = 132;
  const barWidth = 48;
  const gap = workload.daily.length > 1
    ? (chartWidth - workload.daily.length * barWidth) / (workload.daily.length - 1)
    : 0;
  const stats = [
    { key: "periods", label: "Teaching periods", value: workload.teachingPeriods },
    { key: "hours", label: "Teaching hours", value: workload.hoursLabel },
    { key: "classes", label: "Distinct classes", value: workload.classes },
    { key: "subjects", label: "Distinct subjects", value: workload.subjects },
    { key: "free", label: "Free periods", value: workload.freePeriods },
  ];

  return (
    <div className={styles.workloadGrid}>
      <section className={styles.statsPanel} aria-label="Weekly workload summary">
        <div className={styles.sectionHead}>
          <div>
            <h2>Weekly workload</h2>
            <p>Calculated only from your own scheduled periods.</p>
          </div>
        </div>
        <div className={styles.statGrid}>
          {stats.map((stat) => (
            <article key={stat.key} className={styles.statCard}>
              <span>{stat.label}</span>
              <strong>{stat.value}</strong>
            </article>
          ))}
        </div>
        <p className={styles.breakNote}>Breaks not configured</p>
      </section>

      <section className={styles.chartPanel} aria-label="Daily teaching distribution">
        <div className={styles.sectionHead}>
          <div>
            <h2>Daily distribution</h2>
            <p>Teaching periods by weekday, from the same week response.</p>
          </div>
        </div>
        {workload.daily.length ? (
          <svg
            className={styles.barChart}
            viewBox={`0 0 ${chartWidth} ${chartHeight + 28}`}
            role="img"
            aria-label="Teaching periods by weekday"
          >
            <title>Teaching periods by weekday</title>
            <line x1="0" y1={chartHeight} x2={chartWidth} y2={chartHeight} className={styles.chartAxis} />
            {workload.daily.map((item, index) => {
              const height = item.periods ? Math.max(8, (item.periods / max) * (chartHeight - 12)) : 2;
              const x = index * (barWidth + gap);
              return (
                <g key={`${item.day}-${item.date}`}>
                  <rect
                    x={x}
                    y={chartHeight - height}
                    width={barWidth}
                    height={height}
                    rx={4}
                    className={styles.chartBar}
                    data-holiday={item.isHoliday ? "true" : undefined}
                  />
                  <text x={x + barWidth / 2} y={chartHeight - height - 6} className={styles.chartValue}>
                    {item.periods}
                  </text>
                  <text x={x + barWidth / 2} y={chartHeight + 18} className={styles.chartLabel}>
                    {item.day}
                  </text>
                </g>
              );
            })}
          </svg>
        ) : (
          <EmptyState>No teaching periods in this week.</EmptyState>
        )}
      </section>
    </div>
  );
}

function EntryDrawer({ drawer, now, subjectName, teacherName, onClose }) {
  if (!drawer?.entry) return null;
  const { entry, context } = drawer;
  const status = teacherEntryStatus(entry, now);
  const interval = intervalForEntry(entry);
  const duration = entryDurationMinutes(entry);
  const dayLabel = DAY_NAMES[entry.day_of_week] || entry.day_of_week || "";
  const subject = subjectName(entry);
  const teacher = teacherName(entry);

  return (
    <SideDrawer
      title={subject}
      subtitle={`${entry.class_name || (entry.class_id != null ? `Class #${entry.class_id}` : "Timetable slot")} · ${dayLabel}`}
      icon={<CalendarClock size={18} aria-hidden="true" />}
      onClose={onClose}
    >
      <div className={styles.drawerBody}>
        <span className={styles.drawerStatus} data-status={statusState(status)}>
          {status}
        </span>
        <dl className={styles.drawerGrid}>
          <div>
            <dt>Class / section</dt>
            <dd>{entry.class_name || (entry.class_id != null ? `Class #${entry.class_id}` : "—")}</dd>
          </div>
          <div>
            <dt>Day / date</dt>
            <dd>{dayLabel}{entry.date ? ` · ${formatHolidayDate(entry.date)}` : ""}</dd>
          </div>
          <div>
            <dt>Period</dt>
            <dd>{entry.period_no != null ? `P${entry.period_no}` : "—"}</dd>
          </div>
          <div>
            <dt>Time</dt>
            <dd>
              {interval
                ? `${displayTime(toTimeInput(entry.period_start_time))} – ${displayTime(toTimeInput(entry.period_end_time))}`
                : "Not configured"}
            </dd>
          </div>
          <div>
            <dt>Duration</dt>
            <dd>{duration ? formatDuration(duration) : "Not configured"}</dd>
          </div>
          <div>
            <dt>Teacher</dt>
            <dd>{teacher}</dd>
          </div>
          <div>
            <dt>School</dt>
            <dd>{context?.schoolId != null ? `School #${context.schoolId}` : "Not provided"}</dd>
          </div>
          <div>
            <dt>Staff</dt>
            <dd>{context?.staffId != null ? `Staff #${context.staffId}` : "Not provided"}</dd>
          </div>
        </dl>

        {!!context?.events?.length && (
          <div className={styles.drawerEvents}>
            <h3>Academic context</h3>
            <ul>
              {context.events.map((event) => (
                <li key={event.event_id}>
                  {event.title} · {formatHolidayDate(event.start_date)} – {formatHolidayDate(event.end_date)}
                </li>
              ))}
            </ul>
          </div>
        )}

        {entry.is_holiday_override && (
          <p className={styles.drawerNote}>Holiday override: scheduled on a school holiday.</p>
        )}
        {entry.is_active_on_date === false && (
          <p className={styles.drawerNote}>Not active on this date.</p>
        )}
      </div>
    </SideDrawer>
  );
}

export default function TeacherTimetable() {
  const { user } = useAuth();
  const {
    classIds,
    selectedClassId,
    setSelectedClassId,
    loading: contextLoading,
  } = useTeacherContext();

  const [tab, setTab] = useState("mine");
  const [weekStart, setWeekStart] = useState(() => startOfWeekIso());
  const [day, setDay] = useState(() => toIsoDate(new Date()));
  const [now, setNow] = useState(() => new Date());
  const [subjectFilter, setSubjectFilter] = useState("");
  const [query, setQuery] = useState("");
  const [drawer, setDrawer] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(null);

  const today = toIsoDate(now);
  const isCurrentWeek = weekStart === startOfWeekIso();
  const teacherLabel = user?.displayName || user?.name || user?.username || "Teacher";
  const schoolLabel = user?.schoolName || (user?.schoolId != null ? `School #${user.schoolId}` : "School");

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const timer = window.setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    return () => window.clearInterval(timer);
  }, []);

  // Each response belongs to the selection that requested it. useApi drops
  // superseded responses; clearing on change/error also prevents an older
  // schedule from being rendered under a new week, day or class.
  const {
    data: week,
    loading: weekLoading,
    error: weekError,
    refetch: refetchWeek,
  } = useApi(
    () => timetableApi.teacherWeek(weekStart),
    [weekStart],
    { clearOnChange: true, clearOnError: true },
  );
  const {
    data: dayData,
    loading: dayLoading,
    error: dayError,
    refetch: refetchDay,
  } = useApi(
    () => (tab === "daily" ? timetableApi.teacherDay(day) : Promise.resolve(null)),
    [tab, day],
    { clearOnChange: true, clearOnError: true },
  );
  const authorizedClassId = useMemo(
    () => (classIds.some((id) => String(id) === String(selectedClassId)) ? selectedClassId : null),
    [classIds, selectedClassId],
  );
  const {
    data: classWeek,
    loading: classLoading,
    error: classError,
    refetch: refetchClass,
  } = useApi(
    () =>
      tab === "class" && authorizedClassId != null
        ? timetableApi.classTimetableWeek(authorizedClassId, weekStart)
        : Promise.resolve(null),
    [tab, authorizedClassId, weekStart],
    { clearOnChange: true, clearOnError: true },
  );
  const { data: subjects } = useApi(() => academicsApi.listSubjects(), []);
  const { data: periods } = useApi(() => academicsApi.listPeriods(), []);
  const { data: teachers } = useApi(() => peopleApi.listTeachers(), []);
  const { data: academicYears } = useApi(
    () =>
      user?.features?.examinations_enabled
        ? academicsApi.listAcademicYears()
        : Promise.resolve([]),
    [user?.features?.examinations_enabled],
  );

  const subjectById = useMemo(
    () => new Map((subjects || []).map((item) => [String(item.subject_id), item])),
    [subjects],
  );
  const teacherById = useMemo(
    () => new Map((teachers || []).map((item) => [String(item.teacher_id), item.name])),
    [teachers],
  );
  // The class feed supplies period_id but not always period_no; resolve the
  // number from the same catalog used for the grid row headers.
  const periodById = useMemo(
    () => new Map((periods || []).map((item) => [String(item.period_id), item])),
    [periods],
  );
  const periodNumberFor = useCallback(
    (entry) =>
      entry?.period_no ?? periodById.get(String(entry?.period_id))?.period_no ?? null,
    [periodById],
  );
  const subjectNameById = useCallback(
    (id) => {
      if (id == null) return "Unassigned";
      return subjectById.get(String(id))?.name || `Subject #${id}`;
    },
    [subjectById],
  );
  const teacherNameById = useCallback(
    (id) => {
      if (id == null) return "Unassigned";
      return teacherById.get(String(id)) || `Teacher #${id}`;
    },
    [teacherById],
  );
  const entrySubject = useCallback(
    (entry) => entry?.subject_name || subjectNameById(entry?.subject_id),
    [subjectNameById],
  );
  const entryTeacher = useCallback(
    (entry) => entry?.teacher_name || teacherNameById(entry?.teacher_id),
    [teacherNameById],
  );

  const weekEntries = useMemo(
    () => (week?.days || []).flatMap((item) => item.entries || []),
    [week],
  );
  const weekColumns = useMemo(
    () => mergeWeekColumns(buildWeekColumns(weekStart), week),
    [weekStart, week],
  );
  const hasSunday = weekColumns.some(
    (column) => column.day === "Sun" && column.entries.length > 0,
  );
  const visibleColumns = useMemo(
    () => weekColumns.filter((column) => column.day !== "Sun" || hasSunday),
    [weekColumns, hasSunday],
  );
  const periodRows = useMemo(
    () => buildTeacherPeriodRows(periods, weekEntries),
    [periods, weekEntries],
  );

  const allTeacherEntryByCell = useMemo(() => {
    const map = new Map();
    for (const entry of weekEntries) {
      map.set(`${entry.day_of_week}|${entry.period_id}`, entry);
    }
    return map;
  }, [weekEntries]);
  const filteredEntryByCell = useMemo(() => {
    const map = new Map();
    for (const entry of weekEntries) {
      if (matchesTeacherFilters(entry, {
        subjectId: subjectFilter,
        query,
        subjectName: entrySubject(entry),
        teacherName: entryTeacher(entry),
      })) {
        map.set(`${entry.day_of_week}|${entry.period_id}`, entry);
      }
    }
    return map;
  }, [weekEntries, subjectFilter, query, entrySubject, entryTeacher]);

  const subjectOptions = useMemo(() => {
    const byId = new Map();
    for (const entry of weekEntries) {
      if (entry.subject_id == null) continue;
      byId.set(String(entry.subject_id), entrySubject(entry));
    }
    return [...byId.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [weekEntries, entrySubject]);

  const academicYearLabel = useMemo(() => {
    const years = academicYears || [];
    const inSession = (item) => !item.start_date || !item.end_date
      ? Boolean(item.is_active)
      : item.start_date <= today && today <= item.end_date;
    const active = years.find((item) => item.is_active && inSession(item))
      || years.find((item) => inSession(item));
    return active?.name || "";
  }, [academicYears, today]);
  const workload = useMemo(() => computeTeacherWorkload(week, periods), [week, periods]);

  const dayRows = useMemo(
    () => buildTeacherPeriodRows(periods, dayData?.entries || []),
    [periods, dayData],
  );
  const dayEntryByCell = useMemo(() => {
    const map = new Map();
    for (const entry of dayData?.entries || []) {
      map.set(String(entry.period_id), entry);
    }
    return map;
  }, [dayData]);

  const classEntries = useMemo(
    () => (classWeek?.days || []).flatMap((item) => item.entries || []),
    [classWeek],
  );
  const classColumns = useMemo(
    () => mergeWeekColumns(buildWeekColumns(weekStart), classWeek),
    [weekStart, classWeek],
  );
  function openEntry(entry, context = {}) {
    setDrawer({ entry, context });
  }

  async function exportPdf() {
    if (exporting || weekLoading || weekError || !week) return;
    setExporting(true);
    setExportError(null);
    try {
      const model = buildTimetablePdfModel({
        className: `My Timetable - ${teacherLabel} - ${schoolLabel}`,
        weekLabel: `${formatWeekRange(weekStart)}${academicYearLabel ? ` · ${academicYearLabel}` : ""}`,
        weekStart,
        columns: visibleColumns,
        rows: periodRows,
        entryAt: (periodId, day) => allTeacherEntryByCell.get(`${day}|${periodId}`),
        subjectName: subjectNameById,
        teacherName: teacherNameById,
      });
      await downloadTimetablePdf(model);
    } catch (err) {
      setExportError(`PDF export failed: ${apiErrorMessage(err)}`);
    } finally {
      setExporting(false);
    }
  }

  function printTimetable() {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }

  const weekContext = {
    schoolId: week?.school_id,
    staffId: week?.staff_id,
  };
  const dayContext = {
    schoolId: dayData?.school_id,
    staffId: dayData?.staff_id,
    events: dayData?.academic_events || [],
  };
  const classContext = {
    schoolId: classWeek?.school_id,
  };

  return (
    <div className={`${styles.page} printArea`}>
      <PageHeader
        title="My Timetable"
        subtitle="Your weekly schedule, daily flow and teaching workload."
        icon={<CalendarDays size={21} aria-hidden="true" />}
        action={
          <div className={`${styles.headerActions} noPrint`}>
            <label className={styles.viewField}>
              <span>View</span>
              <Select
                value={tab === "daily" ? "daily" : "week"}
                onChange={(event) => setTab(event.target.value === "daily" ? "daily" : "mine")}
                aria-label="View"
              >
                <option value="week">Week</option>
                <option value="daily">Day</option>
              </Select>
            </label>
            <button
              type="button"
              className={styles.toolButton}
              onClick={printTimetable}
            >
              <Printer aria-hidden="true" size={16} />
              Print
            </button>
            <button
              type="button"
              className={styles.toolButton}
              onClick={exportPdf}
              disabled={exporting || weekLoading || Boolean(weekError)}
            >
              <Download aria-hidden="true" size={16} />
              Export PDF
            </button>
          </div>
        }
      />

      {exportError && (
        <div className="noPrint">
          <RequestError message={exportError} onRetry={exportPdf} />
        </div>
      )}

      <div className={`${styles.tabBar} noPrint`}>
        <Tabs
          tabs={TABS}
          value={tab}
          onChange={setTab}
          hidePanel
          className={styles.tabs}
        />
      </div>

      <div className={`${styles.printHeader} noScreen`}>
        <strong>{schoolLabel} · {teacherLabel}</strong>
        <span>{academicYearLabel ? `${academicYearLabel} · ` : ""}{formatWeekRange(weekStart)}</span>
      </div>

      {tab === "mine" && (
        <section
          id="panel-mine"
          role="tabpanel"
          aria-labelledby="tab-mine"
          tabIndex={0}
          className={styles.panel}
          aria-label="My weekly timetable"
        >
          <div className={`${styles.sectionHead} noPrint`}>
            <div>
              <h2>Weekly schedule</h2>
              <p>{formatWeekRangeLabel(weekStart, visibleColumns.length || 6)}</p>
            </div>
            {isCurrentWeek && <span className={styles.currentWeekChip}>Current week</span>}
          </div>
          <div className={`${styles.weekToolbar} noPrint`}>
            <WeekSelector weekStart={weekStart} onChange={setWeekStart} busy={weekLoading} />
          </div>
          <div className={`${styles.filterRow} noPrint`}>
            <label className={styles.searchField}>
              <Search aria-hidden="true" size={15} />
              <span className="sr-only">Search timetable</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search subject, class or teacher"
                aria-label="Search timetable"
              />
            </label>
            <label className={styles.filterField}>
              <span>Subject</span>
              <Select
                value={subjectFilter}
                onChange={(event) => setSubjectFilter(event.target.value)}
                aria-label="Subject filter"
              >
                <option value="">All subjects</option>
                {subjectOptions.map((option) => (
                  <option key={option.id} value={option.id}>{option.name}</option>
                ))}
              </Select>
            </label>
          </div>
          {weekError ? (
            <RequestError message={weekError} onRetry={refetchWeek} />
          ) : weekLoading || !week ? (
            <LoadingState label="Loading your timetable…" />
          ) : !periodRows.length ? (
            <EmptyState>No timetable entries yet.</EmptyState>
          ) : (
            <TeacherWeekGrid
              columns={visibleColumns}
              rows={periodRows}
              weekStart={weekStart}
              today={today}
              now={now}
              entryAt={(periodId, day) => filteredEntryByCell.get(`${day}|${periodId}`)}
              unfilteredEntryAt={(periodId, day) => allTeacherEntryByCell.get(`${day}|${periodId}`)}
              subjectName={entrySubject}
              teacherName={entryTeacher}
              onOpen={(entry) => openEntry(entry, weekContext)}
            />
          )}
        </section>
      )}

      {tab === "daily" && (
        <section
          id="panel-daily"
          role="tabpanel"
          aria-labelledby="tab-daily"
          tabIndex={0}
          className={styles.panel}
          aria-label="Daily schedule"
        >
          <div className={`${styles.sectionHead} noPrint`}>
            <div>
              <h2>Daily schedule</h2>
              <p>{formatHolidayDate(day)}</p>
            </div>
            <div className={styles.dayNav} role="group" aria-label="Select day">
              <button
                type="button"
                className={styles.dayArrow}
                onClick={() => setDay(addDaysIso(day, -1))}
                aria-label="Previous day"
              >
                <ChevronLeft aria-hidden="true" size={18} />
              </button>
              <label className={styles.dayPicker}>
                <DatePicker
                  type="date"
                  value={day}
                  onChange={(event) => event.target.value && setDay(event.target.value)}
                  aria-label="Jump to day"
                  triggerLabel="Open day calendar"
                />
              </label>
              <button
                type="button"
                className={styles.dayArrow}
                onClick={() => setDay(addDaysIso(day, 1))}
                aria-label="Next day"
              >
                <ChevronRight aria-hidden="true" size={18} />
              </button>
              <button
                type="button"
                className={styles.todayButton}
                onClick={() => setDay(today)}
              >
                Today
              </button>
            </div>
          </div>
          {dayError ? (
            <RequestError message={dayError} onRetry={refetchDay} />
          ) : dayLoading || !dayData ? (
            <LoadingState label="Loading your day…" />
          ) : (
            <DailyTimeline
              dayData={dayData}
              rows={dayRows}
              today={today}
              now={now}
              entryAt={(periodId) => dayEntryByCell.get(String(periodId))}
              subjectName={entrySubject}
              teacherName={entryTeacher}
              onOpen={(entry) => openEntry(entry, dayContext)}
            />
          )}
        </section>
      )}

      {tab === "class" && (
        <section
          id="panel-class"
          role="tabpanel"
          aria-labelledby="tab-class"
          tabIndex={0}
          className={styles.panel}
          aria-label="Class timetable"
        >
          <div className={`${styles.sectionHead} noPrint`}>
            <div>
              <h2>Class timetable</h2>
              <p>{formatWeekRangeLabel(weekStart, classColumns.length || 6)}</p>
            </div>
            <label className={styles.filterField}>
              <span>Class</span>
              <Select
                value={authorizedClassId != null ? String(authorizedClassId) : ""}
                onChange={(event) => setSelectedClassId(event.target.value)}
                aria-label="Class"
                disabled={contextLoading || !classIds.length}
              >
                {!classIds.length && <option value="">No classes available</option>}
                {classIds.map((id) => (
                  <option key={String(id)} value={String(id)}>Class #{id}</option>
                ))}
              </Select>
            </label>
          </div>
          <div className={`${styles.weekToolbar} noPrint`}>
            <WeekSelector weekStart={weekStart} onChange={setWeekStart} busy={classLoading} />
          </div>
          {authorizedClassId == null ? (
            <EmptyState>Select one of your classes to view its timetable.</EmptyState>
          ) : classError ? (
            <RequestError message={classError} onRetry={refetchClass} />
          ) : classLoading || !classWeek ? (
            <LoadingState label="Loading class timetable…" />
          ) : !classEntries.length ? (
            <EmptyState>No timetable entries for this class yet.</EmptyState>
          ) : (
            <ClassTimetableGrid
              weekColumns={classColumns}
              weekStart={weekStart}
              today={today}
              subjectName={entrySubject}
              teacherName={entryTeacher}
              periodNumber={periodNumberFor}
              onOpen={(entry) => openEntry(entry, classContext)}
            />
          )}
        </section>
      )}

      {tab === "workload" && (
        <section
          id="panel-workload"
          role="tabpanel"
          aria-labelledby="tab-workload"
          tabIndex={0}
          className={styles.panel}
          aria-label="Teaching workload"
        >
          <div className={`${styles.sectionHead} noPrint`}>
            <div>
              <h2>Teaching workload</h2>
              <p>{formatWeekRangeLabel(weekStart, visibleColumns.length || 6)}</p>
            </div>
          </div>
          {weekError ? (
            <RequestError message={weekError} onRetry={refetchWeek} />
          ) : weekLoading || !week ? (
            <LoadingState label="Loading workload…" />
          ) : (
            <WorkloadView workload={workload} />
          )}
        </section>
      )}

      <EntryDrawer
        drawer={drawer}
        now={now}
        subjectName={entrySubject}
        teacherName={entryTeacher}
        onClose={() => setDrawer(null)}
      />
    </div>
  );
}
