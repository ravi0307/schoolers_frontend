import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Bell, CheckCheck, MailOpen, RotateCcw, Search } from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Input from "../../components/ui/Input";
import Select from "../../components/ui/Select";
import Pagination from "../../components/ui/Pagination";
import EmptyState from "../../components/ui/EmptyState";
import { ErrorBanner, Pill, Spinner } from "../../components/ui/Primitives";
import RightDrawer from "../../components/ui/RightDrawer";
import { useParentContext } from "../../context/ParentContext";
import { useParentCommunication } from "../../context/ParentCommunicationContext";
import { useToast } from "../../context/ToastContext";
import { useApi } from "../../hooks/useApi";
import * as communicationApi from "../../api/communication";
import { apiErrorMessage } from "../../api/client";
import {
  PAGE_SIZE_OPTIONS,
  buildParentQuery,
  categoryLabel,
  formatDateTime,
  itemTone,
  notificationContext,
  pageBounds,
  priorityTone,
} from "../../utils/parentCommunication";
import comm from "../../components/parent/Communication.module.css";

const EMPTY_FILTERS = {
  search: "",
  category: "",
  priority: "",
  read_status: "",
  sort: "newest",
};

const CATEGORIES = [
  "attendance",
  "transport",
  "academics",
  "leave",
  "gallery",
  "fees",
  "general",
  "announcement",
  "events",
];

