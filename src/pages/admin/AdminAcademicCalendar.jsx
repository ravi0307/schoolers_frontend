import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Menu, Calendar, X } from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import { useApi } from "../../hooks/useApi";
import * as academicsApi from "../../api/academics";
import { useToast } from "../../context/ToastContext";
import { Spinner, ErrorBanner, Empty, ConfirmDialog, Pill } from "../../components/ui/Primitives";
import PageHeader from "../../components/ui/PageHeader";
import DatePicker from "../../components/ui/DatePicker";
import Select from "../../components/ui/Select";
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

/**
 * Academic calendar: years, periods (terms), dated academic events (exam
 * windows, revision weeks, result dates) and — read live from /holidays — the
 * school's closure dates.
 *
 * Holidays are deliberately not copied into `academic_events`. A holiday is a
 * closure owned by the Holidays page, and a dated academic event is a piece of
 * school scheduling; writing one into the other would let them drift apart and
 * would double-render after every edit. The calendar is a single view over both
 * sources so a closure and an examination can never silently contradict.
 */

const EMPTY_YEAR = { name: "", start_date: "", end_date: "" };
const EMPTY_PERIOD = { year_id: "", name: "", start_date: "", end_date: "" };
const EMPTY_EVENT = { year_id: "", event_type: "exam_period", title: "", start_date: "", end_date: "" };
const EVENT_TYPES = [
  ["exam_period", "Examination period"],
  ["revision", "Revision / preparation"],
  ["result_date", "Result publication"],
  ["other", "Other event"],
];

