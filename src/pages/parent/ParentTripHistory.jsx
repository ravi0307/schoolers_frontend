import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  ArrowUpDown,
  Bus,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Clock3,
  Download,
  FileText,
  Flag,
  GraduationCap,
  History,
  MapPin,
  Play,
  RotateCcw,
  Route,
  Search,
  SlidersHorizontal,
  UserRound,
  XCircle,
} from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import Button from "../../components/ui/Button";
import FormField from "../../components/ui/FormField";
import DatePicker from "../../components/ui/DatePicker";
import SideDrawer from "../../components/ui/SideDrawer";
import Skeleton from "../../components/ui/Skeleton";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import { Empty, ErrorBanner, initials } from "../../components/ui/Primitives";
import { useParentContext } from "../../context/ParentContext";
import { useToast } from "../../context/ToastContext";
import { useApi } from "../../hooks/useApi";
import * as tripsApi from "../../api/trips";
import * as academicsApi from "../../api/academics";
import { resolveMediaUrl } from "../../api/client";
import { downloadCsv } from "../../utils/csv";
import { formatTripDate, normalizeTripList } from "../../utils/tripHistory";
import {
  buildTripHistoryPdfModel,
  downloadTripHistoryPdf,
} from "../../utils/parentTripHistoryPdf";
import {
  boardingOutcome,
  buildJourneyTimeline,
  dropOutcome,
  outcomeMeta,
  rangeBounds as resolveRangeBounds,
  scheduledEndValue,
  scheduledStartValue,
} from "../../utils/parentTripHistory";
import styles from "./ParentTripHistory.module.css";

const PAGE_SIZE_OPTIONS = [5, 10, 20];

const RANGES = [
  { key: "7", label: "Last 7 Days", days: 7 },
  { key: "30", label: "Last 30 Days", days: 30 },
  { key: "90", label: "Last 90 Days", days: 90 },
  { key: "custom", label: "Custom Range", days: null },
];

const EMPTY_FILTERS = {
  year: "all",
  rangeKey: "90",
  from: "",
  to: "",
  direction: "all",
  status: "all",
  pickup: "all",
  drop: "all",
  search: "",
};

const BOARDING_LABELS = {
  picked: "Boarded",
  did_not_board: "Did Not Board",
  pending: "Not Recorded",
};

const DROP_LABELS = {
  dropped: "Dropped",
  drop_not_recorded: "Not Dropped",
  pending: "Not Recorded",
};

