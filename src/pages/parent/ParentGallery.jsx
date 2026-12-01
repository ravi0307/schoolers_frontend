import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Camera,
  CalendarDays,
  ChevronRight,
  GraduationCap,
  Images,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Video,
  X,
} from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import Button from "../../components/ui/Button";
import Select from "../../components/ui/Select";
import EmptyState from "../../components/ui/EmptyState";
import Pagination, { useServerPagination } from "../../components/ui/Pagination";
import { ErrorBanner, Spinner } from "../../components/ui/Primitives";
import {
  ActivityAlbumCard,
  ActivityCard,
  AlbumCard,
  MediaCard,
} from "../../components/parent/ParentGalleryCards";
import {
  MediaDetailsDrawer,
  ReportDrawer,
} from "../../components/parent/ParentGalleryDrawers";
import { useAuth } from "../../context/AuthContext";
import { useParentContext } from "../../context/ParentContext";
import { useToast } from "../../context/ToastContext";
import { useApi } from "../../hooks/useApi";
import { apiErrorMessage } from "../../api/client";
import * as galleryApi from "../../api/gallery";
import styles from "./ParentGallery.module.css";

const PAGE_SIZE = 12;
const NO_FILTERS = {
  search: "",
  media_type: "",
  album_id: "",
  category_id: "",
  academic_year_id: "",
  class_id: "",
  date_from: "",
  date_to: "",
  sort: "newest",
};
const EMPTY_LIST = [];

function compactQuery(filters) {
  const query = {};
  for (const [key, value] of Object.entries(filters)) {
    if (value == null || value === "") continue;
    query[key] = value;
  }
  return query;
}

function tabLabel(tab) {
  if (tab === "albums") return "albums";
  if (tab === "events") return "events";
  if (tab === "activities") return "child activities";
  return "photos and videos";
}