export default function AdminAcademicCalendar() {
  const years = useApi(() => academicsApi.listAcademicYears(), []);
  const [yearDraft, setYearDraft] = useState(EMPTY_YEAR);
  const [periodDraft, setPeriodDraft] = useState(EMPTY_PERIOD);
  const [eventDraft, setEventDraft] = useState(EMPTY_EVENT);
  const [openYear, setOpenYear] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(null);
  const [showSidebar, setShowSidebar] = useState(true);
  const toast = useToast();

  const periods = useApi(
    () => (openYear ? academicsApi.listAcademicPeriods(openYear) : Promise.resolve([])),
    [openYear]
  );
  const events = useApi(
    () => academicsApi.listAcademicEvents(openYear || undefined),
    [openYear]
  );
  // Closures are read live. Editing one in Holidays is visible here on the next
  // fetch with no copy to keep in sync.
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
  const openYearRow = yearList.find((y) => y.year_id === Number(openYear));

  const today = todayIso();
  const initial = new Date();
  const [calYear, setCalYear] = useState(initial.getFullYear());
  const [calMonth, setCalMonth] = useState(initial.getMonth());

  // The calendar follows the year the admin opened (or the active year when
  // none is open) so the month grid and the events list describe the same span.
  const calendarYear =
    openYearRow || yearList.find((y) => y.is_active) || yearList[0] || null;

  const holidayGroups = useMemo(
    () => groupsOverlappingYear(groupHolidayRows(holidaysApi.data), calendarYear),
    [holidaysApi.data, calendarYear]
  );
  const holidayMap = useMemo(() => holidayDateMap(holidayGroups), [holidayGroups]);

  const calendarEvents = useMemo(() => {
    const rows = events.data || [];
    if (!calendarYear) return rows;
    return rows.filter(
      (ev) => ev.start_date <= calendarYear.end_date && ev.end_date >= calendarYear.start_date
    );
  }, [events.data, calendarYear]);

  const calendarCells = useMemo(
    () => buildMonthGrid(calYear, calMonth, today),
    [calYear, calMonth, today]
  );

  // Land on today when it falls inside the year, otherwise on the year's start,
  // so opening a different year never leaves the grid on an unrelated month.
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
    const next = shiftMonth(calYear, calMonth, offset);
    setCalYear(next.year);
    setCalMonth(next.monthIndex);
  }

  function eventsOn(iso) {
    return calendarEvents.filter((ev) => ev.start_date <= iso && ev.end_date >= iso);
  }

  const yearEventCount = calendarEvents.length;
  const yearHolidayDays = holidayGroups.reduce((sum, group) => sum + group.days, 0);

  return (
    <AdminShell>
      <PageHeader
        title="Academic Calendar"
        subtitle="Years, terms, and dated school events"
      />
      {years.loading && <Spinner />}
      <ErrorBanner message={years.error} />
      {!years.loading && !years.error && (
        <>
          {showSidebar && (
            <aside className="sidebar">
              <div className="sidebar-header">
                <h3>Academic Years</h3>
                <button className="btn sm" onClick={() => setShowSidebar(false)}>
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
              <div className="sidebar-content">
                <div className="filter-bar">
                  <div className="field">
                    <label>Year</label>
                    <Select value={openYear} onChange={(e) => setOpenYear(e.target.value)} aria-label="Academic year">
                      <option value="">All years</option>
                      {(years.data || []).map((y) => (
                        <option key={y.year_id} value={y.year_id}>{y.name}</option>
                      ))}
                    </Select>
                  </div>
                </div>
                <div className="section-label">Event Types</div>
                {EVENT_TYPES.map(([key, label]) => (
                  <div key={key} className="listitem">
                    <div className="meta">
                      <span className="legend-item">
                        <span className="legend-swatch" />
                      </span>
                      <span>{label}</span>
                    </div>
                  </div>
                ))}
              </div>
            </aside>
          )}
          <div className="card">
            <div className="section-label">New academic year</div>
            <form
              className="grid2"
              onSubmit={(e) => {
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
              }}
            >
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

          <div className={`card ${styles.calendarCard}`}>
            <div className={styles.calendarTop}>
              <div className={styles.calendarCopy}>
                <h2 className={styles.calendarTitle}>
                  School calendar{calendarYear ? ` · ${calendarYear.name}` : ""}
                </h2>
                <span className={styles.calendarHint}>
                  {holidayGroups.length} closures ({yearHolidayDays} days off) and {yearEventCount}{" "}
                  {yearEventCount === 1 ? "academic event" : "academic events"} in this year.
                </span>
              </div>
              <div className={styles.calendarNav}>
                <button
                  className={styles.monthNav}
                  type="button"
                  onClick={() => shiftCalendar(-1)}
                  aria-label="Previous month"
                >
                  <ChevronLeft size={18} aria-hidden="true" />
                </button>
                <h3 className={styles.monthTitle}>{monthTitle(calYear, calMonth)}</h3>
                <button
                  className={styles.monthNav}
                  type="button"
                  onClick={() => shiftCalendar(1)}
                  aria-label="Next month"
                >
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </div>
            </div>

            {holidaysApi.loading && <Spinner />}
            <ErrorBanner message={holidaysApi.error} />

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
                      <Link
                        to="/admin/holidays"
                        className={styles.holidayChip}
                        title={`Holiday · ${formatHolidaySpan(holiday.start, holiday.end)}. Managed in Holidays.`}
                      >
                        {holiday.occasion}
                      </Link>
                    )}
                    {dayEvents.slice(0, 2).map((ev) => (
                      <span key={ev.event_id} className={styles.eventChip} title={ev.title}>
                        {ev.title}
                      </span>
                    ))}
                    {dayEvents.length > 2 && (
                      <span className={styles.moreChip}>+{dayEvents.length - 2} more</span>
                    )}
                  </div>
                );
              })}
            </div>

            <div className={styles.legend}>
              <span className={styles.legendItem}>
                <span className={`${styles.legendSwatch} ${styles.legendHoliday}`} />
                School holiday (closure)
              </span>
              <span className={styles.legendItem}>
                <span className={`${styles.legendSwatch} ${styles.legendEvent}`} />
                Academic event (exam, results, meeting)
              </span>
              <span className={styles.legendItem}>
                <span className={`${styles.legendSwatch} ${styles.legendToday}`} />
                Today
              </span>
            </div>
          </div>

          <div className="card">
            <div className="section-label">
              School closures{calendarYear ? ` in ${calendarYear.name}` : ""}
            </div>
            <p className={styles.calendarHint}>
              Read-only here. Holidays are created and edited on the{" "}
              <Link to="/admin/holidays" className={styles.closureLink}>Holidays</Link> page and
              update this calendar automatically. Examinations and academic events are never
              modified by a holiday.
            </p>
            {!holidayGroups.length && (
              <div className={styles.closureEmpty}>No school closures recorded for this year.</div>
            )}
            {holidayGroups.map((group) => (
              <div key={group.anchor_id} className={styles.closureRow}>
                <div className={styles.closureCopy}>
                  <span className={styles.closureName}>{group.occasion}</span>
                  <span className={styles.closureMeta}>
                    {formatHolidaySpan(group.start, group.end)} · {group.days}{" "}
                    {group.days === 1 ? "day" : "days"}
                  </span>
                </div>
                <span className={styles.closureBadge}>Holiday</span>
              </div>
            ))}
          </div>

          {openYearRow && (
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
              <form
                className="grid2"
                onSubmit={(e) => {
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
                }}
              >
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
          )}

          <div className="card">
            <div className="section-label">Dated events{openYearRow ? ` in ${openYearRow.name}` : " (all years)"}</div>
            {events.loading && <Spinner />}
            <ErrorBanner message={events.error} />
            {!events.loading && !(events.data || []).length && <Empty>No events yet.</Empty>}
            {(events.data || []).map((ev) => (
              <div key={ev.event_id} className="listitem">
                <div className="meta">
                  <b>{ev.title}</b>
                  <span>{EVENT_TYPES.find(([v]) => v === ev.event_type)?.[1] || ev.event_type} · {ev.start_date} → {ev.end_date}</span>
                </div>
                <button className="btn sm" disabled={busy} onClick={() => setConfirming(ev)}>Remove</button>
              </div>
            ))}
            <form
              className="grid2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!eventDraft.title.trim() || !eventDraft.start_date) {
                  toast("Title the event and choose its start date");
                  return;
                }
                run(
                  () => academicsApi.createAcademicEvent({
                    year_id: openYear || undefined,
                    event_type: eventDraft.event_type,
                    title: eventDraft.title.trim(),
                    start_date: eventDraft.start_date,
                    end_date: eventDraft.end_date || eventDraft.start_date,
                  }).then(() => setEventDraft(EMPTY_EVENT)),
                  "Event added"
                );
              }}
            >
              <div className="field">
                <label>Title</label>
                <input value={eventDraft.title} onChange={(e) => setEventDraft({ ...eventDraft, title: e.target.value })} />
              </div>
              <div className="field">
                <label>Type</label>
                <Select value={eventDraft.event_type} onChange={(e) => setEventDraft({ ...eventDraft, event_type: e.target.value })} aria-label="Event type">
                  {EVENT_TYPES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                </Select>
              </div>
              <div className="field">
                <label>Start date</label>
                <DatePicker type="date" value={eventDraft.start_date} onChange={(e) => setEventDraft({ ...eventDraft, start_date: e.target.value })} aria-label="Event start date" />
              </div>
              <div className="field">
                <label>End date</label>
                <DatePicker type="date" value={eventDraft.end_date} onChange={(e) => setEventDraft({ ...eventDraft, end_date: e.target.value })} aria-label="Event end date" />
              </div>
              <div className="field"><label>&nbsp;</label><button className="btn primary" disabled={busy}>Add event</button></div>
            </form>
          </div>
        </>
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
        }}
      />
    </AdminShell>
  );
}
