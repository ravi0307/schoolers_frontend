import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CalendarX2,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Church,
  CircleHelp,
  Clock,
  Flag,
  List,
  LayoutGrid,
  Palmtree,
  Pencil,
  Plus,
  School,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import { useApi } from "../../hooks/useApi";
import * as academicsApi from "../../api/academics";
import { useToast } from "../../context/ToastContext";
import { Spinner, ErrorBanner, ConfirmDialog } from "../../components/ui/Primitives";
import PageHeader from "../../components/ui/PageHeader";
import DatePicker from "../../components/ui/DatePicker";
import Select from "../../components/ui/Select";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import { apiErrorMessage } from "../../api/client";
import {
  HOLIDAY_CATEGORIES,
  buildMonthGrid,
  formatHolidayLength,
  formatHolidayRangeWithDays,
  formatHolidaySpan,
  groupHolidayRows,
  groupsOverlappingYear,
  holidayCategory,
  holidayDateMap,
  holidayStatus,
  monthTitle,
  rangeLength,
  shiftMonth,
  summarizeHolidays,
  todayIso,
} from "../../utils/holidayRange";
import styles from "./AdminHolidays.module.css";

/**
 * Holiday management dashboard.
 *
 * The API stores a span as one row per calendar day so the timetable can
 * resolve any single date without knowing about ranges; the portal groups
 * consecutive same-named days back into the single entry the admin typed.
 * Categories and descriptions are repeated on every day of a span, which is
 * what lets the month calendar label a date before grouping it.
 *
 * Nothing here writes academic events. Conflicting examinations and school
 * events are reported by the API and shown for an explicit decision; the
 * holiday remains a closure layered over the calendar.
 */

const EMPTY_DRAFT = {
  occasion: "",
  holiday_date: "",
  end_date: "",
  category: "other",
  description: "",
};

const CATEGORY_ICONS = {
  national: Flag,
  religious: Church,
  school_event: School,
  vacation: Palmtree,
  other: Sparkles,
};

const MONTH_OPTIONS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function categoryIcon(category) {
  return CATEGORY_ICONS[category] || CircleHelp;
}

function validateDraft(draft) {
  if (!draft.occasion.trim()) return "Enter the holiday name";
  if (draft.occasion.trim().length > 120) return "Keep the holiday name under 120 characters";
  if (!draft.holiday_date) return "Choose a start date";
  if (!draft.end_date) return "Choose an end date";
  if (draft.end_date < draft.holiday_date) {
    return "The end date cannot be earlier than the start date";
  }
  if (draft.description.length > 500) return "Keep the description under 500 characters";
  return null;
}

