import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Bell,
  CalendarDays,
  ChartNoAxesColumnIncreasing,
  CircleCheck,
  Clock3,
  Eye,
  FileText,
  Flag,
  Info,
  Megaphone,
  MoreHorizontal,
  Plus,
  Send,
  UsersRound,
} from "lucide-react";
import TeacherShell, { useTeacherNotifications } from "../../components/layout/TeacherShell";
import PageHeader from "../../components/ui/PageHeader";
import { Empty, ErrorBanner, Pill, Spinner } from "../../components/ui/Primitives";
import { useApi } from "../../hooks/useApi";
import { useAuth } from "../../context/AuthContext";
import * as communicationApi from "../../api/communication";
import { asArray, formatDateParts } from "../../utils/teacherPortal";
import { isOwnBroadcast } from "../../utils/broadcastAuthor";
import styles from "./TeacherCommunication.module.css";

function statusTone(status) {
  if (status === "published") return "ok";
  if (status === "draft") return "warn";
  return "mute";
}

function statusLabel(status) {
  if (!status) return "Unknown";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function compactDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat(undefined, {
    day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
  }).format(date);
}

function activityTone(category) {
  const key = String(category || "").toLowerCase();
  if (key.includes("exam") || key.includes("mark")) return "purple";
  if (key.includes("event") || key.includes("holiday") || key.includes("gallery")) return "amber";
  if (key.includes("leave") || key.includes("attendance")) return "green";
  return "blue";
}

function categoryIcon(category) {
  const key = String(category || "").toLowerCase();
  if (key.includes("exam") || key.includes("time")) return CalendarDays;
  if (key.includes("mark")) return ChartNoAxesColumnIncreasing;
  if (key.includes("meeting") || key.includes("staff")) return UsersRound;
  if (key.includes("event") || key.includes("quiz")) return Flag;
  if (key.includes("notice") || key.includes("general")) return Info;
  return Bell;
}

