import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Bell,
  BookOpen,
  CalendarDays,
  ChartNoAxesColumnIncreasing,
  CheckCheck,
  CircleCheck,
  Eye,
  Image,
  Info,
  Mail,
  MailOpen,
  Megaphone,
  MoreHorizontal,
  RotateCcw,
  Search,
  Star,
  UsersRound,
} from "lucide-react";
import TeacherShell, { useTeacherNotifications } from "../../components/layout/TeacherShell";
import PageHeader from "../../components/ui/PageHeader";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import RightDrawer from "../../components/ui/RightDrawer";
import { Empty, ErrorBanner, Pill, Spinner } from "../../components/ui/Primitives";
import { useApi } from "../../hooks/useApi";
import { useRowMenu } from "../../hooks/useRowMenu";
import { useToast } from "../../context/ToastContext";
import * as communicationApi from "../../api/communication";
import { apiErrorMessage } from "../../api/client";
import { asArray, formatDateTime, formatDateParts } from "../../utils/teacherPortal";
import styles from "./TeacherNotifications.module.css";

const PAGE_SIZE_OPTIONS = [10, 25, 50];
const FETCH_PAGE_SIZE = 100;
const DEFAULT_FILTERS = { search: "", category: "", module: "", read_status: "", date_from: "", date_to: "" };

