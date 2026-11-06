import WebLayout from "../layout/WebLayout";
import { Outlet } from "react-router-dom";
import { useParentContext } from "../../context/ParentContext";
import { ErrorBanner, Spinner } from "../ui/Primitives";
import Card from "../ui/Card";
import EmptyState from "../ui/EmptyState";
import Select from "../ui/Select";
import styles from "./ParentShell.module.css";
import { Activity, Backpack, BarChart3, Bus, CalendarDays, CalendarRange, Check, History, House, Image, Trophy } from "lucide-react";

const TABS = [
  { to: "/parent/home", icon: House, label: "Home" },
  {
    label: "Transport",
    icon: Bus,
    items: [
      { to: "/parent/vehicle-status", icon: Activity, label: "Vehicle Status" },
      { to: "/parent/trips", icon: History, label: "Transport History" },
    ],
  },
  { to: "/parent/attendance", icon: Check, label: "Attendance" },
  { to: "/parent/timetable", icon: CalendarRange, label: "Timetable" },
  { to: "/parent/marks", icon: Trophy, label: "Marks" },
  { to: "/parent/report", icon: BarChart3, label: "My Report" },
  { to: "/parent/gallery", icon: Image, label: "Gallery" },
  { to: "/parent/leave", icon: CalendarDays, label: "Leave" },
  { to: "/parent/barter", icon: Backpack, label: "Barter" },
];

export default function ParentShell({ children }) {
  const { kids, selectedChildId, setSelectedChildId, loading, error } = useParentContext();

  const childPicker =
    !loading && kids.length > 1 ? (
      <Card className={`card white ${styles.childPicker}`}>
        <label htmlFor="parent-child-select">Viewing</label>
        <Select id="parent-child-select" value={selectedChildId || ""} onChange={(e) => setSelectedChildId(Number(e.target.value))}>
          {kids.map((k) => (
            <option key={k.student_id} value={k.student_id}>
              {k.name} · {k.class_name || `Class ${k.class_id}`}
            </option>
          ))}
        </Select>
      </Card>
    ) : null;

  const body =
    loading ? (
      <Spinner />
    ) : error ? (
      <ErrorBanner message={error} />
    ) : kids.length === 0 ? (
      <EmptyState>No children linked to this parent account yet.</EmptyState>
    ) : (
      <>
        {childPicker}
        {children ?? <Outlet />}
      </>
    );

  return (
    <WebLayout navItems={TABS} portalLabel="PARENT PORTAL">
      {body}
    </WebLayout>
  );
}