function messageSnippet(value, limit = 98) {
  const text = String(value || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}

export default function TeacherCommunication() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { unreadCount } = useTeacherNotifications();
  const { data: broadcastRows, loading: broadcastsLoading, error: broadcastsError } = useApi(
    () => communicationApi.listBroadcasts(), []
  );
  const { data: notificationPage, loading: notificationsLoading, error: notificationsError } = useApi(
    () => communicationApi.teacherNotifications({ page: 1, page_size: 100, sort: "newest" }), []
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
  const now = Date.now();
  const last30Days = now - 30 * 24 * 60 * 60 * 1000;
  const activityCount = [...myBroadcasts, ...notifications].filter((item) => {
    const date = new Date(item.published_at || item.created_at || 0).getTime();
    return date >= last30Days && date <= now;
  }).length;
  const recentActivity = useMemo(() => [
    ...myBroadcasts.map((item) => ({
      id: `broadcast-${item.broadcast_id}`,
      title: item.publication_status === "draft" ? "Draft saved" : "Broadcast published",
      subject: item.title || "Untitled broadcast",
      date: item.published_at || item.created_at,
      icon: item.publication_status === "draft" ? FileText : CircleCheck,
      tone: item.publication_status === "draft" ? "purple" : "green",
      onClick: () => navigate(`/teacher/broadcasts?broadcast=${item.broadcast_id}`),
    })),
    ...notifications.map((item) => ({
      id: `notification-${item.notification_id}`,
      title: "Notification received",
      subject: item.title,
      date: item.created_at,
      icon: categoryIcon(item.category),
      tone: activityTone(item.category),
      onClick: () => navigate(`/teacher/notifications?notification=${item.notification_id}`),
    })),
  ].sort((left, right) => new Date(right.date || 0) - new Date(left.date || 0)).slice(0, 4), [myBroadcasts, notifications, navigate]);

  const cards = [
    { label: "Total Broadcasts", value: myBroadcasts.length, icon: Megaphone, tone: "blue", note: "Created by you", to: "/teacher/broadcasts?tab=sent" },
    { label: "Published Broadcasts", value: published.length, icon: CircleCheck, tone: "green", note: "Visible to recipients", to: "/teacher/broadcasts?tab=sent" },
    { label: "Draft Broadcasts", value: drafts.length, icon: FileText, tone: "amber", note: "Saved for later", to: "/teacher/broadcasts?tab=drafts" },
    { label: "Notifications Received", value: notificationPage?.total ?? "—", icon: Bell, tone: "purple", note: "Updates for your account", to: "/teacher/notifications" },
    { label: "Unread Notifications", value: unreadCount, icon: Bell, tone: "red", note: "Awaiting your review", to: "/teacher/notifications?status=unread" },
    { label: "Communication Activity", value: activityCount, icon: ChartNoAxesColumnIncreasing, tone: "blue", note: notifications.length === 100 ? "In the last 30 days (may be more)" : "In the last 30 days", to: "/teacher/broadcasts" },
  ];

  const quickActions = [
    { label: <>Create<br />Broadcast</>, icon: Megaphone, tone: "green", to: "/teacher/broadcast" },
    { label: <>Sent<br />Broadcasts</>, icon: Send, tone: "blue", to: "/teacher/broadcasts?tab=sent" },
    { label: <>Notifications<br />({unreadCount})</>, icon: Bell, tone: "purple", to: "/teacher/notifications" },
    { label: <>Drafts<br />({drafts.length})</>, icon: FileText, tone: "amber", to: "/teacher/broadcasts?tab=drafts" },
  ];

  return (
    <TeacherShell>
      <div className={styles.page}>
        <div className={styles.breadcrumb} aria-label="Breadcrumb">
          <span aria-hidden="true">⌂</span><span>/</span><span>Communication</span><span>/</span><strong>Dashboard</strong>
        </div>
        <PageHeader
          className={styles.pageHeader}
          title="Communication & Notifications"
          subtitle="Manage announcements, broadcasts and stay updated with school notifications."
          icon={<Megaphone size={27} aria-hidden="true" />}
          action={(
            <div className={styles.headerActions}>
              <button className={`btn primary ${styles.createButton}`} type="button" onClick={() => navigate("/teacher/broadcast")}>
                <Plus size={18} aria-hidden="true" /> Create Broadcast
              </button>
              <button className={`btn secondary ${styles.headerButton}`} type="button" onClick={() => navigate("/teacher/broadcasts?tab=sent")}>
                <Send size={17} aria-hidden="true" /> Sent Broadcasts
              </button>
              <button className={`btn secondary ${styles.headerButton}`} type="button" onClick={() => navigate("/teacher/notifications")}>
                <Bell size={17} aria-hidden="true" /> Notifications
              </button>
              <button className={`btn secondary ${styles.headerButton}`} type="button" onClick={() => navigate("/teacher/broadcasts?tab=drafts")}>
                <FileText size={17} aria-hidden="true" /> Drafts
              </button>
            </div>
          )}
        />

        <ErrorBanner message={broadcastsError || notificationsError} />

        <section className={styles.summaryGrid} aria-label="Communication summary">
          {cards.map(({ label, value, icon: Icon, tone, note, to }) => (
            <button key={label} className={styles.summaryCard} data-tone={tone} type="button" onClick={() => navigate(to)}>
              <span className={styles.summaryIcon}><Icon size={25} aria-hidden="true" /></span>
              <span className={styles.summaryText}>
                <span className={styles.summaryLabel}>{label}</span>
                <strong className={styles.summaryValue}>
                  {(label === "Communication Activity"
                    ? (broadcastsLoading || notificationsLoading)
                    : (broadcastsLoading && label !== "Notifications Received" && label !== "Unread Notifications"))
                  ? "—" : value}
                </strong>
                <span className={styles.summaryNote}>{note}</span>
              </span>
            </button>
          ))}
        </section>

        <div className={styles.contentGrid}>
          <section className={styles.panel}>
            <header className={styles.panelHeader}>
              <h2><Megaphone size={23} aria-hidden="true" /> Recent Broadcasts</h2>
              <button className={styles.textAction} type="button" onClick={() => navigate("/teacher/broadcasts?tab=sent")}>
                View All <ArrowRight size={16} aria-hidden="true" />
              </button>
            </header>
            {broadcastsLoading ? <div className={styles.state}><Spinner /></div> : recentBroadcasts.length ? (
              <div className={styles.tableWrap}>
                <table className={styles.broadcastTable}>
                  <thead><tr><th>#</th><th>Title</th><th>Audience</th><th>Created On</th><th>Status</th><th>Actions</th></tr></thead>
                  <tbody>{recentBroadcasts.map((broadcast, index) => {
                    const stamp = formatDateParts(broadcast.created_at);
                    return (
                    <tr key={broadcast.broadcast_id}>
                      <td>{index + 1}</td>
                      <td className={styles.titleCell}>{broadcast.title || "Untitled broadcast"}</td>
                      <td><span className={styles.audience}><UsersRound size={15} aria-hidden="true" />{broadcast.scope === "class" ? `Class #${broadcast.class_id}` : "School-wide"}</span></td>
                      <td className={styles.dateCell}>
                        {stamp.date}
                        {stamp.time && <span>{stamp.time}</span>}
                      </td>
                      <td><Pill tone={statusTone(broadcast.publication_status)}>{statusLabel(broadcast.publication_status)}</Pill></td>
                      <td>
                        <div className={styles.rowActions}>
                          <button className={styles.iconButton} aria-label={`View ${broadcast.title || "broadcast"}`} type="button" onClick={() => navigate(`/teacher/broadcasts?broadcast=${broadcast.broadcast_id}`)}><Eye size={17} /></button>
                          <button className={styles.iconButton} aria-label={`More details for ${broadcast.title || "broadcast"}`} type="button" onClick={() => navigate(`/teacher/broadcasts?broadcast=${broadcast.broadcast_id}`)}><MoreHorizontal size={18} /></button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}</tbody>
                </table>
              </div>
            ) : (
              <div className={styles.state}><Empty icon={<Megaphone size={22} />} title="No broadcasts yet" description="Create an announcement for a class you teach or your school, when authorized." /></div>
            )}
          </section>

          <section className={styles.panel}>
            <header className={styles.panelHeader}>
              <h2><Bell size={23} aria-hidden="true" /> Recent Notifications</h2>
              <button className={styles.textAction} type="button" onClick={() => navigate("/teacher/notifications")}>
                View All <ArrowRight size={16} aria-hidden="true" />
              </button>
            </header>
            {notificationsLoading ? <div className={styles.state}><Spinner /></div> : notifications.length ? (
              <div className={styles.notificationList}>
                {notifications.slice(0, 5).map((item) => {
                  const Icon = categoryIcon(item.category);
                  return (
                    <button
                      className={`${styles.notificationRow} ${!item.read_at ? styles.unread : ""}`}
                      key={item.notification_id}
                      type="button"
                      onClick={() => navigate(`/teacher/notifications?notification=${item.notification_id}`)}
                    >
                      <span className={styles.notificationIcon} data-category={item.category}><Icon size={21} aria-hidden="true" /></span>
                      <span className={styles.rowCopy}>
                        <strong>{item.title}</strong>
                        <span>{messageSnippet(item.message, 75)}</span>
                      </span>
                      <span className={styles.notificationTime}>{compactDate(item.created_at)}</span>
                      {!item.read_at && <span className={styles.unreadDot} aria-label="Unread" />}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className={styles.state}><Empty icon={<Bell size={22} />} title="You're all caught up" description="New notices for your teacher account will appear here." /></div>
            )}
          </section>
        </div>

        <div className={styles.bottomGrid}>
          <section className={styles.panel}>
            <header className={styles.panelHeader}><h2><span className={styles.bolt}>ϟ</span> Quick Actions</h2></header>
            <div className={styles.quickActions}>
              {quickActions.map(({ label, icon: Icon, tone, to }) => (
                <button key={tone} className={styles.quickCard} data-tone={tone} type="button" onClick={() => navigate(to)}>
                  <Icon size={28} aria-hidden="true" />
                  <strong>{label}</strong>
                  <span className={styles.quickArrow}><ArrowRight size={17} aria-hidden="true" /></span>
                </button>
              ))}
            </div>
          </section>

          <section className={styles.panel}>
            <header className={styles.panelHeader}><h2><ChartNoAxesColumnIncreasing size={23} aria-hidden="true" /> Recent Communication Activity</h2></header>
            {broadcastsLoading || notificationsLoading ? <div className={styles.state}><Spinner /></div> : recentActivity.length ? (
              <div className={styles.activityGrid}>
                {recentActivity.map(({ id, title, subject, date, icon: Icon, tone, onClick }) => (
                  <button className={styles.activityItem} key={id} type="button" onClick={onClick}>
                    <span className={styles.activityIcon} data-tone={tone}><Icon size={22} aria-hidden="true" /></span>
                    <strong>{title}</strong>
                    <span className={styles.activitySubject}>{subject}</span>
                    <time>{compactDate(date)}</time>
                  </button>
                ))}
              </div>
            ) : (
              <div className={styles.state}><Empty icon={<Clock3 size={22} />} title="No recent activity" description="Your broadcasts and notifications will appear here." /></div>
            )}
          </section>
        </div>
      </div>
    </TeacherShell>
  );
}