export default function AdminHolidays() {
  const {
    data: holidays,
    loading,
    error,
    refetch,
  } = useApi(() => academicsApi.listHolidays(), []);
  const yearsApi = useApi(() => academicsApi.listAcademicYears(), []);
  const toast = useToast();

  const today = todayIso();
  const [academicYearId, setAcademicYearId] = useState("");
  const [viewMode, setViewMode] = useState("calendar");
  const [search, setSearch] = useState("");
  const [monthFilter, setMonthFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sortOrder, setSortOrder] = useState("asc");
  const [pageSize, setPageSize] = useState(10);

  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [confirming, setConfirming] = useState(null);
  const [conflicts, setConflicts] = useState(null);
  const [conflictsLoading, setConflictsLoading] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);

  const yearList = yearsApi.data || [];
  const allGroups = useMemo(() => groupHolidayRows(holidays), [holidays]);
  const selectedYear = yearList.find((year) => String(year.year_id) === academicYearId) || null;

  useEffect(() => {
    if (academicYearId) return;
    const active = yearList.find((year) => year.is_active) || yearList[0];
    if (active) setAcademicYearId(String(active.year_id));
  }, [yearList, academicYearId]);

  const yearGroups = useMemo(
    () => groupsOverlappingYear(allGroups, selectedYear),
    [allGroups, selectedYear]
  );

  const summary = summarizeHolidays(allGroups, today, selectedYear);
  const nextHoliday = summary.nextHoliday;
  const NextIcon = nextHoliday ? categoryIcon(nextHoliday.category) : CalendarX2;

  const summaryCards = [
    {
      key: "total",
      icon: CalendarDays,
      tone: styles.summaryTotal,
      value: summary.totalHolidays,
      title: "Total Holidays",
      label: selectedYear ? `In ${selectedYear.name}` : "All academic years",
    },
    {
      key: "upcoming",
      icon: CalendarClock,
      tone: styles.summaryUpcoming,
      value: summary.upcomingHolidays,
      title: "Upcoming Holidays",
      label: "Starting today or later",
    },
    {
      key: "days",
      icon: CalendarCheck2,
      tone: styles.summaryDays,
      value: summary.totalDaysOff,
      title: "Total Days Off",
      label: "Calendar days covered",
    },
    {
      key: "next",
      icon: NextIcon,
      tone: styles.summaryNext,
      value: nextHoliday ? nextHoliday.occasion : "No upcoming holiday",
      title: nextHoliday ? "Next Holiday" : "Next Holiday",
      label: nextHoliday
        ? `${formatHolidaySpan(nextHoliday.start, nextHoliday.end)} · ${summary.daysUntilNext}`
        : "Nothing scheduled",
      isText: true,
    },
  ];

  const filtered = useMemo(() => {
    let list = [...yearGroups];
    const query = search.trim().toLowerCase();
    if (query) {
      list = list.filter(
        (group) =>
          group.occasion.toLowerCase().includes(query) ||
          holidayCategory(group.category).label.toLowerCase().includes(query)
      );
    }
    if (categoryFilter) {
      list = list.filter((group) => group.category === categoryFilter);
    }
    if (statusFilter) {
      list = list.filter(
        (group) => holidayStatus(group.start, group.end, today) === statusFilter
      );
    }
    if (monthFilter) {
      const monthIndex = Number(monthFilter) - 1;
      const baseYear = selectedYear
        ? Number(selectedYear.start_date.slice(0, 4))
        : calYear;
      const monthStart = `${baseYear}-${String(monthIndex + 1).padStart(2, "0")}-01`;
      const monthEnd = new Date(baseYear, monthIndex + 1, 0, 12);
      const monthEndIso = [
        monthEnd.getFullYear(),
        String(monthEnd.getMonth() + 1).padStart(2, "0"),
        String(monthEnd.getDate()).padStart(2, "0"),
      ].join("-");
      list = list.filter(
        (group) => group.start <= monthEndIso && group.end >= monthStart
      );
    }
    list.sort((a, b) =>
      sortOrder === "asc" ? a.start.localeCompare(b.start) : b.start.localeCompare(a.start)
    );
    return list;
  }, [yearGroups, search, categoryFilter, statusFilter, monthFilter, sortOrder, selectedYear, calYear, today]);

  const pagination = usePagination(filtered, pageSize);
  const resetPage = pagination.setPage;
  useEffect(() => {
    resetPage(1);
  }, [
    search,
    categoryFilter,
    statusFilter,
    monthFilter,
    sortOrder,
    academicYearId,
    pageSize,
    resetPage,
  ]);

  function yearNameFor(group) {
    const matches = yearList.filter(
      (year) => group.start <= year.end_date && group.end >= year.start_date
    );
    return matches.length ? matches.map((year) => year.name).join(" / ") : "—";
  }

  function changeYear(value) {
    setAcademicYearId(value);
    const year = yearList.find((item) => String(item.year_id) === value);
    if (!year) return;
    const focus =
      today >= year.start_date && today <= year.end_date ? today : year.start_date;
    setCalYear(Number(focus.slice(0, 4)));
    setCalMonth(Number(focus.slice(5, 7)) - 1);
  }

  function openAdd() {
    setEditing(null);
    setDraft(EMPTY_DRAFT);
    setFormError("");
    setAcknowledged(false);
    setFormOpen(true);
  }

  const closeForm = useCallback(() => {
    setFormOpen(false);
    setEditing(null);
    setDraft(EMPTY_DRAFT);
    setFormError("");
    setConflicts(null);
    setAcknowledged(false);
    document.body.style.overflow = "";
  }, []);

  function openEdit(group) {
    setEditing(group);
    setDraft({
      occasion: group.occasion,
      holiday_date: group.start,
      end_date: group.end,
      category: group.category || "other",
      description: group.description || "",
    });
    setFormError("");
    setAcknowledged(false);
    setFormOpen(true);
  }

  // An open drawer owns the page scroll and closes on Escape, matching the
  // other admin drawers.
  useEffect(() => {
    if (!formOpen) return undefined;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => {
      if (event.key === "Escape") closeForm();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [formOpen, closeForm]);

  // Ask the API what a span would overlap. This is read-only: the response is
  // shown to the admin, and no other record is edited or moved.
  useEffect(() => {
    if (!formOpen) return undefined;
    const start = draft.holiday_date;
    const end = draft.end_date || draft.holiday_date;
    if (!start || !end || end < start) {
      setConflicts(null);
      return undefined;
    }
    let cancelled = false;
    setConflictsLoading(true);
    setAcknowledged(false);
    academicsApi
      .holidayConflicts({
        start_date: start,
        end_date: end,
        ...(editing ? { exclude_holiday_id: editing.anchor_id } : {}),
      })
      .then((data) => {
        if (!cancelled) setConflicts(data);
      })
      .catch(() => {
        if (!cancelled) setConflicts(null);
      })
      .finally(() => {
        if (!cancelled) setConflictsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [formOpen, draft.holiday_date, draft.end_date, editing]);

  const draftProblem = validateDraft(draft);
  const duration = rangeLength(draft.holiday_date, draft.end_date);
  const holidayConflicts = conflicts?.holidays || [];
  const eventConflicts = conflicts?.academic_events || [];
  const sessionConflicts = conflicts?.examination_sessions || [];
  const otherConflictCount = eventConflicts.length + sessionConflicts.length;
  const acknowledgedProblem =
    otherConflictCount > 0 && !acknowledged
      ? "Review the overlapping events and tick the acknowledgement to continue"
      : "";
  const saveDisabled =
    busy ||
    Boolean(draftProblem) ||
    holidayConflicts.length > 0 ||
    Boolean(acknowledgedProblem);
  const calendarMap = useMemo(() => holidayDateMap(yearGroups), [yearGroups]);
  const calendarCells = useMemo(
    () => buildMonthGrid(calYear, calMonth, today),
    [calYear, calMonth, today]
  );
  const upcoming = yearGroups
    .filter((group) => group.end >= today)
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(0, 5);

  async function submit(event) {
    event.preventDefault();
    setFormError("");
    const problem = validateDraft(draft);
    if (problem) {
      setFormError(problem);
      return;
    }
    if (holidayConflicts.length) {
      setFormError("These dates already have a holiday. Choose different dates or edit that holiday.");
      return;
    }
    if (otherConflictCount > 0 && !acknowledged) {
      setFormError(acknowledgedProblem);
      return;
    }
    setBusy(true);
    try {
      if (editing) {
        await academicsApi.updateHoliday(editing.anchor_id, {
          occasion: draft.occasion.trim(),
          holiday_date: draft.holiday_date,
          end_date: draft.end_date,
          category: draft.category,
          description: draft.description.trim(),
        });
        toast(`${draft.occasion.trim()} updated`);
      } else {
        await academicsApi.createHoliday({
          occasion: draft.occasion.trim(),
          holiday_date: draft.holiday_date,
          end_date: draft.end_date,
          category: draft.category,
          description: draft.description.trim(),
        });
        toast(`${draft.occasion.trim()} added`);
      }
      closeForm();
      refetch();
    } catch (err) {
      setFormError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function removeHoliday() {
    const group = confirming;
    if (!group || busy) return;
    setBusy(true);
    try {
      await academicsApi.deleteHoliday(group.anchor_id);
      toast(`${group.occasion} removed`);
      setConfirming(null);
      if (editing?.anchor_id === group.anchor_id) closeForm();
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
      setConfirming(null);
    } finally {
      setBusy(false);
    }
  }

  function shiftCalendar(offset) {
    const next = shiftMonth(calYear, calMonth, offset);
    setCalYear(next.year);
    setCalMonth(next.monthIndex);
  }

  const loadingYears = yearsApi.loading;

  return (
    <AdminShell>
      <PageHeader
        title="Holidays"
        subtitle="Manage school holidays, vacations and closure dates."
        action={
          <div className={styles.headerActions}>
            <label className={styles.yearPicker}>
              <span>Academic Year</span>
              <Select
                value={academicYearId}
                onChange={(event) => changeYear(event.target.value)}
                aria-label="Academic year"
                disabled={loadingYears || !yearList.length}
              >
                {!yearList.length && <option value="">No academic years</option>}
                {yearList.map((year) => (
                  <option key={year.year_id} value={year.year_id}>
                    {year.name}
                  </option>
                ))}
              </Select>
            </label>
            <button className={styles.addButton} type="button" onClick={openAdd}>
              <Plus size={16} aria-hidden="true" />
              Add Holiday
            </button>
          </div>
        }
      />

      {loading && <Spinner />}
      <ErrorBanner message={error || yearsApi.error} />

      {!loading && !error && (
        <>
          <div className={styles.summaryGrid}>
            {summaryCards.map((card) => (
              <div key={card.key} className={`${styles.summaryCard} ${card.tone}`}>
                <div className={styles.summaryIconWrap}>
                  <card.icon size={22} aria-hidden="true" />
                </div>
                <div className={styles.summaryContent}>
                  <div
                    className={`${styles.summaryValue} ${card.isText ? styles.summaryValueText : ""}`}
                    title={card.isText ? card.value : undefined}
                  >
                    {card.value}
                  </div>
                  <div className={styles.summaryTitle}>{card.title}</div>
                  <div className={styles.summaryLabel}>{card.label}</div>
                </div>
              </div>
            ))}
          </div>

          <div className={styles.viewBar}>
            <div className={styles.viewTabs} role="tablist" aria-label="Holiday view">
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "calendar"}
                className={`${styles.viewTab} ${viewMode === "calendar" ? styles.viewTabActive : ""}`}
                onClick={() => setViewMode("calendar")}
              >
                <LayoutGrid size={16} aria-hidden="true" />
                Calendar View
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "list"}
                className={`${styles.viewTab} ${viewMode === "list" ? styles.viewTabActive : ""}`}
                onClick={() => setViewMode("list")}
              >
                <List size={16} aria-hidden="true" />
                List View
              </button>
            </div>
            <div className={styles.viewCount}>
              {yearGroups.length} {yearGroups.length === 1 ? "holiday" : "holidays"}
              {selectedYear ? ` in ${selectedYear.name}` : ""}
            </div>
          </div>

          {viewMode === "calendar" ? (
            <div className={styles.calendarLayout}>
              <section className={styles.calendarCard} aria-label="Holiday calendar">
                <header className={styles.calendarHead}>
                  <button
                    className={styles.monthNav}
                    type="button"
                    onClick={() => shiftCalendar(-1)}
                    aria-label="Previous month"
                  >
                    <ChevronLeft size={18} aria-hidden="true" />
                  </button>
                  <h2 className={styles.calendarTitle}>{monthTitle(calYear, calMonth)}</h2>
                  <button
                    className={styles.monthNav}
                    type="button"
                    onClick={() => shiftCalendar(1)}
                    aria-label="Next month"
                  >
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </header>

                <div className={styles.weekdayRow} aria-hidden="true">
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
                    <span key={day} className={styles.weekday}>{day}</span>
                  ))}
                </div>

                <div className={styles.monthGrid}>
                  {calendarCells.map((cell) => {
                    const group = calendarMap.get(cell.iso);
                    const category = group ? holidayCategory(group.category) : null;
                    const isStart = group && cell.iso === group.start;
                    const isEnd = group && cell.iso === group.end;
                    const classes = [
                      styles.dayCell,
                      cell.inMonth ? "" : styles.dayOutside,
                      cell.isWeekend ? styles.dayWeekend : "",
                      cell.isToday ? styles.dayToday : "",
                      group ? styles.dayHoliday : "",
                      group ? styles[`day${category.tone[0].toUpperCase()}${category.tone.slice(1)}`] : "",
                      isStart ? styles.dayRangeStart : "",
                      isEnd ? styles.dayRangeEnd : "",
                    ].filter(Boolean).join(" ");
                    return (
                      <div key={cell.iso} className={classes}>
                        <span className={styles.dayNumber}>{cell.day}</span>
                        {group && (
                          <button
                            type="button"
                            className={styles.dayHolidayLabel}
                            onClick={() => openEdit(group)}
                            title={`${group.occasion} · ${formatHolidaySpan(group.start, group.end)}`}
                          >
                            {group.occasion}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className={styles.legend}>
                  {HOLIDAY_CATEGORIES.map((category) => (
                    <span key={category.value} className={styles.legendItem}>
                      <span
                        className={`${styles.legendSwatch} ${styles[`legend${category.tone[0].toUpperCase()}${category.tone.slice(1)}`] || ""}`}
                      />
                      {category.label}
                    </span>
                  ))}
                  <span className={styles.legendItem}>
                    <span className={`${styles.legendSwatch} ${styles.legendWeekend}`} />
                    Weekend
                  </span>
                  <span className={styles.legendItem}>
                    <span className={`${styles.legendSwatch} ${styles.legendToday}`} />
                    Today
                  </span>
                </div>
              </section>

              <aside className={styles.upcomingCard} aria-label="Upcoming holidays">
                <div className={styles.upcomingHead}>
                  <h2 className={styles.upcomingTitle}>Upcoming Holidays</h2>
                  <span className={styles.upcomingCount}>{upcoming.length}</span>
                </div>
                {upcoming.length ? (
                  <div className={styles.upcomingList}>
                    {upcoming.map((group) => {
                      const category = holidayCategory(group.category);
                      const Icon = categoryIcon(group.category);
                      return (
                        <button
                          key={group.anchor_id}
                          type="button"
                          className={styles.upcomingItem}
                          onClick={() => openEdit(group)}
                        >
                          <span className={`${styles.upcomingIcon} ${styles[`tone${category.tone[0].toUpperCase()}${category.tone.slice(1)}`]}`}>
                            <Icon size={17} aria-hidden="true" />
                          </span>
                          <span className={styles.upcomingCopy}>
                            <span className={styles.upcomingName}>{group.occasion}</span>
                            <span className={styles.upcomingDates}>
                              {formatHolidaySpan(group.start, group.end)}
                            </span>
                          </span>
                          <span className={styles.durationPill}>
                            {formatHolidayLength(group.days)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className={styles.upcomingEmpty}>
                    No upcoming holidays for this academic year.
                  </div>
                )}
              </aside>
            </div>
          ) : (
            <>
              <div className={styles.filterBar}>
                <div className={`${styles.filterField} ${styles.searchField}`}>
                  <label className={styles.filterLabel} htmlFor="holiday-search">Search</label>
                  <div className={styles.searchWrap}>
                    <Search size={16} className={styles.searchIcon} aria-hidden="true" />
                    <input
                      id="holiday-search"
                      className={styles.searchInput}
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Search holiday by name…"
                    />
                  </div>
                </div>
                <div className={styles.filterField}>
                  <label className={styles.filterLabel} htmlFor="holiday-month">Month</label>
                  <Select
                    id="holiday-month"
                    value={monthFilter}
                    onChange={(event) => setMonthFilter(event.target.value)}
                    aria-label="Month"
                  >
                    <option value="">All Months</option>
                    {MONTH_OPTIONS.map((month, index) => (
                      <option key={month} value={String(index + 1).padStart(2, "0")}>
                        {month}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className={styles.filterField}>
                  <label className={styles.filterLabel} htmlFor="holiday-category">Category</label>
                  <Select
                    id="holiday-category"
                    value={categoryFilter}
                    onChange={(event) => setCategoryFilter(event.target.value)}
                    aria-label="Category"
                  >
                    <option value="">All Categories</option>
                    {HOLIDAY_CATEGORIES.map((category) => (
                      <option key={category.value} value={category.value}>
                        {category.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className={styles.filterField}>
                  <label className={styles.filterLabel} htmlFor="holiday-status">Status</label>
                  <Select
                    id="holiday-status"
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value)}
                    aria-label="Status"
                  >
                    <option value="">All Status</option>
                    <option value="upcoming">Upcoming</option>
                    <option value="ongoing">Ongoing</option>
                    <option value="past">Past</option>
                  </Select>
                </div>
                <div className={styles.filterField}>
                  <label className={styles.filterLabel} htmlFor="holiday-sort">Sort by date</label>
                  <Select
                    id="holiday-sort"
                    value={sortOrder}
                    onChange={(event) => setSortOrder(event.target.value)}
                    aria-label="Sort by date"
                  >
                    <option value="asc">Soonest first</option>
                    <option value="desc">Latest first</option>
                  </Select>
                </div>
                <div className={styles.filterActions}>
                  <button
                    className={styles.clearButton}
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setMonthFilter("");
                      setCategoryFilter("");
                      setStatusFilter("");
                      setSortOrder("asc");
                    }}
                  >
                    Clear filters
                  </button>
                </div>
              </div>

              <div className={styles.tableCard}>
                {filtered.length ? (
                  <div className="table-scroll">
                    <table className={`data-table ${styles.table}`}>
                      <thead>
                        <tr>
                          <th>Holiday</th>
                          <th>Start Date</th>
                          <th>End Date</th>
                          <th>Duration</th>
                          <th>Category</th>
                          <th>Academic Year</th>
                          <th>Status</th>
                          <th className={styles.actionsHead}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagination.pageItems.map((group) => {
                          const category = holidayCategory(group.category);
                          const Icon = categoryIcon(group.category);
                          const status = holidayStatus(group.start, group.end, today);
                          const statusLabel =
                            status === "ongoing" ? "Ongoing" : status === "past" ? "Past" : "Upcoming";
                          return (
                            <tr key={group.anchor_id}>
                              <td>
                                <span className={styles.holidayNameCell}>
                                  <span className={`${styles.rowIcon} ${styles[`tone${category.tone[0].toUpperCase()}${category.tone.slice(1)}`]}`}>
                                    <Icon size={15} aria-hidden="true" />
                                  </span>
                                  {group.occasion}
                                </span>
                              </td>
                              <td>{formatHolidaySpan(group.start)}</td>
                              <td>{formatHolidaySpan(group.end)}</td>
                              <td><span className={styles.durationPill}>{formatHolidayLength(group.days)}</span></td>
                              <td>
                                <span className={`${styles.categoryPill} ${styles[`pill${category.tone[0].toUpperCase()}${category.tone.slice(1)}`]}`}>
                                  {category.label}
                                </span>
                              </td>
                              <td>{yearNameFor(group)}</td>
                              <td>
                                <span className={`${styles.statusPill} ${styles[`status${statusLabel}`]}`}>
                                  {statusLabel}
                                </span>
                              </td>
                              <td>
                                <div className={styles.rowActions}>
                                  <button
                                    className={styles.iconButton}
                                    type="button"
                                    onClick={() => openEdit(group)}
                                    aria-label={`Edit ${group.occasion}`}
                                    title="Edit holiday"
                                  >
                                    <Pencil size={15} aria-hidden="true" />
                                  </button>
                                  <button
                                    className={`${styles.iconButton} ${styles.deleteButton}`}
                                    type="button"
                                    onClick={() => setConfirming(group)}
                                    aria-label={`Delete ${group.occasion}`}
                                    title="Delete holiday"
                                  >
                                    <Trash2 size={15} aria-hidden="true" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className={styles.emptyState}>
                    <CalendarX2 size={28} aria-hidden="true" />
                    <p>
                      {yearGroups.length
                        ? "No holidays match these filters."
                        : "No holidays yet. Add one and it will appear in the academic calendar and timetable."}
                    </p>
                  </div>
                )}
                <Pagination
                  className={styles.pager}
                  {...pagination}
                  pageSizeOptions={[10, 20, 50]}
                  onPageSizeChange={setPageSize}
                  label="holidays"
                />
              </div>
            </>
          )}
        </>
      )}

      {formOpen && (
        <>
          <div className={styles.drawerBackdrop} onClick={closeForm} aria-hidden="true" />
          <aside
            className={styles.drawer}
            role="dialog"
            aria-modal="true"
            aria-labelledby="holiday-form-title"
          >
            <div className={styles.drawerTop}>
              <div>
                <h2 id="holiday-form-title" className={styles.drawerTitle}>
                  {editing ? "Edit Holiday" : "Add Holiday"}
                </h2>
                <p className={styles.drawerSubtitle}>
                  {editing
                    ? "Update this closure and every affected date."
                    : "Create a closure for one day or a continuous range."}
                </p>
              </div>
              <button
                className={styles.closeButton}
                type="button"
                onClick={closeForm}
                aria-label="Close holiday form"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <form className={styles.drawerForm} onSubmit={submit}>
              <div className={styles.drawerBody}>
                <div className="field">
                  <label htmlFor="holiday-name">Holiday Name <span className={styles.required}>*</span></label>
                  <input
                    id="holiday-name"
                    autoFocus
                    required
                    maxLength={120}
                    value={draft.occasion}
                    onChange={(event) => setDraft((current) => ({ ...current, occasion: event.target.value }))}
                    placeholder="e.g. Winter Break"
                  />
                </div>

                <div className="field">
                  <label htmlFor="holiday-category-field">Holiday Category <span className={styles.required}>*</span></label>
                  <Select
                    id="holiday-category-field"
                    required
                    value={draft.category}
                    onChange={(event) => setDraft((current) => ({ ...current, category: event.target.value }))}
                    aria-label="Holiday category"
                  >
                    {HOLIDAY_CATEGORIES.map((category) => (
                      <option key={category.value} value={category.value}>
                        {category.emoji ? `${category.emoji} ` : ""}{category.label}
                      </option>
                    ))}
                    {HOLIDAY_CATEGORIES.map((category) => (
                      <option key={category.value} value={category.value}>
                        {category.label}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className={styles.dateRow}>
                  <div className="field">
                    <label htmlFor="holiday-start">Start Date <span className={styles.required}>*</span></label>
                    <DatePicker
                      id="holiday-start"
                      type="date"
                      required
                      value={draft.holiday_date}
                      onChange={(event) => {
                        const value = event.target.value;
                        setDraft((current) => ({
                          ...current,
                          holiday_date: value,
                          end_date:
                            current.end_date && current.end_date < value
                              ? value
                              : current.end_date || value,
                        }));
                      }}
                      aria-label="Start date"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="holiday-end">End Date <span className={styles.required}>*</span></label>
                    <DatePicker
                      id="holiday-end"
                      type="date"
                      required
                      min={draft.holiday_date || undefined}
                      value={draft.end_date}
                      onChange={(event) => setDraft((current) => ({ ...current, end_date: event.target.value }))}
                      aria-label="End date"
                    />
                  </div>
                </div>

                {draft.holiday_date && draft.end_date && !draftProblem && (
                  <div className={styles.durationPreview}>
                    <div className={styles.durationIconBox}>
                      <CalendarDays size={20} aria-hidden="true" />
                    </div>
                    <div>
                      <div className={styles.durationTitle}>
                        Duration: {formatHolidayLength(duration)}
                      </div>
                      <div className={styles.durationRange}>
                        {formatHolidayRangeWithDays(draft.holiday_date, draft.end_date)}
                        <span className={styles.inclusive}> · both dates included</span>
                      </div>
                    </div>
                  </div>
                )}

                <div className="field">
                  <label htmlFor="holiday-description">Description (optional)</label>
                  <textarea
                    id="holiday-description"
                    rows={3}
                    maxLength={500}
                    value={draft.description}
                    onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))}
                    placeholder="Add context for staff and parents, e.g. mid-year winter vacation for all classes."
                  />
                </div>

                <div className={styles.yearNote}>
                  <CalendarDays size={15} aria-hidden="true" />
                  <span>
                    Academic year:{" "}
                    <strong>
                      {draft.holiday_date
                        ? yearNameFor({ start: draft.holiday_date, end: draft.end_date || draft.holiday_date })
                        : "—"}
                    </strong>
                  </span>
                </div>

                {(draftProblem || formError || acknowledgedProblem) && (
                  <div className={styles.formError} role="alert">
                    <AlertTriangle size={16} aria-hidden="true" />
                    <span>{formError || draftProblem || acknowledgedProblem}</span>
                  </div>
                )}

                <div className={styles.conflictCard}>
                  <div className={styles.conflictHead}>
                    <AlertTriangle size={16} aria-hidden="true" />
                    <span>Schedule conflicts</span>
                    {conflictsLoading && <span className={styles.conflictMuted}>Checking…</span>}
                  </div>

                  {!conflictsLoading && !conflicts && (
                    <p className={styles.conflictEmpty}>
                      Choose a valid date range to check for overlapping holidays, examinations and academic events.
                    </p>
                  )}

                  {!conflictsLoading && conflicts && !holidayConflicts.length && !otherConflictCount && (
                    <p className={styles.conflictOk}>
                      <CheckCircle2 size={15} aria-hidden="true" />
                      No overlapping holidays, examinations or academic events.
                    </p>
                  )}

                  {holidayConflicts.length > 0 && (
                    <div className={styles.conflictGroup}>
                      <div className={styles.conflictGroupTitle}>Existing holiday</div>
                      {holidayConflicts.map((holiday) => (
                        <div key={holiday.holiday_id} className={styles.conflictRow}>
                          <span>{holiday.occasion}</span>
                          <span>{formatHolidaySpan(holiday.start_date, holiday.end_date)}</span>
                        </div>
                      ))}
                      <p className={styles.conflictWarning}>
                        A school cannot have two holidays on one date. Pick different dates or edit the existing holiday.
                      </p>
                    </div>
                  )}

                  {eventConflicts.length > 0 && (
                    <div className={styles.conflictGroup}>
                      <div className={styles.conflictGroupTitle}>Academic events</div>
                      {eventConflicts.map((event) => (
                        <div key={event.event_id} className={styles.conflictRow}>
                          <span>{event.title}</span>
                          <span>{formatHolidaySpan(event.start_date, event.end_date)}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {sessionConflicts.length > 0 && (
                    <div className={styles.conflictGroup}>
                      <div className={styles.conflictGroupTitle}>Examination sessions</div>
                      {sessionConflicts.map((session) => (
                        <div key={session.session_id} className={styles.conflictRow}>
                          <span>
                            {session.examination}
                            {session.subject_name ? ` · ${session.subject_name}` : ""}
                            {session.class_name ? ` · ${session.class_name}` : ""}
                          </span>
                          <span>
                            {formatHolidaySpan(session.date)} · {String(session.start_time).slice(0, 5)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {otherConflictCount > 0 && (
                    <label className={styles.acknowledge}>
                      <input
                        type="checkbox"
                        checked={acknowledged}
                        onChange={(event) => setAcknowledged(event.target.checked)}
                      />
                      <span>
                        I understand this holiday overlaps existing school events. Nothing will be deleted or
                        rescheduled; I have reviewed the list above.
                      </span>
                    </label>
                  )}
                </div>
              </div>

              <div className={styles.drawerFooter}>
                {editing ? (
                  <button
                    className={styles.deleteButtonWide}
                    type="button"
                    onClick={() => setConfirming(editing)}
                    disabled={busy}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                    Delete
                  </button>
                ) : (
                  <span />
                )}
                <div className={styles.footerActions}>
                  <button className="btn ghost" type="button" onClick={closeForm} disabled={busy}>
                    Cancel
                  </button>
                  <button className="btn primary" type="submit" disabled={saveDisabled}>
                    {busy ? (
                      "Saving…"
                    ) : (
                      <>
                        <Check size={16} aria-hidden="true" />
                        {editing ? "Save Changes" : "Add Holiday"}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </aside>
        </>
      )}

      <ConfirmDialog
        open={Boolean(confirming)}
        title="Delete holiday"
        message={
          confirming
            ? `Delete "${confirming.occasion}" (${formatHolidaySpan(confirming.start, confirming.end)})? Those dates will return to the normal timetable and disappear from the academic calendar.`
            : ""
        }
        confirmLabel="Delete"
        onConfirm={removeHoliday}
        onCancel={() => setConfirming(null)}
      />
    </AdminShell>
  );
}
