import { useState, useMemo, useCallback, useEffect } from "react";
import AdminShell from "../../components/layout/AdminShell";
import { useAuth } from "../../context/AuthContext";
import { useApi } from "../../hooks/useApi";
import * as notificationsApi from "../../api/notifications";
import { useToast } from "../../context/ToastContext";
import { Spinner, Empty } from "../../components/ui/Primitives";
import Modal from "../../components/ui/Modal";
import { usePagination } from "../../components/ui/Pagination";
import Pagination from "../../components/ui/Pagination";
import PageHeader from "../../components/ui/PageHeader";
import Select from "../../components/ui/Select";
import DatePicker from "../../components/ui/DatePicker";
import FormField from "../../components/ui/FormField";
import {
  RefreshCw,
  Bell,
  Mail,
  CalendarDays,
  Inbox,
  Rocket,
  Banknote,
  Search as SearchIcon,
  Filter,
  X as XIcon,
  Eye,
  CheckCircle,
  AlertCircle,
} from "lucide-react";
import styles from "./AdminNotifications.module.css";

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const CATEGORY_ICONS = {
  General: Bell,
  Dues: Banknote,
  Activation: Rocket,
};
const DEFAULT_CATEGORY_ICON = Mail;

const CATEGORY_PILL_CLASS = {
  General: styles.notifPillGeneral,
  Dues: styles.notifPillDues,
  Activation: styles.notifPillActivation,
};

const formatDateTime = (iso) => {
  if (!iso) return "";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";
  const hours = parsed.getHours();
  const suffix = hours >= 12 ? "PM" : "AM";
  const hour12 = hours % 12 || 12;
  const minutes = String(parsed.getMinutes()).padStart(2, "0");
  return `${parsed.getDate()} ${MONTHS[parsed.getMonth()]} ${parsed.getFullYear()}, ${hour12}:${minutes} ${suffix}`;
};

const isWithinLastNDays = (iso, days) => {
  if (!iso) return false;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return false;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  return parsed >= cutoff;
};

const categoryIconOf = (category) => CATEGORY_ICONS[category] || DEFAULT_CATEGORY_ICON;

const isDetailRead = (notification) =>
  notification.status === "Read" || notification.is_read || notification.read || !!notification.read_at;

const readStatusOf = (notification) => {
  if (notification.status === "Read" || notification.is_read || notification.read || !!notification.read_at) return "Read";
  return "Unread";
};