function formatDate(value) {
  if (!value) return "";
  const raw = String(value);
  const date = new Date(raw.length === 10 ? `${raw}T00:00:00` : raw);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function initials(name) {
  return String(name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

function groupActivities(activities) {
  const groups = [];
  const byKey = new Map();
  for (const activity of activities) {
    const album = activity.album || null;
    const key = album ? `album-${album.album_id}` : `media-${activity.media?.media_id}`;
    let group = byKey.get(key);
    if (!group) {
      group = {
        key,
        album,
        media: activity.media,
        eventDate: album?.event_date || activity.event_date || activity.media?.published_at,
      };
      byKey.set(key, group);
      groups.push(group);
    }
  }
  return groups;
}

function GalleryViewHeader({ title, subtitle, onBack, schoolName }) {
  return (
    <header className={styles.viewHeader}>
      <button
        type="button"
        className={styles.backButton}
        onClick={onBack}
        aria-label="Back to gallery"
      >
        <ArrowLeft size={18} aria-hidden="true" />
      </button>
      <div className={styles.viewCopy}>
        <h1 className="scr-title">{title}</h1>
        <p className="scr-sub">{subtitle}</p>
      </div>
      <span className={styles.schoolBadge}>
        <GraduationCap size={15} aria-hidden="true" />
        {schoolName}
      </span>
    </header>
  );
}

export default function ParentGallery() {
  const toast = useToast();
  const { user } = useAuth();
  const schoolName = user?.schoolName || "your school";
  const { kids, selectedChild, selectedChildId } = useParentContext();
  const [searchParams] = useSearchParams();

  const [tab, setTab] = useState("media");
  const [filters, setFilters] = useState(NO_FILTERS);
  const [searchInput, setSearchInput] = useState("");
  const [childFilterId, setChildFilterId] = useState("");
  const [page, setPage] = useState(1);
  const [albumPage, setAlbumPage] = useState(1);
  const [activityPage, setActivityPage] = useState(1);
  const [showFilters, setShowFilters] = useState(false);
  const [detailId, setDetailId] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [reportError, setReportError] = useState(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const reportFormId = useRef(0);
  const pendingOperations = useRef(0);

  // Notification deep links land here with albumId, mediaId and/or classId.
  // Apply them once per navigation so a parent lands on the exact item.
  const deepLinkKey = searchParams.toString();
  useEffect(() => {
    const albumId = searchParams.get("albumId") || "";
    const classId = searchParams.get("classId") || "";
    const mediaId = searchParams.get("mediaId");
    if (!albumId && !classId && !mediaId) return;
    setTab("media");
    setFilters((current) => ({ ...current, album_id: albumId, class_id: classId, media_type: "" }));
    setPage(1);
    if (mediaId && Number.isInteger(Number(mediaId))) setDetailId(Number(mediaId));
  }, [deepLinkKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data: summary, error: summaryError } = useApi(
    () => galleryApi.parentGallerySummary(),
    [refreshVersion],
  );
  const { data: categories, error: categoryError } = useApi(
    () => galleryApi.parentGalleryCategories(),
    [],
  );
  const { data: years, error: yearError } = useApi(
    () => galleryApi.parentGalleryAcademicYears(),
    [],
  );
  const { data: albumOptions } = useApi(
    () => galleryApi.parentGalleryAlbums({ page_size: 60 }),
    [refreshVersion],
  );

  const sharedFilters = useMemo(
    () => ({
      category_id: filters.category_id,
      academic_year_id: filters.academic_year_id,
      date_from: filters.date_from,
      date_to: filters.date_to,
    }),
    [filters.category_id, filters.academic_year_id, filters.date_from, filters.date_to],
  );

  const mediaQuery = useMemo(
    () => ({
      ...compactQuery(filters),
      ...(childFilterId ? { child_id: childFilterId } : {}),
      page,
      page_size: PAGE_SIZE,
    }),
    [filters, childFilterId, page],
  );
  const mediaKey = JSON.stringify(mediaQuery);
  const {
    data: mediaResult,
    loading: mediaLoading,
    error: mediaError,
    refetch: refetchMedia,
  } = useApi(() => galleryApi.parentGalleryMedia(mediaQuery), [mediaKey, refreshVersion], {
    clearOnChange: true,
  });

  const albumQuery = useMemo(
    () => ({
      ...compactQuery(sharedFilters),
      ...(filters.search ? { search: filters.search } : {}),
      ...(tab === "events" ? { has_event: true } : {}),
      sort: filters.sort,
      page: albumPage,
      page_size: PAGE_SIZE,
    }),
    [sharedFilters, filters.search, filters.sort, tab, albumPage],
  );
  const albumKey = JSON.stringify(albumQuery);
  const {
    data: albumResult,
    loading: albumLoading,
    error: albumError,
    refetch: refetchAlbums,
  } = useApi(() => galleryApi.parentGalleryAlbums(albumQuery), [albumKey, refreshVersion], {
    clearOnChange: true,
  });

  const activityQuery = useMemo(
    () => ({ page: activityPage, page_size: PAGE_SIZE }),
    [activityPage],
  );
  const activityKey = JSON.stringify(activityQuery);
  const shouldLoadActivities = tab === "activities" && selectedChildId != null;
  const {
    data: activityResult,
    loading: activityLoading,
    error: activityError,
    refetch: refetchActivities,
  } = useApi(
    () => (
      shouldLoadActivities
        ? galleryApi.parentGalleryChildActivities(selectedChildId, activityQuery)
        : null
    ),
    [shouldLoadActivities, selectedChildId, activityKey, refreshVersion],
    { clearOnChange: true },
  );
  // The server can shrink total_pages between refreshes. Keep the parent on a
  // valid page even when the new final page has no rows left to render.
  const activityPageCount = Math.max(1, Number(activityResult?.total_pages) || 1);
  useEffect(() => {
    if (activityResult && activityPage > activityPageCount) setActivityPage(activityPageCount);
  }, [activityResult, activityPage, activityPageCount]);

  const { data: selectedAlbumDetail } = useApi(
    () => (filters.album_id ? galleryApi.parentGalleryAlbum(filters.album_id) : null),
    [filters.album_id],
    { clearOnChange: true },
  );

  const {
    data: detail,
    loading: detailLoading,
    error: detailError,
  } = useApi(
    () => (detailId != null ? galleryApi.parentGalleryMediaDetail(detailId) : null),
    [detailId],
    { clearOnChange: true, clearOnError: true },
  );

  const mediaPager = useServerPagination({
    page,
    setPage,
    items: mediaResult?.items || EMPTY_LIST,
    total: mediaResult?.total || 0,
    resetKey: JSON.stringify({ ...filters, childFilterId }),
    pageSize: PAGE_SIZE,
  });
  const albumPager = useServerPagination({
    page: albumPage,
    setPage: setAlbumPage,
    items: albumResult?.items || EMPTY_LIST,
    total: albumResult?.total || 0,
    resetKey: JSON.stringify({ ...sharedFilters, search: filters.search, sort: filters.sort, tab }),
    pageSize: PAGE_SIZE,
  });

  function updateFilter(key, value) {
    setPage(1);
    setAlbumPage(1);
    setActivityPage(1);
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function resetFilters() {
    setPage(1);
    setAlbumPage(1);
    setActivityPage(1);
    setChildFilterId("");
    setSearchInput("");
    setFilters(NO_FILTERS);
  }

  function applySearch() {
    updateFilter("search", searchInput.trim());
  }

  function selectTab(id) {
    if (id === "photos" || id === "videos") {
      setTab("media");
      setFilters((current) => ({
        ...current,
        album_id: "",
        media_type: id === "photos" ? "image" : "video",
      }));
    } else if (id === "media") {
      setTab("media");
      setFilters((current) => ({ ...current, album_id: "", media_type: "" }));
    } else {
      setTab(id);
      setSearchInput("");
      setFilters((current) => ({
        ...current,
        album_id: "",
        media_type: "",
        search: "",
      }));
    }
    setPage(1);
    setAlbumPage(1);
    setActivityPage(1);
  }

  function openAlbum(albumId) {
    setTab("media");
    setPage(1);
    setFilters((current) => ({ ...current, album_id: albumId, media_type: "" }));
  }

  function leaveAlbum() {
    setPage(1);
    setFilters((current) => ({ ...current, album_id: "", media_type: "" }));
  }

  function beginOperation() {
    pendingOperations.current += 1;
    setBusy(true);
  }

  function finishOperation() {
    pendingOperations.current = Math.max(0, pendingOperations.current - 1);
    setBusy(pendingOperations.current > 0);
  }

  function invalidateReportForm() {
    reportFormId.current += 1;
    setReportError(null);
  }

  function openReport(item) {
    invalidateReportForm();
    // Keep the detail drawer's id as-is: reporting from a card should not pop
    // open a second drawer behind the report form.
    setReportTarget(item);
  }

  function closeReport() {
    invalidateReportForm();
    setReportTarget(null);
  }

  async function download(item) {
    beginOperation();
    try {
      await galleryApi.downloadParentGalleryMedia(item.media_id, item.title);
      toast("Download started");
    } catch (error) {
      toast(apiErrorMessage(error));
    } finally {
      finishOperation();
    }
  }

  async function submitReport(payload) {
    if (!reportTarget) return;
    // A report belongs to the form that submitted it. If that form is closed
    // or replaced while the request is in flight, its result must not close a
    // newer form, leak its error, or show its toast.
    const formId = reportFormId.current;
    const mediaId = reportTarget.media_id;
    beginOperation();
    setReportError(null);
    try {
      const outcome = await galleryApi.reportParentGalleryMedia(mediaId, payload);
      if (formId !== reportFormId.current) return;
      toast(
        outcome?.duplicate
          ? "You already reported this item. The school has your report."
          : "Thank you. Your report was sent to the school.",
      );
      setReportTarget(null);
      reportFormId.current += 1;
    } catch (error) {
      if (formId !== reportFormId.current) return;
      setReportError(apiErrorMessage(error));
    } finally {
      finishOperation();
    }
  }

  const refreshAll = useCallback(() => {
    refetchMedia();
    refetchAlbums();
    refetchActivities();
    setRefreshVersion((value) => value + 1);
  }, [refetchMedia, refetchAlbums, refetchActivities]);

  const albumChoices = albumOptions?.items || EMPTY_LIST;
  const selectedAlbum = selectedAlbumDetail
    || (filters.album_id
      ? albumChoices.find((album) => String(album.album_id) === String(filters.album_id))
      : null)
    || null;
  const isAlbumView = tab === "media" && Boolean(filters.album_id);
  const activeAlbumSearch = isAlbumView && Boolean(filters.search);
  const items = mediaResult?.items || EMPTY_LIST;
  const albums = albumResult?.items || EMPTY_LIST;
  const activities = activityResult?.items || EMPTY_LIST;
  const activityGroups = useMemo(() => groupActivities(activities), [activities]);
  const filterError = summaryError || categoryError || yearError || mediaError || albumError || activityError
    || (isAlbumView ? detailError : null);
  const activeFilterCount = Object.entries(filters)
    .filter(([key, value]) => key !== "sort" && Boolean(value))
    .length + (childFilterId ? 1 : 0);

  const viewerItems = tab === "activities" ? activities.map((row) => row.media) : items;
  const detailIndex = viewerItems.findIndex(
    (row) => String(row?.media_id) === String(detailId),
  );
  function stepDetail(delta) {
    if (detailIndex < 0 || viewerItems.length < 2) return;
    const next = viewerItems[(detailIndex + delta + viewerItems.length) % viewerItems.length];
    if (next?.media_id != null) setDetailId(next.media_id);
  }

  // Fallback totals for older media-service responses that predate the
  // aggregate fields. The banner still shows real values, never page-only
  // numbers once the backend supplies them.
  const childAlbumCount = activityResult?.album_count
    ?? new Set(activities.map((row) => row.album?.album_id).filter((id) => id != null)).size;
  const childPhotoCount = activityResult?.photo_count
    ?? activities.filter((row) => row.media?.media_kind === "image").length;
  const childVideoCount = activityResult?.video_count
    ?? activities.filter((row) => row.media?.media_kind === "video").length;

  const tabs = [
    { id: "media", label: "All Media", active: tab === "media" && !filters.media_type },
    { id: "albums", label: "Albums", active: tab === "albums" },
    {
      id: "photos",
      label: "Photos",
      active: tab === "media" && filters.media_type === "image",
    },
    {
      id: "videos",
      label: "Videos",
      active: tab === "media" && filters.media_type === "video",
    },
    { id: "events", label: "Events", active: tab === "events" },
    {
      id: "activities",
      label: "My Child's Activities",
      active: tab === "activities",
    },
  ];

  const mainView = tab === "media" && !isAlbumView;
  const homeAlbums = tab === "media" && !filters.media_type && !isAlbumView
    ? albums.slice(0, 6)
    : EMPTY_LIST;

  return (
    <main className={styles.page}>
      {mainView && (
        <PageHeader
          className={styles.pageHeader}
          title="Gallery"
          subtitle="Explore photos and videos from your child's school."
          icon={<Images size={22} aria-hidden="true" />}
          badge={
            <span className={styles.schoolBadge}>
              <GraduationCap size={15} aria-hidden="true" />
              {schoolName}
            </span>
          }
        />
      )}

      {tab === "albums" && (
        <GalleryViewHeader
          title="Albums & Events"
          subtitle="Browse albums by school events and activities."
          onBack={() => selectTab("media")}
          schoolName={schoolName}
        />
      )}
      {tab === "events" && (
        <GalleryViewHeader
          title="Events"
          subtitle="School events with photos and videos to revisit."
          onBack={() => selectTab("media")}
          schoolName={schoolName}
        />
      )}
      {tab === "activities" && (
        <GalleryViewHeader
          title="My Child's Activities"
          subtitle={`Photos and videos featuring ${selectedChild?.name || "your child"}.`}
          onBack={() => selectTab("media")}
          schoolName={schoolName}
        />
      )}
      {isAlbumView && (
        <nav className={styles.albumNav} aria-label="Album breadcrumb">
          <button type="button" className={styles.backLink} onClick={leaveAlbum}>
            <ArrowLeft size={15} aria-hidden="true" /> Gallery
          </button>
          <ChevronRight size={14} aria-hidden="true" />
          <span className={styles.breadcrumbCurrent}>{selectedAlbum?.title || "Album"}</span>
          {selectedAlbum && (
            <span className="sr-only">Showing {selectedAlbum.title}</span>
          )}
        </nav>
      )}

      <ErrorBanner message={filterError || null} />

      {mainView && (
        <section className={styles.stats} aria-label="Gallery summary">
          <article className={`${styles.statCard} ${styles.statPhoto}`}>
            <span className={styles.statIcon}><Camera size={20} aria-hidden="true" /></span>
            <span className={styles.statCopy}>
              <span className={styles.statValue}>{summary?.total_photos ?? "—"}</span>
              <span className={styles.statLabel}>Photos</span>
            </span>
          </article>
          <article className={`${styles.statCard} ${styles.statVideo}`}>
            <span className={styles.statIcon}><Video size={20} aria-hidden="true" /></span>
            <span className={styles.statCopy}>
              <span className={styles.statValue}>{summary?.total_videos ?? "—"}</span>
              <span className={styles.statLabel}>Videos</span>
            </span>
          </article>
          <article className={`${styles.statCard} ${styles.statAlbum}`}>
            <span className={styles.statIcon}><Images size={20} aria-hidden="true" /></span>
            <span className={styles.statCopy}>
              <span className={styles.statValue}>{summary?.total_albums ?? "—"}</span>
              <span className={styles.statLabel}>Albums</span>
            </span>
          </article>
          <article className={`${styles.statCard} ${styles.statRecent}`}>
            <span className={styles.statIcon}><Sparkles size={20} aria-hidden="true" /></span>
            <span className={styles.statCopy}>
              <span className={styles.statValue}>{summary?.recently_added ?? "—"}</span>
              <span className={styles.statLabel}>Recently Added</span>
            </span>
          </article>
        </section>
      )}

      {mainView && (
        <div className={styles.tabs} role="tablist" aria-label="Gallery sections">
          {tabs.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={entry.active}
              className={`${styles.tab} ${entry.active ? styles.tabActive : ""}`.trim()}
              onClick={() => selectTab(entry.id)}
            >
              {entry.label}
            </button>
          ))}
        </div>
      )}

      {mainView && (
        <div className={styles.filterArea}>
          <div className={styles.toolbar}>
            <label className={styles.searchBox} htmlFor="gallery-search">
              <Search size={18} aria-hidden="true" />
              <input
                id="gallery-search"
                className={styles.searchInput}
                value={searchInput}
                placeholder="Search photos, videos or albums..."
                onChange={(event) => setSearchInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") applySearch();
                }}
              />
            </label>
            <div className={styles.toolbarActions}>
              <Button
                variant="outline"
                onClick={() => setShowFilters((value) => !value)}
                aria-expanded={showFilters}
              >
                <SlidersHorizontal size={16} aria-hidden="true" /> Filters
              </Button>
              <div className={styles.sortField}>
                <span className={styles.sortLabel}>Sort:</span>
                <Select
                  id="gallery-sort"
                  className={styles.sortSelect}
                  value={filters.sort}
                  onChange={(event) => updateFilter("sort", event.target.value)}
                  aria-label="Sort by"
                >
                  <option value="newest">Newest</option>
                  <option value="oldest">Oldest</option>
                  <option value="updated">Recently updated</option>
                </Select>
              </div>
            </div>
          </div>

          {showFilters && (
            <div className={styles.filterPanel}>
              <div className={styles.filterGrid}>
                <div className={styles.filterField}>
                  <label className={styles.filterLabel} htmlFor="gallery-type">Media type</label>
                  <Select
                    id="gallery-type"
                    value={filters.media_type}
                    onChange={(event) => updateFilter("media_type", event.target.value)}
                  >
                    <option value="">All media</option>
                    <option value="image">Photos</option>
                    <option value="video">Videos</option>
                  </Select>
                </div>
                <div className={styles.filterField}>
                  <label className={styles.filterLabel} htmlFor="gallery-album">Album</label>
                  <Select
                    id="gallery-album"
                    value={filters.album_id}
                    onChange={(event) => updateFilter("album_id", event.target.value)}
                  >
                    <option value="">All albums</option>
                    {albumChoices.map((album) => (
                      <option key={album.album_id} value={album.album_id}>{album.title}</option>
                    ))}
                  </Select>
                </div>
                <div className={styles.filterField}>
                  <label className={styles.filterLabel} htmlFor="gallery-category">Category</label>
                  <Select
                    id="gallery-category"
                    value={filters.category_id}
                    onChange={(event) => updateFilter("category_id", event.target.value)}
                  >
                    <option value="">All categories</option>
                    {(categories || []).map((category) => (
                      <option key={category.category_id} value={category.category_id}>{category.name}</option>
                    ))}
                  </Select>
                </div>
                <div className={styles.filterField}>
                  <label className={styles.filterLabel} htmlFor="gallery-year">Academic year</label>
                  <Select
                    id="gallery-year"
                    value={filters.academic_year_id}
                    onChange={(event) => updateFilter("academic_year_id", event.target.value)}
                  >
                    <option value="">All years</option>
                    {(years || []).map((year) => (
                      <option key={year.year_id} value={year.year_id}>{year.name}</option>
                    ))}
                  </Select>
                </div>
                <div className={styles.filterField}>
                  <label className={styles.filterLabel} htmlFor="gallery-from">From</label>
                  <input
                    id="gallery-from"
                    type="date"
                    className={styles.dateInput}
                    value={filters.date_from}
                    max={filters.date_to || undefined}
                    onChange={(event) => updateFilter("date_from", event.target.value)}
                  />
                </div>
                <div className={styles.filterField}>
                  <label className={styles.filterLabel} htmlFor="gallery-to">To</label>
                  <input
                    id="gallery-to"
                    type="date"
                    className={styles.dateInput}
                    value={filters.date_to}
                    min={filters.date_from || undefined}
                    onChange={(event) => updateFilter("date_to", event.target.value)}
                  />
                </div>
                <div className={styles.filterField}>
                  <label className={styles.filterLabel} htmlFor="gallery-child-filter">Child</label>
                  <Select
                    id="gallery-child-filter"
                    value={childFilterId}
                    onChange={(event) => {
                      setChildFilterId(event.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">All children</option>
                    {(kids || []).map((kid) => (
                      <option key={kid.student_id} value={kid.student_id}>{kid.name}</option>
                    ))}
                  </Select>
                </div>
                <div className={styles.filterActions}>
                  <Button variant="outline" onClick={resetFilters} disabled={!activeFilterCount}>
                    <X size={15} aria-hidden="true" /> Clear filters
                  </Button>
                  <Button variant="outline" onClick={refreshAll} aria-label="Refresh gallery">
                    Refresh
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "albums" && (
        <div className={styles.categoryPills} role="group" aria-label="Album categories">
          <button
            type="button"
            className={`${styles.categoryPill} ${!filters.category_id ? styles.categoryPillActive : ""}`.trim()}
            onClick={() => updateFilter("category_id", "")}
          >
            All
          </button>
          {(categories || []).map((category) => (
            <button
              key={category.category_id}
              type="button"
              className={`${styles.categoryPill} ${String(filters.category_id) === String(category.category_id) ? styles.categoryPillActive : ""}`.trim()}
              onClick={() => updateFilter("category_id", String(category.category_id))}
            >
              {category.name}
            </button>
          ))}
        </div>
      )}

      {isAlbumView && (
        <section className={styles.albumHero} aria-label="Album details">
          <div className={styles.heroCover}>
            {selectedAlbum?.cover_url ? (
              <img src={selectedAlbum.cover_url} alt="" />
            ) : (
              <span className={styles.heroCoverFallback}>
                <Images size={44} aria-hidden="true" />
              </span>
            )}
          </div>
          <div className={styles.heroBody}>
            {selectedAlbum ? (
              <>
                <div className={styles.heroTop}>
                  {selectedAlbum.category_name && (
                    <span className={styles.heroCategory}>{selectedAlbum.category_name}</span>
                  )}
                  {selectedAlbum.event_date && (
                    <span className={styles.heroEvent}>
                      <CalendarDays size={15} aria-hidden="true" />
                      {formatDate(selectedAlbum.event_date)}
                    </span>
                  )}
                </div>
                <h2 className={styles.albumTitle}>{selectedAlbum.title}</h2>
                {selectedAlbum.description && (
                  <p className={styles.albumDescription}>{selectedAlbum.description}</p>
                )}
                <div className={styles.heroMeta}>
                  <span className={styles.metaChip}>
                    <Camera size={15} aria-hidden="true" /> {selectedAlbum.photo_count} Photos
                  </span>
                  <span className={styles.metaChip}>
                    <Video size={15} aria-hidden="true" /> {selectedAlbum.video_count} Videos
                  </span>
                  <span className={styles.metaChip}>
                    <GraduationCap size={15} aria-hidden="true" /> {schoolName}
                  </span>
                </div>
              </>
            ) : (
              <p className={styles.albumUnavailable}>
                Album details are unavailable right now. Its media is still shown below.
              </p>
            )}
            {activeAlbumSearch && (
              <div className={styles.albumSearch} role="status">
                <Search size={15} aria-hidden="true" />
                <span>Search: <strong>{filters.search}</strong></span>
                <button
                  type="button"
                  className={styles.clearAlbumSearch}
                  onClick={() => {
                    setSearchInput("");
                    updateFilter("search", "");
                  }}
                  aria-label="Clear album search"
                >
                  <X size={14} aria-hidden="true" /> Clear
                </button>
              </div>
            )}
            <div className={styles.albumMediaTabs} role="tablist" aria-label="Album media">
              {[
                { id: "", label: "All", count: selectedAlbum?.media_count },
                { id: "image", label: "Photos", count: selectedAlbum?.photo_count },
                { id: "video", label: "Videos", count: selectedAlbum?.video_count },
              ].map((entry) => (
                <button
                  key={entry.id || "all"}
                  type="button"
                  role="tab"
                  aria-selected={filters.media_type === entry.id}
                  className={`${styles.albumMediaTab} ${filters.media_type === entry.id ? styles.albumMediaTabActive : ""}`.trim()}
                  onClick={() => updateFilter("media_type", entry.id)}
                >
                  {entry.label}{entry.count != null && <span> ({entry.count})</span>}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {mainView && homeAlbums.length > 0 && (
        <section className={styles.section} aria-label="Albums">
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle}>Albums</h2>
            <button
              type="button"
              className={styles.sectionLink}
              onClick={() => selectTab("albums")}
            >
              View all albums <ChevronRight size={15} aria-hidden="true" />
            </button>
          </div>
          <div className={styles.grid}>
            {homeAlbums.map((album) => (
              <AlbumCard key={album.album_id} album={album} onOpen={openAlbum} />
            ))}
          </div>
        </section>
      )}

      {tab !== "activities" && (
        <section className={styles.section} aria-label={`Gallery ${tabLabel(tab)}`}>
          {mainView && (
            <div className={styles.sectionHead}>
              <h2 className={styles.sectionTitle}>Recent Photos & Videos</h2>
              <span className={styles.resultCount}>
                {mediaResult?.total ?? 0} {tabLabel(tab)}
              </span>
            </div>
          )}

          {tab === "albums" && (
            <div className={styles.sectionHead}>
              <h2 className={styles.sectionTitle}>All Albums</h2>
              <span className={styles.resultCount}>
                {albumResult?.total ?? 0} albums
              </span>
            </div>
          )}

          {tab === "events" && (
            <div className={styles.sectionHead}>
              <h2 className={styles.sectionTitle}>School Events</h2>
              <span className={styles.resultCount}>
                {albumResult?.total ?? 0} events
              </span>
            </div>
          )}

          {(tab === "media" && mediaLoading) || (tab === "albums" && albumLoading)
            || (tab === "events" && albumLoading) ? (
              <Spinner label="Loading gallery..." />
            ) : null}

          {tab === "media" && !mediaLoading && items.length === 0 && (
            <EmptyState>No {tabLabel(tab)} match your filters. Try clearing a filter.</EmptyState>
          )}
          {tab === "albums" && !albumLoading && albums.length === 0 && (
            <EmptyState>No albums have been published for parents yet.</EmptyState>
          )}
          {tab === "events" && !albumLoading && albums.length === 0 && (
            <EmptyState>No school events have been published yet.</EmptyState>
          )}

          {tab === "media" && (
            <>
              <div className={styles.grid}>
                {items.map((item) => (
                  <MediaCard
                    key={item.media_id}
                    item={item}
                    onOpen={setDetailId}
                    onDownload={download}
                    onReport={openReport}
                    busy={busy}
                  />
                ))}
              </div>
              {items.length > 0 && (
                <div className={styles.pagerCard}>
                  <Pagination
                    page={mediaPager.page}
                    setPage={mediaPager.setPage}
                    pageCount={mediaPager.pageCount}
                    total={mediaPager.total}
                    start={mediaPager.start}
                    end={mediaPager.end}
                    pageSize={PAGE_SIZE}
                    label="items"
                  />
                </div>
              )}
            </>
          )}

          {(tab === "albums" || tab === "events") && (
            <>
              <div className={styles.grid}>
                {albums.map((album) => (
                  <AlbumCard key={album.album_id} album={album} onOpen={openAlbum} />
                ))}
              </div>
              {albums.length > 0 && (
                <div className={styles.pagerCard}>
                  <Pagination
                    page={albumPager.page}
                    setPage={albumPager.setPage}
                    pageCount={albumPager.pageCount}
                    total={albumPager.total}
                    start={albumPager.start}
                    end={albumPager.end}
                    pageSize={PAGE_SIZE}
                    label="albums"
                  />
                </div>
              )}
            </>
          )}
        </section>
      )}

      {tab === "activities" && (
        <section className={styles.section} aria-label="Child activities">
          {selectedChildId == null ? (
            <EmptyState>Choose your child in the top bar to see the activities they appear in.</EmptyState>
          ) : activityLoading ? (
            <Spinner label="Loading activities..." />
          ) : (
            <>
              <section className={styles.childBanner} aria-label="Child activity summary">
                <span className={styles.childAvatar}>{initials(selectedChild?.name)}</span>
                <span className={styles.childInfo}>
                  <span className={styles.childName}>{selectedChild?.name || "Your child"}</span>
                  <span className={styles.childClass}>
                    {selectedChild?.class_name || "Student"}
                  </span>
                </span>
                <span className={styles.childStats}>
                  <span className={styles.childStat}>
                    <span className={styles.childStatValue}>{childAlbumCount}</span>
                    <span className={styles.childStatLabel}>Albums</span>
                  </span>
                  <span className={styles.childStat}>
                    <span className={styles.childStatValue}>{childPhotoCount}</span>
                    <span className={styles.childStatLabel}>Photos</span>
                  </span>
                  <span className={styles.childStat}>
                    <span className={styles.childStatValue}>{childVideoCount}</span>
                    <span className={styles.childStatLabel}>Videos</span>
                  </span>
                </span>
                <button
                  type="button"
                  className={styles.bannerRefresh}
                  onClick={refreshAll}
                  aria-label="Refresh gallery"
                >
                  <RefreshCw size={16} aria-hidden="true" />
                </button>
              </section>

              {activities.length === 0 ? (
                <EmptyState>
                  No activities have been shared for {selectedChild?.name || "your child"} yet.
                </EmptyState>
              ) : (
                <div className={styles.activityList}>
                  {activityGroups.map((group) => (
                    group.album ? (
                      <ActivityAlbumCard
                        key={group.key}
                        group={group}
                        onOpen={openAlbum}
                      />
                    ) : (
                      <ActivityCard
                        key={group.key}
                        activity={{ media: group.media, album: null, event_date: group.eventDate }}
                        onOpen={setDetailId}
                      />
                    )
                  ))}
                </div>
              )}

              {(activities.length > 0 || activityPageCount > 1) && (
                <div className={styles.pagerCard}>
                  <Pagination
                    page={activityPage}
                    setPage={setActivityPage}
                    pageCount={activityPageCount}
                    total={activityResult?.total || 0}
                    start={(activityPage - 1) * PAGE_SIZE}
                    end={Math.min(activityPage * PAGE_SIZE, activityResult?.total || 0)}
                    pageSize={PAGE_SIZE}
                    label="activities"
                  />
                </div>
              )}
            </>
          )}
        </section>
      )}

      {detailId != null && !reportTarget && (
        <MediaDetailsDrawer
          media={detail}
          loading={detailLoading}
          error={detailError}
          busy={busy}
          schoolName={schoolName}
          position={detailIndex >= 0 && viewerItems.length > 1 ? `${detailIndex + 1} of ${viewerItems.length}` : null}
          onNavigate={stepDetail}
          onClose={() => {
            setDetailId(null);
            closeReport();
          }}
          onDownload={download}
          onReport={openReport}
        />
      )}
      {reportTarget && (
        <ReportDrawer
          media={reportTarget}
          busy={busy}
          error={reportError}
          onClose={closeReport}
          onSubmit={submitReport}
        />
      )}
    </main>
  );
}
