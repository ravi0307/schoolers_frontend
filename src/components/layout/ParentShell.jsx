import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Outlet } from "react-router-dom";
import WebLayout from "../layout/WebLayout";
import { useParentContext } from "../../context/ParentContext";
import { ParentCommunicationContext } from "../../context/ParentCommunicationContext";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useApi } from "../../hooks/useApi";
import { ErrorBanner, Spinner, initials } from "../ui/Primitives";
import EmptyState from "../ui/EmptyState";
import Button from "../ui/Button";
import * as communicationApi from "../../api/communication";
import styles from "./ParentShell.module.css";
import {
  Activity,
  Backpack,
  BarChart3,
  Bell,
  Bus,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  Check,
  ChevronDown,
  History,
  House,
  Image,
  LineChart,
  Megaphone,
  Settings,
  Trophy,
} from "lucide-react";

/**
 * Parent portal navigation organized into semantic sections.
 * Each section can contain flat links or expandable groups.
 * Route paths and feature gating are unchanged from the previous flat list.
 */
const NAV = [
  { to: "/parent/home", icon: House, label: "Home" },
  {
    section: "Academics & Performance",
    items: [
      { to: "/parent/marks", icon: Trophy, label: "Marks" },
      { to: "/parent/report", icon: BarChart3, label: "My Report" },
      { to: "/parent/exams", icon: CalendarClock, label: "Examination Schedule" },
      { to: "/parent/performance", icon: LineChart, label: "Academic Performance" },
    ],
  },
  {
    section: "Student Services",
    items: [
      { to: "/parent/attendance", icon: Check, label: "Attendance" },
      { to: "/parent/timetable", icon: CalendarRange, label: "Timetable" },
      { to: "/parent/leave", icon: CalendarDays, label: "Leave" },
    ],
  },
  {
    label: "Transport",
    icon: Bus,
    items: [
      { to: "/parent/vehicle-status", icon: Activity, label: "Vehicle Status" },
      { to: "/parent/trips", icon: History, label: "Trip History" },
    ],
  },
  {
    label: "Communication",
    icon: Megaphone,
    items: [
      { to: "/parent/communication", icon: Bell, label: "Overview" },
      { to: "/parent/announcements", icon: Megaphone, label: "Announcements" },
      { to: "/parent/notifications", icon: Bell, label: "Notifications" },
      { to: "/parent/notification-preferences", icon: Settings, label: "Preferences" },
    ],
  },
  {
    section: "Community",
    items: [
      { to: "/parent/gallery", icon: Image, label: "Gallery" },
      { to: "/parent/barter", icon: Backpack, label: "Barter" },
    ],
  },
];