export default function AdminNotifications() {
  const { user } = useAuth();
  const schoolId = user?.schoolId;

  const { data, loading, error, refetch } = useApi(
    () => notificationsApi.listNotifications(schoolId),
    [schoolId]
  );
  const toast = useToast();

  // Filter state
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [readStatusFilter, setReadStatusFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sort, setSort] = useState("Newest first");
  const [pageSize, setPageSize] = useState(10);

  // Detail modal state
  const [detail, setDetail] = useState(null);

  const allData = data || [];

  const totalCount = allData.length;
  const unreadCount = allData.filter((n) => readStatusOf(n) === "Unread").length;
  const readCount = allData.filter((n) => readStatusOf(n) === "Read").length;
  const recentCount = allData.filter((n) => {
    const ts = n.created_at || n.createdAt || n.sent_at || n.timestamp || n.date || null;
    return isWithinLastNDays(ts, 7);
  }).length;

  const activeFilters = useMemo(() => {
    let count = 0;
    if (search.trim()) count += 1;
    if (categoryFilter) count += 1;
    if (readStatusFilter) count += 1;
    if (fromDate) count += 1;
    if (toDate) count += 1;
    return count;
  }, [search, categoryFilter, readStatusFilter, fromDate, toDate]);

  const filtered = useMemo(() => {
    const list = allData.filter((n) => {
      const ts = n.created_at || n.createdAt || n.sent_at || n.timestamp || n.date || null;
      const query = search.trim().toLowerCase();
      const haystack = `${(n.title || n.type || "")} ${n.message || ""}`.toLowerCase();
      if (query && !haystack.includes(query)) return false;
      if (categoryFilter && n.type !== categoryFilter) return false;
      if (readStatusFilter) {
        const rowStatus = readStatusOf(n);
        if (rowStatus !== readStatusFilter) return false;
      }
      if (fromDate && ts && ts < fromDate) return false;
      if (toDate && ts && ts > toDate) return false;
      return true;
    });
    list.sort((left, right) => {
      const leftTs = left.created_at || left.createdAt || left.sent_at || left.timestamp || left.date || null;
      const rightTs = right.created_at || right.createdAt || right.sent_at || right.timestamp || right.date || null;
      const leftTime = leftTs ? new Date(leftTs).getTime() : 0;
      const rightTime = rightTs ? new Date(rightTs).getTime() : 0;
      return sort === "Oldest first" ? leftTime - rightTime : rightTime - leftTime;
    });
    return list;
  }, [allData, search, categoryFilter, readStatusFilter, fromDate, toDate, sort]);

  const pager = usePagination(filtered, pageSize);

  // Reset to page 1 when search or filters change.
  useEffect(() => {
    pager.setPage(1);
  }, [search, categoryFilter, readStatusFilter, fromDate, toDate, sort, pageSize, pager.setPage]);

  // --- filter actions ---
  const clearFilters = useCallback(() => {
    setSearch("");
    setCategoryFilter("");
    setReadStatusFilter("");
    setFromDate("");
    setToDate("");
    setSort("Newest first");
  }, []);

  const applyFilters = useCallback(() => {
    toast(activeFilters > 0 ? "Filters applied" : "Showing all notifications");
  }, [activeFilters, toast]);

  // --- mark all as read ---
  const handleMarkAllRead = useCallback(async () => {
    const unread = allData.filter((n) => readStatusOf(n) === "Unread");
    if (unread.length === 0) {
      toast("No unread notifications");
      return;
    }
    let failed = 0;
    for (const n of unread) {
      try {
        await notificationsApi.markRead(n.notification_id);
      } catch {
        failed += 1;
      }
    }
    refetch();
    if (failed === 0) toast(`Marked ${unread.length} notification${unread.length === 1 ? "" : "s"} as read`);
    else toast(`${unread.length - failed} marked as read, ${failed} could not be updated`);
  }, [allData, refetch, toast]);

  // --- detail modal ---
  function openDetail(notification) {
    setDetail(notification);
  }
  function closeDetail() {
    setDetail(null);
  }

  // Lock page scroll and close on Escape key when drawer is open
  useEffect(() => {
    if (!detail) return undefined;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => {
      if (event.key === "Escape") closeDetail();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [detail]);

  // --- pagination renderer ---
  const renderPagination = (p) => {
    const { pageCount } = p;
    if (!pageCount || pageCount <= 1) return null;
    return (
      <div className={styles.notifPagination}>
        <Pagination {...p} pageSizeOptions={[5, 10, 20, 50]} onPageSizeChange={setPageSize} />
      </div>
    );
  };

  // --- header actions ---
  const headerAction = (
    <div className={styles.headerActions}>
      <button
        className="btn primary sm"
        type="button"
        onClick={refetch}
        disabled={loading}
        aria-label="Refresh notifications"
        title="Refresh"
      >
        <RefreshCw size={15} aria-hidden="true" />
        <span>Refresh</span>
      </button>
      <button
        className="btn primary sm"
        type="button"
        onClick={handleMarkAllRead}
        disabled={loading || unreadCount === 0}
        aria-label="Mark all notifications as read"
        title="Mark All as Read"
      >
        <CheckCircle size={15} aria-hidden="true" />
        <span>Mark All as Read</span>
      </button>
    </div>
  );

  if (loading) {
    return (
      <AdminShell>
        <PageHeader
          title="Notifications"
          subtitle="Manage announcements and notifications sent by Master Admin regarding dues, activation and school updates."
          action={headerAction}
        />
        <Spinner label="Loading notifications…" />
      </AdminShell>
    );
  }

  if (error) {
    return (
      <AdminShell>
        <PageHeader
          title="Notifications"
          subtitle="Manage announcements and notifications sent by Master Admin regarding dues, activation and school updates."
          action={headerAction}
        />
        <div className={styles.retryCard} role="alert">
          <AlertCircle size={24} aria-hidden="true" />
          <div>
            <strong>Could not load notifications</strong>
            <p>{error}</p>
          </div>
          <button className="btn primary sm" type="button" onClick={refetch} aria-label="Retry">
            <RefreshCw size={14} aria-hidden="true" /> Retry
          </button>
        </div>
      </AdminShell>
    );
  }

  return (
    <AdminShell>
      <PageHeader
        title="Notifications"
        subtitle="Manage announcements and notifications sent by Master Admin regarding dues, activation and school updates."
        action={headerAction}
      />

      {/* Summary cards */}
      <div className={styles.notifSummaryGrid}>
        <button
          className={`${styles.notifSummaryCard} ${styles.notifCardTotal}`}
          type="button"
          onClick={clearFilters}
          aria-label={`Total notifications (${totalCount})`}
        >
          <span className={styles.notifSummaryIcon}><Bell size={22} strokeWidth={2} /></span>
          <span className={styles.notifSummaryBody}>
            <span className={styles.notifSummaryLabel}>Total Notifications</span>
            <span className={styles.notifSummaryValue}>{totalCount}</span>
            <span className={styles.notifSummarySub}>All notifications in the portal</span>
          </span>
        </button>
        <button
          className={`${styles.notifSummaryCard} ${styles.notifCardUnread}`}
          type="button"
          onClick={() => { setReadStatusFilter("Unread"); setCategoryFilter(""); setSearch(""); }}
          aria-label={`Unread notifications (${unreadCount})`}
        >
          <span className={styles.notifSummaryIcon}><Mail size={22} strokeWidth={2} /></span>
          <span className={styles.notifSummaryBody}>
            <span className={styles.notifSummaryLabel}>Unread</span>
            <span className={styles.notifSummaryValue}>{unreadCount}</span>
            <span className={styles.notifSummarySub}>Pending to be read</span>
          </span>
        </button>
        <button
          className={`${styles.notifSummaryCard} ${styles.notifCardRead}`}
          type="button"
          onClick={() => { setReadStatusFilter("Read"); setCategoryFilter(""); setSearch(""); }}
          aria-label={`Read notifications (${readCount})`}
        >
          <span className={styles.notifSummaryIcon}><Inbox size={22} strokeWidth={2} /></span>
          <span className={styles.notifSummaryBody}>
            <span className={styles.notifSummaryLabel}>Read</span>
            <span className={styles.notifSummaryValue}>{readCount}</span>
            <span className={styles.notifSummarySub}>Already read notifications</span>
          </span>
        </button>
        <button
          className={`${styles.notifSummaryCard} ${styles.notifCardRecent}`}
          type="button"
          onClick={() => { setReadStatusFilter(""); setCategoryFilter(""); setSearch(""); }}
          aria-label={`Recent notifications (${recentCount})`}
        >
          <span className={styles.notifSummaryIcon}><CalendarDays size={22} strokeWidth={2} /></span>
          <span className={styles.notifSummaryBody}>
            <span className={styles.notifSummaryLabel}>Recent</span>
            <span className={styles.notifSummaryValue}>{recentCount}</span>
            <span className={styles.notifSummarySub}>Notifications in last 7 days</span>
          </span>
        </button>
      </div>

      {/* Filter toolbar */}
      <div className={`${styles.notifFilterCard} card`}>
        <div className={styles.notifFilterRow}>
          <div className={styles.notifFilterCol}>
            <FormField label="Search by title or message">
              <span className={styles.notifSearchWrap}>
                <SearchIcon size={16} aria-hidden="true" />
                <input
                  className={`${styles.notifFilterInput} ${styles.notifSearchInput}`}
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search by title or message..."
                  aria-label="Search notifications"
                />
              </span>
            </FormField>
          </div>
          <div className={styles.notifFilterCol}>
            <FormField label="Category">
              <Select
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
                aria-label="Category"
              >
                <option value="">All Categories</option>
                <option value="General">General</option>
                <option value="Dues">Dues</option>
                <option value="Activation">Activation</option>
              </Select>
            </FormField>
          </div>
          <div className={styles.notifFilterCol}>
            <FormField label="Read Status">
              <Select
                value={readStatusFilter}
                onChange={(event) => setReadStatusFilter(event.target.value)}
                aria-label="Read status"
              >
                <option value="">All</option>
                <option value="Read">Read</option>
                <option value="Unread">Unread</option>
              </Select>
            </FormField>
          </div>
          <div className={styles.notifFilterCol}>
            <FormField label="From Date">
              <DatePicker
                className={styles.notifFilterInput}
                type="date"
                value={fromDate}
                onChange={(event) => setFromDate(event.target.value)}
                aria-label="From date"
              />
            </FormField>
          </div>
          <div className={styles.notifFilterCol}>
            <FormField label="To Date">
              <DatePicker
                className={styles.notifFilterInput}
                type="date"
                value={toDate}
                onChange={(event) => setToDate(event.target.value)}
                aria-label="To date"
              />
            </FormField>
          </div>
          <div className={styles.notifFilterCol}>
            <FormField label="Sort By">
              <Select
                value={sort}
                onChange={(event) => setSort(event.target.value)}
                aria-label="Sort by"
              >
                <option value="Newest first">Newest First</option>
                <option value="Oldest first">Oldest First</option>
              </Select>
            </FormField>
          </div>
          <div className={styles.notifFilterActions}>
            <button className="btn primary sm" type="button" onClick={applyFilters}>
              <Filter size={15} aria-hidden="true" />
              <span>Apply Filters</span>
            </button>
            <button className="btn ghost sm" type="button" onClick={clearFilters}>
              <XIcon size={15} aria-hidden="true" />
              <span>Clear Filters</span>
            </button>
          </div>
        </div>
        {activeFilters > 0 && (
          <span className={styles.notifActiveFilters}>
            <SearchIcon size={14} aria-hidden="true" />
            {activeFilters} active filter{activeFilters > 1 ? "s" : ""}
          </span>
        )}
      </div>

      {/* Notification list */}
      <div className={styles.notifListCard}>
        <table className={`${styles.notifListTable} data-table`}>
          <colgroup>
            <col className={styles.notifColNotification} />
            <col className={styles.notifColCategory} />
            <col className={styles.notifColSender} />
            <col className={styles.notifColDate} />
            <col className={styles.notifColStatus} />
            <col className={styles.notifColActions} />
          </colgroup>
          <thead>
            <tr>
              <th className={styles.notifColNotification}>NOTIFICATION</th>
              <th className={styles.notifColCategory}>CATEGORY</th>
              <th className={styles.notifColSender}>SENDER</th>
              <th className={styles.notifColDate}>DATE &amp; TIME</th>
              <th className={styles.notifColStatus}>STATUS</th>
              <th className={styles.notifColActions}>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {pager.pageItems.length ? (
              pager.pageItems.map((n) => {
                const isRead = readStatusOf(n) === "Read";
                const isUnread = !isRead;
                const Icon = categoryIconOf(n.type);
                const pillClass = CATEGORY_PILL_CLASS[n.type] || styles.notifPillOther;
                const rowClass = isUnread ? styles.notifRowUnread : "";
                const statusClass = isRead ? styles.notifStatusRead : styles.notifStatusUnread;
                const statusText = isRead ? "Read" : "Unread";
                const displayTitle = n.message || n.title || n.type || "Untitled notification";
                const timestamp = n.sent_at || n.created_at || n.createdAt || n.timestamp || n.date || null;
                return (
                  <tr
                    key={n.notification_id}
                    className={`${styles.notificationTableRow} ${rowClass}`}
                    onClick={() => openDetail(n)}
                    role="button"
                    tabIndex={-1}
                    aria-label={`View details: ${displayTitle}`}
                  >
                    <td className={styles.notifColNotification}>
                      <div className={styles.notificationCellContent}>
                        <span className={`${styles.notifIcon} ${isUnread ? styles.notifIconUnread : ""}`} aria-hidden="true">
                          {isUnread && <span className={styles.unreadDot} />}
                          <Icon size={16} strokeWidth={2} />
                        </span>
                        <div className={styles.notifBody}>
                          <span className={`${styles.notifTitle} ${isUnread ? styles.notifTitleUnread : ""}`}>
                            {displayTitle}
                          </span>
                          {n.message && (
                            <span className={styles.notifMessage}>{n.message}</span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className={styles.notifColCategory}>
                      <span className={`${styles.notifPill} ${pillClass}`}>{n.type || "General"}</span>
                    </td>
                    <td className={styles.notifColSender}>
                      <span className={styles.notifSender}>{n.sender || "Master Admin"}</span>
                    </td>
                    <td className={styles.notifColDate}>
                      <span className={styles.notifDateTime}>
                        {timestamp ? formatDateTime(timestamp) : "—"}
                      </span>
                    </td>
                    <td className={styles.notifColStatus}>
                      <span className={`${styles.notifReadStatus} ${statusClass}`}>
                        {statusText}
                      </span>
                    </td>
                    <td className={styles.notifColActions}>
                      <button
                        className={`${styles.notifViewBtn} btn ghost sm`}
                        type="button"
                        onClick={(event) => { event.stopPropagation(); openDetail(n); }}
                        aria-label={`View details for ${displayTitle}`}
                      >
                        <Eye size={14} aria-hidden="true" />
                        <span>View Details</span>
                      </button>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={6}>
                  <Empty>No notifications match your search or filters.</Empty>
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {renderPagination(pager)}
      </div>

      {/* Notification detail modal */}
      {detail && <NotificationDetail detail={detail} onClose={closeDetail} />}
    </AdminShell>
  );
}

function NotificationDetail({ detail, onClose }) {
  const DetailIcon = categoryIconOf(detail.type);
  return (
    <>
      <div className={styles.drawerBackdrop} onClick={onClose} aria-hidden="true" />
      <aside
        className={styles.drawer}
        role="dialog"
        aria-modal="true"
        aria-labelledby="notification-detail-title"
      >
        <div className={styles.drawerTop}>
          <div>
            <h2 id="notification-detail-title" className={styles.drawerTitle}>
              Notification Details
            </h2>
            <p className={styles.drawerSubtitle}>
              View details regarding this announcement or notification.
            </p>
          </div>
          <button
            className={styles.closeButton}
            type="button"
            onClick={onClose}
            aria-label="Close notification details"
          >
            <XIcon size={18} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.drawerBody}>
          <div className={styles.notifDetailBody}>
            <div className={styles.notifDetailRow}>
              <span className={`${styles.notifIcon}`} aria-hidden="true">
                <DetailIcon size={24} strokeWidth={2} />
              </span>
              <div className={styles.notifDetailInfo}>
                <div className={styles.notifDetailName}>
                  {detail.message || detail.title || detail.type || "Untitled notification"}
                </div>
                <div className={styles.notifDetailSub}>
                  <span className={`${styles.notifPill} ${CATEGORY_PILL_CLASS[detail.type] || styles.notifPillOther}`}>
                    {detail.type || "General"}
                  </span>
                  {" · "}
                  <span>{detail.sender || "Master Admin"}</span>
                </div>
              </div>
            </div>
            <div className={styles.notifDetailRow}>
              <strong className={styles.notifDetailLabel}>Message</strong>
              <span className={styles.notifDetailValue}>{detail.message || "—"}</span>
            </div>
            <div className={styles.notifDetailRow}>
              <strong className={styles.notifDetailLabel}>Category</strong>
              <span className={styles.notifDetailValue}>{detail.type || "General"}</span>
            </div>
            <div className={styles.notifDetailRow}>
              <strong className={styles.notifDetailLabel}>Sender</strong>
              <span className={styles.notifDetailValue}>{detail.sender || "Master Admin"}</span>
            </div>
            <div className={styles.notifDetailRow}>
              <strong className={styles.notifDetailLabel}>Created</strong>
              <span className={styles.notifDetailValue}>
                {detail.sent_at || detail.created_at || detail.createdAt || detail.timestamp || detail.date
                  ? formatDateTime(detail.sent_at || detail.created_at || detail.createdAt || detail.timestamp || detail.date)
                  : "—"}
              </span>
            </div>
            <div className={styles.notifDetailRow}>
              <strong className={styles.notifDetailLabel}>Status</strong>
              <span className={styles.notifDetailValue}>
                <span className={`${styles.notifPill} ${isDetailRead(detail) ? styles.notifStatusRead : styles.notifStatusUnread}`}>
                  {isDetailRead(detail) ? "Read" : "Unread"}
                </span>
              </span>
            </div>
          </div>
        </div>

        <div className={styles.drawerFooter}>
          <button className="btn primary" type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </aside>
    </>
  );
}
