import { useMemo } from "react";
import {
  Bell,
  CalendarDays,
  ClipboardList,
  FileText,
  Image,
  LayoutDashboard,
  Megaphone,
  Trophy,
  UserRoundCheck,
} from "lucide-react";
import WebLayout from "../layout/WebLayout";
import { useApi } from "../../hooks/useApi";
import * as communicationApi from "../../api/communication";

const NAV = [
  {
    section: "My Work",
    items: [
      { to: "/teacher/workspace", icon: LayoutDashboard, label: "Workspace" },
      { to: "/teacher/dashboard", icon: ClipboardList, label: "Student List" },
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
      { to: "/teacher/broadcast", icon: Megaphone, label: "Broadcast" },
      { to: "/teacher/notifications", icon: Bell, label: "Notifications" },
    ],
  },
  {
    section: "School",
    items: [
      { to: "/teacher/gallery", icon: Image, label: "Gallery" },
      { to: "/teacher/report", icon: FileText, label: "My Report" },
    ],
  },
];

export default function TeacherShell({ children }) {
  const { data: unread } = useApi(() => communicationApi.teacherUnreadCount(), []);
  const unreadCount = Array.isArray(unread) ? 0 : Number(unread?.count) || 0;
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