function titleCase(value) {
  return String(value || "general")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function moduleKey(item) {
  return item?.source_module || item?.source_type || "general";
}

function categoryKey(item) {
  return item?.category || "general";
}

function plainText(value) {
  return String(value || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function snippet(value, limit = 90) {
  const text = plainText(value);
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}

function categoryIcon(item) {
  const key = `${categoryKey(item)} ${moduleKey(item)}`.toLowerCase();
  if (key.includes("exam") || key.includes("timetable")) return CalendarDays;
  if (key.includes("leave")) return UsersRound;
  if (key.includes("attendance") || key.includes("mark")) return ChartNoAxesColumnIncreasing;
  if (key.includes("communication") || key.includes("broadcast")) return Megaphone;
  if (key.includes("gallery")) return Image;
  if (key.includes("event") || key.includes("holiday")) return Star;
  if (key.includes("administrative")) return Info;
  if (key.includes("academic") || key.includes("resource")) return BookOpen;
  return Bell;
}

function priorityMeta(priority) {
  if (priority === "urgent") return { label: "High", tone: "high" };
  if (priority === "important") return { label: "Medium", tone: "medium" };
  return { label: "Low", tone: "low" };
}

function relatedLink(value) {
  if (typeof value !== "string" || !value.startsWith("/teacher/")) return "";
  // Reject protocol-relative paths that a router would treat as external.
  return value.startsWith("/teacher//") ? "" : value;
}

export default function TeacherNotifications() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const toast = useToast();
  const { refreshUnreadCount } = useTeacherNotifications();
  const initialStatus = ["read", "unread"].includes(params.get("status")) ? params.get("status") : "";
  const [filters, setFilters] = useState(() => ({ ...DEFAULT_FILTERS, read_status: initialStatus }));
  const [pageSize, setPageSize] = useState(PAGE_SIZE_OPTIONS[0]);
  const [menuId, setMenuId] = useState(null);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const menuRef = useRef(null);
  const [busyId, setBusyId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [detail, setDetail] = useState(null);
  const [detailError, setDetailError] = useState(null);
  const [detailAttempt, setDetailAttempt] = useState(0);
  // Per-notification sequence of individual read/unread mutations. Bulk-read
  // completion must not patch the drawer over a newer individual mutation
  // (e.g. a successful "mark unread" that raced the bulk request).
  const readMutationSeqRef = useRef(new Map());

  // The endpoint caps page_size at 100, so the page reads every page once and
  // then filters locally. That keeps the Module filter and the headline counts
  // describing the whole inbox instead of one server page.
  const fetchAllNotifications = useCallback(async () => {
    const first = await communicationApi.teacherNotifications({
      page: 1,
      page_size: FETCH_PAGE_SIZE,
      sort: "newest",
    });
    const totalPages = Math.max(1, Number(first?.total_pages) || 1);
    const rows = [...asArray(first?.items)];
    for (let nextPage = 2; nextPage <= totalPages; nextPage += 1) {
      const page = await communicationApi.teacherNotifications({
        page: nextPage,
        page_size: FETCH_PAGE_SIZE,
        sort: "newest",
      });
      rows.push(...asArray(page?.items));
    }
    return rows;
  }, []);

  const { data, loading, error, refetch } = useApi(fetchAllNotifications, [], { clearOnError: true });
  const items = useMemo(() => asArray(data), [data]);
  const notificationId = params.get("notification");

  const categories = useMemo(
    () => [...new Set(items.map(categoryKey))].sort((left, right) => left.localeCompare(right)),
    [items],
  );
  const modules = useMemo(
    () => [...new Set(items.map(moduleKey))].sort((left, right) => left.localeCompare(right)),
    [items],
  );

  const stats = useMemo(() => {
    const unread = items.filter((item) => !item.read_at).length;
    const important = items.filter((item) => ["urgent", "important"].includes(item.priority)).length;
    return {
      total: items.length,
      unread,
      read: items.length - unread,
      important,
    };
  }, [items]);

  const filtered = useMemo(() => {
    const needle = filters.search.trim().toLowerCase();
    const from = filters.date_from ? new Date(`${filters.date_from}T00:00:00`).getTime() : null;
    const to = filters.date_to ? new Date(`${filters.date_to}T23:59:59.999`).getTime() : null;
    return items
      .filter((item) => {
        if (filters.read_status === "unread" && item.read_at) return false;
        if (filters.read_status === "read" && !item.read_at) return false;
        if (filters.category && categoryKey(item) !== filters.category) return false;
        if (filters.module && moduleKey(item) !== filters.module) return false;
        if (needle) {
          const haystack = `${item.title || ""} ${plainText(item.message)}`.toLowerCase();
          if (!haystack.includes(needle)) return false;
        }
        const created = item.created_at ? new Date(item.created_at).getTime() : null;
        if (from != null && (created == null || created < from)) return false;
        if (to != null && (created == null || created > to)) return false;
        return true;
      })
      .sort((left, right) => new Date(right.created_at || 0) - new Date(left.created_at || 0));
  }, [filters, items]);

  const resetKey = `${filters.search}|${filters.category}|${filters.module}|${filters.read_status}|${filters.date_from}|${filters.date_to}`;
  const {
    page,
    setPage,
    pageCount,
    pageItems,
    total,
    start,
    end,
  } = usePagination(filtered, pageSize, resetKey);

  // A selection that spans a filter change would be invisible but still acted
  // on, so drop it whenever the visible result set changes.
  useEffect(() => {
    setSelectedIds(new Set());
    setMenuId(null);
    setMenuAnchor(null);
  }, [resetKey]);

  useEffect(() => {
    if (!notificationId) {
      setDetail(null);
      setDetailError(null);
      return undefined;
    }
    // Clear any stale detail from a different notification before loading the new one.
    // This ensures UI consistency when navigating via browser back/forward.
    setDetail(null);
    setDetailError(null);
    let active = true;
    const mutationSeqAtStart = readMutationSeqRef.current.get(notificationId) || 0;
    communicationApi.teacherNotificationDetail(notificationId)
      .then((value) => {
        if (!active) return;
        // Skip if a mutation (e.g., read/unread) succeeded while we were loading
        if ((readMutationSeqRef.current.get(notificationId) || 0) !== mutationSeqAtStart) return;
        setDetail(value);
      })
      .catch((requestError) => { if (active) setDetailError(apiErrorMessage(requestError)); });
    return () => { active = false; };
  }, [notificationId, detailAttempt]);

  useEffect(() => {
    const paramStatus = ["read", "unread"].includes(params.get("status")) ? params.get("status") : "";
    setFilters((current) => (
      current.read_status === paramStatus ? current : { ...current, read_status: paramStatus }
    ));
  }, [params]);

  const closeMenu = useCallback(() => {
    setMenuId(null);
    setMenuAnchor(null);
  }, []);

  const { style: menuStyle, onKeyDown: onMenuKeyDown } = useRowMenu(menuAnchor, menuRef, closeMenu);

  useEffect(() => {
    if (menuId == null) return undefined;
    const onPointerDown = (event) => {
      if (!(event.target instanceof Element)) return;
      if (event.target.closest('[data-row-menu="true"]')) return;
      if (menuRef.current?.contains(event.target)) return;
      closeMenu();
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") closeMenu();
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuId, closeMenu]);

  const refresh = useCallback(() => {
    refetch().catch(() => {});
    const pending = refreshUnreadCount?.();
    if (pending && typeof pending.catch === "function") pending.catch(() => {});
  }, [refetch, refreshUnreadCount]);

  function updateFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
    if (key === "read_status") {
      setParams((current) => {
        const next = new URLSearchParams(current);
        if (value) next.set("status", value);
        else next.delete("status");
        return next;
      });
    }
  }

  function resetFilters() {
    setFilters(DEFAULT_FILTERS);
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("status");
      return next;
    });
  }

  function openDetail(item) {
    setDetail(item);
    closeMenu();
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set("notification", item.notification_id);
      return next;
    });
  }

  function closeDetail() {
    setDetail(null);
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("notification");
      return next;
    });
  }

  const detailBusy = busyId !== null;

  // Keep every dismissal path consistent with onBeforeClose while a read
  // mutation is in flight, including footer/error Close and related navigation.
  function requestCloseDetail() {
    if (!detailBusy) closeDetail();
  }

  async function changeRead(item, read) {
    setBusyId(item.notification_id);
    try {
      const updated = read
        ? await communicationApi.markTeacherNotificationRead(item.notification_id)
        : await communicationApi.markTeacherNotificationUnread(item.notification_id);
      // Record this individual mutation so a later-settling bulk read cannot
      // overwrite it in the drawer.
      readMutationSeqRef.current.set(
        item.notification_id,
        (readMutationSeqRef.current.get(item.notification_id) || 0) + 1,
      );
      // Functional update: only replace the drawer contents when the drawer
      // still shows this notification (the selection may have changed while
      // the request was in flight).
      setDetail((current) => (current?.notification_id === item.notification_id ? updated : current));
      refresh();
      toast(read ? "Notification marked as read" : "Notification marked as unread");
    } catch (requestError) {
      toast(apiErrorMessage(requestError));
    } finally {
      setBusyId(null);
    }
  }

  async function markAllRead() {
    setMarkingAll(true);
    try {
      await communicationApi.markAllTeacherNotificationsRead();
      // Functional update: mark the currently open detail read without
      // resurrecting a stale selection captured before the request started.
      setDetail((current) => (current && !current.read_at ? { ...current, read_at: new Date().toISOString() } : current));
      setSelectedIds(new Set());
      refresh();
      toast("All notifications marked as read");
    } catch (requestError) {
      toast(apiErrorMessage(requestError));
    } finally {
      setMarkingAll(false);
    }
  }

  async function markSelectedRead() {
    const targets = items.filter((item) => selectedIds.has(item.notification_id) && !item.read_at);
    if (!targets.length) {
      toast("Selected notifications are already read");
      return;
    }
    setBulkBusy(true);
    // Snapshot each target's individual-mutation sequence before dispatching,
    // so the completion patch below applies only when no newer individual
    // read/unread change (e.g. "mark unread" on the open detail) landed first.
    const seqAtStart = new Map(
      targets.map((item) => [item.notification_id, readMutationSeqRef.current.get(item.notification_id) || 0]),
    );
    try {
      const results = await Promise.allSettled(
        targets.map((item) => communicationApi.markTeacherNotificationRead(item.notification_id)),
      );
      const fulfilledIds = new Set(
        results.map((result, index) => result.status === "fulfilled" ? targets[index].notification_id : null).filter(Boolean)
      );
      const failed = results.filter((result) => result.status === "rejected").length;
      // Functional update: apply fulfilled mutation results to open detail,
      // unless a newer individual mutation touched that notification.
      setDetail((current) => {
        if (!current || !fulfilledIds.has(current.notification_id)) return current;
        if ((readMutationSeqRef.current.get(current.notification_id) || 0) !== seqAtStart.get(current.notification_id)) return current;
        return { ...current, read_at: new Date().toISOString() };
      });
      setSelectedIds(new Set());
      refresh();
      toast(failed
        ? `${targets.length - failed} marked as read · ${failed} could not be updated`
        : `${targets.length} notification${targets.length === 1 ? "" : "s"} marked as read`);
    } catch (requestError) {
      toast(apiErrorMessage(requestError));
    } finally {
      setBulkBusy(false);
    }
  }

  const pageIds = pageItems.map((item) => item.notification_id);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));

  function togglePageSelection() {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (allPageSelected) pageIds.forEach((id) => next.delete(id));
      else pageIds.forEach((id) => next.add(id));
      return next;
    });
  }

  function toggleSelection(id) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const kpis = [
    { key: "total", label: "Total Notifications", value: stats.total, icon: Mail, tone: "blue" },
    { key: "unread", label: "Unread Notifications", value: stats.unread, icon: MailOpen, tone: "amber" },
    { key: "read", label: "Read Notifications", value: stats.read, icon: CircleCheck, tone: "green" },
    { key: "important", label: "Important Notifications", value: stats.important, icon: Star, tone: "red" },
  ];

  const statusTabs = [
    { value: "", label: "All", count: stats.total },
    { value: "unread", label: "Unread", count: stats.unread },
    { value: "read", label: "Read", count: stats.read },
  ];

  const detailLink = detail ? relatedLink(detail.deep_link) : "";
  const DetailIcon = detail ? categoryIcon(detail) : Bell;
  const detailPriority = detail ? priorityMeta(detail.priority) : null;
  const activeMenu = items.find((item) => item.notification_id === menuId) || null;
  const activeMenuIsRead = Boolean(activeMenu?.read_at);

  return (
    <TeacherShell>
      <div className={styles.page}>
        <PageHeader
          className={styles.pageHeader}
          title="Notifications Inbox"
          subtitle="Stay updated with important announcements, alerts and updates."
          icon={<Bell size={26} aria-hidden="true" />}
        />

        <ErrorBanner message={error} />

        <section className={styles.kpiGrid} aria-label="Notification summary">
          {kpis.map(({ key, label, value, icon: Icon, tone }) => (
            <div key={key} className={styles.kpiCard} data-tone={tone}>
              <span className={styles.kpiIcon}><Icon size={23} aria-hidden="true" /></span>
              <span className={styles.kpiText}>
                <span>{label}</span>
                <strong>{loading ? "—" : value}</strong>
              </span>
            </div>
          ))}
        </section>

        <div className={styles.toolbarRow}>
          <div className={styles.tabs} role="tablist" aria-label="Read status">
            {statusTabs.map((tab) => (
              <button
                key={tab.value || "all"}
                type="button"
                role="tab"
                aria-selected={filters.read_status === tab.value}
                className={filters.read_status === tab.value ? styles.activeTab : ""}
                onClick={() => updateFilter("read_status", tab.value)}
              >
                {tab.value === "unread" && <span className={styles.tabDot} aria-hidden="true" />}
                {tab.value === "read" && <CircleCheck className={styles.tabCheck} size={15} aria-hidden="true" />}
                {tab.label}<span className={styles.tabCount}>({loading ? "—" : tab.count})</span>
              </button>
            ))}
          </div>
          <button
            className={styles.markAll}
            type="button"
            onClick={markAllRead}
            disabled={markingAll || loading || stats.unread === 0}
          >
            <CheckCheck size={16} aria-hidden="true" />
            {markingAll ? "Marking…" : "Mark All as Read"}
          </button>
        </div>

        <section className={styles.filters} aria-label="Filter notifications">
          <label className={styles.searchField}>
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              value={filters.search}
              onChange={(event) => updateFilter("search", event.target.value)}
              placeholder="Search notifications by title or message..."
              aria-label="Search notifications"
            />
          </label>
          <select
            className={styles.selectField}
            value={filters.category}
            onChange={(event) => updateFilter("category", event.target.value)}
            aria-label="Filter by category"
          >
            <option value="">Category: All</option>
            {categories.map((category) => (
              <option key={category} value={category}>{titleCase(category)}</option>
            ))}
          </select>
          <select
            className={styles.selectField}
            value={filters.module}
            onChange={(event) => updateFilter("module", event.target.value)}
            aria-label="Filter by related module"
          >
            <option value="">Module: All</option>
            {modules.map((module) => (
              <option key={module} value={module}>{titleCase(module)}</option>
            ))}
          </select>
          <div className={styles.dateRange}>
            <CalendarDays size={16} aria-hidden="true" />
            <input
              type="date"
              value={filters.date_from}
              onChange={(event) => updateFilter("date_from", event.target.value)}
              aria-label="Received from"
            />
            <span aria-hidden="true">–</span>
            <input
              type="date"
              value={filters.date_to}
              onChange={(event) => updateFilter("date_to", event.target.value)}
              aria-label="Received to"
            />
          </div>
          <button className={styles.resetButton} type="button" onClick={resetFilters}>
            <RotateCcw size={15} aria-hidden="true" /> Reset
          </button>
        </section>

        <section className={styles.tableCard} aria-label="Notifications">
          {selectedIds.size > 0 && (
            <div className={styles.bulkBar}>
              <span>{selectedIds.size} selected</span>
              <button type="button" onClick={markSelectedRead} disabled={bulkBusy}>
                <CheckCheck size={15} aria-hidden="true" /> {bulkBusy ? "Updating…" : "Mark as read"}
              </button>
              <button type="button" className={styles.bulkClear} onClick={() => setSelectedIds(new Set())}>
                Clear selection
              </button>
            </div>
          )}

          {loading ? (
            <div className={styles.state}><Spinner /></div>
          ) : pageItems.length ? (
            <>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th className={styles.checkCol}>
                        <input
                          type="checkbox"
                          checked={allPageSelected}
                          onChange={togglePageSelection}
                          aria-label="Select all notifications on this page"
                        />
                      </th>
                      <th className={styles.indexCol}>#</th>
                      <th>Notification</th>
                      <th>Category</th>
                      <th>Received</th>
                      <th>Status</th>
                      <th>Priority</th>
                      <th>Related Module</th>
                      <th className={styles.actionCol}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageItems.map((item, index) => {
                      const Icon = categoryIcon(item);
                      const priority = priorityMeta(item.priority);
                      const stamp = formatDateParts(item.created_at);
                      const isRead = Boolean(item.read_at);
                      return (
                        <tr key={item.notification_id}>
                          <td className={styles.checkCol}>
                            <input
                              type="checkbox"
                              checked={selectedIds.has(item.notification_id)}
                              onChange={() => toggleSelection(item.notification_id)}
                              aria-label={`Select ${item.title || "notification"}`}
                            />
                          </td>
                          <td className={styles.indexCol}>{(page - 1) * pageSize + index + 1}</td>
                          <td>
                            <button className={styles.notificationCell} type="button" onClick={() => openDetail(item)}>
                              <span className={styles.rowIcon} data-category={categoryKey(item)}>
                                <Icon size={17} aria-hidden="true" />
                              </span>
                              <span className={styles.rowCopy}>
                                <strong>{item.title || "Untitled notification"}</strong>
                                <span>{snippet(item.message) || "No message"}</span>
                              </span>
                            </button>
                          </td>
                          <td>
                            <span className={styles.categoryPill} data-category={categoryKey(item)}>
                              {titleCase(categoryKey(item))}
                            </span>
                          </td>
                          <td className={styles.dateCell}>
                            {stamp.date}
                            {stamp.time && <span>{stamp.time}</span>}
                          </td>
                          <td>
                            <span className={styles.statusCell} data-read={isRead}>
                              {isRead
                                ? <CircleCheck size={14} aria-hidden="true" />
                                : <span className={styles.statusDot} aria-hidden="true" />}
                              {isRead ? "Read" : "Unread"}
                            </span>
                          </td>
                          <td>
                            <span className={styles.priorityPill} data-priority={priority.tone}>
                              {priority.label}
                            </span>
                          </td>
                          <td>
                            <span className={styles.moduleCell}>
                              <Icon size={14} aria-hidden="true" />
                              {titleCase(moduleKey(item))}
                            </span>
                          </td>
                          <td className={styles.actionCol}>
                            <div className={styles.rowActions} data-row-menu="true">
                              <button className={styles.viewButton} type="button" onClick={() => openDetail(item)}>
                                <Eye size={15} aria-hidden="true" /> Open
                              </button>
                              <button
                                className={styles.menuToggle}
                                type="button"
                                aria-label={`More actions for ${item.title || "notification"}`}
                                aria-haspopup="menu"
                                aria-expanded={menuId === item.notification_id}
                                onClick={(event) => {
                                  if (menuId === item.notification_id) {
                                    closeMenu();
                                  } else {
                                    setMenuId(item.notification_id);
                                    setMenuAnchor(event.currentTarget);
                                  }
                                }}
                              >
                                <MoreHorizontal size={17} aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {activeMenu && menuAnchor && createPortal(
                <div
                  ref={menuRef}
                  className={styles.menuPortal}
                  style={{ ...menuStyle, width: 208, minWidth: 208 }}
                  role="menu"
                  onKeyDown={onMenuKeyDown}
                >
                  <button role="menuitem" type="button" onClick={() => openDetail(activeMenu)}>
                    <Eye size={15} aria-hidden="true" /> Open details
                  </button>
                  <button
                    role="menuitem"
                    type="button"
                    disabled={busyId === activeMenu.notification_id}
                    onClick={() => {
                      closeMenu();
                      changeRead(activeMenu, !activeMenuIsRead);
                    }}
                  >
                    {activeMenuIsRead
                      ? <MailOpen size={15} aria-hidden="true" />
                      : <CircleCheck size={15} aria-hidden="true" />}
                    Mark as {activeMenuIsRead ? "unread" : "read"}
                  </button>
                </div>,
                document.body,
              )}
              <Pagination
                page={page}
                setPage={setPage}
                pageCount={pageCount}
                total={total}
                start={start}
                end={end}
                pageSize={pageSize}
                pageSizeOptions={PAGE_SIZE_OPTIONS}
                onPageSizeChange={setPageSize}
                label="notifications"
                alwaysShow
              />
            </>
          ) : (
            <div className={styles.state}>
              <Empty
                icon={<Bell size={23} />}
                title="No notifications found"
                description="Try another search or filter. New notices for your account will appear here."
              />
            </div>
          )}
        </section>
      </div>

      {notificationId && (
        <RightDrawer
          open={!!notificationId}
          title="Notification Details"
          icon={<Bell size={19} />}
          onClose={closeDetail}
          onBeforeClose={() => !detailBusy}
          footer={detail && (
            <>
              <button
                className="btn ghost"
                type="button"
                disabled={busyId === detail.notification_id}
                onClick={() => changeRead(detail, !detail.read_at)}
              >
                {detail.read_at ? <MailOpen size={15} /> : <CircleCheck size={15} />}
                {detail.read_at ? "Mark as Unread" : "Mark as Read"}
              </button>
              {detailLink ? (
                <button
                  className="btn primary"
                  type="button"
                  disabled={detailBusy}
                  onClick={() => { if (!detailBusy) navigate(detailLink); }}
                >
                  Open related page <ArrowRight size={15} />
                </button>
              ) : (
                <button className="btn ghost" type="button" disabled={detailBusy} onClick={requestCloseDetail}>Close</button>
              )}
            </>
          )}
        >
          {detailError && (
              <div className={styles.detailError}>
                <ErrorBanner message={detailError} />
                <button className="btn secondary sm" type="button" onClick={() => setDetailAttempt((attempt) => attempt + 1)}>
                  Retry
                </button>
                <button className="btn ghost sm" type="button" disabled={detailBusy} onClick={requestCloseDetail}>Close</button>
              </div>
            )}
            {!detail && !detailError && <div className={styles.state}><Spinner /></div>}
            {detail && (
            <div className={styles.detailBody}>
              <div className={styles.detailHero}>
                <span className={styles.detailHeroIcon} data-category={categoryKey(detail)}>
                  <DetailIcon size={26} aria-hidden="true" />
                </span>
                <div className={styles.detailHeroCopy}>
                  <h3>{detail.title || "Untitled notification"}</h3>
                  <div className={styles.detailTags}>
                    <span className={styles.categoryPill} data-category={categoryKey(detail)}>
                      {titleCase(categoryKey(detail))}
                    </span>
                    <span className={styles.detailStatus} data-read={Boolean(detail.read_at)}>
                      {detail.read_at
                        ? <CircleCheck size={14} aria-hidden="true" />
                        : <span className={styles.statusDot} aria-hidden="true" />}
                      {detail.read_at ? "Read" : "Unread"}
                    </span>
                  </div>
                </div>
              </div>

              <p className={styles.detailReceived}>
                <CalendarDays size={15} aria-hidden="true" />
                Received on {formatDateTime(detail.created_at)}
              </p>

              <section className={styles.messageCard}>
                <h4>Message</h4>
                <p>{plainText(detail.message) || "This notification has no message."}</p>
              </section>

              <section className={styles.infoGrid} aria-label="Notification information">
                <div className={styles.infoCard}>
                  <span>Priority</span>
                  <strong>
                    <span className={styles.priorityPill} data-priority={detailPriority.tone}>
                      {detailPriority.label}
                    </span>
                  </strong>
                </div>
                <div className={styles.infoCard}>
                  <span>Related module</span>
                  <strong><DetailIcon size={15} aria-hidden="true" />{titleCase(moduleKey(detail))}</strong>
                </div>
                <div className={styles.infoCard}>
                  <span>Category</span>
                  <strong>{titleCase(categoryKey(detail))}</strong>
                </div>
                {detail.source_type && (
                  <div className={styles.infoCard}>
                    <span>Source</span>
                    <strong>{titleCase(detail.source_type)}</strong>
                  </div>
                )}
              </section>

              <div className={styles.detailNote}>
                  <Pill tone="mute">Read state is per teacher</Pill>
                  <p>Sender details and attachments are not recorded for this notification type.</p>
                </div>
              </div>
            )}
          </RightDrawer>
        )}
    </TeacherShell>
  );
}
