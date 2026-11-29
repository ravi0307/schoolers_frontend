import { useMemo } from "react";
import WebLayout from "../layout/WebLayout";
import { useFeatures } from "../../context/FeatureContext";
import { filterNavByFeatures } from "../../features/registry";
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  Bus,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  ClipboardList,
  GraduationCap,
  History,
  House,
  Image,
  LifeBuoy,
  Megaphone,
  PartyPopper,
  Route,
  School,
  Users,
  UsersRound,
  Wallet,
  PanelsTopLeft,
} from "lucide-react";

/**
 * One source of truth for the school-admin navigation. Sections are rendered
 * as labelled groups; a group with children (Commute, Academics) renders as an
 * expandable subsection. Route paths and feature gating are unchanged.
 */
const NAV = [
  { to: "/admin/dashboard", icon: House, label: "Dashboard" },
  {
    section: "School Operations",
    items: [
      {
        label: "Commute",
        icon: Bus,
        items: [
          { to: "/admin/vehicle-monitoring", icon: Activity, label: "Vehicle Monitoring" },
          { to: "/admin/routes", icon: Route, label: "Routes & Stops" },
          { to: "/admin/trips", icon: History, label: "Trip History" },
        ],
      },
      { to: "/admin/leave", icon: CalendarDays, label: "Leave Requests" },
      { to: "/admin/holidays", icon: PartyPopper, label: "Holidays" },
      { to: "/admin/timetable", icon: CalendarClock, label: "Manage Timetable" },
    ],
  },
  {
    section: "Communication",
    items: [
      { to: "/admin/broadcast", icon: Megaphone, label: "Broadcast" },
      { to: "/admin/notifications", icon: Bell, label: "Notifications" },
      { to: "/admin/gallery", icon: Image, label: "Gallery" },
      { to: "/admin/support", icon: LifeBuoy, label: "Contact Support" },
    ],
  },
  {
    section: "People & Learning",
    items: [
      { to: "/admin/students", icon: Users, label: "Students" },
      { to: "/admin/classes", icon: School, label: "Classes" },
      { to: "/admin/attendance", icon: CalendarCheck2, label: "Attendance" },
      { to: "/admin/subjects", icon: BookOpen, label: "Subjects" },
      { to: "/admin/staff", icon: UsersRound, label: "Staff" },
      {
        label: "Academics",
        icon: GraduationCap,
        items: [
          { to: "/admin/academic-calendar", icon: CalendarDays, label: "Academic Calendar" },
          { to: "/admin/exam-settings", icon: BookOpen, label: "Exam Settings" },
          { to: "/admin/examinations", icon: ClipboardList, label: "Examinations" },
          { to: "/admin/marks-entry", icon: GraduationCap, label: "Marks Entry" },
          { to: "/admin/exam-results", icon: BarChart3, label: "Exam Results" },
          { to: "/admin/promotion", icon: Users, label: "Promotion" },
        ],
      },
    ],
  },
  {
    section: "Finance & Insights",
    items: [
      { to: "/admin/accounts", icon: Wallet, label: "Accounts" },
      { to: "/admin/reports", icon: BarChart3, label: "Reporting" },
    ],
  },
  {
    section: "Website",
    items: [
      { to: "/admin/build-your-site", icon: PanelsTopLeft, label: "Build Your Site" },
    ],
  },
];

export default function AdminShell({ children }) {
  const { features } = useFeatures();
  // Only the features enabled for this admin's school appear in the nav;
  // groups and sections that end up empty are dropped entirely.
  const navItems = useMemo(() => filterNavByFeatures(NAV, features), [features]);
  return (
    <WebLayout navItems={navItems} portalLabel="ADMIN PORTAL" collapsible>
      {children}
    </WebLayout>
  );
}
