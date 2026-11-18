import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Calendar,
  CalendarCheck,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  Filter,
  Grid,
  Layers,
  List,
  Pencil,
  Plus,
  Repeat2,
  Trash2,
  Trophy,
  Umbrella,
  Users,
  X,
} from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import { useApi } from "../../hooks/useApi";
import * as academicsApi from "../../api/academics";
// import { useToast } from "../../context/ToastContext";
import { Spinner, ErrorBanner, Empty, ConfirmDialog, Select, Modal } from "../../components/ui/Primitives";
import DatePicker from "../../components/ui/DatePicker";
import { apiErrorMessage } from "../../api/client";
import {
  buildMonthGrid,
  formatHolidaySpan,
  groupHolidayRows,
  groupsOverlappingYear,
  holidayDateMap,
  monthTitle,
  shiftMonth,
  todayIso,
} from "../../utils/holidayRange";
import styles from "./AdminAcademicCalendar.module.css";

const EMPTY_YEAR = { name: "", start_date: "", end_date: "" };
const EMPTY_PERIOD = { year_id: "", name: "", start_date: "", end_date: "" };
const EMPTY_EVENT = {
  year_id: "",
  event_type: "exam_period",
  title: "",
  description: "",
  start_date: "",
  end_date: "",
  applicable_class_ids: [],
  subject_ids: [],
};
const EVENT_TYPES = [
  ["exam_period", "Examination Period"],
  ["revision", "Revision / Preparation"],
  ["result_date", "Result Publication"],
  ["other", "School Event"],
];
const VIEW_MODES = [
  ["month", "Month", Grid],
  ["week", "Week", Calendar],
  ["list", "List", List],
];

/* Chip language: one source of truth for the type badge, the calendar chips
 * and the drawer, so a type cannot be lavender in the grid and pink in the
 * detail panel. Tones map to the CSS-module classes below. */
const EVENT_META = {
  exam_period: { tone: "exam", label: "Examination", icon: BookOpen },
  revision: { tone: "revision", label: "Revision", icon: Repeat2 },
  result_date: { tone: "result", label: "Result Publication", icon: Trophy },
  other: { tone: "event", label: "School Event", icon: CalendarDays },
};