const STATUS_LABELS = {
  scheduled: "Scheduled",
  in_progress: "In Progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

function todayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function daysAgoIso(days) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function datePart(value) {
  return value ? String(value).slice(0, 10) : "";
}

function formatDateTime(value) {
  if (!value) return "Not available";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  return date.toLocaleString([], {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Route stop times are stored as "07:45" or "7:15 AM"; timestamps are ISO datetimes. */
function formatClock(value) {
  if (!value) return "Not recorded";
  const text = String(value).trim();
  const clockMatch = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])?$/);
  if (clockMatch) {
    let hours = Number(clockMatch[1]);
    const minutes = Number(clockMatch[2]);
    const meridiem = clockMatch[3]?.toUpperCase();
    if (meridiem === "PM" && hours < 12) hours += 12;
    if (meridiem === "AM" && hours === 12) hours = 0;
    if (hours > 23 || minutes > 59) return "Not recorded";
    const date = new Date();
    date.setHours(hours, minutes, 0, 0);
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function formatRange(start, end) {
  const first = start ? formatClock(start) : "";
  const last = end ? formatClock(end) : "";
  if (first && last && first !== last) return `${first} – ${last}`;
  return first || last || "Not recorded";
}

/** The API has shipped both generic and pickup/drop-specific schedule keys. */
function tripScheduleStart(trip) {
  return scheduledStartValue(trip) || "";
}

function tripScheduleEnd(trip) {
  return scheduledEndValue(trip) || "";
}

function tripScheduleRange(trip) {
  return formatRange(tripScheduleStart(trip), tripScheduleEnd(trip));
}

/** A drop row is described by its drop time, not by the journey's start. */
function tripScheduledMoment(trip) {
  const start = tripScheduleStart(trip);
  const end = tripScheduleEnd(trip);
  return trip?.direction === "drop" ? end || start : start || end;
}

function statusLabel(status) {
  return STATUS_LABELS[status] || status?.replace(/_/g, " ") || "Unknown";
}

function tripTypeLabel(direction) {
  if (direction === "pickup") return "Pickup";
  if (direction === "drop") return "Drop";
  return "Trip";
}

function boardingLabel(status) {
  return BOARDING_LABELS[status] || "Not Recorded";
}

function dropLabel(status) {
  return DROP_LABELS[status] || "Not Recorded";
}

function boardingTone(status) {
  if (status === "picked") return "success";
  if (status === "did_not_board") return "danger";
  return "muted";
}

function dropTone(status) {
  if (status === "dropped") return "success";
  if (status === "drop_not_recorded") return "danger";
  return "muted";
}

function statusTone(status) {
  if (status === "completed") return "success";
  if (status === "in_progress") return "warning";
  return "muted";
}

/** "pending" in the select means the outcome was never recorded, not a failure. */
function matchesOutcomeFilter(filterKey, filter) {
  if (filter === "all") return true;
  const expected = filter === "pending" ? "not_recorded" : filter;
  return filterKey === expected;
}

function outcomeFor(trip) {
  // Use the same alias-aware normalizers as filtering, so a trip that matches
  // "Boarded" also renders and exports as boarded.
  if (trip.direction === "drop") {
    const status = dropOutcome(trip);
    return {
      label: dropLabel(status),
      tone: dropTone(status),
      location: trip.drop_stop_name,
      at: trip.drop_at,
    };
  }
  const status = boardingOutcome(trip);
  return {
    label: boardingLabel(status),
    tone: boardingTone(status),
    location: trip.boarding_stop_name,
    at: trip.boarding_at,
  };
}

function academicStartYear(value) {
  const date = datePart(value);
  if (!date) return null;
  const [year, month] = date.split("-").map(Number);
  if (!year || !month) return null;
  return month < 4 ? year - 1 : year;
}

function buildYearOptions(yearsData, trips) {
  const options = new Map();
  if (Array.isArray(yearsData) && yearsData.length) {
    for (const year of yearsData) {
      if (!year?.year_id || !year?.start_date || !year?.end_date) continue;
      const startYear = datePart(year.start_date).slice(0, 4);
      const endYear = datePart(year.end_date).slice(0, 4);
      options.set(String(year.year_id), {
        id: String(year.year_id),
        label: year.name || `${startYear} – ${endYear}`,
        start_date: datePart(year.start_date),
        end_date: datePart(year.end_date),
      });
    }
  } else {
    for (const trip of trips) {
      const startYear = academicStartYear(trip.trip_date);
      if (startYear === null) continue;
      const id = `ay-${startYear}`;
      if (options.has(id)) continue;
      options.set(id, {
        id,
        label: `${startYear} – ${startYear + 1}`,
        start_date: `${startYear}-04-01`,
        end_date: `${startYear + 1}-03-31`,
      });
    }
  }
  return [...options.values()].sort((a, b) => b.start_date.localeCompare(a.start_date));
}

function earliestYearStart(yearsData) {
  if (!Array.isArray(yearsData) || !yearsData.length) return daysAgoIso(365 * 3);
  const starts = yearsData
    .map((year) => datePart(year?.start_date))
    .filter(Boolean)
    .sort();
  return starts[0] || daysAgoIso(365 * 3);
}

function groupByDate(trips) {
  const groups = new Map();
  for (const trip of trips) {
    const key = datePart(trip.trip_date) || "unknown";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(trip);
  }
  return [...groups.entries()].map(([date, items]) => ({ date, trips: items }));
}

function slugify(value) {
  return String(value || "student")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function summaryPercent(value, total) {
  if (!total) return "0%";
  return `${Math.round((value / total) * 100)}%`;
}

export default function ParentTripHistory() {
  const { selectedChild } = useParentContext();
  const showToast = useToast();
  const [draft, setDraft] = useState(EMPTY_FILTERS);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [sort, setSort] = useState("newest");
  const [pageSize, setPageSize] = useState(10);
  const [collapsedGroups, setCollapsedGroups] = useState(() => new Set());
  const [lastUpdated, setLastUpdated] = useState(null);
  const [drawerTrip, setDrawerTrip] = useState(null);

  const { data: yearsData } = useApi(() => academicsApi.listAcademicYears(), []);
  const fetchFrom = useMemo(() => earliestYearStart(yearsData), [yearsData]);

  const activeStudentId = selectedChild?.student_id ?? "";
  const { data: historyData, loading, error, refetch } = useApi(
    async () => {
      if (!activeStudentId) return { studentId: "", trips: [] };
      const result = await tripsApi.getChildTripHistory(activeStudentId, {
        from_date: fetchFrom,
        to_date: todayIso(),
        include_active: true,
      });
      // Tag the payload so a response (or a retained failed request's data)
      // for another child can never drive this child's summaries or exports.
      return { studentId: activeStudentId, trips: normalizeTripList(result) };
    },
    [activeStudentId, fetchFrom]
  );

  const trips = useMemo(
    () => (historyData?.studentId === activeStudentId ? historyData.trips : []),
    [historyData, activeStudentId]
  );
  const yearOptions = useMemo(() => buildYearOptions(yearsData, trips), [yearsData, trips]);
  const selectedYear = yearOptions.find((year) => year.id === filters.year) || null;

  useEffect(() => {
    if (!loading && !error) setLastUpdated(new Date());
  }, [historyData, loading, error]);

  useEffect(() => {
    setDrawerTrip(null);
    // Date state is child-specific: never carry one child's academic year or
    // custom range into another child's history. Other filters stay as-is.
    const resetDates = (previous) => ({
      ...previous,
      year: EMPTY_FILTERS.year,
      rangeKey: EMPTY_FILTERS.rangeKey,
      from: "",
      to: "",
    });
    setDraft(resetDates);
    setFilters(resetDates);
  }, [selectedChild?.student_id]);

  // Shared helper keeps presets inclusive (7 days = today + six prior dates).
  const bounds = useMemo(() => resolveRangeBounds(filters), [filters]);

  const periodTrips = useMemo(() => {
    const from = bounds.from;
    const to = bounds.to;
    const yearStart = selectedYear ? datePart(selectedYear.start_date) : "";
    const yearEnd = selectedYear ? datePart(selectedYear.end_date) : "";
    return trips.filter((trip) => {
      const date = datePart(trip.trip_date);
      if (!date) return false;
      if (from && date < from) return false;
      if (to && date > to) return false;
      if (yearStart && date < yearStart) return false;
      if (yearEnd && date > yearEnd) return false;
      return true;
    });
  }, [trips, bounds, selectedYear]);

  const summary = useMemo(() => {
    const completed = periodTrips.filter((trip) => trip.status === "completed").length;
    const boarded = periodTrips.filter((trip) => boardingOutcome(trip) === "picked").length;
    const missed = periodTrips.filter(
      (trip) =>
        boardingOutcome(trip) === "did_not_board" ||
        dropOutcome(trip) === "drop_not_recorded"
    ).length;
    return { total: periodTrips.length, completed, boarded, missed };
  }, [periodTrips]);

  const filteredTrips = useMemo(() => {
    const search = filters.search.trim().toLowerCase();
    const matches = periodTrips.filter((trip) => {
      if (filters.direction !== "all" && trip.direction !== filters.direction) return false;
      if (filters.status !== "all" && trip.status !== filters.status) return false;
      const pickupKey = outcomeMeta("pickup", boardingOutcome(trip)).filterKey;
      const dropKey = outcomeMeta("drop", dropOutcome(trip)).filterKey;
      if (!matchesOutcomeFilter(pickupKey, filters.pickup)) return false;
      if (!matchesOutcomeFilter(dropKey, filters.drop)) return false;
      if (search) {
        const haystack = [trip.route_name, trip.vehicle, trip.driver_name]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });
    return [...matches].sort((a, b) => {
      const dateCompare = datePart(a.trip_date).localeCompare(datePart(b.trip_date));
      const compare = dateCompare || Number(a.trip_id) - Number(b.trip_id);
      return sort === "oldest" ? compare : -compare;
    });
  }, [periodTrips, filters, sort]);

  const pager = usePagination(filteredTrips, pageSize);
  const { setPage } = pager;

  useEffect(() => {
    setPage(1);
  }, [filters, sort, pageSize, selectedChild?.student_id, setPage]);

  const groups = useMemo(() => groupByDate(pager.pageItems), [pager.pageItems]);

  const periodLabel = useMemo(() => {
    const range = RANGES.find((item) => item.key === filters.rangeKey);
    const rangeText = filters.rangeKey === "custom"
      ? `${formatTripDate(filters.from) || "Start"} – ${formatTripDate(filters.to) || "Today"}`
      : range?.label || "Selected period";
    return selectedYear ? `${rangeText} · ${selectedYear.label}` : rangeText;
  }, [filters.rangeKey, filters.from, filters.to, selectedYear]);

  const setDraftField = (field, value) => {
    setDraft((previous) => ({ ...previous, [field]: value }));
  };

  const applyFilters = () => {
    setFilters({ ...draft });
    setPage(1);
  };

  const clearFilters = () => {
    const next = { ...EMPTY_FILTERS };
    setDraft(next);
    setFilters(next);
    setPage(1);
  };

  const changeYear = (value) => {
    const year = yearOptions.find((item) => item.id === value) || null;
    const next = year
      ? {
          ...draft,
          year: value,
          rangeKey: "custom",
          from: datePart(year.start_date),
          to: datePart(year.end_date),
        }
      : {
          // "All years" must not inherit the previous year's automatic dates.
          // Reset to the full loaded academic span so siblings' trips are visible.
          ...draft,
          year: value,
          rangeKey: "custom",
          from: fetchFrom,
          to: todayIso(),
        };
    setDraft(next);
    setFilters(next);
    setPage(1);
  };

  const toggleGroup = (date) => {
    setCollapsedGroups((previous) => {
      const next = new Set(previous);
      if (next.has(date)) next.delete(date);
      else next.add(date);
      return next;
    });
  };

  const exportRows = useMemo(
    () =>
      filteredTrips.map((trip) => {
        const outcome = outcomeFor(trip);
        return {
          dateLabel: formatTripDate(trip.trip_date),
          typeLabel: tripTypeLabel(trip.direction),
          routeLabel: trip.route_name || "—",
          vehicleLabel: trip.vehicle || "—",
          driverLabel: trip.driver_name || "—",
          scheduledLabel: tripScheduleRange(trip),
          actualLabel: formatClock(outcome.at),
          pickupLabel: boardingLabel(boardingOutcome(trip)),
          dropLabel: dropLabel(dropOutcome(trip)),
          statusLabel: statusLabel(trip.status),
        };
      }),
    [filteredTrips]
  );

  const handleExportCsv = () => {
    if (!exportRows.length) {
      showToast("No trips to export for the current filters.");
      return;
    }
    const rows = [
      ["Date", "Type", "Route", "Vehicle", "Driver", "Scheduled", "Actual", "Pickup", "Drop", "Status"],
      ...exportRows.map((row) => [
        row.dateLabel,
        row.typeLabel,
        row.routeLabel,
        row.vehicleLabel,
        row.driverLabel,
        row.scheduledLabel,
        row.actualLabel,
        row.pickupLabel,
        row.dropLabel,
        row.statusLabel,
      ]),
    ];
    downloadCsv(`transport-history-${slugify(selectedChild?.name)}.csv`, rows);
    showToast("Transport history CSV downloaded.");
  };

  const handleExportPdf = async () => {
    if (!exportRows.length) {
      showToast("No trips to export for the current filters.");
      return;
    }
    try {
      await downloadTripHistoryPdf(
        buildTripHistoryPdfModel({
          rows: exportRows,
          studentName: selectedChild?.name,
          periodLabel,
          generatedAt: formatDateTime(new Date()),
        })
      );
      showToast("Transport history PDF downloaded.");
    } catch {
      showToast("Could not export the PDF. Please try again.");
    }
  };

  const hasActiveFilters =
    filters.direction !== "all" ||
    filters.status !== "all" ||
    filters.pickup !== "all" ||
    filters.drop !== "all" ||
    filters.search.trim() !== "";

  return (
    <>
      <PageHeader
        className={styles.pageHeader}
        title="Transport History"
        subtitle="View your child's previous school journeys and pickup/drop records."
        action={
          <div className={styles.headerActions}>
            <label className={styles.yearField} htmlFor="parent-trip-year">
              <span className={styles.headerLabel}>Academic Year</span>
              <select
                id="parent-trip-year"
                className={styles.yearSelect}
                value={filters.year}
                onChange={(event) => changeYear(event.target.value)}
              >
                <option value="all">All years</option>
                {yearOptions.map((year) => (
                  <option key={year.id} value={year.id}>{year.label}</option>
                ))}
              </select>
            </label>
            <span className={styles.updatedChip}>
              <span className={styles.updatedDot} aria-hidden="true" />
              Last updated {lastUpdated ? formatDateTime(lastUpdated) : "—"}
            </span>
          </div>
        }
      />

      <section className={styles.summaryGrid} aria-label="Transport history summary">
        <SummaryCard
          icon={<Route size={20} aria-hidden="true" />}
          tone="total"
          label="Total Trips"
          value={summary.total}
          note={periodLabel}
        />
        <SummaryCard
          icon={<CheckCircle2 size={20} aria-hidden="true" />}
          tone="completed"
          label="Completed Trips"
          value={summary.completed}
          note={`${summaryPercent(summary.completed, summary.total)} of total trips`}
        />
        <SummaryCard
          icon={<Bus size={20} aria-hidden="true" />}
          tone="boarded"
          label="Successfully Boarded"
          value={summary.boarded}
          note={`${summaryPercent(summary.boarded, summary.total)} of total trips`}
        />
        <SummaryCard
          icon={<XCircle size={20} aria-hidden="true" />}
          tone="missed"
          label="Missed / Not Boarded"
          value={summary.missed}
          note={`${summaryPercent(summary.missed, summary.total)} of total trips`}
        />
      </section>

      <section className={styles.filterPanel} aria-labelledby="trip-filters-title">
        <div className={styles.filterHead}>
          <h2 id="trip-filters-title" className={styles.filterTitle}>
            <SlidersHorizontal size={18} aria-hidden="true" />
            Filters
          </h2>
          <div className={styles.filterMeta}>
            <span className={styles.filterPeriod}>{periodLabel}</span>
            {hasActiveFilters && (
              <button type="button" className={styles.filterReset} onClick={clearFilters}>
                Clear filters
              </button>
            )}
          </div>
        </div>

        <div className={styles.rangeRow} role="group" aria-label="Date range">
          {RANGES.map((range) => (
            <button
              key={range.key}
              type="button"
              className={styles.rangeChip}
              data-selected={draft.rangeKey === range.key}
              aria-pressed={draft.rangeKey === range.key}
              onClick={() => setDraftField("rangeKey", range.key)}
            >
              {range.label}
            </button>
          ))}
        </div>

        {draft.rangeKey === "custom" && (
          <div className={styles.customRange}>
            <FormField id="trip-range-from" label="From">
              <DatePicker
                id="trip-range-from"
                type="date"
                value={draft.from}
                max={draft.to || undefined}
                onChange={(event) => setDraftField("from", event.target.value)}
              />
            </FormField>
            <FormField id="trip-range-to" label="To">
              <DatePicker
                id="trip-range-to"
                type="date"
                value={draft.to}
                min={draft.from || undefined}
                onChange={(event) => setDraftField("to", event.target.value)}
              />
            </FormField>
          </div>
        )}

        <div className={styles.filterGrid}>
          <label className={styles.filterField}>
            <span className={styles.filterLabel}>Trip Type</span>
            <select
              value={draft.direction}
              onChange={(event) => setDraftField("direction", event.target.value)}
            >
              <option value="all">All Trips</option>
              <option value="pickup">Pickup</option>
              <option value="drop">Drop</option>
            </select>
          </label>
          <label className={styles.filterField}>
            <span className={styles.filterLabel}>Trip Status</span>
            <select
              value={draft.status}
              onChange={(event) => setDraftField("status", event.target.value)}
            >
              <option value="all">All Status</option>
              <option value="completed">Completed</option>
              <option value="in_progress">In Progress</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </label>
          <label className={styles.filterField}>
            <span className={styles.filterLabel}>Pickup Outcome</span>
            <select
              value={draft.pickup}
              onChange={(event) => setDraftField("pickup", event.target.value)}
            >
              <option value="all">All</option>
              <option value="picked">Boarded</option>
              <option value="did_not_board">Did Not Board</option>
              <option value="pending">Not Recorded</option>
            </select>
          </label>
          <label className={styles.filterField}>
            <span className={styles.filterLabel}>Drop Outcome</span>
            <select
              value={draft.drop}
              onChange={(event) => setDraftField("drop", event.target.value)}
            >
              <option value="all">All</option>
              <option value="dropped">Dropped</option>
              <option value="drop_not_recorded">Not Dropped</option>
              <option value="pending">Not Recorded</option>
            </select>
          </label>
          <label className={styles.searchField}>
            <Search size={16} aria-hidden="true" />
            <span className={styles.visuallyHidden}>Search by route, vehicle or driver</span>
            <input
              type="search"
              value={draft.search}
              placeholder="Search by route, vehicle or driver"
              onChange={(event) => setDraftField("search", event.target.value)}
            />
          </label>
        </div>

        <div className={styles.filterActions}>
          <Button variant="subtle" onClick={clearFilters}>
            <RotateCcw size={16} aria-hidden="true" />
            Clear Filters
          </Button>
          <Button variant="primary" onClick={applyFilters}>
            <CheckCircle2 size={16} aria-hidden="true" />
            Apply Filters
          </Button>
        </div>
      </section>

      <section className={styles.panel} aria-labelledby="trip-history-title">
        <div className={styles.panelHead}>
          <div className={styles.panelHeading}>
            <h2 id="trip-history-title" className={styles.panelTitle}>
              <History size={18} aria-hidden="true" />
              Transport History
            </h2>
            <p className={styles.panelHint}>
              {periodLabel}
              {selectedChild ? ` · ${selectedChild.name}` : ""}
            </p>
          </div>
          <div className={styles.panelControls}>
            <label className={styles.sortField}>
              <ArrowUpDown size={15} aria-hidden="true" />
              <span className={styles.visuallyHidden}>Sort trips</span>
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value)}
                aria-label="Sort trips"
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
              </select>
            </label>
            <div className={styles.exportGroup} role="group" aria-label="Export trip history">
              <span className={styles.exportLabel}>
                <Download size={15} aria-hidden="true" />
                Export
              </span>
              <button
                type="button"
                className={styles.exportButton}
                onClick={handleExportCsv}
                disabled={!exportRows.length}
              >
                CSV
              </button>
              <button
                type="button"
                className={styles.exportButton}
                onClick={handleExportPdf}
                disabled={!exportRows.length}
              >
                PDF
              </button>
            </div>
          </div>
        </div>

        {loading ? (
          <div className={styles.loadingState}>
            <Skeleton lines={8} label="Loading transport history" />
          </div>
        ) : error ? (
          <div className={styles.errorState}>
            <ErrorBanner message={`Couldn't load transport history. ${error}`} />
            <Button variant="outline" onClick={refetch}>Retry</Button>
          </div>
        ) : !selectedChild ? (
          <Empty
            icon={<UserRound size={26} aria-hidden="true" />}
            title="No child selected"
            description="Choose a child from the header to view their transport history."
          />
        ) : !trips.length ? (
          <Empty
            icon={<Bus size={26} aria-hidden="true" />}
            title="No transport history available."
            description="Your child's completed journeys will appear here once recorded by the Pilot."
          />
        ) : !filteredTrips.length ? (
          <Empty
            icon={<Search size={26} aria-hidden="true" />}
            title="No trips match your selected filters."
            description="Try widening the date range or clearing one of the filters."
          >
            <Button variant="outline" onClick={clearFilters}>Clear Filters</Button>
          </Empty>
        ) : (
          <>
            <div className={styles.groupList}>
              {groups.map((group) => (
                <DateGroup
                  key={group.date}
                  date={group.date}
                  trips={group.trips}
                  collapsed={collapsedGroups.has(group.date)}
                  onToggle={toggleGroup}
                  onView={setDrawerTrip}
                />
              ))}
            </div>
            <Pagination
              {...pager}
              className={styles.pager}
              label="trips"
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              onPageSizeChange={setPageSize}
            />
          </>
        )}
      </section>

      {drawerTrip && selectedChild && (
        <TripDetailsDrawer
          trip={drawerTrip}
          student={selectedChild}
          onClose={() => setDrawerTrip(null)}
        />
      )}
    </>
  );
}

function SummaryCard({ icon, tone, label, value, note }) {
  return (
    <article className={styles.summaryCard} data-tone={tone}>
      <span className={styles.summaryIcon} aria-hidden="true">{icon}</span>
      <div className={styles.summaryCopy}>
        <p className={styles.summaryLabel}>{label}</p>
        <p className={styles.summaryValue}>{value}</p>
        <p className={styles.summaryNote}>{note}</p>
      </div>
    </article>
  );
}

function DateGroup({ date, trips, collapsed, onToggle, onView }) {
  const isToday = date === todayIso();
  return (
    <section className={styles.dateGroup}>
      <header className={styles.groupHeader}>
        <div className={styles.groupDate}>
          <span className={styles.groupCalendar} aria-hidden="true">
            <CalendarDays size={18} />
          </span>
          <span className={styles.groupDateLabel}>{formatTripDate(date)}</span>
          {isToday && <span className={styles.todayBadge}>Today</span>}
          <span className={styles.groupCount}>
            {trips.length} {trips.length === 1 ? "trip" : "trips"}
          </span>
        </div>
        <button
          type="button"
          className={styles.groupToggle}
          onClick={() => onToggle(date)}
          aria-expanded={!collapsed}
          aria-label={`${collapsed ? "Expand" : "Collapse"} trips on ${formatTripDate(date)}`}
        >
          {collapsed
            ? <ChevronRight size={18} aria-hidden="true" />
            : <ChevronDown size={18} aria-hidden="true" />}
        </button>
      </header>
      {!collapsed && (
        <div className={styles.tripList}>
          {trips.map((trip) => (
            <TripRecord key={trip.trip_id} trip={trip} onView={() => onView(trip)} />
          ))}
        </div>
      )}
    </section>
  );
}

function TripRecord({ trip, onView }) {
  const outcome = outcomeFor(trip);
  const isDrop = trip.direction === "drop";
  return (
    <article className={styles.tripRecord}>
      <div className={styles.tripMain}>
        <span className={styles.tripTypeIcon} data-type={trip.direction} aria-hidden="true">
          {isDrop ? <MapPin size={18} /> : <Bus size={18} />}
        </span>
        <div className={styles.tripTypeCopy}>
          <span className={styles.tripTypeLabel}>{tripTypeLabel(trip.direction)}</span>
          <span className={styles.tripSchedule}>
            {tripScheduleRange(trip)}
          </span>
          <span className={styles.statusBadge} data-tone={statusTone(trip.status)}>
            {statusLabel(trip.status)}
          </span>
        </div>
      </div>

      <div className={styles.tripTransport}>
        <span className={styles.tripFieldLabel}>Route</span>
        <span className={styles.tripFieldValue}>{trip.route_name || "Route not recorded"}</span>
        <span className={styles.tripSub}>{trip.vehicle || "Vehicle not recorded"}</span>
        <span className={styles.tripSub}>{trip.driver_name || "Driver not recorded"}</span>
      </div>

      <div className={styles.tripTiming}>
        <div className={styles.tripTimeRow}>
          <span className={styles.tripFieldLabel}>Scheduled</span>
          <span className={styles.tripFieldValue}>
            {formatClock(tripScheduledMoment(trip))}
          </span>
        </div>
        <div className={styles.tripTimeRow}>
          <span className={styles.tripFieldLabel}>Actual</span>
          <span className={styles.tripFieldValue}>{formatClock(outcome.at)}</span>
        </div>
      </div>

      <div className={styles.tripOutcome}>
        <span className={styles.tripFieldLabel}>
          {isDrop ? "Drop location" : "Pickup location"}
        </span>
        <span className={styles.tripFieldValue}>{outcome.location || "Not recorded"}</span>
        <span className={styles.outcomeBadge} data-tone={outcome.tone}>{outcome.label}</span>
      </div>

      <div className={styles.tripAction}>
        <button type="button" className={styles.viewButton} onClick={onView}>
          View Details
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}

function TripDetailsDrawer({ trip, student, onClose }) {
  const { data, loading, error, refetch } = useApi(
    () => tripsApi.getChildTripDetails(student.student_id, trip.trip_id),
    [student.student_id, trip.trip_id]
  );

  return (
    <SideDrawer
      title="Trip Details"
      subtitle="Detailed information about this journey."
      onClose={onClose}
      closeLabel="Close trip details"
      footer={<Button variant="outline" onClick={onClose}>Close</Button>}
    >
      {loading && !data ? (
        <div className={styles.drawerLoading}>
          <Skeleton lines={6} label="Loading trip details" />
          <Skeleton lines={5} />
          <Skeleton lines={7} />
        </div>
      ) : error && !data ? (
        <div className={styles.drawerError}>
          <ErrorBanner message={`Couldn't load this trip. ${error}`} />
          <Button variant="outline" onClick={refetch}>Retry</Button>
        </div>
      ) : data ? (
        <TripDetailsContent detail={data} />
      ) : null}
    </SideDrawer>
  );
}

function TripDetailsContent({ detail }) {
  const student = detail.student || {};
  const photo = resolveMediaUrl(student.photo_url);
  const events = buildTimeline(detail);
  const isDrop = detail.direction === "drop";
  const pickupScheduled = isDrop ? null : tripScheduledMoment(detail);
  const dropScheduled = isDrop ? tripScheduledMoment(detail) : null;

  return (
    <div className={styles.drawerBody}>
      <section className={styles.drawerHero} aria-label="Trip summary">
        <div className={styles.drawerHeroTop}>
          <span className={styles.drawerTypeBadge} data-type={detail.direction}>
            {tripTypeLabel(detail.direction)}
          </span>
          <span className={styles.statusBadge} data-tone={statusTone(detail.status)}>
            {statusLabel(detail.status)}
          </span>
        </div>
        <h3 className={styles.drawerRoute}>{detail.route_name || "Route not recorded"}</h3>
        <div className={styles.drawerMeta}>
          <span><CalendarDays size={15} aria-hidden="true" /> {formatTripDate(detail.trip_date)}</span>
          <span><Route size={15} aria-hidden="true" /> Trip ID #{detail.trip_id}</span>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="trip-student-title">
        <h3 id="trip-student-title" className={styles.sectionTitle}>
          <UserRound size={17} aria-hidden="true" />
          Student Information
        </h3>
        <div className={styles.studentCard}>
          {photo ? (
            <img className={styles.studentAvatar} src={photo} alt="" />
          ) : (
            <span className={styles.studentAvatar} aria-hidden="true">
              {initials(student.name || "")}
            </span>
          )}
          <div className={styles.studentCopy}>
            <p className={styles.studentName}>{student.name || "Student name not recorded"}</p>
            <p className={styles.studentMeta}>
              <GraduationCap size={14} aria-hidden="true" />
              {student.class_name || "Class not recorded"}
            </p>
            <p className={styles.studentMeta}>
              <Flag size={14} aria-hidden="true" />
              {student.school_name || "School not recorded"}
            </p>
          </div>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="trip-transport-title">
        <h3 id="trip-transport-title" className={styles.sectionTitle}>
          <Bus size={17} aria-hidden="true" />
          Transport Information
        </h3>
        <div className={styles.infoGrid}>
          <InfoItem label="Route" value={detail.route_name} />
          <InfoItem label="Vehicle" value={detail.vehicle} />
          <InfoItem label="Driver" value={detail.driver_name} />
          <InfoItem label="Trip Type" value={tripTypeLabel(detail.direction)} />
          <InfoItem label="Transport Trip ID" value={`#${detail.trip_id}`} />
          <InfoItem label="Scheduled Range" value={tripScheduleRange(detail)} />
        </div>
      </section>

      <section className={styles.section} aria-labelledby="trip-timeline-title">
        <h3 id="trip-timeline-title" className={styles.sectionTitle}>
          <Clock3 size={17} aria-hidden="true" />
          Journey Timeline
        </h3>
        <ol className={styles.timeline}>
          {events.map((event, index) => (
            <li key={event.key} className={styles.timelineItem}>
              <span className={styles.timelineRail} aria-hidden="true">
                <span className={styles.timelineDot} data-tone={event.tone}>
                  <TimelineIcon tone={event.tone} />
                </span>
                {index < events.length - 1 && <span className={styles.timelineLine} />}
              </span>
              <div className={styles.timelineBody}>
                <div className={styles.timelineHead}>
                  <span className={styles.timelineLabel}>{event.label}</span>
                  <span className={styles.timelineStatus} data-tone={event.tone}>
                    {event.status}
                  </span>
                </div>
                <div className={styles.timelineTimes}>
                  <span>
                    <span className={styles.timelineTimeLabel}>Scheduled</span>
                    {event.scheduled}
                  </span>
                  <span>
                    <span className={styles.timelineTimeLabel}>Actual</span>
                    {event.actual}
                  </span>
                </div>
                {event.location && (
                  <p className={styles.timelineLocation}>
                    <MapPin size={13} aria-hidden="true" />
                    {event.location}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.section} aria-labelledby="trip-outcome-title">
        <h3 id="trip-outcome-title" className={styles.sectionTitle}>
          <CheckCircle2 size={17} aria-hidden="true" />
          Pickup / Drop Outcome
        </h3>
        <div className={styles.outcomeGrid}>
          <OutcomeCard
            title="Pickup Outcome"
            location={detail.boarding_stop_name}
            label={boardingLabel(boardingOutcome(detail))}
            tone={boardingTone(boardingOutcome(detail))}
            time={detail.boarding_at}
            scheduled={pickupScheduled}
          />
          <OutcomeCard
            title="Drop Outcome"
            location={detail.drop_stop_name}
            label={dropLabel(dropOutcome(detail))}
            tone={dropTone(dropOutcome(detail))}
            time={detail.drop_at}
            scheduled={dropScheduled}
          />
        </div>
      </section>

      <section className={styles.section} aria-labelledby="trip-remarks-title">
        <h3 id="trip-remarks-title" className={styles.sectionTitle}>
          <FileText size={17} aria-hidden="true" />
          Remarks
        </h3>
        <div className={styles.remarksList}>
          <RemarkItem label="Pilot Remarks" value="No pilot remarks recorded." />
          <RemarkItem label="School Administrator Remarks" value="No administrator remarks recorded." />
          <RemarkItem label="Transport Incident" value="No transport incident recorded." />
          {detail.cancellation_reason && (
            <RemarkItem label="Cancellation Reason" value={detail.cancellation_reason} />
          )}
          {detail.reopened_at && (
            <RemarkItem label="Reopened" value={formatDateTime(detail.reopened_at)} />
          )}
        </div>
      </section>
    </div>
  );
}

function InfoItem({ label, value }) {
  return (
    <div className={styles.infoItem}>
      <span className={styles.infoLabel}>{label}</span>
      <span className={styles.infoValue}>{value || "Not recorded"}</span>
    </div>
  );
}

function RemarkItem({ label, value }) {
  return (
    <div className={styles.remarkItem}>
      <span className={styles.remarkLabel}>{label}</span>
      <span className={styles.remarkValue}>{value}</span>
    </div>
  );
}

function OutcomeCard({ title, location, label, tone, time, scheduled }) {
  return (
    <article className={styles.outcomeCard} data-tone={tone}>
      <div className={styles.outcomeCardHead}>
        <span className={styles.outcomeCardTitle}>{title}</span>
        <span className={styles.outcomeBadge} data-tone={tone}>{label}</span>
      </div>
      <div className={styles.outcomeCardBody}>
        <div className={styles.outcomeRow}>
          <span className={styles.infoLabel}>Location</span>
          <span className={styles.infoValue}>{location || "Not recorded"}</span>
        </div>
        <div className={styles.outcomeRow}>
          <span className={styles.infoLabel}>Scheduled</span>
          <span className={styles.infoValue}>{formatClock(scheduled)}</span>
        </div>
        <div className={styles.outcomeRow}>
          <span className={styles.infoLabel}>Recorded</span>
          <span className={styles.infoValue}>{formatClock(time)}</span>
        </div>
      </div>
    </article>
  );
}

function TimelineIcon({ tone }) {
  if (tone === "success") return <CheckCircle2 size={14} aria-hidden="true" />;
  if (tone === "danger") return <XCircle size={14} aria-hidden="true" />;
  if (tone === "warning") return <AlertCircle size={14} aria-hidden="true" />;
  if (tone === "info") return <Play size={14} aria-hidden="true" />;
  return <CircleDot size={14} aria-hidden="true" />;
}

/**
 * Delegate ordering to the shared journey timeline. It sorts by recorded time
 * (not by a fixed scheduled/pickup/drop order), so stops logged before pickup
 * or after drop stay where they actually happened.
 */
function buildTimeline(detail) {
  return buildJourneyTimeline(detail).map((event) => ({
    key: event.key,
    label: event.title,
    scheduled: formatClock(event.scheduled),
    actual: event.actual ? formatClock(event.actual) : "Not recorded",
    location: event.location || detail.route_name || "Location not recorded",
    status: event.label === "Pending" ? "Not Recorded" : event.label,
    tone: event.tone,
  }));
}
