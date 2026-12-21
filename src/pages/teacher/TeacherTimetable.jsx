import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowRight,
  BarChart3,
  BookMarked,
  BookOpen,
  Calculator,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Coffee,
  Download,
  FlaskConical,
  Globe2,
  GraduationCap,
  Languages,
  Layers3,
  Monitor,
  Palette,
  Printer,
  Search,
  Timer,
  UsersRound,
} from "lucide-react";
import Tabs from "../../components/ui/Tabs";
import Select from "../../components/ui/Select";
import DatePicker from "../../components/ui/DatePicker";
import RightDrawer from "../../components/ui/RightDrawer";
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
const DAY_NAMES = {
  Mon: "Monday",
  Tue: "Tuesday",
  Wed: "Wednesday",
  Thu: "Thursday",
  Fri: "Friday",
  Sat: "Saturday",
  Sun: "Sunday",
};
const DAY_ORDER = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEKEND_DAYS = new Set(["Sat", "Sun"]);
// Weekend columns only earn their space when something is actually scheduled.
// The feeds mark every day as a school day, so empty weekends would otherwise
// inflate the grid and the free-period count.
function inTeachingWeek(day) {
  if (!day) return false;
  const weekday = day.day_of_week || day.day;
  if (!WEEKEND_DAYS.has(weekday)) return true;
  return Array.isArray(day.entries) && day.entries.length > 0;
}
const TABS = [
  { id: "mine", label: "My Timetable", icon: CalendarDays },
  { id: "daily", label: "Daily Schedule", icon: Clock3 },
  { id: "class", label: "Class Timetable", icon: UsersRound },
  { id: "workload", label: "Workload", icon: BarChart3 },
];
const TAB_COPY = {
  mine: {
    title: "My Timetable",
    subtitle: "My weekly teaching schedule, classes and periods.",
  },
  daily: {
    title: "Daily Schedule",
    subtitle: "Your classes and activities for the selected day.",
  },
  class: {
    title: "Class Timetable",
    subtitle: "View the weekly timetable for one of your classes.",
  },
  workload: {
    title: "Workload Overview",
    subtitle: "Your teaching load, hours and distribution across classes and subjects.",
  },
};

/* Soft, stable subject colours shared by cards, dots and the workload donut. */
const SUBJECT_TONES = [
  { surface: "#e6f3fb", strong: "#3d9dc9", ink: "#14556f" },
  { surface: "#e5f6ed", strong: "#4caf7d", ink: "#1d6a43" },
  { surface: "#ebe7fb", strong: "#7b68d9", ink: "#46359b" },
  { surface: "#fdf1da", strong: "#d99a2b", ink: "#7a5300" },
  { surface: "#fde8ee", strong: "#db5f80", ink: "#8d2941" },
  { surface: "#e2f5f5", strong: "#39b0b7", ink: "#0d5a5f" },
  { surface: "#eaf6e3", strong: "#6aa84f", ink: "#3b6128" },
  { surface: "#eceffb", strong: "#5a6fd6", ink: "#2c3c91" },
  { surface: "#fdefe4", strong: "#d9823f", ink: "#7d4315" },
  { surface: "#eef2f5", strong: "#8497a4", ink: "#445866" },
];

function subjectTone(subjectId) {
  const numeric = Number(subjectId);
  const index = Number.isFinite(numeric) && numeric > 0 ? numeric % SUBJECT_TONES.length : 0;
  return SUBJECT_TONES[index];
}

function subjectStyle(subjectId) {
  const tone = subjectTone(subjectId);
  return {
    "--tt-bg": tone.surface,
    "--tt-ink": tone.ink,
    "--tt-strong": tone.strong,
  };
}

/**
 * Rounded shares that still add up to 100%, so a breakdown legend never shows
 * 8 x 13% = 104% for eight equal subjects.
 */
function percentShares(items, total) {
  if (!total) return items.map(() => 0);
  const raw = items.map((item) => (item.periods / total) * 100);
  const shares = raw.map(Math.floor);
  let remainder = 100 - shares.reduce((sum, value) => sum + value, 0);
  const byFraction = raw
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction);
  for (let step = 0; remainder > 0 && byFraction.length; step += 1) {
    shares[byFraction[step % byFraction.length].index] += 1;
    remainder -= 1;
  }
  return shares;
}

function subjectIcon(name) {
  const value = String(name || "").toLowerCase();
  if (value.includes("math")) return Calculator;
  if (value.includes("science") || value.includes("physics") || value.includes("chemistry") || value.includes("biology")) {
    return FlaskConical;
  }
  if (value.includes("social") || value.includes("history") || value.includes("geography")) return Globe2;
  if (value.includes("computer") || value.includes("ict") || value.includes("coding")) return Monitor;
  if (value.includes("hindi") || value.includes("language") || value.includes("english")) return Languages;
  if (value.includes("physical") || value.includes("sport") || value.includes("health")) return Activity;
  if (value.includes("art") || value.includes("music") || value.includes("craft")) return Palette;
  return BookOpen;
}

