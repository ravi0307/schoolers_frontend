import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Outlet } from "react-router-dom";
import WebLayout from "../layout/WebLayout";
import { useParentContext } from "../../context/ParentContext";
import { useAuth } from "../../context/AuthContext";
import { useApi } from "../../hooks/useApi";
import { ErrorBanner, Spinner, initials } from "../ui/Primitives";
import EmptyState from "../ui/EmptyState";
import Button from "../ui/Button";
import * as leaveApi from "../../api/leave";
import styles from "./ParentShell.module.css";
import {
  Activity,
  Backpack,
  BarChart3,
  Bell,
  BookOpen,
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
  Trophy,
  Users,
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
    section: "Schedule & Attendance",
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
      { to: "/parent/trips", icon: History, label: "Transport History" },
    ],
  },
  {
    section: "Communication & Activities",
    items: [
      { to: "/parent/gallery", icon: Image, label: "Gallery" },
      { to: "/parent/barter", icon: Backpack, label: "Barter" },
    ],
  },
];

export default function ParentShell({ children }) {
  const { kids, selectedChild, selectedChildId, setSelectedChildId, loading, error, leaveRevision } =
    useParentContext();
  const { user } = useAuth();
  const {
    data: leaves,
    loading: leavesLoading,
    error: leavesError,
    refetch: refetchLeaves,
  } = useApi(() => leaveApi.listMine(), [leaveRevision]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const notificationsRef = useRef(null);

  const child = selectedChild || kids[0] || null;
  const parentName = user?.displayName || user?.name || "Parent";

  const pendingLeaves = useMemo(() => {
    if (loading || error || leavesLoading || leavesError) return [];
    return (leaves || []).flatMap((leave) => {
      if (leave.status !== "Pending") return [];
      const [kid, otherMatch] = kids.filter((item) => item.name === leave.requester_name);
      // Leave records identify children by name only. Avoid guessing between siblings.
      return kid ? [{ leave, childId: otherMatch ? null : kid.student_id }] : [];
    });
  }, [leaves, kids, loading, error, leavesLoading, leavesError]);

  function toggleNotifications() {
    if (!notificationsOpen && !leavesLoading && !leavesError) refetchLeaves();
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

  const notifications = leavesError ? (
    <>
      <ErrorBanner message={`Couldn't load notifications. ${leavesError}`} />
      <Button variant="outline" onClick={refetchLeaves}>Retry</Button>
    </>
  ) : error ? (
    <ErrorBanner message={error} />
  ) : leavesLoading || loading ? (
    <Spinner label="Loading notifications" />
  ) : pendingLeaves.length > 0 ? (
      <ul className={styles.notificationList}>
        {pendingLeaves.slice(0, 5).map(({ leave, childId }) => (
          <li key={leave.leave_id}>
            <Link
              to="/parent/leave"
              className={styles.notificationItem}
              onClick={() => {
                if (childId != null) setSelectedChildId(childId);
                setNotificationsOpen(false);
              }}
            >
              <span className={styles.notificationDot} aria-hidden="true" />
              <span className={styles.notificationCopy}>
                <b>Leave request pending</b>
                <small>
                  {leave.from_date} → {leave.to_date}
                </small>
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
    <WebLayout navItems={NAV} portalLabel="PARENT PORTAL" collapsible>
      <div className={styles.portal}>
        <header className={styles.topbar}>
          <div className={styles.topbarStart}>{childSelector}</div>
          <div className={styles.topbarEnd}>
            <div className={styles.bellWrap} ref={notificationsRef}>
              <button
                type="button"
                className={styles.bell}
                aria-label={
                  pendingLeaves.length
                    ? `Notifications, ${pendingLeaves.length} pending leave request`
                    : "Notifications"
                }
                aria-haspopup="dialog"
                aria-expanded={notificationsOpen}
                onClick={toggleNotifications}
              >
                <Bell aria-hidden="true" />
                {pendingLeaves.length > 0 && (
                  <span className={styles.bellBadge}>
                    {pendingLeaves.length > 9 ? "9+" : pendingLeaves.length}
                  </span>
                )}
              </button>
              {notificationsOpen && (
                <div className={styles.notificationPanel} role="dialog" aria-label="Notifications">
                  <p className={styles.notificationTitle}>Notifications</p>
                  {notifications}
                  <Link
                    to="/parent/home"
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
  );
}
