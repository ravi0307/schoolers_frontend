import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Bus,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleX,
  Clock3,
  Download,
  Eye,
  FileText,
  Filter,
  History,
  Info,
  Layers,
  MapPin,
  Play,
  RefreshCw,
  Search,
  User,
  XCircle,
} from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import Button from "../../components/ui/Button";
import DatePicker from "../../components/ui/DatePicker";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import { ErrorBanner, initials } from "../../components/ui/Primitives";
import { useParentContext } from "../../context/ParentContext";
import { useToast } from "../../context/ToastContext";
import { useApi } from "../../hooks/useApi";
import * as tripsApi from "../../api/trips";
import * as academicsApi from "../../api/academics";
import { resolveMediaUrl } from "../../api/client";
import { normalizeTripList } from "../../utils/tripHistory";
import { downloadCsv } from "../../utils/csv";
import {
  buildTripHistoryPdfModel,
  downloadTripHistoryPdf,
} from "../../utils/tripHistoryPdf";
import {
  DATE_RANGES,
  DEFAULT_FILTERS,
  DROP_FILTERS,
  PICKUP_FILTERS,
  TRIP_STATUS_FILTERS,
  TRIP_TYPE_FILTERS,
  academicFetchBounds,
  boardingOutcome,
  buildJourneyTimeline,
  buildTripSummary,
  csvRowsForTrips,
  defaultYearId,
  dropOutcome,
  formatClock,
  formatTripDateValue,
  groupTripsByDate,
  isoDay,
  matchesTripFilters,
  outcomeLocation,
  outcomeMeta,
  rangeBounds,
  rangeLabel,
  scheduledEndValue,
  scheduledStartValue,
  sortTrips,
  tripDateIso,
  tripExportName,
  tripInRange,
  tripInYear,
  tripRemarks,
  tripStatusMeta,
  yearOptionsFromApi,
} from "../../utils/parentTripHistory";
import { ParentDrawer } from "./ParentLeave";
import { parentDrawerStyles } from "./parentDrawerStyles";
import styles from "./ParentTripHistory.module.css";

const EMPTY_LIST = [];
const PAGE_SIZE_OPTIONS = [5, 10, 20];
// Distinguishes "years have not loaded yet" from the explicit "All years" value.
const UNSET_YEAR = "__unset__";

