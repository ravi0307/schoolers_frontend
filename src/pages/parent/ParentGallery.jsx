import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Bell,
  CalendarDays,
  Images,
  Search,
  UserRound,
  X,
} from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Input from "../../components/ui/Input";
import Select from "../../components/ui/Select";
import EmptyState from "../../components/ui/EmptyState";
import Pagination, { useServerPagination } from "../../components/ui/Pagination";
import { ErrorBanner, Spinner } from "../../components/ui/Primitives";
import {
  ActivityCard,
  AlbumCard,
  MediaCard,
} from "../../components/parent/ParentGalleryCards";
import {
  MediaDetailsDrawer,
  ReportDrawer,
} from "../../components/parent/ParentGalleryDrawers";
import { useParentContext } from "../../context/ParentContext";
import { useParentCommunication } from "../../context/ParentCommunicationContext";
import { useToast } from "../../context/ToastContext";
import { useApi } from "../../hooks/useApi";
import { apiErrorMessage } from "../../api/client";
import * as galleryApi from "../../api/gallery";
import * as communicationApi from "../../api/communication";
import { buildParentQuery } from "../../utils/parentCommunication";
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
const NO_CHILD_QUERY = {};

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
  if (tab === "activities") return "child activities";
  return "photos and videos";
}

export default function ParentGallery() {
  const toast = useToast();
  const { kids, selectedChild, selectedChildId, setSelectedChildId } = useParentContext();
  const { communicationVersion } = useParentCommunication();
  const [searchParams] = useSearchParams();

  const [tab, setTab] = useState("media");
  const [filters, setFilters] = useState(NO_FILTERS);
  const [searchInput, setSearchInput] = useState("");
  const [childFilterId, setChildFilterId] = useState("");
  const [page, setPage] = useState(1);
  const [albumPage, setAlbumPage] = useState(1);
  const [activityPage, setActivityPage] = useState(1);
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
    setFilters((current) => ({ ...current, album_id: albumId, class_id: classId }));
    setPage(1);
    if (mediaId && Number.isInteger(Number(mediaId))) setDetailId(Number(mediaId));
  }, [deepLinkKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const childQuery = useMemo(
    () => (selectedChildId == null ? NO_CHILD_QUERY : buildParentQuery({}, selectedChildId)),
    [selectedChildId],
  );

  const { data: unread } = useApi(
    () => communicationApi.parentUnreadCount(childQuery),
    [childQuery, communicationVersion],
  );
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
      sort: filters.sort,
      page: albumPage,
      page_size: PAGE_SIZE,
    }),
    [sharedFilters, filters.search, filters.sort, albumPage],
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
    resetKey: JSON.stringify({ ...sharedFilters, search: filters.search, sort: filters.sort }),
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

  function openAlbum(albumId) {
    setTab("media");
    setPage(1);
    setFilters((current) => ({ ...current, album_id: albumId }));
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
  const selectedAlbum = filters.album_id
    ? albumChoices.find((album) => String(album.album_id) === String(filters.album_id))
    : null;
  const items = mediaResult?.items || EMPTY_LIST;
  const albums = albumResult?.items || EMPTY_LIST;
  const activities = activityResult?.items || EMPTY_LIST;
  const filterError = summaryError || categoryError || yearError || mediaError || albumError || activityError;
  const activeFilterCount = Object.values(filters).filter(Boolean).length + (childFilterId ? 1 : 0);

  return (
    <main className={styles.page}>
      <PageHeader
        title="Gallery"
        subtitle="Photos and videos shared with your school community."
        badge={
          summary
            ? `${summary.total_photos + summary.total_videos} items · ${summary.total_albums} albums`
            : null
        }
      />

      <div className={styles.headerTools}>
        <div className={styles.childContext}>
          <UserRound size={16} aria-hidden="true" />
          <label className={styles.childLabel} htmlFor="gallery-child-context">
            {selectedChild ? `Viewing as ${selectedChild.name}` : "All children"}
          </label>
          <select
            id="gallery-child-context"
            className={styles.childSelect}
            value={selectedChildId ?? ""}
            onChange={(event) => {
              setSelectedChildId(event.target.value === "" ? null : Number(event.target.value));
              setActivityPage(1);
            }}
            aria-label="Selected child"
          >
            <option value="">All children</option>
            {(kids || []).map((kid) => (
              <option key={kid.student_id} value={kid.student_id}>{kid.name}</option>
            ))}
          </select>
        </div>
        <Link to="/parent/notifications" className={styles.notificationLink}>
          <Bell size={16} aria-hidden="true" />
          Notifications
          {unread?.count > 0 && <span className={styles.unreadBadge}>{unread.count}</span>}
        </Link>
      </div>

      <ErrorBanner message={filterError || null} />

      <section className={styles.stats} aria-label="Gallery summary">
        <Card className={styles.statCard}>
          <span className={styles.statValue}>{summary?.total_photos ?? "—"}</span>
          <span className={styles.statLabel}>Photos</span>
        </Card>
        <Card className={styles.statCard}>
          <span className={styles.statValue}>{summary?.total_videos ?? "—"}</span>
          <span className={styles.statLabel}>Videos</span>
        </Card>
        <Card className={styles.statCard}>
          <span className={styles.statValue}>{summary?.total_albums ?? "—"}</span>
          <span className={styles.statLabel}>Albums</span>
        </Card>
        <Card className={styles.statCard}>
          <span className={styles.statValue}>{summary?.recently_added ?? "—"}</span>
          <span className={styles.statLabel}>New this week</span>
        </Card>
      </section>

      <div className={styles.tabs} role="tablist" aria-label="Gallery sections">
        {[
          { id: "media", label: "All media", icon: Images },
          { id: "albums", label: "Albums", icon: CalendarDays },
          { id: "activities", label: "My child's activities", icon: UserRound },
        ].map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={tab === entry.id}
            className={`${styles.tab} ${tab === entry.id ? styles.tabActive : ""}`.trim()}
            onClick={() => {
              setTab(entry.id);
              setActivityPage(1);
            }}
          >
            <entry.icon size={16} aria-hidden="true" />
            {entry.label}
          </button>
        ))}
      </div>

      <Card className={styles.filterPanel}>
        <div className={styles.filterGrid}>
          {tab !== "activities" && (
            <>
              <div className={styles.searchField}>
                <label className={styles.filterLabel} htmlFor="gallery-search">Search</label>
                <div className={styles.searchRow}>
                  <Input
                    id="gallery-search"
                    value={searchInput}
                    placeholder="Search titles and descriptions"
                    onChange={(event) => setSearchInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") updateFilter("search", searchInput.trim());
                    }}
                    rightIcon={<Search size={16} aria-hidden="true" />}
                  />
                  <Button
                    variant="outline"
                    onClick={() => updateFilter("search", searchInput.trim())}
                    aria-label="Apply search"
                  >
                    Search
                  </Button>
                </div>
              </div>
              {tab === "media" && (
                <>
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
                </>
              )}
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
                <label className={styles.filterLabel} htmlFor="gallery-sort">Sort by</label>
                <Select
                  id="gallery-sort"
                  value={filters.sort}
                  onChange={(event) => updateFilter("sort", event.target.value)}
                >
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                  <option value="updated">Recently updated</option>
                </Select>
              </div>
              {tab === "media" && (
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
              )}
            </>
          )}
          <div className={styles.filterActions}>
            <Button variant="outline" onClick={resetFilters} disabled={!activeFilterCount}>
              <X size={15} aria-hidden="true" /> Clear filters
            </Button>
            <Button variant="outline" onClick={refreshAll} aria-label="Refresh gallery">
              Refresh
            </Button>
          </div>
        </div>
      </Card>

      {tab === "media" && selectedAlbum && (
        <div className={styles.albumNotice}>
          <Images size={16} aria-hidden="true" />
          Showing {selectedAlbum.title}
          <Button variant="ghost" onClick={() => updateFilter("album_id", "")}>Clear album</Button>
        </div>
      )}

      <section className={styles.results} aria-label={`Gallery ${tabLabel(tab)}`}>
        <div className={styles.sectionHead}>
          <h2 className={styles.sectionTitle}>
            {tab === "albums"
              ? "School albums"
              : tab === "activities"
                ? `${selectedChild?.name || "Your child"}'s activities`
                : "School gallery"}
          </h2>
          <span className={styles.resultCount}>
            {tab === "albums"
              ? albumResult?.total ?? 0
              : tab === "activities"
                ? activityResult?.total ?? 0
                : mediaResult?.total ?? 0}{" "}
            {tabLabel(tab)}
          </span>
        </div>

        {(tab === "media" && mediaLoading) ||
        (tab === "albums" && albumLoading) ||
        (tab === "activities" && activityLoading) ? (
          <Spinner label="Loading gallery..." />
        ) : null}

        {tab === "media" && !mediaLoading && items.length === 0 && (
          <EmptyState>No {tabLabel(tab)} match your filters. Try clearing a filter.</EmptyState>
        )}
        {tab === "albums" && !albumLoading && albums.length === 0 && (
          <EmptyState>No albums have been published for parents yet.</EmptyState>
        )}
        {tab === "activities" && selectedChildId == null && (
          <EmptyState>Choose your child above to see the activities they appear in.</EmptyState>
        )}
        {tab === "activities" && selectedChildId != null && !activityLoading && activities.length === 0 && (
          <EmptyState>No activities have been shared for {selectedChild?.name || "your child"} yet.</EmptyState>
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
            <Card className={styles.pagerCard}>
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
            </Card>
          </>
        )}

        {tab === "albums" && (
          <>
            <div className={styles.grid}>
              {albums.map((album) => (
                <AlbumCard key={album.album_id} album={album} onOpen={openAlbum} />
              ))}
            </div>
            <Card className={styles.pagerCard}>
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
            </Card>
          </>
        )}

        {tab === "activities" && selectedChildId != null && (
          <>
            <div className={styles.grid}>
              {activities.map((activity) => (
                <ActivityCard
                  key={activity.media.media_id}
                  activity={activity}
                  onOpen={setDetailId}
                />
              ))}
            </div>
            <Card className={styles.pagerCard}>
              <Pagination
                page={activityPage}
                setPage={setActivityPage}
                pageCount={Math.max(1, Number(activityResult?.total_pages) || 1)}
                total={activityResult?.total || 0}
                start={(activityPage - 1) * PAGE_SIZE}
                end={Math.min(activityPage * PAGE_SIZE, activityResult?.total || 0)}
                pageSize={PAGE_SIZE}
                label="activities"
              />
            </Card>
          </>
        )}
      </section>

      {detailId != null && !reportTarget && (
        <MediaDetailsDrawer
          media={detail || reportTarget}
          loading={detailLoading}
          error={detailError}
          busy={busy}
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