function periodClock(row) {
  const [start = "", end = ""] = String(row?.period_time || "").split(" - ");
  const startTime = toTimeInput(start);
  const endTime = toTimeInput(end);
  if (!startTime || !endTime) return row?.period_time || "—";
  return `${startTime} – ${endTime}`;
}

function rowDuration(row) {
  const [start = "", end = ""] = String(row?.period_time || "").split(" - ");
  const startTime = toTimeInput(start);
  const endTime = toTimeInput(end);
  if (!startTime || !endTime) return 0;
  return entryDurationMinutes({ period_start_time: startTime, period_end_time: endTime });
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
  return start && end ? `${start} – ${end}` : "";
}

function workingDaysLabel(days) {
  const source = (Array.isArray(days) ? days : []).filter(
    (day) => day && day.is_school_day !== false,
  );
  // Some feeds mark every weekday as a school day and simply omit entries for
  // the weekend. Prefer the days that actually carry lessons, then fall back to
  // the configured school days when the class has no timetable at all.
  const scheduled = source.filter((day) => (day.entries || []).length > 0);
  const active = (scheduled.length ? scheduled : source).map((day) => day.day_of_week);
  const names = DAY_ORDER.filter((day) => active.includes(day));
  if (!names.length) return "—";
  const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  if (weekdays.every((day) => names.includes(day)) && !names.includes("Sat") && !names.includes("Sun")) {
    return "Mon – Fri";
  }
  if (weekdays.every((day) => names.includes(day)) && names.includes("Sat") && !names.includes("Sun")) {
    return "Mon – Sat";
  }
  if (names.length === 1) return DAY_NAMES[names[0]] || names[0];
  return `${names[0]} – ${names[names.length - 1]}`;
}

