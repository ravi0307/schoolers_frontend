import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Calendar, X, Plus, Grid, List, FileText, Filter, Settings } from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import { useApi } from "../../hooks/useApi";
import * as academicsApi from "../../api/academics";
import { useToast } from "../../context/ToastContext";
import { Spinner, ErrorBanner, Empty, ConfirmDialog, Pill, Select, Modal } from "../../components/ui/Primitives";
import PageHeader from "../../components/ui/PageHeader";
import DatePicker from "../../components/ui/DatePicker";
import SummaryCard from "../../components/reports/SummaryCard";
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
  subject_ids: []
};
const EVENT_TYPES = [
  ["exam_period", "Examination Period"],
  ["revision", "Revision / Preparation"],
  ["result_date", "Result Publication"],
  ["other", "Other Event"],
];
const VIEW_MODES = [
  ["month", "Month", Grid],
  ["week", "Week", Calendar],
  ["list", "List", List],
];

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
  const [showSidebar, setShowSidebar] = useState(true);
  const [calendarView, setCalendarView] = useState("month"); // month, week, list
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [editingEvent, setEditingEvent] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("events"); // events, holidays
  const toast = useToast();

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

  const yearList = years.data || [];
  const classList = classes.data || [];
  const subjectList = subjects.data || [];
  const openYearRow = yearList.find((y) => y.year_id === Number(openYear));

  const today = todayIso();
  const initial = new Date();
  const [calYear, setCalYear] = useState(initial.getFullYear());
  const [calMonth, setCalMonth] = useState(initial.getMonth());
  const [calWeekStart, setCalWeekStart] = useState(today);

  const calendarYear =
    openYearRow || yearList.find((y) => y.is_active) || yearList[0] || null;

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

  useEffect(() => {
    if (!calendarYear) return;
    const focus =
      today >= calendarYear.start_date && today <= calendarYear.end_date
        ? today
        : calendarYear.start_date;
    setCalYear(Number(focus.slice(0, 4)));
    setCalMonth(Number(focus.slice(5, 7)) - 1);
  }, [calendarYear?.year_id, calendarYear?.start_date, calendarYear?.end_date, today]);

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

  function eventsOn(iso) {
    return calendarEvents.filter((ev) => ev.start_date <= iso && ev.end_date >= iso);
  }

  function holidaysOn(iso) {
    const group = holidayMap.get(iso);
    return group ? [group] : [];
  }

  const yearEventCount = calendarEvents.length;
  const yearHolidayDays = holidayGroups.reduce((sum, group) => sum + group.days, 0);
  const examPeriodCount = calendarEvents.filter(e => e.event_type === "exam_period").length;
  const revisionCount = calendarEvents.filter(e => e.event_type === "revision").length;
  const resultDateCount = calendarEvents.filter(e => e.event_type === "result_date").length;
  const otherEventCount = calendarEvents.filter(e => e.event_type === "other").length;

  const className = (id) => classList.find((c) => String(c.class_id) === String(id))?.name || `#${id}`;
  const subjectName = (id) => subjectList.find((s) => String(s.subject_id) === String(id))?.name || `#${id}`;

  function openEventDrawer(event) {
    setSelectedEvent(event);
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

  async function deleteEvent(ev) {
    setConfirming(null);
    await run(() => academicsApi.deleteAcademicEvent(ev.event_id), "Event removed");
    closeDrawer();
  }

  return (
    <AdminShell>
      <PageHeader
        title="Academic Calendar"
        subtitle="Years, terms, and dated school events"
        action={
          <button className="btn primary" onClick={() => { setEditingEvent(null); setEventDraft(EMPTY_EVENT); setDrawerOpen(true); }}>
            <Plus size={18} aria-hidden="true" /> Add Event
          </button>
        }
      />
      {years.loading && <Spinner />}
      <ErrorBanner message={years.error} />
      {!years.loading && !years.error && (
        <div className={styles.layout}>
          {/* Persistent Sidebar */}
          <aside className={`${styles.sidebar} ${showSidebar ? styles.sidebarOpen : ""}`}>
            <div className={styles.sidebarHeader}>
              <h3>Academic Years</h3>
              <button className={styles.sidebarToggle} onClick={() => setShowSidebar(false)} aria-label="Close sidebar">
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className={styles.sidebarContent}>
              <div className={styles.filterBar}>
                <div className="field">
                  <label>Year</label>
                  <Select value={openYear} onChange={(e) => setOpenYear(e.target.value)} aria-label="Academic year">
                    <option value="">All years</option>
                    {yearList.map((y) => (
                      <option key={y.year_id} value={y.year_id}>{y.name}</option>
                    ))}
                  </Select>
                </div>
              </div>
              {yearList.map((y) => (
                <button
                  key={y.year_id}
                  className={`${styles.yearItem} ${openYear === y.year_id ? styles.yearItemActive : ""} ${!y.is_active ? styles.yearItemInactive : ""}`}
                  onClick={() => setOpenYear(openYear === y.year_id ? null : y.year_id)}
                >
                  <span className={styles.yearItemName}>{y.name}</span>
                  <span className={styles.yearItemMeta}>{y.start_date} → {y.end_date}</span>
                  {!y.is_active && <span className={styles.yearItemBadge}>Inactive</span>}
                </button>
              ))}
              <div className={styles.sectionDivider} />
              <div className={styles.sectionLabel}>Event Categories</div>
              {EVENT_TYPES.map(([key, label]) => (
                <div key={key} className={styles.eventCategory}>
                  <span className={`${styles.eventCategorySwatch} ${styles[`eventCategory${key.charAt(0).toUpperCase() + key.slice(1).replace("_", "")}`]}`} />
                  <span>{label}</span>
                  <span className={styles.eventCategoryCount}>
                    {key === "exam_period" ? examPeriodCount : key === "revision" ? revisionCount : key === "result_date" ? resultDateCount : otherEventCount}
                  </span>
                </div>
              ))}
            </div>
          </aside>

          {/* Main Content */}
          <div className={styles.mainContent}>
            {/* Summary Cards */}
            <div className={styles.summaryGrid}>
              <SummaryCard
                icon={Calendar}
                title={openYear === null ? "All Academic Years" : "Current Academic Year"}
                value={openYear === null ? yearList.length : (calendarYear?.name || "—")}
                subtitle={openYear === null 
                  ? `${yearList.length} year${yearList.length !== 1 ? "s" : ""} configured`
                  : (calendarYear ? `${calendarYear.start_date} → ${calendarYear.end_date}` : "No active year")}
              />
              <SummaryCard
                icon={FileText}
                title="Total Events"
                value={yearEventCount}
                subtitle={`${examPeriodCount} exam periods, ${revisionCount} revisions, ${resultDateCount} result dates, ${otherEventCount} other`}
              />
              <SummaryCard
                icon={Settings}
                title="Examination Periods"
                value={examPeriodCount}
                subtitle={examPeriodCount === 1 ? "1 examination period" : "Examination periods"}
                tone="warning"
              />
              <SummaryCard
                icon={Calendar}
                title="Holidays"
                value={yearHolidayDays}
                subtitle={`${holidayGroups.length} holiday groups, ${yearHolidayDays} days off`}
                tone="ok"
              />
            </div>

            {/* Calendar View Toggle */}
            <div className={styles.viewToggle}>
              <button className={styles.mobileSidebarToggle} onClick={() => setShowSidebar(true)} aria-label="Open sidebar">
                <Filter size={18} aria-hidden="true" />
                <span>Filters</span>
              </button>
              <div className={styles.viewTabs}>
                {VIEW_MODES.map(([key, label, Icon]) => (
                  <button
                    key={key}
                    className={`${styles.viewTab} ${calendarView === key ? styles.viewTabActive : ""}`}
                    onClick={() => setCalendarView(key)}
                  >
                    <Icon size={16} aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
              <div className={styles.viewActions}>
                <button className={styles.navBtn} onClick={() => shiftCalendar(-1)} aria-label="Previous">
                  <ChevronLeft size={18} aria-hidden="true" />
                </button>
                <span className={styles.currentPeriod}>
                  {calendarView === "month" 
                    ? monthTitle(calYear, calMonth)
                    : calendarView === "week"
                    ? `Week of ${new Date(calWeekStart).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`
                    : "List View"}
                </span>
                <button className={styles.navBtn} onClick={() => shiftCalendar(1)} aria-label="Next">
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Calendar Grid / List */}
            <div className={styles.calendarContainer}>
              {holidaysApi.loading && <Spinner />}
              <ErrorBanner message={holidaysApi.error} />
              <ErrorBanner message={events.error} />

              {calendarView === "month" && (
                <div className={styles.monthGrid}>
                  <div className={styles.weekdays} aria-hidden="true">
                    {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
                      <span key={day} className={styles.weekday}>{day}</span>
                    ))}
                  </div>
                  <div className={styles.grid}>
                    {calendarCells.map((cell) => {
                      const holiday = holidayMap.get(cell.iso);
                      const dayEvents = eventsOn(cell.iso);
                      const classes = [
                        styles.cell,
                        cell.inMonth ? "" : styles.cellOut,
                        cell.isWeekend ? styles.cellWeekend : "",
                        cell.isToday ? styles.cellToday : "",
                        holiday ? styles.cellHoliday : "",
                      ].filter(Boolean).join(" ");
                      return (
                        <div key={cell.iso} className={classes}>
                          <span className={styles.dayNumber}>{cell.day}</span>
                          {holiday && (
                            <a
                              href="/admin/holidays"
                              className={styles.holidayChip}
                              title={`Holiday · ${formatHolidaySpan(holiday.start, holiday.end)}. Managed in Holidays.`}
                            >
                              {holiday.occasion}
                            </a>
                          )}
                          {dayEvents.slice(0, 3).map((ev) => (
                            <button
                              key={ev.event_id}
                              className={`${styles.eventChip} ${styles[`eventType${ev.event_type.charAt(0).toUpperCase() + ev.event_type.slice(1).replace("_", "")}`]}`}
                              onClick={() => openEventDrawer(ev)}
                              title={ev.title}
                            >
                              {ev.title}
                            </button>
                          ))}
                          {dayEvents.length > 3 && (
                            <span className={styles.moreChip} onClick={() => openEventDrawer(dayEvents[3])}>+{dayEvents.length - 3} more</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {calendarView === "week" && (
                <div className={styles.weekGrid}>
                  <div className={styles.weekHeader}>
                    {Array.from({ length: 7 }, (_, i) => {
                      const date = new Date(calWeekStart);
                      date.setDate(date.getDate() + i);
                      return (
                        <div key={i} className={styles.weekDayHeader}>
                          <span className={styles.weekDayName}>{date.toLocaleDateString(undefined, { weekday: 'short' })}</span>
                          <span className={styles.weekDayNumber}>{date.getDate()}</span>
                        </div>
                      );
                    })}
                  </div>
                  <div className={styles.weekBody}>
                    {Array.from({ length: 7 }, (_, i) => {
                      const date = new Date(calWeekStart);
                      date.setDate(date.getDate() + i);
                      const iso = date.toISOString().slice(0, 10);
                      const dayEvents = eventsOn(iso);
                      const holiday = holidayMap.get(iso);
                      return (
                        <div key={i} className={`${styles.weekDayColumn} ${holiday ? styles.weekDayHoliday : ""} ${iso === today ? styles.weekDayToday : ""}`}>
                          {dayEvents.map((ev) => (
                            <button
                              key={ev.event_id}
                              className={`${styles.weekEvent} ${styles[`eventType${ev.event_type.charAt(0).toUpperCase() + ev.event_type.slice(1).replace("_", "")}`]}`}
                              onClick={() => openEventDrawer(ev)}
                            >
                              <span className={styles.weekEventTitle}>{ev.title}</span>
                              <span className={styles.weekEventTime}>{ev.start_date} → {ev.end_date}</span>
                            </button>
                          ))}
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
                    <Empty>{openYear === null ? "No events or holidays across all years." : "No events or holidays in this period."}</Empty>
                  ) : (
                    <>
                      {calendarEvents.length > 0 && (
                        <div className={styles.listSection}>
                          <h4 className={styles.listSectionTitle}>Academic Events</h4>
                          {calendarEvents.map((ev) => (
                            <button
                              key={ev.event_id}
                              className={`${styles.listItem} ${styles[`eventType${ev.event_type.charAt(0).toUpperCase() + ev.event_type.slice(1).replace("_", "")}`]}`}
                              onClick={() => openEventDrawer(ev)}
                            >
                              <div className={styles.listItemMain}>
                                <span className={styles.listItemTitle}>{ev.title}</span>
                                <span className={`${styles.listItemBadge} ${styles[`eventType${ev.event_type.charAt(0).toUpperCase() + ev.event_type.slice(1).replace("_", "")}`]}`}>
                                  {EVENT_TYPES.find(([v]) => v === ev.event_type)?.[1] || ev.event_type}
                                </span>
                              </div>
                              <div className={styles.listItemMeta}>
                                <span>{ev.start_date} → {ev.end_date}</span>
                                {(ev.applicable_class_ids?.length || ev.subject_ids?.length) && (
                                  <span className={styles.listItemDetails}>
                                    {ev.applicable_class_ids?.map(className).join(", ")}
                                    {ev.subject_ids?.map(subjectName).join(", ")}
                                  </span>
                                )}
                              </div>
                            </button>
                          ))}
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
                                <span>{formatHolidaySpan(group.start, group.end)} · {group.days} {group.days === 1 ? "day" : "days"}</span>
                              </div>
                            </a>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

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
                  Exam period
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
              </div>
            </div>

            {/* Terms & Events (when year is open) */}
            {openYearRow && (
              <>
                <div className="card">
                  <div className="section-label">Terms in {openYearRow.name}</div>
                  {periods.loading && <Spinner />}
                  <ErrorBanner message={periods.error} />
                  {!periods.loading && !(periods.data || []).length && <Empty>No terms yet.</Empty>}
                  {(periods.data || []).map((p) => (
                    <div key={p.period_id} className="listitem">
                      <div className="meta">
                        <b>{p.name}</b>
                        <span>{p.start_date} → {p.end_date}{!p.is_active ? " · inactive" : ""}</span>
                      </div>
                      <button
                        className="btn sm"
                        disabled={busy}
                        onClick={() => run(
                          () => academicsApi.updateAcademicPeriod(p.period_id, { is_active: !p.is_active }),
                          p.is_active ? "Term deactivated" : "Term activated"
                        )}
                      >
                        {p.is_active ? "Deactivate" : "Activate"}
                      </button>
                    </div>
                  ))}
                  <form className="grid2" onSubmit={(e) => {
                    e.preventDefault();
                    if (!periodDraft.name.trim() || !periodDraft.start_date || !periodDraft.end_date) {
                      toast("Name the term and choose both dates");
                      return;
                    }
                    run(
                      () => academicsApi.createAcademicPeriod({
                        year_id: openYear,
                        name: periodDraft.name.trim(),
                        start_date: periodDraft.start_date,
                        end_date: periodDraft.end_date,
                      }).then(() => setPeriodDraft(EMPTY_PERIOD)),
                      "Term created (overlaps and out-of-year dates are refused)"
                    );
                  }}>
                    <div className="field">
                      <label>Term name</label>
                      <input value={periodDraft.name} onChange={(e) => setPeriodDraft({ ...periodDraft, name: e.target.value })} />
                    </div>
                    <div className="field">
                      <label>Start date</label>
                      <DatePicker type="date" value={periodDraft.start_date} onChange={(e) => setPeriodDraft({ ...periodDraft, start_date: e.target.value })} aria-label="Term start date" />
                    </div>
                    <div className="field">
                      <label>End date</label>
                      <DatePicker type="date" value={periodDraft.end_date} onChange={(e) => setPeriodDraft({ ...periodDraft, end_date: e.target.value })} aria-label="Term end date" />
                    </div>
                    <div className="field"><label>&nbsp;</label><button className="btn primary" disabled={busy}>Add term</button></div>
                  </form>
                </div>
              </>
            )}

            {/* New Academic Year Form (collapsed when year open) */}
            {!openYearRow && (
              <div className="card">
                <div className="section-label">New academic year</div>
                <form className="grid2" onSubmit={(e) => {
                  e.preventDefault();
                  if (!yearDraft.name.trim() || !yearDraft.start_date || !yearDraft.end_date) {
                    toast("Name the year and choose both dates");
                    return;
                  }
                  run(
                    () => academicsApi.createAcademicYear({
                      name: yearDraft.name.trim(),
                      start_date: yearDraft.start_date,
                      end_date: yearDraft.end_date,
                    }).then(() => setYearDraft(EMPTY_YEAR)),
                    "Academic year created"
                  );
                }}>
                  <div className="field">
                    <label>Name (e.g. 2026-27)</label>
                    <input value={yearDraft.name} onChange={(e) => setYearDraft({ ...yearDraft, name: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>Start date</label>
                    <DatePicker type="date" value={yearDraft.start_date} onChange={(e) => setYearDraft({ ...yearDraft, start_date: e.target.value })} aria-label="Year start date" />
                  </div>
                  <div className="field">
                    <label>End date</label>
                    <DatePicker type="date" value={yearDraft.end_date} onChange={(e) => setYearDraft({ ...yearDraft, end_date: e.target.value })} aria-label="Year end date" />
                  </div>
                  <div className="field"><label>&nbsp;</label><button className="btn primary" disabled={busy}>Add year</button></div>
                </form>
              </div>
            )}

            {/* Years List (collapsed when year open) */}
            {!openYearRow && (
              <div className="card">
                <div className="section-label">Years</div>
                {!yearList.length ? <Empty>No academic years yet.</Empty> : yearList.map((y) => (
                  <div key={y.year_id} className="listitem">
                    <div className="meta">
                      <b>{y.name}</b>
                      <span>{y.start_date} → {y.end_date}{!y.is_active ? " · inactive" : ""}</span>
                    </div>
                    <button className="btn sm" onClick={() => setOpenYear(openYear === y.year_id ? null : y.year_id)}>
                      {openYear === y.year_id ? "Close" : "Terms & events"}
                    </button>
                    <button
                      className="btn sm"
                      disabled={busy}
                      onClick={() => run(
                        () => academicsApi.updateAcademicYear(y.year_id, { is_active: !y.is_active }),
                        y.is_active ? "Year deactivated" : "Year activated"
                      )}
                    >
                      {y.is_active ? "Deactivate" : "Activate"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Event Details Drawer */}
      {drawerOpen && (
        <div className={styles.drawerOverlay} onClick={closeDrawer} />
      )}
      {drawerOpen && (
        <aside className={styles.drawer}>
          <div className={styles.drawerHeader}>
            <h3>{editingEvent ? "Edit Event" : selectedEvent ? "Event Details" : "New Event"}</h3>
            <button className={styles.drawerClose} onClick={closeDrawer} aria-label="Close drawer">
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          {selectedEvent && !editingEvent ? (
            <div className={styles.drawerContent}>
              <div className={styles.eventDetailHeader}>
                <span className={`${styles.eventDetailBadge} ${styles[`eventType${selectedEvent.event_type.charAt(0).toUpperCase() + selectedEvent.event_type.slice(1).replace("_", "")}`]}`}>
                  {EVENT_TYPES.find(([v]) => v === selectedEvent.event_type)?.[1] || selectedEvent.event_type}
                </span>
                <h4 className={styles.eventDetailTitle}>{selectedEvent.title}</h4>
              </div>
              {selectedEvent.description && (
                <p className={styles.eventDetailDescription}>{selectedEvent.description}</p>
              )}
              <div className={styles.eventDetailMeta}>
                <div className={styles.eventDetailMetaItem}>
                  <span className={styles.eventDetailMetaLabel}>Date Range</span>
                  <span className={styles.eventDetailMetaValue}>{selectedEvent.start_date} → {selectedEvent.end_date}</span>
                </div>
                {selectedEvent.year_id && (
                  <div className={styles.eventDetailMetaItem}>
                    <span className={styles.eventDetailMetaLabel}>Academic Year</span>
                    <span className={styles.eventDetailMetaValue}>{yearList.find(y => y.year_id === selectedEvent.year_id)?.name || `#${selectedEvent.year_id}`}</span>
                  </div>
                )}
                {selectedEvent.applicable_class_ids?.length > 0 && (
                  <div className={styles.eventDetailMetaItem}>
                    <span className={styles.eventDetailMetaLabel}>Applicable Classes</span>
                    <span className={styles.eventDetailMetaValue}>{selectedEvent.applicable_class_ids.map(className).join(", ")}</span>
                  </div>
                )}
                {selectedEvent.subject_ids?.length > 0 && (
                  <div className={styles.eventDetailMetaItem}>
                    <span className={styles.eventDetailMetaLabel}>Subjects</span>
                    <span className={styles.eventDetailMetaValue}>{selectedEvent.subject_ids.map(subjectName).join(", ")}</span>
                  </div>
                )}
              </div>
              <div className={styles.drawerActions}>
                <button className="btn secondary" onClick={() => startEditEvent(selectedEvent)}>Edit</button>
                <button className="btn danger" onClick={() => setConfirming(selectedEvent)}>Delete</button>
              </div>
            </div>
          ) : (
            <form className={styles.drawerForm} onSubmit={(e) => { e.preventDefault(); saveEvent(); }}>
              <div className="field">
                <label>Title *</label>
                <input value={eventDraft.title} onChange={(e) => setEventDraft({ ...eventDraft, title: e.target.value })} placeholder="Event title" required />
              </div>
              <div className="field">
                <label>Description</label>
                <textarea value={eventDraft.description} onChange={(e) => setEventDraft({ ...eventDraft, description: e.target.value })} rows={3} placeholder="Event description" />
              </div>
              <div className="field">
                <label>Type *</label>
                <Select value={eventDraft.event_type} onChange={(e) => setEventDraft({ ...eventDraft, event_type: e.target.value })} aria-label="Event type">
                  {EVENT_TYPES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                </Select>
              </div>
              <div className="grid2">
                <div className="field">
                  <label>Start date *</label>
                  <DatePicker type="date" value={eventDraft.start_date} onChange={(e) => setEventDraft({ ...eventDraft, start_date: e.target.value })} aria-label="Event start date" required />
                </div>
                <div className="field">
                  <label>End date</label>
                  <DatePicker type="date" value={eventDraft.end_date} onChange={(e) => setEventDraft({ ...eventDraft, end_date: e.target.value })} aria-label="Event end date" />
                </div>
              </div>
              <div className="field">
                <label>Academic Year</label>
                <Select value={eventDraft.year_id} onChange={(e) => setEventDraft({ ...eventDraft, year_id: e.target.value })} aria-label="Academic year">
                  <option value="">None (global event)</option>
                  {yearList.map((y) => <option key={y.year_id} value={y.year_id}>{y.name}</option>)}
                </Select>
              </div>
              <div className="field">
                <label>Applicable Classes</label>
                <Select
                  multiple
                  value={eventDraft.applicable_class_ids}
                  onChange={(e) => {
                    const selected = Array.from(e.target.selectedOptions).map(o => Number(o.value));
                    setEventDraft({ ...eventDraft, applicable_class_ids: selected });
                  }}
                  aria-label="Applicable classes"
                >
                  {classList.map((c) => <option key={c.class_id} value={c.class_id}>{c.name}</option>)}
                </Select>
                <p className="field-hint">Hold Ctrl/Cmd to select multiple</p>
              </div>
              <div className="field">
                <label>Subjects</label>
                <Select
                  multiple
                  value={eventDraft.subject_ids}
                  onChange={(e) => {
                    const selected = Array.from(e.target.selectedOptions).map(o => Number(o.value));
                    setEventDraft({ ...eventDraft, subject_ids: selected });
                  }}
                  aria-label="Subjects"
                >
                  {subjectList.map((s) => <option key={s.subject_id} value={s.subject_id}>{s.name}</option>)}
                </Select>
                <p className="field-hint">Hold Ctrl/Cmd to select multiple</p>
              </div>
              <div className={styles.drawerActions}>
                <button type="button" className="btn secondary" onClick={closeDrawer}>Cancel</button>
                <button type="submit" className="btn primary" disabled={busy}>{editingEvent ? "Save Changes" : "Create Event"}</button>
              </div>
            </form>
          )}
        </aside>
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