/* The category rows in the left rail, in the reference order. */
const CATEGORY_ROWS = [
  { key: "exam_period", label: "Examination", tone: "exam" },
  { key: "result_date", label: "Result Publication", tone: "result" },
  { key: "holiday", label: "Holiday", tone: "holiday" },
  { key: "other", label: "School Event", tone: "event" },
  { key: "revision", label: "Other", tone: "other" },
];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function startOfWeek(iso) {
  const date = new Date(`${iso}T12:00:00`);
  date.setDate(date.getDate() - date.getDay());
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function metaFor(type) {
  return EVENT_META[type] || EVENT_META.other;
}

function fmtDate(iso) {
  if (!iso) return "—";
  const date = new Date(`${String(iso).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function fmtRange(start, end) {
  if (!start) return "—";
  if (!end || end === start) return fmtDate(start);
  return `${fmtDate(start)} – ${fmtDate(end)}`;
}

export default function AdminAcademicCalendar() {
  const years = useApi(() => academicsApi.listAcademicYears(), []);
  const classes = useApi(() => academicsApi.listClasses(), []);
  const subjects = useApi(() => academicsApi.listSubjects(), []);
  const [yearDraft, setYearDraft] = useState(EMPTY_YEAR);
  const [periodDraft, setPeriodDraft] = useState(EMPTY_PERIOD);
  const [eventDraft, setEventDraft] = useState(EMPTY_EVENT);
  const [openYear, setOpenYear] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(null);
  const [showSidebar, setShowSidebar] = useState(false);
  const [calendarView, setCalendarView] = useState("month"); // month, week, list
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [editingEvent, setEditingEvent] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [yearModalOpen, setYearModalOpen] = useState(false);
  const [termsModalYear, setTermsModalYear] = useState(null);
  const [selectedIso, setSelectedIso] = useState(todayIso());

  const periods = useApi(
    () => (openYear ? academicsApi.listAcademicPeriods(openYear) : Promise.resolve([])),
    [openYear]
  );
  const events = useApi(
    () => academicsApi.listAcademicEvents(openYear || undefined),
    [openYear]
  );
  const holidaysApi = useApi(() => academicsApi.listHolidays(), []);

  async function run(action, message) {
    setBusy(true);
    try {
      await action();
      toast(message);
      years.refetch();
      periods.refetch();
      events.refetch();
      return true;
    } catch (err) {
      toast(apiErrorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const yearList = useMemo(() => years.data || [], [years.data]);
  const classList = classes.data || [];
  const subjectList = subjects.data || [];
  const openYearRow = yearList.find((y) => y.year_id === Number(openYear));

  const today = todayIso();
  const initial = new Date();
  const [calYear, setCalYear] = useState(initial.getFullYear());
  const [calMonth, setCalMonth] = useState(initial.getMonth());
  const [calWeekStart, setCalWeekStart] = useState(() => startOfWeek(today));

  const calendarYear =
    openYearRow || yearList.find((y) => y.is_active) || yearList[0] || null;

  /* Open the active year on first load so the header select and the rail agree
   * with the reference screen instead of starting on "all years". */
  const pickedInitialYear = useRef(false);
  useEffect(() => {
    if (pickedInitialYear.current || !yearList.length) return;
    pickedInitialYear.current = true;
    const preferred = yearList.find((y) => y.is_active) || yearList[0];
    setOpenYear(preferred.year_id);
  }, [yearList]);

  const sortedYears = useMemo(
    () => [...yearList].sort((a, b) => String(b.start_date).localeCompare(String(a.start_date))),
    [yearList]
  );
  const firstInactiveId = useMemo(
    () => sortedYears.find((y) => !y.is_active)?.year_id,
    [sortedYears]
  );

  function yearStatus(year) {
    if (year.is_active) return "Active";
    if (year.year_id === firstInactiveId) return "Completed";
    return "Inactive";
  }

  const holidayGroups = useMemo(
    () => groupsOverlappingYear(groupHolidayRows(holidaysApi.data), calendarYear),
    [holidaysApi.data, calendarYear]
  );
  const holidayMap = useMemo(() => holidayDateMap(holidayGroups), [holidayGroups]);

  // When "All years" is selected (openYear is null), show all events without filtering by year dates
  const calendarEvents = useMemo(() => {
    const rows = events.data || [];
    if (!calendarYear || openYear === null) return rows;
    return rows.filter(
      (ev) => ev.start_date <= calendarYear.end_date && ev.end_date >= calendarYear.start_date
    );
  }, [events.data, calendarYear, openYear]);

  const calendarCells = useMemo(
    () => buildMonthGrid(calYear, calMonth, today),
    [calYear, calMonth, today]
  );

  /* The month grid is always six weeks so it cannot jump, but the reference
   * month shows only the weeks that actually contain days of the month. */
  const weeks = useMemo(() => {
    const rows = [];
    for (let index = 0; index < calendarCells.length; index += 7) {
      rows.push(calendarCells.slice(index, index + 7));
    }
    while (rows.length > 1 && !rows[rows.length - 1].some((cell) => cell.inMonth)) {
      rows.pop();
    }
    return rows;
  }, [calendarCells]);

  useEffect(() => {
    if (!calendarYear) return;
    const focus =
      today >= calendarYear.start_date && today <= calendarYear.end_date
        ? today
        : calendarYear.start_date;
    setCalYear(Number(focus.slice(0, 4)));
    setCalMonth(Number(focus.slice(5, 7)) - 1);
  }, [calendarYear, today]);

  useEffect(() => {
    setSelectedIso(today);
    setCalWeekStart(startOfWeek(today));
  }, [today]);

  function shiftCalendar(offset) {
    if (calendarView === "month") {
      const next = shiftMonth(calYear, calMonth, offset);
      setCalYear(next.year);
      setCalMonth(next.monthIndex);
    } else if (calendarView === "week") {
      const next = new Date(calWeekStart);
      next.setDate(next.getDate() + offset * 7);
      setCalWeekStart(next.toISOString().slice(0, 10));
    }
  }

  function goToday() {
    const iso = todayIso();
    setCalYear(Number(iso.slice(0, 4)));
    setCalMonth(Number(iso.slice(5, 7)) - 1);
    setCalWeekStart(startOfWeek(iso));
    setSelectedIso(iso);
  }

  function eventsOn(iso) {
    return calendarEvents.filter((ev) => ev.start_date <= iso && ev.end_date >= iso);
  }

  const yearEventCount = calendarEvents.length;
  const yearHolidayDays = holidayGroups.reduce((sum, group) => sum + group.days, 0);
  const examPeriodCount = calendarEvents.filter((e) => e.event_type === "exam_period").length;
  const revisionCount = calendarEvents.filter((e) => e.event_type === "revision").length;
  const resultDateCount = calendarEvents.filter((e) => e.event_type === "result_date").length;
  const otherEventCount = calendarEvents.filter((e) => e.event_type === "other").length;

  const categoryCounts = {
    exam_period: examPeriodCount,
    result_date: resultDateCount,
    holiday: holidayGroups.length,
    other: otherEventCount,
    revision: revisionCount,
  };
  const totalEventCount = categoryCounts.exam_period + categoryCounts.result_date
    + categoryCounts.holiday + categoryCounts.other + categoryCounts.revision;

  /* One entry per dated thing the grid must paint, holidays included, so the
   * same span logic drives a one-day chip and a multi-day bar. */
  const spanEntries = useMemo(() => {
    const spans = [];
    calendarEvents.forEach((ev) => {
      const meta = metaFor(ev.event_type);
      spans.push({
        id: `ev-${ev.event_id}`,
        title: ev.title,
        tone: meta.tone,
        icon: meta.icon,
        start: ev.start_date,
        end: ev.end_date || ev.start_date,
        event: ev,
      });
    });
    holidayGroups.forEach((group) => {
      spans.push({
        id: `hol-${group.anchor_id}`,
        title: group.occasion,
        tone: "holiday",
        icon: Umbrella,
        start: group.start,
        end: group.end,
        group,
      });
    });
    return spans;
  }, [calendarEvents, holidayGroups]);

  /* Multi-day spans become bars that cross day columns; single-day spans stay
   * as chips inside their cell. Bars are assigned to lanes so overlaps stack
   * instead of covering each other. */
  const weekBars = useMemo(
    () => weeks.map((week) => {
      const weekStart = week[0].iso;
      const weekEnd = week[6].iso;
      const bars = [];
      spanEntries.forEach((span) => {
        if (span.start === span.end) return;
        if (span.end < weekStart || span.start > weekEnd) return;
        const from = span.start < weekStart ? weekStart : span.start;
        const to = span.end > weekEnd ? weekEnd : span.end;
        const c1 = week.findIndex((cell) => cell.iso === from);
        const c2 = week.findIndex((cell) => cell.iso === to);
        if (c1 < 0 || c2 < 0) return;
        bars.push({
          ...span,
          c1,
          c2,
          continuesLeft: span.start < weekStart,
          continuesRight: span.end > weekEnd,
        });
      });
      bars.sort((a, b) => a.c1 - b.c1 || b.c2 - a.c2);
      const laneEnds = [];
      bars.forEach((bar) => {
        let lane = laneEnds.findIndex((end) => end < bar.c1);
        if (lane === -1) lane = laneEnds.length;
        laneEnds[lane] = bar.c2;
        bar.lane = lane;
      });
      return bars;
    }),
    [weeks, spanEntries]
  );

  const className = (id) => classList.find((c) => String(c.class_id) === String(id))?.name || `#${id}`;
  const subjectName = (id) => subjectList.find((s) => String(s.subject_id) === String(id))?.name || `#${id}`;

  function classesLabel(ids = []) {
    if (!ids.length || (classList.length && ids.length === classList.length)) return "All Classes";
    return ids.map(className).join(", ");
  }

  function displayLabel(event) {
    const label = classesLabel(event.applicable_class_ids);
    return label === "All Classes" ? event.title : `${event.title} (${label})`;
  }

  function subjectsLabel(ids = []) {
    if (!ids.length || (subjectList.length && ids.length === subjectList.length)) return "All Subjects";
    return ids.map(subjectName).join(", ");
  }

  function openEventDrawer(event) {
    setEditingEvent(null);
    setSelectedEvent(event);
    setDrawerOpen(true);
  }

  function openCreateEvent(seed = EMPTY_EVENT) {
    setEditingEvent(null);
    setSelectedEvent(null);
    setEventDraft({ ...EMPTY_EVENT, ...seed });
    setDrawerOpen(true);
  }

  function closeDrawer() {
    setDrawerOpen(false);
    setSelectedEvent(null);
    setEditingEvent(null);
  }

  function startEditEvent(event) {
    setEditingEvent(event);
    setEventDraft({
      year_id: event.year_id || "",
      event_type: event.event_type,
      title: event.title,
      description: event.description || "",
      start_date: event.start_date,
      end_date: event.end_date,
      applicable_class_ids: event.applicable_class_ids || [],
      subject_ids: event.subject_ids || [],
    });
  }

  function duplicateEvent(event) {
    openCreateEvent({
      year_id: event.year_id || openYear || "",
      event_type: event.event_type,
      title: `${event.title} (copy)`,
      description: event.description || "",
      start_date: event.start_date,
      end_date: event.end_date,
      applicable_class_ids: event.applicable_class_ids || [],
      subject_ids: event.subject_ids || [],
    });
  }

  async function saveEvent() {
    if (!eventDraft.title.trim() || !eventDraft.start_date) {
      toast("Title the event and choose its start date");
      return;
    }
    const payload = {
      ...eventDraft,
      year_id: eventDraft.year_id ? Number(eventDraft.year_id) : null,
      applicable_class_ids: eventDraft.applicable_class_ids || [],
      subject_ids: eventDraft.subject_ids || [],
      // Single-day events: fallback end_date to start_date when blank
      end_date: eventDraft.end_date || eventDraft.start_date,
    };
    let success = false;
    if (editingEvent) {
      success = await run(
        () => academicsApi.updateAcademicEvent(editingEvent.event_id, payload),
        "Event updated"
      );
    } else {
      success = await run(
        () => academicsApi.createAcademicEvent(payload).then(() => setEventDraft(EMPTY_EVENT)),
        "Event added"
      );
    }
    if (success) {
      setEditingEvent(null);
      closeDrawer();
    }
  }

  function requestDelete(event) {
    setConfirming(event);
  }

  const summaryCards = [
    {
      key: "year",
      icon: <CalendarDays size={22} aria-hidden="true" />,
      tile: styles.tileBlue,
      value: openYear === null ? (yearList.length ? "All years" : "—") : (calendarYear?.name || "—"),
      label: openYear === null ? "Academic Years" : "Current Academic Year",
      pill: calendarYear?.is_active ? "Active" : null,
    },
    {
      key: "events",
      icon: <Layers size={22} aria-hidden="true" />,
      tile: styles.tileIndigo,
      value: totalEventCount,
      label: "Total Events",
      subtitle: "Exams, holidays, results and other events",
    },
    {
      key: "exams",
      icon: <CalendarCheck size={22} aria-hidden="true" />,
      tile: styles.tileGreen,
      value: examPeriodCount,
      label: "Examination Periods",
      subtitle: "Unit, Mid-Term, Annual",
    },
    {
      key: "holidays",
      icon: <Umbrella size={22} aria-hidden="true" />,
      tile: styles.tilePurple,
      value: holidayGroups.length,
      label: "Holidays",
      subtitle: "Planned school holidays",
    },
  ];

  const drawerMeta = selectedEvent ? metaFor(selectedEvent.event_type) : null;

  return (
    <AdminShell>
      <div className={styles.pageShell}>
        {/* Hero — title, year control and the four summary cards sit on the
            dark shell surface like the reference screen. */}
        <header className={styles.pageHeader}>
          <div className={styles.heroTop}>
            <div className={styles.heroCopy}>
              <h1 className={styles.pageTitle}>Academic Calendar</h1>
              <p className={styles.pageSubtitle}>
                Manage academic years, terms, holidays and school events.
              </p>
            </div>
            <div className={styles.heroActions}>
              <label className={styles.yearField}>
                <span className={styles.yearFieldLabel}>Academic Year</span>
                <select
                  className={styles.yearSelect}
                  value={openYear ?? ""}
                  onChange={(event) => setOpenYear(event.target.value ? Number(event.target.value) : null)}
                  aria-label="Academic year"
                >
                  <option value="">All academic years</option>
                  {sortedYears.map((year) => (
                    <option key={year.year_id} value={year.year_id}>
                      {year.name} ({fmtDate(year.start_date)} – {fmtDate(year.end_date)})
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className={styles.ghostBtn}
                onClick={() => setYearModalOpen(true)}
              >
                <Plus size={16} aria-hidden="true" /> Add Academic Year
              </button>
              <button
                type="button"
                className={styles.cyanBtn}
                onClick={() => openCreateEvent({ year_id: openYear || "" })}
              >
                <Plus size={16} aria-hidden="true" /> Add Event
              </button>
            </div>
          </div>

          <div className={styles.summaryGrid}>
            {summaryCards.map((card) => (
              <div key={card.key} className={styles.summaryCard}>
                <span className={`${styles.summaryIcon} ${card.tile}`}>{card.icon}</span>
                <div className={styles.summaryBody}>
                  <p className={styles.summaryValue}>{card.value}</p>
                  <div className={styles.summaryMeta}>
                    <span className={styles.summaryLabel}>{card.label}</span>
                    {card.pill && <span className={styles.activePill}>{card.pill}</span>}
                  </div>
                  {card.subtitle && <p className={styles.summarySubtitle}>{card.subtitle}</p>}
                </div>
              </div>
            ))}
          </div>
        </header>

        {/* Light workspace: year rail, calendar and the details drawer. */}
        <div className={`${styles.workspace} ${drawerOpen ? styles.workspaceWithDrawer : ""}`}>
          <aside className={`${styles.rail} ${showSidebar ? styles.railOpen : ""}`}>
            {showSidebar && (
              <button
                type="button"
                className={styles.railClose}
                onClick={() => setShowSidebar(false)}
                aria-label="Close filters"
              >
                <X size={16} aria-hidden="true" />
              </button>
            )}
            <section className={styles.panel} aria-labelledby="academic-years-title">
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle} id="academic-years-title">Academic Years</h2>
                <button
                  type="button"
                  className={styles.viewAll}
                  onClick={() => setOpenYear(null)}
                >
                  View All <ArrowUpRight size={12} aria-hidden="true" />
                </button>
              </div>
              <div className={styles.yearList}>
                {years.loading && <Spinner />}
                <ErrorBanner message={years.error} />
                {!years.loading && !yearList.length && (
                  <p className={styles.emptyNote}>No academic years yet.</p>
                )}
                {sortedYears.map((year) => {
                  const status = yearStatus(year);
                  return (
                    <div key={year.year_id} className={styles.yearRowWrap}>
                      <button
                        type="button"
                        className={`${styles.yearRow} ${openYear === year.year_id ? styles.yearRowActive : ""}`}
                        onClick={() => setOpenYear(year.year_id)}
                        aria-pressed={openYear === year.year_id}
                      >
                        <span className={styles.yearRowMain}>
                          <span className={styles.yearName}>{year.name}</span>
                          <span className={`${styles.statusPill} ${styles[`status${status}`]}`}>
                            {status}
                          </span>
                        </span>
                        <span className={styles.yearDates}>
                          {fmtDate(year.start_date)} – {fmtDate(year.end_date)}
                        </span>
                      </button>
                      <button
                        type="button"
                        className={styles.yearToggle}
                        disabled={busy}
                        onClick={() =>
                          run(
                            () => academicsApi.updateAcademicYear(year.year_id, { is_active: !year.is_active }),
                            year.is_active ? "Year deactivated" : "Year activated"
                          )
                        }
                        title={year.is_active ? "Deactivate" : "Activate"}
                        aria-label={`${year.is_active ? "Deactivate" : "Activate"} ${year.name}`}
                      >
                        {year.is_active ? "Deactivate" : "Activate"}
                      </button>
                    </div>
                  );
                })}
              </div>
              {openYearRow && (
                <button
                  type="button"
                  className={styles.termsLink}
                  onClick={() => setTermsModalYear(openYearRow)}
                >
                  <FileText size={13} aria-hidden="true" /> Terms & events in {openYearRow.name}
                </button>
              )}
            </section>

            <section className={styles.panel} aria-labelledby="event-categories-title">
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle} id="event-categories-title">Event Categories</h2>
              </div>
              <div className={styles.categoryList}>
                {CATEGORY_ROWS.map((row) => (
                  <div key={row.key} className={styles.categoryRow}>
                    <span className={`${styles.categoryDot} ${styles[`dot${row.tone.charAt(0).toUpperCase()}${row.tone.slice(1)}`]}`} />
                    <span className={styles.categoryLabel}>{row.label}</span>
                    <span className={styles.categoryCount}>{categoryCounts[row.key] ?? 0}</span>
                  </div>
                ))}
              </div>
            </section>
          </aside>

          <section className={styles.calendarCard} aria-label="Academic calendar">
            <div className={styles.calHeader}>
              <div className={styles.calNav}>
                <button
                  type="button"
                  className={styles.iconBtn}
                  onClick={() => shiftCalendar(-1)}
                  aria-label="Previous"
                >
                  <ChevronLeft size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={styles.iconBtn}
                  onClick={() => shiftCalendar(1)}
                  aria-label="Next"
                >
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
                <div className={styles.calPeriod}>
                  <span>
                    {calendarView === "month"
                      ? monthTitle(calYear, calMonth)
                      : calendarView === "week"
                      ? `Week of ${new Date(`${calWeekStart}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`
                      : "List View"}
                  </span>
                  <ChevronDown size={16} className={styles.calPeriodChevron} aria-hidden="true" />
                </div>
              </div>
              <div className={styles.calTools}>
                <button
                  type="button"
                  className={styles.mobileRailToggle}
                  onClick={() => setShowSidebar(true)}
                  aria-label="Open filters"
                >
                  <Filter size={15} aria-hidden="true" /> <span>Filters</span>
                </button>
                <div className={styles.viewTabs} role="group" aria-label="Calendar view">
                  {VIEW_MODES.map(([key, label, Icon]) => (
                    <button
                      key={key}
                      type="button"
                      className={`${styles.viewTab} ${calendarView === key ? styles.viewTabActive : ""}`}
                      onClick={() => setCalendarView(key)}
                      aria-pressed={calendarView === key}
                    >
                      <Icon size={14} aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
                <button type="button" className={styles.todayBtn} onClick={goToday}>
                  <CalendarDays size={14} aria-hidden="true" /> Today
                </button>
              </div>
            </div>

            <div className={styles.calBody}>
              <ErrorBanner message={holidaysApi.error} />
              <ErrorBanner message={events.error} />

              {calendarView === "month" && (
                <div className={styles.monthGrid}>
                  <div className={styles.weekdays} aria-hidden="true">
                    {WEEKDAYS.map((day) => (
                      <span key={day} className={styles.weekday}>{day}</span>
                    ))}
                  </div>
                  {weeks.map((week, weekIndex) => (
                    <div key={week[0].iso} className={styles.weekRow}>
                      {week.map((cell) => {
                        const holiday = holidayMap.get(cell.iso);
                        const singleHoliday = holiday && holiday.start === holiday.end;
                        const singleDayEvents = eventsOn(cell.iso).filter(
                          (ev) => ev.start_date === ev.end_date
                        );
                        const cellClass = [
                          styles.cell,
                          cell.inMonth ? "" : styles.cellOut,
                          cell.isToday ? styles.cellToday : "",
                          selectedIso === cell.iso ? styles.cellSelected : "",
                        ].filter(Boolean).join(" ");
                        return (
                          <div
                            key={cell.iso}
                            className={cellClass}
                            onClick={() => setSelectedIso(cell.iso)}
                            role="gridcell"
                            aria-selected={selectedIso === cell.iso}
                          >
                            <span className={styles.dayNumber}>{cell.day}</span>
                            {singleHoliday && (
                              <a
                                href="/admin/holidays"
                                className={styles.holidayChip}
                                title={`Holiday · ${formatHolidaySpan(holiday.start, holiday.end)}. Managed in Holidays.`}
                                onClick={(event) => event.stopPropagation()}
                              >
                                <Umbrella size={11} aria-hidden="true" />
                                <span>{holiday.occasion}</span>
                              </a>
                            )}
                            {singleDayEvents.map((ev) => {
                              const meta = metaFor(ev.event_type);
                              const Icon = meta.icon;
                              return (
                                <button
                                  key={ev.event_id}
                                  type="button"
                                  className={`${styles.eventChip} ${styles[`tone${meta.tone.charAt(0).toUpperCase()}${meta.tone.slice(1)}`]}`}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    openEventDrawer(ev);
                                  }}
                                  title={ev.title}
                                >
                                  <Icon size={11} aria-hidden="true" />
                                  <span>{ev.title}</span>
                                </button>
                              );
                            })}
                          </div>
                        );
                      })}
                      {weekBars[weekIndex].map((bar) => {
                        const Icon = bar.icon;
                        const barLabel = bar.group
                          ? bar.title
                          : displayLabel(bar.event);
                        const slotStyle = {
                          left: `${(bar.c1 / 7) * 100}%`,
                          width: `${((bar.c2 - bar.c1 + 1) / 7) * 100}%`,
                          top: `${2.125 + bar.lane * 1.5}rem`,
                        };
                        const barClass = `${styles.bar} ${styles[`tone${bar.tone.charAt(0).toUpperCase()}${bar.tone.slice(1)}`]}`
                          + (bar.continuesLeft ? ` ${styles.barContinuesLeft}` : "")
                          + (bar.continuesRight ? ` ${styles.barContinuesRight}` : "");
                        if (bar.group) {
                          return (
                            <span key={bar.id} className={styles.barSlot} style={slotStyle}>
                              <a
                                href="/admin/holidays"
                                className={barClass}
                                title={`Holiday · ${formatHolidaySpan(bar.start, bar.end)}. Managed in Holidays.`}
                              >
                                <Icon size={11} aria-hidden="true" />
                                <span>{bar.title}</span>
                              </a>
                            </span>
                          );
                        }
                        return (
                          <span key={bar.id} className={styles.barSlot} style={slotStyle}>
                            <button
                              type="button"
                              className={barClass}
                              onClick={() => openEventDrawer(bar.event)}
                              title={barLabel}
                            >
                              <Icon size={11} aria-hidden="true" />
                              <span>{barLabel}</span>
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}

              {calendarView === "week" && (
                <div className={styles.weekGrid}>
                  <div className={styles.weekHeader}>
                    {Array.from({ length: 7 }, (_, i) => {
                      const date = new Date(`${calWeekStart}T12:00:00`);
                      date.setDate(date.getDate() + i);
                      const iso = date.toISOString().slice(0, 10);
                      return (
                        <div key={i} className={`${styles.weekDayHeader} ${iso === today ? styles.weekDayToday : ""}`}>
                          <span className={styles.weekDayName}>
                            {date.toLocaleDateString(undefined, { weekday: "short" })}
                          </span>
                          <span className={styles.weekDayNumber}>{date.getDate()}</span>
                        </div>
                      );
                    })}
                  </div>
                  <div className={styles.weekBody}>
                    {Array.from({ length: 7 }, (_, i) => {
                      const date = new Date(`${calWeekStart}T12:00:00`);
                      date.setDate(date.getDate() + i);
                      const iso = date.toISOString().slice(0, 10);
                      const dayEvents = eventsOn(iso);
                      const holiday = holidayMap.get(iso);
                      return (
                        <div
                          key={i}
                          className={`${styles.weekDayColumn} ${holiday ? styles.weekDayHoliday : ""}`}
                        >
                          {dayEvents.map((ev) => {
                            const meta = metaFor(ev.event_type);
                            const Icon = meta.icon;
                            return (
                              <button
                                key={ev.event_id}
                                type="button"
                                className={`${styles.weekEvent} ${styles[`tone${meta.tone.charAt(0).toUpperCase()}${meta.tone.slice(1)}`]}`}
                                onClick={() => openEventDrawer(ev)}
                              >
                                <Icon size={12} aria-hidden="true" />
                                <span className={styles.weekEventTitle}>{ev.title}</span>
                                <span className={styles.weekEventTime}>{fmtRange(ev.start_date, ev.end_date)}</span>
                              </button>
                            );
                          })}
                          {holiday && (
                            <a href="/admin/holidays" className={styles.weekHoliday}>
                              {holiday.occasion}
                            </a>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {calendarView === "list" && (
                <div className={styles.listView}>
                  {calendarEvents.length === 0 && holidayGroups.length === 0 ? (
                    <Empty>
                      {openYear === null
                        ? "No events or holidays across all years."
                        : "No events or holidays in this period."}
                    </Empty>
                  ) : (
                    <>
                      {calendarEvents.length > 0 && (
                        <div className={styles.listSection}>
                          <h4 className={styles.listSectionTitle}>Academic Events</h4>
                          {calendarEvents.map((ev) => {
                            const meta = metaFor(ev.event_type);
                            return (
                              <button
                                key={ev.event_id}
                                type="button"
                                className={styles.listItem}
                                onClick={() => openEventDrawer(ev)}
                              >
                                <div className={styles.listItemMain}>
                                  <span className={styles.listItemTitle}>{ev.title}</span>
                                  <span className={`${styles.listItemBadge} ${styles[`tone${meta.tone.charAt(0).toUpperCase()}${meta.tone.slice(1)}`]}`}>
                                    {meta.label}
                                  </span>
                                </div>
                                <div className={styles.listItemMeta}>
                                  <span>{fmtRange(ev.start_date, ev.end_date)}</span>
                                  {(ev.applicable_class_ids?.length || ev.subject_ids?.length) ? (
                                    <span className={styles.listItemDetails}>
                                      {classesLabel(ev.applicable_class_ids)}
                                      {ev.subject_ids?.length ? ` · ${subjectsLabel(ev.subject_ids)}` : ""}
                                    </span>
                                  ) : null}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                      {holidayGroups.length > 0 && (
                        <div className={styles.listSection}>
                          <h4 className={styles.listSectionTitle}>School Closures</h4>
                          {holidayGroups.map((group) => (
                            <a
                              key={group.anchor_id}
                              href="/admin/holidays"
                              className={styles.listItemHoliday}
                            >
                              <div className={styles.listItemMain}>
                                <span className={styles.listItemTitle}>{group.occasion}</span>
                                <span className={styles.listItemBadgeHoliday}>Holiday</span>
                              </div>
                              <div className={styles.listItemMeta}>
                                <span>
                                  {formatHolidaySpan(group.start, group.end)} · {group.days} {group.days === 1 ? "day" : "days"}
                                </span>
                              </div>
                            </a>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Legend */}
            <div className={styles.legend}>
              <span className={styles.legendItem}>
                <span className={`${styles.legendSwatch} ${styles.legendHoliday}`} />
                School holiday (closure)
              </span>
              <span className={styles.legendItem}>
                <span className={`${styles.legendSwatch} ${styles.legendEvent}`} />
                Academic event
              </span>
              <span className={styles.legendItem}>
                <span className={`${styles.legendSwatch} ${styles.legendExam}`} />
                Examination period
              </span>
              <span className={styles.legendItem}>
                <span className={`${styles.legendSwatch} ${styles.legendRevision}`} />
                Revision
              </span>
              <span className={styles.legendItem}>
                <span className={`${styles.legendSwatch} ${styles.legendResult}`} />
                Result date
              </span>
              <span className={styles.legendItem}>
                <span className={`${styles.legendSwatch} ${styles.legendToday}`} />
                Today
              </span>
              <span className={styles.legendMeta}>
                {yearEventCount} events · {yearHolidayDays} holiday {yearHolidayDays === 1 ? "day" : "days"}
              </span>
            </div>
          </section>

          {drawerOpen && (
            <aside className={styles.drawer} aria-label="Event details">
              <div className={styles.drawerHead}>
                {selectedEvent && !editingEvent ? (
                  <div className={styles.drawerTitleRow}>
                    <span className={`${styles.drawerIcon} ${styles[`tone${drawerMeta.tone.charAt(0).toUpperCase()}${drawerMeta.tone.slice(1)}`]}`}>
                      <drawerMeta.icon size={18} aria-hidden="true" />
                    </span>
                    <div className={styles.drawerTitleText}>
                      <h2 className={styles.drawerTitle}>{selectedEvent.title}</h2>
                      <span className={`${styles.typePill} ${styles[`tone${drawerMeta.tone.charAt(0).toUpperCase()}${drawerMeta.tone.slice(1)}`]}`}>
                        {drawerMeta.label}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className={styles.drawerTitleRow}>
                    <div className={styles.drawerTitleText}>
                      <h2 className={styles.drawerTitle}>
                        {editingEvent ? "Edit Event" : "New Event"}
                      </h2>
                      <p className={styles.drawerSubtitle}>
                        {editingEvent ? "Update the details and save your changes." : "Add a dated entry to the calendar."}
                      </p>
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  className={styles.drawerClose}
                  onClick={closeDrawer}
                  aria-label="Close drawer"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              {selectedEvent && !editingEvent ? (
                <>
                  <div className={styles.drawerBody}>
                    <div className={styles.metaRow}>
                      <CalendarDays size={16} className={styles.metaIcon} aria-hidden="true" />
                      <div>
                        <span className={styles.metaLabel}>Date Range</span>
                        <span className={styles.metaValue}>{fmtRange(selectedEvent.start_date, selectedEvent.end_date)}</span>
                      </div>
                    </div>
                    <div className={styles.metaRow}>
                      <Users size={16} className={styles.metaIcon} aria-hidden="true" />
                      <div>
                        <span className={styles.metaLabel}>Applicable Classes</span>
                        <span className={styles.metaValue}>{classesLabel(selectedEvent.applicable_class_ids)}</span>
                      </div>
                    </div>
                    <div className={styles.metaRow}>
                      <Layers size={16} className={styles.metaIcon} aria-hidden="true" />
                      <div>
                        <span className={styles.metaLabel}>Subjects</span>
                        <span className={styles.metaValue}>{subjectsLabel(selectedEvent.subject_ids)}</span>
                      </div>
                    </div>
                    <div className={styles.metaRow}>
                      <FileText size={16} className={styles.metaIcon} aria-hidden="true" />
                      <div>
                        <span className={styles.metaLabel}>Description</span>
                        <span className={`${styles.metaValue} ${styles.metaDescription}`}>
                          {selectedEvent.description || "No description added for this event yet."}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className={styles.drawerFooter}>
                    <button
                      type="button"
                      className={styles.outlineBtn}
                      onClick={() => startEditEvent(selectedEvent)}
                    >
                      <Pencil size={14} aria-hidden="true" /> Edit
                    </button>
                    <button
                      type="button"
                      className={styles.outlineBtn}
                      onClick={() => duplicateEvent(selectedEvent)}
                    >
                      <Copy size={14} aria-hidden="true" /> Duplicate
                    </button>
                    <button
                      type="button"
                      className={styles.deleteBtn}
                      onClick={() => requestDelete(selectedEvent)}
                    >
                      <Trash2 size={14} aria-hidden="true" /> Delete
                    </button>
                  </div>
                </>
              ) : (
                <form className={styles.drawerForm} onSubmit={(event) => { event.preventDefault(); saveEvent(); }}>
                  <label className={styles.formField}>
                    <span className={styles.formLabel}>Title *</span>
                    <input
                      className={styles.formInput}
                      value={eventDraft.title}
                      onChange={(event) => setEventDraft({ ...eventDraft, title: event.target.value })}
                      placeholder="Event title"
                      required
                    />
                  </label>
                  <div className={styles.formField}>
                    <span className={styles.formLabel}>Type *</span>
                    <Select
                      value={eventDraft.event_type}
                      onChange={(event) => setEventDraft({ ...eventDraft, event_type: event.target.value })}
                      aria-label="Event type"
                    >
                      {EVENT_TYPES.map(([value, label]) => (
                        <option key={value} value={value}>{label}</option>
                      ))}
                    </Select>
                  </div>
                  <div className={styles.formGrid}>
                    <div className={styles.formField}>
                      <span className={styles.formLabel}>Start date *</span>
                      <DatePicker
                        type="date"
                        value={eventDraft.start_date}
                        onChange={(event) => setEventDraft({ ...eventDraft, start_date: event.target.value })}
                        aria-label="Event start date"
                        required
                      />
                    </div>
                    <div className={styles.formField}>
                      <span className={styles.formLabel}>End date</span>
                      <DatePicker
                        type="date"
                        value={eventDraft.end_date}
                        onChange={(event) => setEventDraft({ ...eventDraft, end_date: event.target.value })}
                        aria-label="Event end date"
                      />
                    </div>
                  </div>
                  <label className={styles.formField}>
                    <span className={styles.formLabel}>Description</span>
                    <textarea
                      className={styles.formTextarea}
                      value={eventDraft.description}
                      onChange={(event) => setEventDraft({ ...eventDraft, description: event.target.value })}
                      rows={3}
                      placeholder="Event description"
                    />
                  </label>
                  <div className={styles.formField}>
                    <span className={styles.formLabel}>Academic Year</span>
                    <Select
                      value={eventDraft.year_id}
                      onChange={(event) => setEventDraft({ ...eventDraft, year_id: event.target.value })}
                      aria-label="Event academic year"
                    >
                      <option value="">None (global event)</option>
                      {sortedYears.map((year) => (
                        <option key={year.year_id} value={year.year_id}>{year.name}</option>
                      ))}
                    </Select>
                  </div>
                  <div className={styles.formField}>
                    <span className={styles.formLabel}>Applicable Classes</span>
                    <Select
                      multiple
                      value={eventDraft.applicable_class_ids}
                      onChange={(event) => {
                        const selected = Array.from(event.target.selectedOptions).map((option) => Number(option.value));
                        setEventDraft({ ...eventDraft, applicable_class_ids: selected });
                      }}
                      aria-label="Applicable classes"
                    >
                      {classList.map((cls) => (
                        <option key={cls.class_id} value={cls.class_id}>{cls.name}</option>
                      ))}
                    </Select>
                    <span className={styles.formHint}>Hold Ctrl/Cmd to select multiple</span>
                  </div>
                  <div className={styles.formField}>
                    <span className={styles.formLabel}>Subjects</span>
                    <Select
                      multiple
                      value={eventDraft.subject_ids}
                      onChange={(event) => {
                        const selected = Array.from(event.target.selectedOptions).map((option) => Number(option.value));
                        setEventDraft({ ...eventDraft, subject_ids: selected });
                      }}
                      aria-label="Subjects"
                    >
                      {subjectList.map((subject) => (
                        <option key={subject.subject_id} value={subject.subject_id}>{subject.name}</option>
                      ))}
                    </Select>
                    <span className={styles.formHint}>Hold Ctrl/Cmd to select multiple</span>
                  </div>
                  <div className={styles.drawerFormActions}>
                    <button type="button" className={styles.outlineBtn} onClick={closeDrawer}>
                      Cancel
                    </button>
                    <button type="submit" className={styles.primaryBtn} disabled={busy}>
                      {editingEvent ? "Save Changes" : "Create Event"}
                    </button>
                  </div>
                </form>
              )}
            </aside>
          )}
        </div>
      </div>

      {yearModalOpen && (
        <Modal onClose={() => setYearModalOpen(false)} titleId="new-year-title">
          <div className={styles.modalHead}>
            <h2 className={styles.modalTitle} id="new-year-title">New academic year</h2>
            <button
              type="button"
              className={styles.drawerClose}
              onClick={() => setYearModalOpen(false)}
              aria-label="Close"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <form
            className={styles.modalForm}
            onSubmit={(event) => {
              event.preventDefault();
              if (!yearDraft.name.trim() || !yearDraft.start_date || !yearDraft.end_date) {
                toast("Name the year and choose both dates");
                return;
              }
              run(
                () => academicsApi.createAcademicYear({
                  name: yearDraft.name.trim(),
                  start_date: yearDraft.start_date,
                  end_date: yearDraft.end_date,
                }).then(() => {
                  setYearDraft(EMPTY_YEAR);
                  setYearModalOpen(false);
                }),
                "Academic year created"
              );
            }}
          >
            <label className={styles.formField}>
              <span className={styles.formLabel}>Name (e.g. 2026-27)</span>
              <input
                className={styles.formInput}
                value={yearDraft.name}
                onChange={(event) => setYearDraft({ ...yearDraft, name: event.target.value })}
                required
              />
            </label>
            <div className={styles.formGrid}>
              <div className={styles.formField}>
                <span className={styles.formLabel}>Start date</span>
                <DatePicker
                  type="date"
                  value={yearDraft.start_date}
                  onChange={(event) => setYearDraft({ ...yearDraft, start_date: event.target.value })}
                  aria-label="Year start date"
                />
              </div>
              <div className={styles.formField}>
                <span className={styles.formLabel}>End date</span>
                <DatePicker
                  type="date"
                  value={yearDraft.end_date}
                  onChange={(event) => setYearDraft({ ...yearDraft, end_date: event.target.value })}
                  aria-label="Year end date"
                />
              </div>
            </div>
            <div className={styles.modalActions}>
              <button type="button" className={styles.outlineBtn} onClick={() => setYearModalOpen(false)}>
                Cancel
              </button>
              <button type="submit" className={styles.primaryBtn} disabled={busy}>
                Add year
              </button>
            </div>
          </form>
        </Modal>
      )}

      {termsModalYear && (
        <Modal onClose={() => setTermsModalYear(null)} titleId="terms-title">
          <div className={styles.modalHead}>
            <h2 className={styles.modalTitle} id="terms-title">Terms in {termsModalYear.name}</h2>
            <button
              type="button"
              className={styles.drawerClose}
              onClick={() => setTermsModalYear(null)}
              aria-label="Close"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <div className={styles.modalBody}>
            {periods.loading && <Spinner />}
            <ErrorBanner message={periods.error} />
            {!periods.loading && !(periods.data || []).length && <Empty>No terms yet.</Empty>}
            {(periods.data || []).map((period) => (
              <div key={period.period_id} className={styles.termRow}>
                <div>
                  <p className={styles.termName}>{period.name}</p>
                  <p className={styles.termDates}>
                    {fmtDate(period.start_date)} – {fmtDate(period.end_date)}
                    {!period.is_active ? " · inactive" : ""}
                  </p>
                </div>
                <button
                  type="button"
                  className={styles.outlineBtn}
                  disabled={busy}
                  onClick={() => run(
                    () => academicsApi.updateAcademicPeriod(period.period_id, { is_active: !period.is_active }),
                    period.is_active ? "Term deactivated" : "Term activated"
                  )}
                >
                  {period.is_active ? "Deactivate" : "Activate"}
                </button>
              </div>
            ))}
            <form
              className={styles.termForm}
              onSubmit={(event) => {
                event.preventDefault();
                if (!periodDraft.name.trim() || !periodDraft.start_date || !periodDraft.end_date) {
                  toast("Name the term and choose both dates");
                  return;
                }
                run(
                  () => academicsApi.createAcademicPeriod({
                    year_id: termsModalYear.year_id,
                    name: periodDraft.name.trim(),
                    start_date: periodDraft.start_date,
                    end_date: periodDraft.end_date,
                  }).then(() => setPeriodDraft(EMPTY_PERIOD)),
                  "Term created (overlaps and out-of-year dates are refused)"
                );
              }}
            >
              <label className={styles.formField}>
                <span className={styles.formLabel}>Term name</span>
                <input
                  className={styles.formInput}
                  value={periodDraft.name}
                  onChange={(event) => setPeriodDraft({ ...periodDraft, name: event.target.value })}
                />
              </label>
              <div className={styles.formGrid}>
                <div className={styles.formField}>
                  <span className={styles.formLabel}>Start date</span>
                  <DatePicker
                    type="date"
                    value={periodDraft.start_date}
                    onChange={(event) => setPeriodDraft({ ...periodDraft, start_date: event.target.value })}
                    aria-label="Term start date"
                  />
                </div>
                <div className={styles.formField}>
                  <span className={styles.formLabel}>End date</span>
                  <DatePicker
                    type="date"
                    value={periodDraft.end_date}
                    onChange={(event) => setPeriodDraft({ ...periodDraft, end_date: event.target.value })}
                    aria-label="Term end date"
                  />
                </div>
              </div>
              <div className={styles.modalActions}>
                <button type="submit" className={styles.primaryBtn} disabled={busy}>
                  Add term
                </button>
              </div>
            </form>
          </div>
        </Modal>
      )}

      <ConfirmDialog
        open={!!confirming}
        title="Remove event"
        message={confirming ? `Remove "${confirming.title}"?` : ""}
        onCancel={() => setConfirming(null)}
        onConfirm={() => {
          const ev = confirming;
          setConfirming(null);
          run(() => academicsApi.deleteAcademicEvent(ev.event_id), "Event removed");
          if (selectedEvent?.event_id === ev.event_id) closeDrawer();
        }}
      />
    </AdminShell>
  );
}