function periodDurationLabel(periods) {
  const minutes = (Array.isArray(periods) ? periods : [])
    .map((period) => {
      const [start = "", end = ""] = String(period?.period_time || "").split(" - ");
      return entryDurationMinutes({
        period_start_time: toTimeInput(start),
        period_end_time: toTimeInput(end),
      });
    })
    .filter((value) => value > 0)
    .sort((a, b) => a - b);
  if (!minutes.length) return "—";
  return `${minutes[Math.floor(minutes.length / 2)]} min`;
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

function StatStrip({ stats, label }) {
  return (
    <section className={styles.statStrip} aria-label={label}>
      {stats.map((stat) => {
        const Icon = stat.icon || Layers3;
        return (
          <article key={stat.key} className={styles.statCard} data-tone={stat.tone || "blue"}>
            <span className={styles.statIcon} aria-hidden="true">
              <Icon size={20} />
            </span>
            <div className={styles.statCopy}>
              <span>{stat.label}</span>
              <strong>{stat.value}</strong>
            </div>
          </article>
        );
      })}
    </section>
  );
}

function SubjectLegend({ subjects, label = "Subject legend" }) {
  if (!subjects.length) return null;
  return (
    <div className={styles.legend}>
      <span className={styles.legendLabel}>{label}</span>
      {subjects.map((subject) => (
        <span key={subject.id} className={styles.legendItem}>
          <span
            className={styles.legendDot}
            style={{ background: subjectTone(subject.id).strong }}
            aria-hidden="true"
          />
          {subject.name}
        </span>
      ))}
    </div>
  );
}

function EntryCard({
  entry,
  subject,
  teacher,
  status,
  compact = false,
  periodNo,
  showTeacher = false,
  onClick,
}) {
  const clock = entryClock(entry);
  const resolvedPeriodNo = periodNo ?? entry.period_no;
  const timing = compact
    ? [
        resolvedPeriodNo != null ? `P${resolvedPeriodNo}` : "P–",
        clock || "Time not configured",
      ].join(" · ")
    : "";
  const SubjectIcon = subjectIcon(subject);
  const meta = [entry.class_name, showTeacher ? teacher : ""].filter(Boolean).join(" · ");

  return (
    <button
      type="button"
      className={`${styles.entryCard} ${compact ? styles.entryCardCompact : ""}`}
      style={subjectStyle(entry.subject_id)}
      data-status={statusState(status)}
      onClick={onClick}
      aria-label={`${subject}${meta ? `, ${meta}` : ""}, ${status}`}
    >
      <span className={styles.entryIcon} aria-hidden="true">
        <SubjectIcon size={compact ? 13 : 15} />
      </span>
      <span className={styles.entryText}>
        <span className={styles.entrySubject}>{subject}</span>
        {compact && <span className={styles.entryTiming}>{timing}</span>}
        {meta && <span className={styles.entryMeta}>{meta}</span>}
      </span>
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
        <TimetableWeekHeader columns={weekColumns} weekStart={weekStart} caption="Period" todayDate={today} />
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
                {column.entries.map((entry) =>
                  entry.subject_id == null ? (
                    // A configured slot without a subject is an empty period,
                    // not a lesson, so it reads as Free instead of Unassigned.
                    <span key={entry.entry_id} className={styles.freeSlot}>
                      Free
                    </span>
                  ) : (
                    <EntryCard
                      key={entry.entry_id}
                      entry={entry}
                      subject={subjectName(entry)}
                      teacher={teacherName(entry)}
                      status={teacherEntryStatus(entry)}
                      compact
                      periodNo={periodNumber(entry)}
                      showTeacher
                      onClick={() => onOpen(entry)}
                    />
                  ),
                )}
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

function DailyTimeline({
  dayData,
  rows,
  timeline,
  counts,
  today,
  subjectName,
  teacherName,
  onOpen,
}) {
  const entries = Array.isArray(dayData?.entries) ? dayData.entries : [];
  const assigned = entries.filter((entry) => entry?.subject_id != null);
  const dayLabel = DAY_NAMES[dayData?.day_of_week] || dayData?.day_of_week || "";
  const totalMinutes = assigned.reduce(
    (total, entry) => total + entryDurationMinutes(entry),
    0,
  );
  const nextItem = timeline.find((item) => item.status === "Current")
    || timeline.find((item) => item.status === "Upcoming");
  const classGroups = useMemo(() => {
    const map = new Map();
    for (const item of timeline) {
      if (!item.entry) continue;
      const key = item.entry.class_id != null ? String(item.entry.class_id) : "unassigned";
      const existing = map.get(key) || {
        id: item.entry.class_id,
        name:
          item.entry.class_name ||
          (item.entry.class_id != null ? `Class #${item.entry.class_id}` : "Unassigned"),
        count: 0,
      };
      existing.count += 1;
      map.set(key, existing);
    }
    return [...map.values()];
  }, [timeline]);
  const NextIcon = nextItem?.entry ? subjectIcon(subjectName(nextItem.entry)) : ArrowRight;

  return (
    <div className={styles.dailyLayout}>
      <div className={styles.dailyMain}>
        <div className={styles.dayHeading}>
          <div>
            <h2>{dayLabel || "Selected day"}</h2>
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
            {timeline.map(({ row, entry, status }) => (
              <li key={row.period_id} className={styles.timelineRow} data-status={statusState(status)}>
                <div className={styles.timelineTime}>
                  <span className={styles.timelineClock}>{periodClock(row)}</span>
                  <span className={styles.timelineDuration}>
                    {rowDuration(row) ? formatDuration(rowDuration(row)) : "Time not configured"}
                  </span>
                </div>
                <span className={styles.timelineMarker} aria-hidden="true" />
                <div className={styles.timelineBody}>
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
                      {dayData?.is_holiday ? "Holiday" : "Free Period"}
                    </span>
                  )}
                </div>
                <span className={styles.statusPill} data-status={statusState(status)}>
                  {status}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>

      <aside className={styles.dailyRail} aria-label="Day summary">
        <section className={styles.railCard}>
          <div className={styles.railHead}>
            <span className={styles.railIcon} aria-hidden="true">
              <CalendarClock size={16} />
            </span>
            <h3>{nextItem?.status === "Current" ? "Current period" : "Next period"}</h3>
          </div>
          {nextItem ? (
            <div className={styles.nextCard} style={subjectStyle(nextItem.entry?.subject_id)}>
              <span className={styles.nextSubject}>
                <NextIcon size={18} aria-hidden="true" />
                {subjectName(nextItem.entry)}
              </span>
              {nextItem.entry?.class_name && (
                <span className={styles.nextMeta}>{nextItem.entry.class_name}</span>
              )}
              <span className={styles.nextTime}>
                <Clock3 size={14} aria-hidden="true" />
                {periodClock(nextItem.row)}
                {rowDuration(nextItem.row) ? ` · ${formatDuration(rowDuration(nextItem.row))}` : ""}
              </span>
            </div>
          ) : (
            <p className={styles.railEmpty}>No upcoming period today.</p>
          )}
        </section>

        <section className={styles.railCard}>
          <div className={styles.railHead}>
            <span className={styles.railIcon} aria-hidden="true">
              <BarChart3 size={16} />
            </span>
            <h3>Today&apos;s summary</h3>
          </div>
          <dl className={styles.summaryList}>
            <div>
              <dt><Layers3 size={15} aria-hidden="true" />Teaching periods</dt>
              <dd>{assigned.length}</dd>
            </div>
            <div>
              <dt><Coffee size={15} aria-hidden="true" />Free periods</dt>
              <dd>{counts.free}</dd>
            </div>
            <div>
              <dt><Timer size={15} aria-hidden="true" />Total teaching time</dt>
              <dd>{formatDuration(totalMinutes)}</dd>
            </div>
          </dl>
        </section>

        <section className={styles.railCard}>
          <div className={styles.railHead}>
            <span className={styles.railIcon} aria-hidden="true">
              <GraduationCap size={16} />
            </span>
            <h3>Today&apos;s classes</h3>
          </div>
          {classGroups.length ? (
            <ul className={styles.classesList}>
              {classGroups.map((group) => (
                <li key={`${group.id ?? "unassigned"}-${group.name}`} className={styles.classRow}>
                  <span
                    className={styles.classDot}
                    style={{ background: subjectTone(group.id).strong }}
                    aria-hidden="true"
                  />
                  <span>{group.name}</span>
                  <strong>{group.count}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.railEmpty}>No classes scheduled.</p>
          )}
        </section>
      </aside>
    </div>
  );
}

function WorkloadView({ workload, subjects, classes }) {
  const max = Math.max(1, ...workload.daily.map((item) => item.periods));
  const chartWidth = 560;
  const chartHeight = 190;
  const left = 34;
  const bottom = 26;
  const plotWidth = chartWidth - left - 8;
  const plotHeight = chartHeight - bottom - 10;
  const barGap = workload.daily.length > 1
    ? plotWidth / workload.daily.length
    : plotWidth;
  const barWidth = Math.min(52, barGap * 0.58);
  const totalSubjects = subjects.reduce((total, item) => total + item.periods, 0);
  const totalClasses = classes.reduce((total, item) => total + item.periods, 0);
  const subjectShares = percentShares(subjects, totalSubjects);
  const classShares = percentShares(classes, totalClasses);
  const donutStops = [];
  let cursor = 0;
  for (const item of subjects) {
    const sweep = totalSubjects ? (item.periods / totalSubjects) * 360 : 0;
    donutStops.push(
      `${subjectTone(item.id).strong} ${cursor}deg ${cursor + sweep}deg`,
    );
    cursor += sweep;
  }
  const donutBackground = totalSubjects
    ? `conic-gradient(${donutStops.join(", ")})`
    : "conic-gradient(var(--color-neutral-200) 0deg 360deg)";
  const gridValues = [max, Math.round(max / 2), 0];

  return (
    <div className={styles.workloadLayout}>
      <div className={styles.workloadPanels}>
        <section className={styles.workloadPanel} aria-label="Daily teaching distribution">
          <div className={styles.panelHead}>
            <span className={styles.panelIcon} aria-hidden="true">
              <BarChart3 size={18} />
            </span>
            <div>
              <h2>Teaching periods by weekday</h2>
              <p>Periods scheduled from the same week response.</p>
            </div>
          </div>
          {workload.daily.length ? (
            <div className={styles.chartWrap}>
              <svg
                className={styles.barChart}
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                role="img"
                aria-label="Teaching periods by weekday"
              >
                <title>Teaching periods by weekday</title>
                {gridValues.map((value) => {
                  const y = 10 + plotHeight - (value / max) * plotHeight;
                  return (
                    <g key={value}>
                      <line
                        x1={left}
                        y1={y}
                        x2={chartWidth - 8}
                        y2={y}
                        className={styles.chartGrid}
                      />
                      <text x={left - 10} y={y + 4} className={styles.chartTick}>
                        {value}
                      </text>
                    </g>
                  );
                })}
                {workload.daily.map((item, index) => {
                  const height = item.periods
                    ? Math.max(8, (item.periods / max) * plotHeight)
                    : 2;
                  const x = left + index * barGap + (barGap - barWidth) / 2;
                  const y = 10 + plotHeight - height;
                  return (
                    <g key={`${item.day}-${item.date}`}>
                      <rect
                        x={x}
                        y={y}
                        width={barWidth}
                        height={height}
                        rx={5}
                        className={styles.chartBar}
                        data-holiday={item.isHoliday ? "true" : undefined}
                      />
                      <text x={x + barWidth / 2} y={y - 8} className={styles.chartValue}>
                        {item.periods}
                      </text>
                      <text
                        x={x + barWidth / 2}
                        y={10 + plotHeight + 18}
                        className={styles.chartLabel}
                      >
                        {item.day}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          ) : (
            <EmptyState>No teaching periods in this week.</EmptyState>
          )}
        </section>

        <section className={styles.workloadPanel} aria-label="Subject-wise workload">
          <div className={styles.panelHead}>
            <span className={styles.panelIcon} aria-hidden="true">
              <GraduationCap size={18} />
            </span>
            <div>
              <h2>Subject-wise workload</h2>
              <p>How your teaching periods are distributed by subject.</p>
            </div>
          </div>
          {subjects.length ? (
            <div className={styles.donutWrap}>
              <div className={styles.donut} style={{ background: donutBackground }}>
                <div className={styles.donutHole}>
                  <strong>{totalSubjects}</strong>
                  <span>Periods</span>
                </div>
              </div>
              <ul className={styles.donutLegend}>
                {subjects.map((item, index) => (
                  <li key={item.id} className={styles.donutRow}>
                    <span
                      className={styles.donutDot}
                      style={{ background: subjectTone(item.id).strong }}
                      aria-hidden="true"
                    />
                    <span className={styles.donutName}>{item.name}</span>
                    <span className={styles.donutValue}>
                      {item.periods} ({subjectShares[index]}%)
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <EmptyState>No subjects in this week.</EmptyState>
          )}
        </section>
      </div>

      <div className={styles.workloadLower}>
        <section className={styles.workloadPanel} aria-label="Class-wise workload">
          <div className={styles.panelHead}>
            <span className={styles.panelIcon} aria-hidden="true">
              <UsersRound size={18} />
            </span>
            <div>
              <h2>Class-wise workload</h2>
              <p>Teaching periods and hours across your classes.</p>
            </div>
          </div>
          {classes.length ? (
            <div className={styles.classTableWrap}>
              <table className={styles.classTable}>
                <thead>
                  <tr>
                    <th scope="col">Class</th>
                    <th scope="col">Periods / week</th>
                    <th scope="col">Teaching hours</th>
                    <th scope="col">% of total</th>
                  </tr>
                </thead>
                <tbody>
                  {classes.map((item, index) => {
                    const percent = classShares[index] ?? 0;
                    return (
                      <tr key={item.id}>
                        <th scope="row">
                          <span className={styles.classBadge}>{item.name}</span>
                        </th>
                        <td>{item.periods}</td>
                        <td>{formatDuration(item.minutes)}</td>
                        <td>
                          <span className={styles.progressCell}>
                            <span className={styles.progressTrack} aria-hidden="true">
                              <span
                                className={styles.progressBar}
                                style={{ width: `${percent}%` }}
                              />
                            </span>
                            <span>{percent}%</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState>No classes in this week.</EmptyState>
          )}
        </section>

        <section className={styles.workloadPanel} aria-label="Weekly summary">
          <div className={styles.panelHead}>
            <span className={styles.panelIcon} aria-hidden="true">
              <CalendarCheck2 size={18} />
            </span>
            <div>
              <h2>Weekly summary</h2>
              <p>A quick read of your teaching week.</p>
            </div>
          </div>
          <dl className={styles.summaryList}>
            <div>
              <dt><CalendarRange size={15} aria-hidden="true" />Teaching days</dt>
              <dd>{workload.teachingDays}</dd>
            </div>
            <div>
              <dt><BookOpen size={15} aria-hidden="true" />Teaching periods</dt>
              <dd>{workload.teachingPeriods}</dd>
            </div>
            <div>
              <dt><Coffee size={15} aria-hidden="true" />Free periods</dt>
              <dd>{workload.freePeriods}</dd>
            </div>
            <div>
              <dt><Timer size={15} aria-hidden="true" />Total working hours</dt>
              <dd>{workload.hoursLabel}</dd>
            </div>
          </dl>
          <p className={styles.breakNote}>Breaks not configured</p>
        </section>
      </div>
    </div>
  );
}

function EntryDrawer({ drawer, now, subjectName, teacherName, periodNumber, academicYear, onClose }) {
  if (!drawer?.entry) return null;
  const { entry, context } = drawer;
  const status = teacherEntryStatus(entry, now);
  const interval = intervalForEntry(entry);
  const duration = entryDurationMinutes(entry);
  const dayLabel = DAY_NAMES[entry.day_of_week] || entry.day_of_week || "";
  const subject = subjectName(entry);
  const teacher = teacherName(entry);
  const resolvedPeriodNo = context?.periodNo ?? periodNumber(entry);
  const SubjectIcon = subjectIcon(subject);
  const className = entry.class_name || (entry.class_id != null ? `Class #${entry.class_id}` : "Timetable slot");

  return (
    <RightDrawer open
      title="Timetable detail"
      description={`${dayLabel || "Selected day"} · ${subject}`}
      icon={<CalendarClock size={18} aria-hidden="true" />}
      onClose={onClose}
      footer={
        <button type="button" className={styles.drawerCloseButton} onClick={onClose}>
          Close
        </button>
      }
    >
      <div className={styles.drawerBody}>
        <div className={styles.drawerSubject} style={subjectStyle(entry.subject_id)}>
          <span className={styles.drawerSubjectIcon} aria-hidden="true">
            <SubjectIcon size={24} />
          </span>
          <div className={styles.drawerSubjectCopy}>
            <h3>{subject}</h3>
            <p>{className}</p>
          </div>
          <span className={styles.drawerStatus} data-status={statusState(status)}>
            {status}
          </span>
        </div>

        <div className={styles.drawerInfoGrid}>
          <div className={styles.drawerInfoCard}>
            <span className={styles.drawerInfoLabel}>
              <CalendarDays size={15} aria-hidden="true" />
              Day &amp; date
            </span>
            <strong className={styles.drawerInfoValue}>
              {dayLabel}{entry.date ? `, ${formatHolidayDate(entry.date)}` : ""}
            </strong>
          </div>
          <div className={styles.drawerInfoCard}>
            <span className={styles.drawerInfoLabel}>
              <Layers3 size={15} aria-hidden="true" />
              Period
            </span>
            <strong className={styles.drawerInfoValue}>
              {resolvedPeriodNo != null ? `P${resolvedPeriodNo}` : "—"}
            </strong>
          </div>
          <div className={styles.drawerInfoCard}>
            <span className={styles.drawerInfoLabel}>
              <Clock3 size={15} aria-hidden="true" />
              Time
            </span>
            <strong className={styles.drawerInfoValue}>
              {interval
                ? `${toTimeInput(entry.period_start_time)} – ${toTimeInput(entry.period_end_time)}`
                : "Not configured"}
            </strong>
          </div>
        </div>

        <dl className={styles.drawerList}>
          <div>
            <dt><Timer size={16} aria-hidden="true" />Duration</dt>
            <dd>{duration ? formatDuration(duration) : "Not configured"}</dd>
          </div>
          <div>
            <dt><GraduationCap size={16} aria-hidden="true" />Class</dt>
            <dd>{className}</dd>
          </div>
          <div>
            <dt><UsersRound size={16} aria-hidden="true" />Assigned teacher</dt>
            <dd>{teacher}</dd>
          </div>
          <div>
            <dt><CalendarRange size={16} aria-hidden="true" />Academic year</dt>
            <dd>{academicYear || context?.academicYear || "Not provided"}</dd>
          </div>
          <div>
            <dt><BookMarked size={16} aria-hidden="true" />School</dt>
            <dd>
              {context?.schoolName
                || (context?.schoolId != null ? `School #${context.schoolId}` : "Not provided")}
            </dd>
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
    </RightDrawer>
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
  const currentWeekStart = startOfWeekIso();
  const isCurrentWeek = weekStart === currentWeekStart;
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
  const { data: classes } = useApi(() => academicsApi.listClasses(), []);
  const { data: academicYears } = useApi(
    () => academicsApi.listAcademicYears(),
    [],
  );

  const subjectById = useMemo(
    () => new Map((subjects || []).map((item) => [String(item.subject_id), item])),
    [subjects],
  );
  const teacherById = useMemo(
    () => new Map((teachers || []).map((item) => [String(item.teacher_id), item.name])),
    [teachers],
  );
  const classNameById = useMemo(
    () => new Map((classes || []).map((item) => [String(item.class_id), item.name])),
    [classes],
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
  const classNameFor = useCallback(
    (entry) =>
      entry?.class_name ||
      (entry?.class_id != null ? classNameById.get(String(entry.class_id)) : null) ||
      (entry?.class_id != null ? `Class #${entry.class_id}` : "Unassigned"),
    [classNameById],
  );

  const weekEntries = useMemo(
    () => (week?.days || []).flatMap((item) => item.entries || []),
    [week],
  );
  const weekColumns = useMemo(
    () => mergeWeekColumns(buildWeekColumns(weekStart), week),
    [weekStart, week],
  );
  const visibleColumns = useMemo(
    () => weekColumns.filter((column) => inTeachingWeek(column)),
    [weekColumns],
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

  const classEntries = useMemo(
    () => (classWeek?.days || []).flatMap((item) => item.entries || []),
    [classWeek],
  );
  const classSubjectOptions = useMemo(() => {
    const byId = new Map();
    for (const entry of classEntries) {
      if (entry.subject_id == null) continue;
      byId.set(String(entry.subject_id), entrySubject(entry));
    }
    return [...byId.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [classEntries, entrySubject]);

  const academicYearLabel = useMemo(() => {
    const years = academicYears || [];
    const inSession = (item) => !item.start_date || !item.end_date
      ? Boolean(item.is_active)
      : item.start_date <= today && today <= item.end_date;
    const active = years.find((item) => item.is_active && inSession(item))
      || years.find((item) => inSession(item));
    return active?.name || "";
  }, [academicYears, today]);
  const workload = useMemo(
    () => computeTeacherWorkload(
      week ? { ...week, days: (week.days || []).filter(inTeachingWeek) } : week,
      periods,
    ),
    [week, periods],
  );

  const subjectBreakdown = useMemo(() => {
    const map = new Map();
    for (const entry of weekEntries) {
      if (entry.subject_id == null || entry.is_active_on_date === false) continue;
      const key = String(entry.subject_id);
      const existing = map.get(key) || {
        id: entry.subject_id,
        name: entrySubject(entry),
        periods: 0,
        minutes: 0,
      };
      existing.periods += 1;
      existing.minutes += entryDurationMinutes(entry);
      map.set(key, existing);
    }
    return [...map.values()].sort((a, b) => b.periods - a.periods);
  }, [weekEntries, entrySubject]);

  const classBreakdown = useMemo(() => {
    const map = new Map();
    for (const entry of weekEntries) {
      if (entry.subject_id == null || entry.is_active_on_date === false) continue;
      const key = entry.class_id != null ? String(entry.class_id) : "unassigned";
      const existing = map.get(key) || {
        id: key,
        name: classNameFor(entry),
        periods: 0,
        minutes: 0,
      };
      existing.periods += 1;
      existing.minutes += entryDurationMinutes(entry);
      map.set(key, existing);
    }
    return [...map.values()].sort((a, b) => b.periods - a.periods);
  }, [weekEntries, classNameFor]);

  const myStats = useMemo(() => [
    { key: "periods", label: "Total periods", value: workload.teachingPeriods, icon: Layers3, tone: "blue" },
    { key: "hours", label: "Teaching hours", value: workload.hoursLabel, icon: Timer, tone: "green" },
    { key: "classes", label: "Classes", value: workload.classes, icon: UsersRound, tone: "purple" },
    { key: "subjects", label: "Subjects", value: workload.subjects, icon: BookMarked, tone: "amber" },
    { key: "days", label: "Working days", value: workingDaysLabel(week?.days), icon: CalendarRange, tone: "teal" },
  ], [workload, week]);

  const classStats = useMemo(() => {
    if (!classWeek) return null;
    return [
      { key: "periods", label: "Scheduled periods", value: classEntries.filter((entry) => entry.subject_id != null).length, icon: Layers3, tone: "blue" },
      { key: "subjects", label: "Subjects", value: classSubjectOptions.length, icon: BookMarked, tone: "amber" },
      { key: "teachers", label: "Teachers", value: new Set(classEntries.filter((entry) => entry.teacher_id != null).map((entry) => String(entry.teacher_id))).size, icon: GraduationCap, tone: "purple" },
      { key: "duration", label: "Period duration", value: periodDurationLabel(periods), icon: Timer, tone: "green" },
      { key: "days", label: "Working days", value: workingDaysLabel(classWeek?.days), icon: CalendarRange, tone: "teal" },
    ];
  }, [classWeek, classEntries, classSubjectOptions, periods]);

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

  const dayTimeline = useMemo(() => {
    if (!dayData) return [];
    return dayRows.map((row) => {
      const entry = dayEntryByCell.get(String(row.period_id)) || null;
      const status = dayData?.is_holiday && !entry ? "Holiday" : teacherEntryStatus(entry, now);
      return { row, entry, status };
    });
  }, [dayData, dayRows, dayEntryByCell, now]);

  const dailyCounts = useMemo(() => {
    const countStatus = (status) => dayTimeline.filter((item) => item.status === status).length;
    return {
      scheduled: dayTimeline.filter((item) => item.entry).length,
      current: countStatus("Current"),
      upcoming: countStatus("Upcoming"),
      earlier: countStatus("Earlier"),
      free: countStatus("Free"),
    };
  }, [dayTimeline]);

  const dailyStats = useMemo(() => {
    if (!dayData) return null;
    return [
      { key: "total", label: "Total periods", value: dayTimeline.filter((item) => item.entry).length, icon: Layers3, tone: "blue" },
      { key: "current", label: "Current", value: dailyCounts.current, icon: Clock3, tone: "teal" },
      { key: "upcoming", label: "Upcoming", value: dailyCounts.upcoming, icon: ArrowRight, tone: "purple" },
      { key: "earlier", label: "Earlier", value: dailyCounts.earlier, icon: CalendarCheck2, tone: "amber" },
      { key: "free", label: "Free periods", value: dailyCounts.free, icon: Coffee, tone: "rose" },
    ];
  }, [dayData, dayTimeline, dailyCounts]);

  const workloadStats = useMemo(() => [
    { key: "periods", label: "Weekly teaching periods", value: workload.teachingPeriods, icon: CalendarCheck2, tone: "blue" },
    { key: "hours", label: "Scheduled teaching hours", value: workload.hoursLabel, icon: Timer, tone: "green" },
    { key: "classes", label: "Assigned classes", value: workload.classes, icon: UsersRound, tone: "purple" },
    { key: "subjects", label: "Assigned subjects", value: workload.subjects, icon: BookMarked, tone: "amber" },
    { key: "free", label: "Free periods", value: workload.freePeriods, icon: Coffee, tone: "rose" },
  ], [workload]);

  const summaryStats = tab === "mine"
    ? (week ? myStats : null)
    : tab === "daily"
      ? dailyStats
      : tab === "class"
        ? classStats
        : (week ? workloadStats : null);
  const heroCopy = TAB_COPY[tab] || TAB_COPY.mine;

  const classColumns = useMemo(
    () =>
      mergeWeekColumns(buildWeekColumns(weekStart), classWeek).filter((column) =>
        inTeachingWeek(column),
      ),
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
    schoolName: schoolLabel,
    staffId: week?.staff_id,
    academicYear: academicYearLabel,
  };
  const dayContext = {
    schoolId: dayData?.school_id,
    schoolName: schoolLabel,
    staffId: dayData?.staff_id,
    academicYear: academicYearLabel,
    events: dayData?.academic_events || [],
  };
  const classContext = {
    schoolId: classWeek?.school_id,
    schoolName: schoolLabel,
    academicYear: academicYearLabel,
  };

  return (
    <div className={`${styles.page} printArea`}>
      <header className={`${styles.hero} noPrint`}>
        <div className={styles.heroMain}>
          <span className={styles.heroIcon} aria-hidden="true">
            <CalendarDays size={30} />
          </span>
          <div className={styles.heroCopy}>
            <h1 className={styles.heroTitle}>{heroCopy.title}</h1>
            <p className={styles.heroSub}>{heroCopy.subtitle}</p>
          </div>
        </div>
        <div className={styles.heroActions}>
          {academicYearLabel && (
            <span className={styles.yearChip}>
              <CalendarRange size={15} aria-hidden="true" />
              {academicYearLabel}
            </span>
          )}
          <button type="button" className={styles.toolButton} onClick={printTimetable}>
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
      </header>

      {exportError && (
        <div className="noPrint">
          <RequestError message={exportError} onRetry={exportPdf} />
        </div>
      )}

      {summaryStats && (
        <StatStrip stats={summaryStats} label={`${heroCopy.title} summary`} />
      )}

      <div className={`${styles.controlBar} noPrint`}>
        <nav className={styles.viewTabs} aria-label="View">
          <Tabs
            tabs={TABS}
            value={tab}
            onChange={setTab}
            hidePanel
            variant="pills"
            className={styles.tabs}
          />
        </nav>
        <div className={styles.controlNav}>
          {tab === "daily" ? (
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
          ) : (
            <>
              <WeekSelector weekStart={weekStart} onChange={setWeekStart} busy={weekLoading || classLoading} />
              <button
                type="button"
                className={styles.todayButton}
                onClick={() => setWeekStart(currentWeekStart)}
                disabled={isCurrentWeek}
              >
                Today
              </button>
            </>
          )}
        </div>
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
            <div className={styles.gridCard}>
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
              <SubjectLegend subjects={subjectOptions} />
            </div>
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
          {dayError ? (
            <RequestError message={dayError} onRetry={refetchDay} />
          ) : dayLoading || !dayData ? (
            <LoadingState label="Loading your day…" />
          ) : (
            <DailyTimeline
              dayData={dayData}
              rows={dayRows}
              timeline={dayTimeline}
              counts={dailyCounts}
              today={today}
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
                  <option key={String(id)} value={String(id)}>
                    {classNameById.get(String(id)) || `Class #${id}`}
                  </option>
                ))}
              </Select>
            </label>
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
            <div className={styles.gridCard}>
              <ClassTimetableGrid
                weekColumns={classColumns}
                weekStart={weekStart}
                today={today}
                subjectName={entrySubject}
                teacherName={entryTeacher}
                periodNumber={periodNumberFor}
                onOpen={(entry) => openEntry(entry, {
                  ...classContext,
                  periodNo: periodNumberFor(entry),
                })}
              />
              <SubjectLegend subjects={classSubjectOptions} label="Subject colours" />
            </div>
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
            <WorkloadView
              workload={workload}
              subjects={subjectBreakdown}
              classes={classBreakdown}
            />
          )}
        </section>
      )}

      <EntryDrawer
        drawer={drawer}
        now={now}
        subjectName={entrySubject}
        teacherName={entryTeacher}
        periodNumber={periodNumberFor}
        academicYear={academicYearLabel}
        onClose={() => setDrawer(null)}
      />
    </div>
  );
}
