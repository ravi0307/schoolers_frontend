import { createContext, useContext, useMemo } from "react";
import {
  Activity,
  Bell,
  CalendarDays,
  ClipboardList,
  FileText,
  FileUp,
  Image,
  Images,
  LayoutDashboard,
  Folder,
  Megaphone,
  School,
  Send,
  Trophy,
  UserRoundCheck,
  UsersRound,
  Wallet,
} from "lucide-react";
import WebLayout from "../layout/WebLayout";
import { useApi } from "../../hooks/useApi";
import * as communicationApi from "../../api/communication";

const NAV = [
  {
    section: "My Work",
    items: [
      { to: "/teacher/dashboard", icon: LayoutDashboard, label: "Dashboard" },
      { to: "/teacher/workspace", icon: ClipboardList, label: "Workspace" },
      {
        label: "My Classes & Students",
        icon: UsersRound,
        items: [
          { to: "/teacher/classes", icon: School, label: "My Classes" },
          { to: "/teacher/students", icon: UsersRound, label: "Student Directory" },
        ],
      },
      { to: "/teacher/timetable", icon: CalendarDays, label: "Timetable" },
    ],
  },
  {
    section: "Academics",
    items: [
      { to: "/teacher/academics/attendance", icon: UserRoundCheck, label: "Attendance" },
      { to: "/teacher/academics/marks", icon: Trophy, label: "Marks" },
    ],
  },
  {
    section: "Communication",
    items: [
      { to: "/teacher/communication", icon: Megaphone, label: "Communication Dashboard" },
      { to: "/teacher/broadcast", icon: Send, label: "Create Broadcast" },
      { to: "/teacher/broadcasts?tab=sent", icon: ClipboardList, label: "Sent Broadcasts", exactSearch: true },
      { to: "/teacher/broadcasts?tab=drafts", icon: FileText, label: "Drafts", exactSearch: true },
      { to: "/teacher/notifications", icon: Bell, label: "Notifications" },
    ],
  },
  {
    section: "School",
    items: [
      {
        label: "Resources & Gallery",
        icon: Folder,
        items: [
          { to: "/teacher/resources", end: true, icon: LayoutDashboard, label: "Resources Dashboard" },
          { to: "/teacher/resources/library", icon: Folder, label: "Resource Library" },
          { to: "/teacher/resources/upload", icon: FileText, label: "Upload Resource" },
          { to: "/teacher/resources/uploads", icon: FileUp, label: "My Uploads" },
          { to: "/teacher/gallery", end: true, icon: Image, label: "School Gallery" },
          { to: "/teacher/gallery/albums", icon: Images, label: "Gallery Albums" },
        ],
      },
      {
        label: "My Reports",
        icon: Activity,
        items: [
          { to: "/teacher/reports", end: true, icon: LayoutDashboard, label: "Reports Dashboard" },
          { to: "/teacher/reports/attendance", icon: CalendarDays, label: "My Attendance Report" },
          { to: "/teacher/reports/salary", icon: Wallet, label: "Salary & Payslip Report" },
          { to: "/teacher/reports/leave", icon: ClipboardList, label: "My Leave Report" },
          { to: "/teacher/reports/teaching", icon: Trophy, label: "Teaching Activity & Workload" },
        ],
      },
    ],
  },
];

// The unread count belongs to the teacher, not to one page. Fetching it once
// for the portal and sharing its refresher means the mounted sidebar badge and
// the dashboard header can never disagree, and read-state changes invalidate
// the same request instead of a separate hook instance.
const TeacherNotificationsContext = createContext({
  unreadCount: 0,
  refreshUnreadCount: () => {},
});

export function useTeacherNotifications() {
  return useContext(TeacherNotificationsContext);
}

export function TeacherNotificationProvider({ children }) {
  const { data: unread, refetch: refreshUnreadCount } = useApi(
    () => communicationApi.teacherUnreadCount(),
    []
  );
  const unreadCount = Array.isArray(unread) ? 0 : Number(unread?.count) || 0;
  const value = useMemo(
    () => ({ unreadCount, refreshUnreadCount }),
    [unreadCount, refreshUnreadCount]
  );
  return (
    <TeacherNotificationsContext.Provider value={value}>
      {children}
    </TeacherNotificationsContext.Provider>
  );
}

export default function TeacherShell({ children }) {
  const { unreadCount } = useTeacherNotifications();
  const navItems = useMemo(
    () => NAV.map((section) => ({
      ...section,
      items: section.items.map((item) =>
        item.to === "/teacher/notifications"
          ? { ...item, badge: unreadCount || undefined }
          : item
      ),
    })),
    [unreadCount]
  );

  return (
    <WebLayout navItems={navItems} portalLabel="TEACHER PORTAL">
      {children}
    </WebLayout>
  );
}