function formatUpdatedAt(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString([], {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
}

function tripTypeLabel(trip) {
  return trip?.direction === "drop" ? "Drop" : "Pickup";
}

function tripIdLabel(trip) {
  return trip?.trip_id === null || trip?.trip_id === undefined ? "—" : String(trip.trip_id);
}

function scheduledRange(trip, direction = trip?.direction) {
  const relevant = direction === "drop" ? scheduledEndValue(trip) : scheduledStartValue(trip);
  if (relevant) return formatClock(relevant);
  const start = scheduledStartValue(trip);
  const end = scheduledEndValue(trip);
  if (start && end) return `${formatClock(start)} – ${formatClock(end)}`;
  if (start) return formatClock(start);
  if (end) return formatClock(end);
  return "Schedule not recorded";
}

function childActualTime(trip, direction) {
  const value = direction === "drop" ? trip?.drop_at : trip?.boarding_at;
  return value ? formatClock(value) : "Not recorded";
}

function ToneBadge({ tone, label }) {
  const toneClass = {
    success: styles.pillSuccess,
    danger: styles.pillDanger,
    warning: styles.pillWarning,
    muted: styles.pillMuted,
  }[tone] || styles.pillMuted;
  return <span className={`${styles.pill} ${toneClass}`}>{label}</span>;
}

function SummaryCard({ icon, label, value, note, tone }) {
  const iconClass = {
    total: styles.iconTotal,
    success: styles.iconSuccess,
    warning: styles.iconWarning,
    danger: styles.iconDanger,
  }[tone] || styles.iconTotal;
  return (
    <article className={styles.summaryCard}>
      <span className={`${styles.summaryIcon} ${iconClass}`} aria-hidden="true">{icon}</span>
      <div className={styles.summaryCopy}>
        <p className={styles.summaryLabel}>{label}</p>
        <p className={styles.summaryValue}>{value}</p>
        <p className={styles.summaryNote}>{note}</p>
      </div>
    </article>
  );
}

function LoadingState() {
  return (
    <div className={styles.skeletonWrap} role="status" aria-label="Loading trip history">
      <div className={styles.skeletonGroup}>
        <span className={styles.skeletonLine} />
        {[0, 1, 2].map((item) => (
          <div className={styles.skeletonRow} key={item}>
            <span className={styles.skeletonBlock} />
            <span className={styles.skeletonLine} />
            <span className={styles.skeletonPill} />
          </div>
        ))}
      </div>
    </div>
  );
}

function TripRecord({ trip, onView }) {
  const direction = trip.direction === "drop" ? "drop" : "pickup";
  const isDrop = direction === "drop";
  const boarding = outcomeMeta("pickup", boardingOutcome(trip));
  const drop = outcomeMeta("drop", dropOutcome(trip));
  const outcome = isDrop ? drop : boarding;
  const status = tripStatusMeta(trip.status);
  const route = trip.route_name || "—";

  return (
    <article className={styles.tripRecord}>
      <div className={styles.recordGrid}>
        <div className={styles.tripTypeCell}>
          <span className={`${styles.typeIcon} ${isDrop ? styles.typeDrop : styles.typePickup}`} aria-hidden="true">
            {isDrop ? <ArrowUpRight size={19} /> : <ArrowDownRight size={19} />}
          </span>
          <div className={styles.tripTypeCopy}>
            <b>{tripTypeLabel(trip)}</b>
            <span>{scheduledRange(trip, direction)}</span>
          </div>
        </div>

        <div className={styles.recordCell}>
          <span className={styles.cellLabel}>Transport</span>
          <b className={styles.cellValue}>{route}</b>
          <span className={styles.cellMeta}>
            {trip.vehicle || "Vehicle not recorded"} · {trip.driver_name || "Driver not recorded"}
          </span>
        </div>

        <div className={styles.recordCell}>
          <span className={styles.cellLabel}>Timing</span>
          <span className={styles.cellValue}>
            Scheduled <b>{scheduledRange(trip, direction)}</b>
          </span>
          <span className={styles.cellMeta}>Actual {childActualTime(trip, direction)}</span>
        </div>

        <div className={styles.recordCell}>
          <span className={styles.cellLabel}>Outcome</span>
          <span className={styles.cellValue}>{outcomeLocation(trip, direction) || "Location not recorded"}</span>
          <ToneBadge tone={outcome.tone} label={outcome.label} />
        </div>

        <div className={styles.recordActions}>
          <ToneBadge tone={status.tone} label={status.label} />
          <button type="button" className={styles.viewButton} onClick={() => onView(trip)}>
            <Eye size={15} aria-hidden="true" />
            View Details
            <ChevronRight size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}

function DetailRow({ label, value, wide = false }) {
  return (
    <div className={`${parentDrawerStyles.detailCell} ${wide ? parentDrawerStyles.detailWide : ""}`}>
      <dt className={parentDrawerStyles.detailLabel}>{label}</dt>
      <dd className={parentDrawerStyles.detailValue}>{value || "—"}</dd>
    </div>
  );
}

function TimelineIcon({ eventKey, tone }) {
  const className = {
    success: styles.timelineSuccess,
    danger: styles.timelineDanger,
    warning: styles.timelineWarning,
    muted: styles.timelineMuted,
  }[tone] || styles.timelineMuted;
  let icon = <Clock3 size={14} aria-hidden="true" />;
  if (eventKey === "started") icon = <Play size={14} aria-hidden="true" />;
  if (eventKey === "pickup" || eventKey === "drop") icon = <Bus size={14} aria-hidden="true" />;
  if (eventKey.startsWith("stop-")) icon = <MapPin size={14} aria-hidden="true" />;
  if (eventKey === "completed") {
    icon = tone === "danger" ? <CircleX size={14} aria-hidden="true" /> : <CheckCircle2 size={14} aria-hidden="true" />;
  }
  return <span className={`${styles.timelineDot} ${className}`} aria-hidden="true">{icon}</span>;
}

function JourneyTimeline({ trip }) {
  const events = buildJourneyTimeline(trip);
  if (!events.length) {
    return <p className={styles.remarksEmpty}>No journey events recorded for this trip.</p>;
  }
  return (
    <ol className={styles.journeyTimeline} aria-label="Journey timeline">
      {events.map((event) => (
        <li className={styles.timelineStep} key={event.key}>
          <TimelineIcon eventKey={event.key} tone={event.tone} />
          <div className={styles.timelineCopy}>
            <b>{event.title}</b>
            <span>
              Scheduled <strong>{formatClock(event.scheduled)}</strong>
              {" · "}Actual <strong>{formatClock(event.actual)}</strong>
            </span>
            {event.location && <span className={styles.timelineLocation}>{event.location}</span>}
          </div>
          <ToneBadge tone={event.tone} label={event.label} />
        </li>
      ))}
    </ol>
  );
}

function OutcomeCard({ trip, kind }) {
  const status = kind === "pickup" ? boardingOutcome(trip) : dropOutcome(trip);
  const meta = outcomeMeta(kind, status);
  const icon = kind === "pickup" ? <ArrowDownRight size={17} aria-hidden="true" /> : <ArrowUpRight size={17} aria-hidden="true" />;
  return (
    <article className={styles.outcomeCard}>
      <div className={styles.outcomeHead}>
        <span className={styles.outcomeIcon} aria-hidden="true">{icon}</span>
        <div>
          <b>{kind === "pickup" ? "Pickup Outcome" : "Drop Outcome"}</b>
          <span>{kind === "pickup" ? "Child boarding record" : "Child drop record"}</span>
        </div>
      </div>
      <p className={styles.outcomePlace}>{outcomeLocation(trip, kind) || "Location not recorded"}</p>
      <ToneBadge tone={meta.tone} label={meta.label} />
      <p className={styles.outcomeTime}>
        Recorded <strong>{formatClock(kind === "pickup" ? trip.boarding_at : trip.drop_at)}</strong>
      </p>
    </article>
  );
}

function TripDrawerContent({ trip, child }) {
  const status = tripStatusMeta(trip.status);
  const remarks = tripRemarks(trip);
  const hasRemarks = Boolean(remarks.pilot || remarks.admin || remarks.incident);
  const childName = child?.name || "—";
  const photo = child?.photo_url ? resolveMediaUrl(child.photo_url) : null;

  return (
    <div className={parentDrawerStyles.details}>
      <div className={parentDrawerStyles.detailIdentity}>
        <span className={parentDrawerStyles.detailIcon} aria-hidden="true"><Bus size={20} /></span>
        <div className={parentDrawerStyles.detailIdentityCopy}>
          <b>{tripTypeLabel(trip)} · {formatTripDateValue(tripDateIso(trip))}</b>
          <span>{trip.route_name || "Route not recorded"} · Trip ID {tripIdLabel(trip)}</span>
        </div>
        <ToneBadge tone={status.tone} label={status.label} />
      </div>

      <section className={parentDrawerStyles.detailSection} aria-labelledby="trip-student-information">
        <h3 id="trip-student-information" className={parentDrawerStyles.detailSectionTitle}>Student Information</h3>
        <div className={styles.studentIdentity}>
          {photo ? (
            <img className={styles.studentPhoto} src={photo} alt="" />
          ) : (
            <span className={styles.studentAvatar} aria-hidden="true">{initials(childName)}</span>
          )}
          <div className={styles.studentCopy}>
            <b>{childName}</b>
            <span>{child?.class_name || (child?.class_id ? `Class ${child.class_id}` : "—")}</span>
            <span>{child?.section ? `Section ${child.section}` : "—"}</span>
          </div>
        </div>
        <dl className={parentDrawerStyles.detailGrid}>
          <DetailRow label="Student" value={childName} />
          <DetailRow label="School" value={child?.school_name} />
        </dl>
      </section>

      <section className={parentDrawerStyles.detailSection} aria-labelledby="trip-transport-information">
        <h3 id="trip-transport-information" className={parentDrawerStyles.detailSectionTitle}>Transport Information</h3>
        <dl className={parentDrawerStyles.detailGrid}>
          <DetailRow label="Route" value={trip.route_name} />
          <DetailRow label="Vehicle" value={trip.vehicle} />
          <DetailRow label="Driver" value={trip.driver_name} />
          <DetailRow label="Trip Type" value={tripTypeLabel(trip)} />
          <DetailRow label="Transport Trip ID" value={tripIdLabel(trip)} wide />
        </dl>
      </section>

      <section className={parentDrawerStyles.detailSection} aria-labelledby="trip-journey-timeline">
        <h3 id="trip-journey-timeline" className={parentDrawerStyles.detailSectionTitle}>Journey Timeline</h3>
        <JourneyTimeline trip={trip} />
        <p className={styles.drawerNote} role="note">
          <Info size={14} aria-hidden="true" />
          Only recorded events are shown. Intermediate stops appear when the Pilot saved them.
        </p>
      </section>

      <section className={parentDrawerStyles.detailSection} aria-labelledby="trip-journey-outcome">
        <h3 id="trip-journey-outcome" className={parentDrawerStyles.detailSectionTitle}>Journey Outcome</h3>
        <div className={styles.outcomeGrid}>
          <OutcomeCard trip={trip} kind="pickup" />
          <OutcomeCard trip={trip} kind="drop" />
        </div>
        <p className={styles.drawerNote} role="note">
          <Info size={14} aria-hidden="true" />
          A completed vehicle journey does not mean the child boarded or was dropped.
        </p>
      </section>

      <section className={parentDrawerStyles.detailSection} aria-labelledby="trip-remarks">
        <h3 id="trip-remarks" className={parentDrawerStyles.detailSectionTitle}>Remarks</h3>
        {hasRemarks ? (
          <dl className={parentDrawerStyles.detailGrid}>
            {remarks.pilot && <DetailRow label="Pilot Remarks" value={remarks.pilot} wide />}
            {remarks.admin && <DetailRow label="School Administrator Remarks" value={remarks.admin} wide />}
            {remarks.incident && <DetailRow label="Transport Incident" value={remarks.incident} wide />}
          </dl>
        ) : (
          <p className={styles.remarksEmpty}>
            <FileText size={15} aria-hidden="true" />
            No remarks recorded for this journey.
          </p>
        )}
      </section>
    </div>
  );
}

export default function ParentTripHistory() {
  const {
    kids,
    selectedChild,
    selectedChildId,
    setSelectedChildId,
    loading: childrenLoading,
  } = useParentContext();
  const toast = useToast();

  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(DEFAULT_FILTERS);
  const [yearId, setYearId] = useState(UNSET_YEAR);
  const [sortOrder, setSortOrder] = useState("desc");
  const [pageSize, setPageSize] = useState(5);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [expandedDates, setExpandedDates] = useState(() => new Set());
  const [selectedTrip, setSelectedTrip] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [exporting, setExporting] = useState(false);

  const { data: yearsData } = useApi(() => academicsApi.listAcademicYears(), []);
  const years = useMemo(() => yearOptionsFromApi(yearsData), [yearsData]);

  useEffect(() => {
    if (yearId === UNSET_YEAR && years.length) setYearId(defaultYearId(years));
  }, [years, yearId]);

  useEffect(() => {
    setSelectedTrip(null);
    setLastUpdated(null);
  }, [selectedChildId, yearId]);

  const selectedYear = years.find((year) => year.id === yearId) || null;
  const activeScopeKey = selectedChild
    ? `${selectedChild.student_id}:${selectedYear?.id || "all"}`
    : "none";
  const fetchParams = academicFetchBounds(selectedYear);

  const { data, loading, error, refetch } = useApi(
    () => {
      const scopeKey = activeScopeKey;
      const request = selectedChild
        ? tripsApi.getChildTripHistory(selectedChild.student_id, fetchParams)
        : Promise.resolve(EMPTY_LIST);
      return request.then((tripsForScope) => ({ scopeKey, trips: tripsForScope }));
    },
    [activeScopeKey, fetchParams.from_date, fetchParams.to_date],
  );

  const scopeMatches = Boolean(data) && data.scopeKey === activeScopeKey;
  const dataReady = scopeMatches && !loading && !error;
  const showLoading = loading || childrenLoading || (!error && !scopeMatches);

  useEffect(() => {
    if (scopeMatches && data) setLastUpdated(new Date());
  }, [data, scopeMatches]);

  const trips = useMemo(
    () => (scopeMatches ? normalizeTripList(data.trips) : EMPTY_LIST),
    [data, scopeMatches],
  );
  const yearTrips = useMemo(
    () => trips.filter((trip) => tripInYear(trip, selectedYear)),
    [trips, selectedYear],
  );

  const bounds = useMemo(() => rangeBounds(appliedFilters), [appliedFilters]);
  const periodTrips = useMemo(
    () => yearTrips.filter((trip) => tripInRange(trip, bounds)),
    [yearTrips, bounds],
  );
  const filteredTrips = useMemo(
    () => yearTrips.filter((trip) => matchesTripFilters(trip, appliedFilters, bounds)),
    [yearTrips, appliedFilters, bounds],
  );
  const sortedTrips = useMemo(
    () => sortTrips(filteredTrips, sortOrder),
    [filteredTrips, sortOrder],
  );
  const summary = useMemo(() => buildTripSummary(periodTrips), [periodTrips]);
  const pager = usePagination(sortedTrips, pageSize);
  const grouped = useMemo(
    () => groupTripsByDate(pager.pageItems, sortOrder),
    [pager.pageItems, sortOrder],
  );
  const groupKey = grouped.map((group) => group.date).join("|");

  useEffect(() => {
    setExpandedDates(new Set(groupKey ? groupKey.split("|") : []));
  }, [groupKey]);

  const periodText = rangeLabel(appliedFilters);
  const yearText = selectedYear?.label || "All years";

  const closeDrawer = useCallback(() => setSelectedTrip(null), []);

  function setFilter(name, value) {
    setFilters((current) => ({ ...current, [name]: value }));
  }

  function applyFilters(event) {
    event.preventDefault();
    setAppliedFilters({ ...filters });
    setPageSize(5);
  }

  function clearFilters() {
    setFilters(DEFAULT_FILTERS);
    setAppliedFilters(DEFAULT_FILTERS);
    setPageSize(5);
  }

  function selectAcademicYearRange() {
    const bounds = academicFetchBounds(selectedYear);
    if (!bounds.from_date || !bounds.to_date) return;
    const next = {
      ...filters,
      rangeKey: "custom",
      from: bounds.from_date,
      to: bounds.to_date,
    };
    setFilters(next);
    setAppliedFilters(next);
    setPageSize(5);
  }

  function toggleDate(date) {
    setExpandedDates((current) => {
      const next = new Set(current);
      if (next.has(date)) next.delete(date);
      else next.add(date);
      return next;
    });
  }

  async function exportPdf() {
    if (exporting || !dataReady || !sortedTrips.length) return;
    setExporting(true);
    try {
      const model = buildTripHistoryPdfModel({
        trips: sortedTrips,
        child: selectedChild,
        periodLabel: periodText,
        yearLabel: yearText,
      });
      await downloadTripHistoryPdf(model);
      toast("Transport history PDF downloaded");
    } catch (exportError) {
      toast(exportError?.message || "Could not export the PDF.");
    } finally {
      setExporting(false);
    }
  }

  function exportCsv() {
    if (!dataReady || !sortedTrips.length) return;
    const name = tripExportName(selectedChild, appliedFilters);
    downloadCsv(`${name}.csv`, csvRowsForTrips(sortedTrips));
    toast("Transport history CSV downloaded");
  }

  return (
    <div className={styles.page}>
      <PageHeader
        className={styles.pageHeader}
        title="Transport History"
        subtitle="View your child's previous school journeys and pickup/drop records."
        action={(
          <div className={styles.headerActions}>
            <label className={styles.headerField} htmlFor="parent-trip-child">
              <span className={styles.headerLabel}>Selected Child</span>
              <select
                id="parent-trip-child"
                className={styles.headerSelect}
                value={selectedChildId || ""}
                onChange={(event) => setSelectedChildId(Number(event.target.value))}
              >
                {!selectedChild && <option value="">Select a child</option>}
                {kids.map((kid) => (
                  <option key={kid.student_id} value={kid.student_id}>
                    {kid.name}{kid.class_name ? ` · ${kid.class_name}` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.headerField} htmlFor="parent-trip-year">
              <span className={styles.headerLabel}>Academic Year</span>
              <select
                id="parent-trip-year"
                className={styles.headerSelect}
                value={yearId === UNSET_YEAR ? "" : yearId}
                onChange={(event) => setYearId(event.target.value)}
              >
                <option value="">All years</option>
                {years.map((year) => (
                  <option key={year.id} value={year.id}>{year.label}</option>
                ))}
              </select>
            </label>
            <span className={styles.lastUpdated}>
              <Clock3 size={15} aria-hidden="true" />
              Last Updated <time dateTime={lastUpdated || undefined}>{formatUpdatedAt(lastUpdated)}</time>
            </span>
          </div>
        )}
      />

      <section className={styles.summaryGrid} aria-label="Trip summary">
        <SummaryCard
          icon={<Layers size={20} />}
          label="Total Trips"
          value={summary.total}
          note={periodText}
          tone="total"
        />
        <SummaryCard
          icon={<CheckCircle2 size={20} />}
          label="Completed Trips"
          value={summary.completed}
          note={`${summary.completedPercent}% of total · ${periodText}`}
          tone="success"
        />
        <SummaryCard
          icon={<Bus size={20} />}
          label="Successfully Boarded"
          value={summary.boarded}
          note={`${summary.boardedPercent}% of total · ${periodText}`}
          tone="success"
        />
        <SummaryCard
          icon={<XCircle size={20} />}
          label="Missed / Not Boarded"
          value={summary.missed}
          note={`${summary.missedPercent}% of total · ${periodText}`}
          tone="danger"
        />
      </section>

      <section className={styles.filterPanel} aria-label="Trip filters">
        <div className={styles.filterHead}>
          <div>
            <h2 className={styles.filterTitle}><Filter size={17} aria-hidden="true" /> Filters</h2>
            <p className={styles.filterHint}>Narrow journeys recorded for {selectedChild?.name || "your child"}.</p>
          </div>
          <button
            type="button"
            className={styles.filterToggle}
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((open) => !open)}
          >
            {filtersOpen ? "Hide filters" : "Show filters"}
            <ChevronDown size={16} aria-hidden="true" />
          </button>
        </div>
        <form
          className={`${styles.filterForm} ${filtersOpen ? styles.filtersExpanded : ""}`}
          onSubmit={applyFilters}
        >
          <label className={styles.filterField}>
            <span>Date Range</span>
            <select value={filters.rangeKey} onChange={(event) => setFilter("rangeKey", event.target.value)} aria-label="Date Range">
              {DATE_RANGES.map((range) => (
                <option key={range.key} value={range.key}>{range.label}</option>
              ))}
            </select>
          </label>
          {filters.rangeKey === "custom" && (
            <div className={styles.customRange}>
              <DatePicker
                aria-label="From date"
                type="date"
                value={filters.from}
                max={filters.to || undefined}
                onChange={(event) => setFilter("from", event.target.value)}
              />
              <DatePicker
                aria-label="To date"
                type="date"
                value={filters.to}
                min={filters.from || undefined}
                onChange={(event) => setFilter("to", event.target.value)}
              />
            </div>
          )}
          <label className={styles.filterField}>
            <span>Trip Type</span>
            <select value={filters.direction} onChange={(event) => setFilter("direction", event.target.value)} aria-label="Trip Type">
              {TRIP_TYPE_FILTERS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          <label className={styles.filterField}>
            <span>Trip Status</span>
            <select value={filters.status} onChange={(event) => setFilter("status", event.target.value)} aria-label="Trip Status">
              {TRIP_STATUS_FILTERS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          <label className={styles.filterField}>
            <span>Pickup Outcome</span>
            <select value={filters.boarding} onChange={(event) => setFilter("boarding", event.target.value)} aria-label="Pickup Outcome">
              {PICKUP_FILTERS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          <label className={styles.filterField}>
            <span>Drop Outcome</span>
            <select value={filters.drop} onChange={(event) => setFilter("drop", event.target.value)} aria-label="Drop Outcome">
              {DROP_FILTERS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          <label className={styles.searchField}>
            <span>Search</span>
            <span className={styles.searchInputWrap}>
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                value={filters.search}
                placeholder="Search by route, vehicle or driver"
                onChange={(event) => setFilter("search", event.target.value)}
              />
            </span>
          </label>
          <div className={styles.filterActions}>
            <Button type="submit" variant="primary">Apply Filters</Button>
            <Button type="button" variant="outline" onClick={clearFilters}>Clear Filters</Button>
          </div>
        </form>
      </section>

      <section className={styles.historyPanel} aria-labelledby="trip-history-title">
        <div className={styles.panelHead}>
          <div>
            <h2 id="trip-history-title" className={styles.panelTitle}>
              <History size={18} aria-hidden="true" />
              Trip History
            </h2>
            <p className={styles.panelHint}>
              {periodText} · {yearText} · {sortedTrips.length} recorded journeys
            </p>
          </div>
          <div className={styles.panelActions}>
            <label className={styles.sortField}>
              <span>Sort</span>
              <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} aria-label="Trip sort order">
                <option value="desc">Newest First</option>
                <option value="asc">Oldest First</option>
              </select>
            </label>
            <Button variant="outline" onClick={exportCsv} disabled={!dataReady || !sortedTrips.length}>
              <Download size={15} aria-hidden="true" />
              Export CSV
            </Button>
            <Button variant="primary" onClick={exportPdf} loading={exporting} disabled={!dataReady || !sortedTrips.length}>
              <FileText size={15} aria-hidden="true" />
              {exporting ? "Exporting..." : "Export PDF"}
            </Button>
          </div>
        </div>

        {error && (
          <div className={styles.errorState}>
            <ErrorBanner message={`Couldn't load trip history. ${error}`} />
            <Button variant="outline" onClick={refetch}>
              <RefreshCw size={15} aria-hidden="true" />
              Retry
            </Button>
          </div>
        )}

        {showLoading && <LoadingState />}

        {!showLoading && !error && dataReady && !selectedChild && (
          <div className={styles.emptyState}>
            <User size={26} aria-hidden="true" />
            <p className={styles.emptyTitle}>No transport history available.</p>
            <p className={styles.emptyHint}>No children are linked to this parent account yet.</p>
          </div>
        )}

        {!showLoading && !error && dataReady && selectedChild && !yearTrips.length && !periodTrips.length && (
          <div className={styles.emptyState}>
            <Bus size={26} aria-hidden="true" />
            <p className={styles.emptyTitle}>No transport history available.</p>
            <p className={styles.emptyHint}>
              Your child&apos;s completed journeys will appear here once recorded by the Pilot.
            </p>
          </div>
        )}

        {!showLoading && !error && dataReady && selectedChild && yearTrips.length > 0 && !periodTrips.length && (
          <div className={styles.emptyState}>
            <CalendarDays size={26} aria-hidden="true" />
            <p className={styles.emptyTitle}>No trips in this date range.</p>
            <p className={styles.emptyHint}>
              This academic year has {yearTrips.length} recorded journeys, but none fall in {periodText}.
            </p>
            {selectedYear && (
              <Button variant="outline" onClick={selectAcademicYearRange}>Use academic year dates</Button>
            )}
          </div>
        )}

        {!showLoading && !error && dataReady && periodTrips.length > 0 && !sortedTrips.length && (
          <div className={styles.emptyState}>
            <Search size={26} aria-hidden="true" />
            <p className={styles.emptyTitle}>No trips match your selected filters.</p>
            <p className={styles.emptyHint}>Clear the filters to see the full journey history.</p>
            <Button variant="outline" onClick={clearFilters}>Clear Filters</Button>
          </div>
        )}

        {!showLoading && !error && dataReady && grouped.length > 0 && (
          <div className={styles.tripGroups}>
            {grouped.map((group) => {
              const expanded = expandedDates.has(group.date);
              const today = group.date === isoDay(new Date());
              return (
                <section className={styles.dateGroup} key={group.date} aria-labelledby={`trip-date-${group.date}`}>
                  <button
                    type="button"
                    className={styles.dateGroupHead}
                    aria-expanded={expanded}
                    aria-controls={`trip-group-${group.date}`}
                    onClick={() => toggleDate(group.date)}
                  >
                    <span className={styles.dateIcon} aria-hidden="true"><CalendarDays size={17} /></span>
                    <span className={styles.dateCopy}>
                      <b id={`trip-date-${group.date}`}>{formatTripDateValue(group.date)}</b>
                      <span>{group.trips.length} {group.trips.length === 1 ? "trip" : "trips"}</span>
                    </span>
                    {today && <span className={styles.todayBadge}>Today</span>}
                    <ChevronDown className={expanded ? styles.chevronOpen : ""} size={18} aria-hidden="true" />
                  </button>
                  {expanded && (
                    <div className={styles.groupRows} id={`trip-group-${group.date}`}>
                      {group.trips.map((trip) => (
                        <TripRecord key={trip.trip_id ?? `${trip.trip_date}-${trip.direction}`} trip={trip} onView={setSelectedTrip} />
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
            <Pagination
              {...pager}
              className={styles.pager}
              label="trips"
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              onPageSizeChange={setPageSize}
            />
          </div>
        )}
      </section>

      {selectedTrip && (
        <ParentDrawer
          title="Trip Details"
          subtitle="Detailed information about this journey."
          labelledBy="parent-trip-drawer-title"
          describedBy="parent-trip-drawer-subtitle"
          closeLabel="Close trip details drawer"
          onClose={closeDrawer}
          footer={<Button variant="outline" onClick={closeDrawer}>Close</Button>}
        >
          <TripDrawerContent trip={selectedTrip} child={selectedChild} />
        </ParentDrawer>
      )}
    </div>
  );
}