export default function ParentShell({ children }) {
  const { kids, selectedChild, selectedChildId, setSelectedChildId, loading, error } =
    useParentContext();
  const { user } = useAuth();
  const toast = useToast();
  // The bell, its panel and the sidebar badge all follow the selected child.
  const scope = useMemo(
    () => (selectedChildId ? { student_id: selectedChildId } : {}),
    [selectedChildId],
  );
  const notificationQuery = useMemo(
    () => ({ page: 1, page_size: 5, ...scope }),
    [scope],
  );
  const {
    data: notificationFeed,
    loading: notificationsLoading,
    error: notificationsError,
    refetch: refetchNotifications,
  } = useApi(() => communicationApi.parentNotifications(notificationQuery), [notificationQuery]);
  const {
    data: unreadCount,
    refetch: refetchUnreadCount,
  } = useApi(() => communicationApi.parentUnreadCount(scope), [scope]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [communicationVersion, setCommunicationVersion] = useState(0);
  const [markingAll, setMarkingAll] = useState(false);
  const notificationsRef = useRef(null);

  const child = selectedChild || kids[0] || null;
  const parentName = user?.displayName || user?.name || "Parent";
  const notificationItems = notificationFeed?.items || [];
  const unread = Math.max(0, Number(unreadCount?.count) || 0);
  const navItems = useMemo(
    () =>
      NAV.map((entry) =>
        entry.label === "Communication"
          ? { ...entry, badge: unread > 0 ? (unread > 9 ? "9+" : unread) : null }
          : entry,
      ),
    [unread],
  );
  const communicationActions = useMemo(
    () => ({ refreshUnreadCount: refetchUnreadCount, communicationVersion }),
    [refetchUnreadCount, communicationVersion],
  );

  async function markAllRead() {
    setMarkingAll(true);
    try {
      await communicationApi.markAllParentNotificationsRead(scope);
      refetchNotifications();
      refetchUnreadCount();
      setCommunicationVersion((version) => version + 1);
    } catch (err) {
      toast(err?.message || "Could not mark notifications as read");
    } finally {
      setMarkingAll(false);
    }
  }

  function toggleNotifications() {
    if (!notificationsOpen) {
      refetchNotifications();
      refetchUnreadCount();
    }
    setNotificationsOpen(!notificationsOpen);
  }

  useEffect(() => {
    setNotificationsOpen(false);
  }, [selectedChildId]);

  useEffect(() => {
    if (!notificationsOpen) return undefined;
    const onPointerDown = (event) => {
      if (notificationsRef.current?.contains(event.target)) return;
      setNotificationsOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") setNotificationsOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [notificationsOpen]);

  const childSelector =
    kids.length > 0 ? (
      <div className={styles.childPill}>
        <span className={styles.childAvatar} aria-hidden="true">
          {initials(child?.name || "")}
        </span>
        <label htmlFor="parent-child-select" className={styles.srOnly}>
          Viewing child
        </label>
        <select
          id="parent-child-select"
          className={styles.childSelect}
          value={selectedChildId || ""}
          onChange={(e) => setSelectedChildId(Number(e.target.value))}
        >
          {kids.map((kid) => (
            <option key={kid.student_id} value={kid.student_id}>
              {kid.name} — {kid.class_name || `Class ${kid.class_id}`}
            </option>
          ))}
        </select>
        <ChevronDown className={styles.childChevron} aria-hidden="true" />
      </div>
    ) : (
      <span className={styles.portalTag}>Parent Portal</span>
    );

  const notifications = notificationsError ? (
    <>
      <ErrorBanner message={`Couldn't load notifications. ${notificationsError}`} />
      <Button variant="outline" onClick={() => {
        refetchNotifications();
        refetchUnreadCount();
      }}>Retry</Button>
    </>
  ) : error ? (
    <ErrorBanner message={error} />
  ) : notificationsLoading || loading ? (
    <Spinner label="Loading notifications" />
  ) : notificationItems.length > 0 ? (
      <ul className={styles.notificationList}>
        {notificationItems.map((item) => (
          <li key={item.notification_id}>
            <Link
              to="/parent/notifications"
              state={{ openId: item.notification_id }}
              className={styles.notificationItem}
              onClick={() => setNotificationsOpen(false)}
            >
              {!item.read_at && <span className={styles.notificationDot} aria-hidden="true" />}
              <span className={styles.notificationCopy}>
                <b>{item.title}</b>
                <small>{item.message}</small>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    ) : (
      <p className={styles.notificationEmpty}>You&apos;re all caught up.</p>
    );

  const body = loading ? (
    <Spinner />
  ) : error ? (
    <ErrorBanner message={error} />
  ) : kids.length === 0 ? (
    <EmptyState>No children linked to this parent account yet.</EmptyState>
  ) : (
    (children ?? <Outlet />)
  );

  return (
    <ParentCommunicationContext.Provider value={communicationActions}>
    <WebLayout navItems={navItems} portalLabel="PARENT PORTAL" collapsible>
      <div className={styles.portal} data-ui-surface="light">
        <header className={styles.topbar}>
          <div className={styles.topbarStart}>{childSelector}</div>
          <div className={styles.topbarEnd}>
            <div className={styles.bellWrap} ref={notificationsRef}>
              <button
                type="button"
                className={styles.bell}
                aria-label={
                  unread
                    ? `Notifications, ${unread} unread`
                    : "Notifications"
                }
                aria-haspopup="dialog"
                aria-expanded={notificationsOpen}
                onClick={toggleNotifications}
              >
                <Bell aria-hidden="true" />
                {unread > 0 && (
                  <span className={styles.bellBadge}>
                    {unread > 9 ? "9+" : unread}
                  </span>
                )}
              </button>
              {notificationsOpen && (
                <div className={styles.notificationPanel} role="dialog" aria-label="Notifications">
                  <div className={styles.notificationHead}>
                    <p className={styles.notificationTitle}>Notifications</p>
                    <button
                      type="button"
                      className={styles.notificationMarkAll}
                      disabled={markingAll || unread === 0}
                      onClick={markAllRead}
                    >
                      {markingAll ? "Marking…" : "Mark all read"}
                    </button>
                  </div>
                  {notifications}
                  <Link
                    to="/parent/notifications"
                    className={styles.notificationAll}
                    onClick={() => setNotificationsOpen(false)}
                  >
                    View all notifications
                  </Link>
                </div>
              )}
            </div>
            <Link to="/parent/profile" className={styles.userChip}>
              <span className={styles.userAvatar} aria-hidden="true">
                {initials(parentName)}
              </span>
              <span className={styles.userMeta}>
                <b>{parentName}</b>
                <small>Parent Portal</small>
              </span>
              <ChevronDown aria-hidden="true" />
            </Link>
          </div>
        </header>
        <div className={styles.body}>{body}</div>
      </div>
    </WebLayout>
    </ParentCommunicationContext.Provider>
  );
}
