import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Bell, CalendarDays, CheckCheck, CircleCheck, FileText, MailOpen, RotateCcw, Search } from "lucide-react";
import TeacherShell, { useTeacherNotifications } from "../../components/layout/TeacherShell";
import PageHeader from "../../components/ui/PageHeader";
import Pagination from "../../components/ui/Pagination";
import SideDrawer from "../../components/ui/SideDrawer";
import { Empty, ErrorBanner, Pill, Spinner } from "../../components/ui/Primitives";
import { useApi } from "../../hooks/useApi";
import { useToast } from "../../context/ToastContext";
import * as communicationApi from "../../api/communication";
import { apiErrorMessage } from "../../api/client";
import { asArray, formatDateTime } from "../../utils/teacherPortal";
import styles from "./TeacherNotifications.module.css";

const PAGE_SIZE = 10;
const DEFAULT_FILTERS = { search: "", category: "", read_status: "", date_from: "", date_to: "" };

function toneForPriority(priority) {
  if (priority === "urgent" || priority === "high") return "warn";
  if (priority === "low") return "mute";
  return "ok";
}

function titleCase(value) {
  return String(value || "general").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function moduleLabel(item) {
  const module = item?.source_module || item?.source_type;
  return module ? titleCase(module) : "General";
}

function isKnownTeacherLink(value) {
  return ["/teacher/academics/attendance", "/teacher/academics/marks", "/teacher/gallery"].includes(value);
}

export default function TeacherNotifications() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const toast = useToast();
  const { unreadCount, refreshUnreadCount } = useTeacherNotifications();
  const initialStatus = ["read", "unread"].includes(params.get("status")) ? params.get("status") : "";
  const [filters, setFilters] = useState(() => ({ ...DEFAULT_FILTERS, read_status: initialStatus }));
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState("newest");
  const [busyId, setBusyId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const query = useMemo(() => ({
    page,
    page_size: PAGE_SIZE,
    sort,
    ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== "" && value != null)),
  }), [filters, page, sort]);
  const { data: result, loading, error, refetch } = useApi(
    () => communicationApi.teacherNotifications(query), [query], { clearOnChange: true }
  );
  const { data: summary } = useApi(
    () => communicationApi.teacherNotifications({ page: 1, page_size: 1 }), []
  );
  const { data: categoryPage } = useApi(
    () => communicationApi.teacherNotifications({ page: 1, page_size: 100, sort: "newest" }), []
  );

  const items = asArray(result?.items);
  const categories = [...new Set(asArray(categoryPage?.items).map((item) => item.category).filter(Boolean))].sort();
  const allTotal = Number(summary?.total) || 0;
  const readCount = Math.max(0, allTotal - unreadCount);
  const notificationId = params.get("notification");

  useEffect(() => {
    if (!notificationId) {
      setDetail(null);
      return undefined;
    }
    let active = true;
    setDetailLoading(true);
    communicationApi.teacherNotificationDetail(notificationId)
      .then((value) => { if (active) setDetail(value); })
      .catch((requestError) => { if (active) toast(apiErrorMessage(requestError)); })
      .finally(() => { if (active) setDetailLoading(false); });
    return () => { active = false; };
  }, [notificationId, toast]);

  const refresh = useCallback(() => {
    refetch();
    refreshUnreadCount?.();
  }, [refetch, refreshUnreadCount]);

  function updateFilter(key, value) {
    setPage(1);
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

  function commitSearch() {
    updateFilter("search", searchInput.trim());
  }

  function resetFilters() {
    setSearchInput("");
    setPage(1);
    setFilters(DEFAULT_FILTERS);
    setParams((current) => { const next = new URLSearchParams(current); next.delete("status"); return next; });
  }

  function openDetail(item) {
    setDetail(item);
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set("notification", item.notification_id);
      return next;
    });
  }

  function closeDetail() {
    setDetail(null);
    setParams((current) => { const next = new URLSearchParams(current); next.delete("notification"); return next; });
  }

  async function changeRead(item, read) {
    setBusyId(item.notification_id);
    try {
      const updated = read
        ? await communicationApi.markTeacherNotificationRead(item.notification_id)
        : await communicationApi.markTeacherNotificationUnread(item.notification_id);
      if (detail?.notification_id === item.notification_id) setDetail(updated);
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
      if (detail && !detail.read_at) setDetail({ ...detail, read_at: new Date().toISOString() });
      refresh();
      toast("All notifications marked as read");
    } catch (requestError) {
      toast(apiErrorMessage(requestError));
    } finally {
      setMarkingAll(false);
    }
  }

  const pageCount = Math.max(1, Number(result?.total_pages) || 1);
  const total = Number(result?.total) || 0;
  const start = total ? (page - 1) * PAGE_SIZE : 0;
  const end = Math.min(page * PAGE_SIZE, total);

  return (
    <TeacherShell>
      <div className={styles.page}>
        <PageHeader
          title="Notifications Inbox"
          subtitle="School updates addressed to your teacher account."
          icon={<Bell size={24} aria-hidden="true" />}
          badge={unreadCount ? `${unreadCount} unread` : "All caught up"}
          action={unreadCount ? <button className="btn primary" type="button" onClick={markAllRead} disabled={markingAll}><CheckCheck size={16} /> {markingAll ? "Marking…" : "Mark all as read"}</button> : null}
        />
        <ErrorBanner message={error} />

        <section className={styles.summary} aria-label="Notification summary">
          <div data-tone="blue"><span className={styles.summaryIcon}><Bell size={20} /></span><span><small>Total notifications</small><strong>{summary ? allTotal : "—"}</strong></span></div>
          <div data-tone="amber"><span className={styles.summaryIcon}><MailOpen size={20} /></span><span><small>Unread</small><strong>{unreadCount}</strong></span></div>
          <div data-tone="green"><span className={styles.summaryIcon}><CircleCheck size={20} /></span><span><small>Read</small><strong>{summary ? readCount : "—"}</strong></span></div>
        </section>

        <div className={styles.statusTabs} role="tablist" aria-label="Read status">
          {[["", "All", allTotal], ["unread", "Unread", unreadCount], ["read", "Read", readCount]].map(([value, label, count]) => (
            <button key={value || "all"} type="button" role="tab" aria-selected={filters.read_status === value} className={filters.read_status === value ? styles.selectedTab : ""} onClick={() => updateFilter("read_status", value)}>
              {label}<span>{count}</span>
            </button>
          ))}
        </div>

        <section className={styles.filters} aria-label="Filter notifications">
          <label className={styles.searchField}><Search size={17} aria-hidden="true" /><input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") commitSearch(); }} placeholder="Search title or message" aria-label="Search notifications" /></label>
          <label><span>Category</span><select value={filters.category} onChange={(event) => updateFilter("category", event.target.value)}><option value="">All categories</option>{categories.map((category) => <option key={category} value={category}>{titleCase(category)}</option>)}</select></label>
          <label><span>From</span><input type="date" value={filters.date_from} onChange={(event) => updateFilter("date_from", event.target.value)} /></label>
          <label><span>To</span><input type="date" value={filters.date_to} onChange={(event) => updateFilter("date_to", event.target.value)} /></label>
          <button className="btn ghost sm" type="button" onClick={commitSearch}>Search</button>
          <button className="btn ghost sm" type="button" onClick={resetFilters}>Reset</button>
        </section>

        <section className={styles.inbox}>
          <header className={styles.inboxHeader}>
            <div><h2>Your notifications</h2><span>{total} matching notices</span></div>
            <label className={styles.sortField}><span>Sort</span><select value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></label>
          </header>
          {loading ? <div className={styles.loading}><Spinner /></div> : items.length ? (
            <>
              <div className={styles.notificationList}>
                {items.map((item) => (
                  <article key={item.notification_id} className={`${styles.notificationRow} ${!item.read_at ? styles.unread : ""}`}>
                    <span className={styles.rowIcon}><Bell size={18} aria-hidden="true" /></span>
                    <button className={styles.rowMain} type="button" onClick={() => openDetail(item)}>
                      <span className={styles.rowTitle}>{item.title}</span>
                      <span className={styles.rowMessage}>{item.message}</span>
                      <span className={styles.rowMeta}><span>{titleCase(item.category)}</span><span><CalendarDays size={13} /> {formatDateTime(item.created_at)}</span><span>{moduleLabel(item)}</span></span>
                    </button>
                    <div className={styles.rowStatus}>
                      <Pill tone={toneForPriority(item.priority)}>{titleCase(item.priority)}</Pill>
                      <Pill tone={item.read_at ? "mute" : "ok"}>{item.read_at ? "Read" : "Unread"}</Pill>
                    </div>
                    <div className={styles.rowActions}>
                      <button className="btn secondary sm" type="button" onClick={() => openDetail(item)}>Open</button>
                      <button className="btn ghost sm" type="button" disabled={busyId === item.notification_id} onClick={() => changeRead(item, !item.read_at)} aria-label={item.read_at ? "Mark as unread" : "Mark as read"}>
                        {item.read_at ? <RotateCcw size={15} /> : <MailOpen size={15} />}{item.read_at ? "Unread" : "Read"}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
              <Pagination page={page} setPage={setPage} pageCount={pageCount} total={total} start={start} end={end} pageSize={PAGE_SIZE} label="notifications" />
            </>
          ) : (
            <div className={styles.empty}><Empty icon={<Bell size={23} />} title="No notifications found" description="Try another search or filter. New notices for your account will appear here." /></div>
          )}
        </section>
      </div>

      {notificationId && (
        <SideDrawer
          title="Notification details"
          subtitle={detail?.category ? titleCase(detail.category) : undefined}
          icon={<Bell size={19} />}
          onClose={closeDetail}
          footer={detail && (
            <>
              <button className="btn secondary" type="button" onClick={closeDetail}>Close</button>
              <button className="btn ghost" type="button" disabled={busyId === detail.notification_id} onClick={() => changeRead(detail, !detail.read_at)}>
                {detail.read_at ? <RotateCcw size={15} /> : <MailOpen size={15} />}{detail.read_at ? "Mark unread" : "Mark read"}
              </button>
              {isKnownTeacherLink(detail.deep_link) && <button className="btn primary" type="button" onClick={() => navigate(detail.deep_link)}><FileText size={15} /> Open related page</button>}
            </>
          )}
        >
          {detailLoading || !detail ? <div className={styles.loading}><Spinner /></div> : (
            <div className={styles.detailBody}>
              <div className={styles.detailHeading}><h3>{detail.title}</h3><Pill tone={detail.read_at ? "mute" : "ok"}>{detail.read_at ? "Read" : "Unread"}</Pill></div>
              <div className={styles.detailMeta}><span><CalendarDays size={15} /> Received {formatDateTime(detail.created_at)}</span><Pill tone={toneForPriority(detail.priority)}>{titleCase(detail.priority)}</Pill></div>
              <section className={styles.detailMessage}><h4>Message</h4><p>{detail.message}</p></section>
              <section className={styles.detailInfo}><h4>Notification information</h4><dl><div><dt>Category</dt><dd>{titleCase(detail.category)}</dd></div><div><dt>Related module</dt><dd>{moduleLabel(detail)}</dd></div>{detail.source_type && <div><dt>Source</dt><dd>{titleCase(detail.source_type)}</dd></div>}</dl></section>
              {isKnownTeacherLink(detail.deep_link) && <p className={styles.linkNote}>This notice includes a link to its related page.</p>}
            </div>
          )}
        </SideDrawer>
      )}
    </TeacherShell>
  );
}