export default function ParentNotifications() {
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const { selectedChildId } = useParentContext();
  const { refreshUnreadCount, communicationVersion } = useParentCommunication();
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [openId, setOpenId] = useState(() => location.state?.openId ?? null);
  const [busy, setBusy] = useState(false);

  const query = useMemo(
    () => buildParentQuery({ ...filters, page, page_size: pageSize }, selectedChildId),
    [filters, page, pageSize, selectedChildId],
  );
  // Counts and detail stay on the same child scope as the visible list.
  const childQuery = useMemo(
    () => buildParentQuery({}, selectedChildId),
    [selectedChildId],
  );
  const childScopeKey = useMemo(() => JSON.stringify(childQuery), [childQuery]);
  const {
    data: result,
    loading,
    error,
    refetch,
  } = useApi(() => communicationApi.parentNotifications(query), [query, communicationVersion]);
  const { data: unread, refetch: refetchUnread } = useApi(
    () => communicationApi.parentUnreadCount(childQuery),
    [childQuery, communicationVersion],
  );
  const {
    data: detailData,
    loading: detailLoading,
    error: detailError,
    refetch: refetchDetail,
  } = useApi(
    async () => {
      if (openId == null) return null;
      const loaded = await communicationApi.parentNotificationDetail(openId, childQuery);
      // Tag the detail with the child scope that requested it. A retained
      // response from another child must never enable actions here.
      return loaded ? { ...loaded, childScopeKey } : null;
    },
    [openId, childQuery, childScopeKey, communicationVersion],
    { clearOnChange: true, clearOnError: true },
  );

  const bounds = pageBounds(result, pageSize);
  const items = result?.items || [];
  const detail = detailData?.childScopeKey === childScopeKey ? detailData : null;
  const detailContext = detail ? notificationContext(detail) : [];

  useEffect(() => {
    setPage(1);
    setOpenId(null);
  }, [selectedChildId]);

  useEffect(() => {
    const requestedId = location.state?.openId;
    if (requestedId != null) setOpenId(requestedId);
  }, [location.key, location.state?.openId]);

  useEffect(() => {
    const reportedPages = Number(result?.total_pages);
    if (Number.isFinite(reportedPages) && page > Math.max(1, reportedPages)) {
      setPage(Math.max(1, reportedPages));
    } else if (result && Number(result.total) === 0 && page > 1) {
      setPage(1);
    }
  }, [page, result]);

  const pager = (
    <Card className={comm.pagerCard}>
      <Pagination
        page={bounds.page}
        setPage={setPage}
        pageCount={Math.max(1, Number(result?.total_pages) || 1)}
        total={bounds.total}
        start={bounds.start}
        end={bounds.end}
        pageSize={pageSize}
        pageSizeOptions={PAGE_SIZE_OPTIONS}
        onPageSizeChange={(size) => {
          setPage(1);
          setPageSize(size);
        }}
        label="notifications"
      />
    </Card>
  );

  function updateFilter(key, value) {
    setPage(1);
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function commitSearch() {
    updateFilter("search", searchInput.trim());
  }

  function resetFilters() {
    setSearchInput("");
    setPage(1);
    setFilters(EMPTY_FILTERS);
  }

  const refreshAll = useCallback(() => {
    refetch();
    refetchUnread();
    refreshUnreadCount();
    if (openId != null) refetchDetail();
  }, [refetch, refetchUnread, refreshUnreadCount, refetchDetail, openId]);

  async function changeRead(notificationId, read, options = {}) {
    setBusy(true);
    try {
      if (read) {
        await communicationApi.markParentNotificationRead(notificationId);
      } else {
        await communicationApi.markParentNotificationUnread(notificationId);
      }
      refreshAll();
      if (options.toast) toast(read ? "Marked as read" : "Marked as unread");
      if (options.navigate && detail?.deep_link) navigate(detail.deep_link);
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function markAllRead() {
    setBusy(true);
    try {
      const outcome = await communicationApi.markAllParentNotificationsRead(childQuery);
      toast(`Marked ${outcome?.updated ?? 0} notification${outcome?.updated === 1 ? "" : "s"} as read`);
      refreshAll();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const drawerFooter = (
    <>
      <Button variant="outline" onClick={() => setOpenId(null)}>Close</Button>
      {detail?.deep_link && (
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => changeRead(detail.notification_id, true, { navigate: true })}
        >
          View related details
        </Button>
      )}
      {detail && (
        <Button
          variant="primary"
          loading={busy}
          onClick={() => changeRead(detail.notification_id, !detail.read_at)}
        >
          {detail.read_at ? "Mark unread" : "Mark as read"}
        </Button>
      )}
    </>
  );

  return (
    <main className={comm.page}>
      <PageHeader
        title="Notifications"
        subtitle={`Important updates and activity related to your child${unread?.count ? ` · ${unread.count} unread` : ""}.`}
        action={
          <Button
            variant="outline"
            loading={busy}
            disabled={!unread?.count}
            onClick={markAllRead}
          >
            <CheckCheck size={16} aria-hidden="true" />
            Mark all as read
          </Button>
        }
      />

      <Card className={comm.filterBar}>
        <div className={comm.filterField}>
          <label className={comm.filterLabel} htmlFor="notification-search">Search</label>
          <div className={comm.searchRow}>
            <Input
              id="notification-search"
              value={searchInput}
              placeholder="Search notifications"
              onChange={(event) => setSearchInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") commitSearch();
              }}
            />
            <Button variant="outline" onClick={commitSearch} aria-label="Apply search">
              <Search size={16} aria-hidden="true" />
            </Button>
          </div>
        </div>
        <div className={comm.filterField}>
          <label className={comm.filterLabel} htmlFor="notification-category">Category</label>
          <Select
            id="notification-category"
            value={filters.category}
            onChange={(event) => updateFilter("category", event.target.value)}
          >
            <option value="">All categories</option>
            {CATEGORIES.map((value) => (
              <option key={value} value={value}>{categoryLabel(value)}</option>
            ))}
          </Select>
        </div>
        <div className={comm.filterField}>
          <label className={comm.filterLabel} htmlFor="notification-priority">Priority</label>
          <Select
            id="notification-priority"
            value={filters.priority}
            onChange={(event) => updateFilter("priority", event.target.value)}
          >
            <option value="">All priorities</option>
            <option value="normal">Normal</option>
            <option value="important">Important</option>
            <option value="urgent">Urgent</option>
          </Select>
        </div>
        <div className={comm.filterField}>
          <label className={comm.filterLabel} htmlFor="notification-status">Status</label>
          <Select
            id="notification-status"
            value={filters.read_status}
            onChange={(event) => updateFilter("read_status", event.target.value)}
          >
            <option value="">All</option>
            <option value="unread">Unread</option>
            <option value="read">Read</option>
          </Select>
        </div>
        <div className={comm.filterField}>
          <label className={comm.filterLabel} htmlFor="notification-sort">Sort</label>
          <Select
            id="notification-sort"
            value={filters.sort}
            onChange={(event) => updateFilter("sort", event.target.value)}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </Select>
        </div>
        <Button variant="outline" onClick={resetFilters}>
          <RotateCcw size={15} aria-hidden="true" />
          Reset
        </Button>
      </Card>

      {error && <ErrorBanner message={error} />}

      {loading ? (
        <Spinner label="Loading notifications" />
      ) : items.length === 0 ? (
        <>
          <EmptyState>No notifications match these filters.</EmptyState>
          {bounds.page > 1 && pager}
        </>
      ) : (
        <div className={comm.list}>
          {items.map((item) => (
            <Card
              key={item.notification_id}
              className={`${comm.item} ${item.read_at ? "" : comm.itemUnread}`.trim()}
            >
              <div className={comm.itemRow}>
                <button
                  type="button"
                  data-drawer-return-focus
                  className={comm.itemButton}
                  onClick={() => setOpenId(item.notification_id)}
                  aria-label={`Open notification: ${item.title}`}
                >
                  <span className={comm.itemIcon} aria-hidden="true"><Bell /></span>
                  <span className={comm.itemBody}>
                    <span className={comm.itemTitleRow}>
                      <b className={comm.itemTitle}>{item.title}</b>
                      <Pill tone={itemTone({ type: "notification", priority: item.priority, read: Boolean(item.read_at) })}>
                        {item.read_at ? "Read" : "Unread"}
                      </Pill>
                    </span>
                    <span className={comm.itemDescription}>{item.message}</span>
                    <span className={comm.itemMeta}>
                      {categoryLabel(item.category)} · {formatDateTime(item.created_at)}
                      {item.child_name ? ` · ${item.child_name}` : ""}
                    </span>
                  </span>
                </button>
                <span className={comm.itemFlags}>
                  {!item.read_at && (
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => changeRead(item.notification_id, true, { toast: true })}
                      aria-label={`Mark ${item.title} as read`}
                    >
                      <MailOpen size={16} aria-hidden="true" />
                    </Button>
                  )}
                </span>
              </div>
            </Card>
          ))}
          {pager}
        </div>
      )}

      {openId != null && (
        <RightDrawer
          open={openId != null}
          title={detail?.title || "Notification"}
          description={detail ? `Notification · ${formatDateTime(detail.created_at)}` : "Notification"}
          icon={<Bell size={19} aria-hidden="true" />}
          onClose={() => setOpenId(null)}
          onBeforeClose={() => !busy}
          footer={drawerFooter}
        >
          {detailLoading ? (
            <Spinner label="Loading notification" />
          ) : detailError ? (
            <ErrorBanner message={detailError} />
          ) : detail ? (
            <>
              <section className={comm.drawerSection}>
                <div className={comm.badgeRow}>
                  <Pill tone={priorityTone(detail.priority)}>{detail.priority}</Pill>
                  <Pill tone="info">{categoryLabel(detail.category)}</Pill>
                </div>
                <p className={comm.drawerText}>{detail.message}</p>
              </section>
              <section className={comm.drawerSection}>
                <h3 className={comm.drawerHeading}>Details</h3>
                <dl className={comm.definition}>
                  <dt>Received</dt>
                  <dd>{formatDateTime(detail.created_at)}</dd>
                  <dt>Status</dt>
                  <dd>{detail.read_at ? `Read ${formatDateTime(detail.read_at)}` : "Unread"}</dd>
                  <dt>Source</dt>
                  <dd>{detail.source_module}</dd>
                  {detail.source_type && (
                    <>
                      <dt>Event</dt>
                      <dd>{detail.source_type}</dd>
                    </>
                  )}
                  {detail.child_name && (
                    <>
                      <dt>Child</dt>
                      <dd>{detail.child_name}</dd>
                    </>
                  )}
                </dl>
              </section>
              {detailContext.length > 0 && (
                <section className={comm.drawerSection}>
                  <h3 className={comm.drawerHeading}>Source details</h3>
                  <dl className={comm.definition}>
                    {detailContext.map((row) => (
                      <Fragment key={row.label}>
                        <dt>{row.label}</dt>
                        <dd>{row.value}</dd>
                      </Fragment>
                    ))}
                  </dl>
                </section>
              )}
            </>
          ) : (
            <EmptyState>This notification is no longer available.</EmptyState>
          )}
        </RightDrawer>
      )}
    </main>
  );
}
