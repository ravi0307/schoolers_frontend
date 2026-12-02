import { useMemo } from "react";
import { Bell } from "lucide-react";
import TeacherShell, { useTeacherNotifications } from "../../components/layout/TeacherShell";
import PageHeader from "../../components/ui/PageHeader";
import { useApi } from "../../hooks/useApi";
import { useAuth } from "../../context/AuthContext";
import { useTeacherContext } from "../../context/TeacherContext";
import * as communicationApi from "../../api/communication";
import { Spinner, ErrorBanner, Pill } from "../../components/ui/Primitives";
import { asArray } from "../../utils/teacherPortal";
import styles from "./TeacherCommunication.module.css";

const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function formatDateForDisplay(dateString) {
  if (!dateString) return "";
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString();
}

export default function TeacherCommunication() {
  const { user } = useAuth();
  const { unreadCount } = useTeacherNotifications();
  const { hasPermission } = useTeacherContext();
  const canSchoolBroadcast = hasPermission("school_broadcast");

  // Stats from API - all broadcasts (includes sent, draft, received)
  const { data: broadcastsData, loading: _broadcastsLoading, error: broadcastsError } = useApi(
    () => communicationApi.listBroadcasts(), []
  );

  // Notification activity (last 24h)
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const { data: recentNotifications, loading: recentLoading } = useApi(
    () => communicationApi.teacherNotifications({
      date_from: yesterday.toISOString().split("T")[0],
      page_size: 50,
      sort: "newest",
    }),
    [],
    { clearOnChange: true }
  );

  // Calculate stats - my broadcasts (sent by this user)
  const myBroadcasts = useMemo(() => {
    if (!broadcastsData) return [];
    const currentUserId = String(user?.userId || "");
    return (broadcastsData || []).filter((item) => {
      const senderId = String(item.sender_user_id || "");
      const senderName = String(item.sender_name || "").trim().toLowerCase();
      const myName = String(user?.name || "").trim().toLowerCase();
      // Match by user ID first (most reliable), fall back to name match
      return (
        (currentUserId && senderId === currentUserId) ||
        (!currentUserId && senderName === myName)
      );
    });
  }, [broadcastsData, user]);

  // Sent broadcasts (published status)
  const sentBroadcasts = useMemo(() => {
    return myBroadcasts.filter((b) => b.publication_status === "published");
  }, [myBroadcasts]);

  // Drafts
  const draftBroadcasts = useMemo(() => {
    return myBroadcasts.filter((b) => b.publication_status === "draft");
  }, [myBroadcasts]);

  // Sent this week (published + within last 7 days)
  const sentThisWeek = useMemo(() => {
    const cutoff = Date.now() - ONE_WEEK_MS;
    return sentBroadcasts.filter((b) => {
      const created = new Date(b.created_at || b.createdAt || 0);
      return created.getTime() >= cutoff;
    });
  }, [sentBroadcasts]);

  // Recent notifications feed
  const recentFeed = useMemo(() => {
    return asArray(recentNotifications?.items).slice(0, 5);
  }, [recentNotifications]);

  const recentCount = useMemo(() => {
    return asArray(recentNotifications?.items).length;
  }, [recentNotifications]);

  return (
    <TeacherShell>
      <PageHeader
        title="Communication"
        subtitle="Broadcasts and notifications"
        action={
          <button className="btn primary" type="button" onClick={() => window.location.href = "/teacher/broadcast"}>
            <Bell size={16} aria-hidden="true" />
            <span>New Broadcast</span>
          </button>
        }
      />

      <ErrorBanner message={broadcastsError} />

      {/* Stats Grid */}
      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <span className={styles.statCardValue}>{unreadCount}</span>
          <span className={styles.statCardLabel}>Unread Notifications</span>
        </div>
        <div className={styles.card}>
          <div className={styles.quickActions}>
            <button
              className="btn primary"
              type="button"
              onClick={() => window.location.href = "/teacher/broadcast"}
            >
              <Bell size={16} aria-hidden="true" />
              <span>New Broadcast</span>
            </button>
            {canSchoolBroadcast && (
              <button
                className="btn secondary"
                type="button"
                onClick={() => window.location.href = "/teacher/notifications"}
              >
                <Bell size={16} aria-hidden="true" />
                <span>My Notifications</span>
              </button>
            )}
            <button
              className="btn secondary"
              type="button"
              onClick={() => window.location.href = "/teacher/broadcasts"}
            >
              <Bell size={16} aria-hidden="true" />
              <span>View Sent Broadcasts</span>
            </button>
          </div>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statCardValue}>{draftBroadcasts.length}</span>
          <span className={styles.statCardLabel}>Drafts</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statCardValue}>{sentThisWeek.length}</span>
          <span className={styles.statCardLabel}>Sent This Week</span>
        </div>
      </div>

      {/* Recent Activity */}
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <h3 className={styles.sectionTitle}>Recent Notifications</h3>
          <button
            type="button"
            className={styles.sectionLink}
            onClick={() => window.location.href = "/teacher/notifications"}
          >
            View all {recentCount} →
          </button>
        </div>

        <div className={styles.feedContainer}>
          {recentLoading ? (
            <div className={styles.feedItem}>
              <Spinner size={16} />
              <span>Loading recent notifications…</span>
            </div>
          ) : recentFeed.length > 0 ? (
            recentFeed.map((item, idx) => (
              <div
                key={item.notification_id || idx}
                className={`${styles.feedItem} ${!item.read_at ? styles.feedItemUnread : ""}`}
              >
                <div className={styles.feedIcon}>
                  <Bell size={16} strokeWidth={1.5} />
                </div>
                <div className={styles.feedContent}>
                  <div className={styles.feedTitle}>{item.title}</div>
                  <div className={styles.feedMeta}>
                    <Pill tone={item.read_at ? "mute" : "ok"}>
                      {item.read_at ? "Read" : "Unread"}
                    </Pill>
                    <span className={styles.feedDate}>{formatDateForDisplay(item.created_at)}</span>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className={styles.feedItem}>
              <Bell size={22} strokeWidth={1.5} className={styles.feedIcon} />
              <span>No recent notifications</span>
            </div>
          )}
        </div>
      </section>
    </TeacherShell>
  );
}