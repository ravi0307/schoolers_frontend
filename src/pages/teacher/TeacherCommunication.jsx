import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Bell,
  CircleCheck,
  FileText,
  Megaphone,
  Send,
} from "lucide-react";
import TeacherShell, { useTeacherNotifications } from "../../components/layout/TeacherShell";
import PageHeader from "../../components/ui/PageHeader";
import { Empty, ErrorBanner, Pill, Spinner } from "../../components/ui/Primitives";
import { useApi } from "../../hooks/useApi";
import { useAuth } from "../../context/AuthContext";
import * as communicationApi from "../../api/communication";
import { asArray, formatDateTime } from "../../utils/teacherPortal";
import { isOwnBroadcast } from "../../utils/broadcastAuthor";
import styles from "./TeacherCommunication.module.css";

function statusTone(status) {
  if (status === "published") return "ok";
  if (status === "draft") return "warn";
  return "mute";
}

export default function TeacherCommunication() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { unreadCount } = useTeacherNotifications();
  const { data: broadcastRows, loading: broadcastsLoading, error: broadcastsError } = useApi(
    () => communicationApi.listBroadcasts(), []
  );
  const { data: notificationPage, loading: notificationsLoading, error: notificationsError } = useApi(
    () => communicationApi.teacherNotifications({ page: 1, page_size: 5, sort: "newest" }), []
  );

  const myBroadcasts = useMemo(
    () => asArray(broadcastRows).filter((broadcast) => isOwnBroadcast(broadcast, user)),
    [broadcastRows, user]
  );
  const published = myBroadcasts.filter((broadcast) => broadcast.publication_status === "published");
  const drafts = myBroadcasts.filter((broadcast) => broadcast.publication_status === "draft");
  const recentBroadcasts = [...myBroadcasts]
    .sort((left, right) => new Date(right.created_at || 0) - new Date(left.created_at || 0))
    .slice(0, 5);
  const notifications = asArray(notificationPage?.items);

  const cards = [
    { label: "My broadcasts", value: myBroadcasts.length, icon: Megaphone, tone: "blue", to: "/teacher/broadcasts" },
    { label: "Published", value: published.length, icon: CircleCheck, tone: "green", to: "/teacher/broadcasts?tab=sent" },
    { label: "Drafts", value: drafts.length, icon: FileText, tone: "amber", to: "/teacher/broadcasts?tab=drafts" },
    { label: "Notifications", value: notificationPage?.total ?? "—", icon: Bell, tone: "purple", to: "/teacher/notifications" },
    { label: "Unread notifications", value: unreadCount, icon: Bell, tone: "red", to: "/teacher/notifications?status=unread" },
  ];

  return (
    <TeacherShell>
      <div className={styles.page}>
        <PageHeader
          title="Communication & Notifications"
          subtitle="Manage your broadcasts and stay up to date with school notices."
          icon={<Megaphone size={25} aria-hidden="true" />}
          action={(
            <div className={styles.headerActions}>
              <button className="btn primary" type="button" onClick={() => navigate("/teacher/broadcast")}>
                <Send size={16} aria-hidden="true" /> Create Broadcast
              </button>
              <button className="btn secondary" type="button" onClick={() => navigate("/teacher/broadcasts")}>
                Sent & Drafts
              </button>
              <button className="btn secondary" type="button" onClick={() => navigate("/teacher/notifications")}>
                <Bell size={16} aria-hidden="true" /> Notifications
              </button>
            </div>
          )}
        />

        <ErrorBanner message={broadcastsError || notificationsError} />

        <section className={styles.summaryGrid} aria-label="Communication summary">
          {cards.map(({ label, value, icon: Icon, tone, to }) => (
            <button key={label} className={styles.summaryCard} data-tone={tone} type="button" onClick={() => navigate(to)}>
              <span className={styles.summaryIcon}><Icon size={21} aria-hidden="true" /></span>
              <span className={styles.summaryText}>
                <span className={styles.summaryLabel}>{label}</span>
                <strong className={styles.summaryValue}>{broadcastsLoading && label !== "Notifications" && label !== "Unread notifications" ? "—" : value}</strong>
              </span>
              <ArrowRight className={styles.summaryArrow} size={17} aria-hidden="true" />
            </button>
          ))}
        </section>

        <div className={styles.contentGrid}>
          <section className={styles.panel}>
            <header className={styles.panelHeader}>
              <div>
                <h2>Recent broadcasts</h2>
                <p>Your latest authored announcements</p>
              </div>
              <button className={styles.textAction} type="button" onClick={() => navigate("/teacher/broadcasts")}>
                View all <ArrowRight size={15} aria-hidden="true" />
              </button>
            </header>
            {broadcastsLoading ? <div className={styles.state}><Spinner /></div> : recentBroadcasts.length ? (
              <div className={styles.list}>
                {recentBroadcasts.map((broadcast) => (
                  <button
                    className={styles.broadcastRow}
                    key={broadcast.broadcast_id}
                    type="button"
                    onClick={() => navigate(`/teacher/broadcasts?broadcast=${broadcast.broadcast_id}`)}
                  >
                    <span className={styles.rowIcon}><Megaphone size={18} aria-hidden="true" /></span>
                    <span className={styles.rowCopy}>
                      <strong>{broadcast.title || "Untitled broadcast"}</strong>
                      <span>{broadcast.scope === "class" ? `Class audience · #${broadcast.class_id}` : "School-wide audience"} · {formatDateTime(broadcast.created_at)}</span>
                    </span>
                    <Pill tone={statusTone(broadcast.publication_status)}>{broadcast.publication_status || "unknown"}</Pill>
                  </button>
                ))}
              </div>
            ) : (
              <div className={styles.state}>
                <Empty icon={<Megaphone size={22} />} title="No broadcasts yet" description="Create an announcement for a class you teach or your school, when authorized." />
              </div>
            )}
          </section>

          <section className={styles.panel}>
            <header className={styles.panelHeader}>
              <div>
                <h2>Recent notifications</h2>
                <p>Updates addressed to your teacher account</p>
              </div>
              <button className={styles.textAction} type="button" onClick={() => navigate("/teacher/notifications")}>
                View all <ArrowRight size={15} aria-hidden="true" />
              </button>
            </header>
            {notificationsLoading ? <div className={styles.state}><Spinner /></div> : notifications.length ? (
              <div className={styles.list}>
                {notifications.map((item) => (
                  <button
                    className={`${styles.notificationRow} ${!item.read_at ? styles.unread : ""}`}
                    key={item.notification_id}
                    type="button"
                    onClick={() => navigate(`/teacher/notifications?notification=${item.notification_id}`)}
                  >
                    <span className={styles.rowIcon}><Bell size={18} aria-hidden="true" /></span>
                    <span className={styles.rowCopy}>
                      <strong>{item.title}</strong>
                      <span>{item.category} · {formatDateTime(item.created_at)}</span>
                    </span>
                    {!item.read_at && <span className={styles.unreadDot} aria-label="Unread" />}
                  </button>
                ))}
              </div>
            ) : (
              <div className={styles.state}>
                <Empty icon={<Bell size={22} />} title="You're all caught up" description="New notices for your teacher account will appear here." />
              </div>
            )}
          </section>
        </div>
      </div>
    </TeacherShell>
  );
}
