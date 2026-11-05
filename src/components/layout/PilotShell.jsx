import WebLayout from "./WebLayout";
import { Activity, Bus, CalendarDays, FileText, History, Megaphone } from "lucide-react";

const TABS = [
  { to: "/pilot/current-status", icon: Activity, label: "Vehicle Status" },
  { to: "/pilot/pickdrop", icon: Bus, label: "Pick & Drop" },
  { to: "/pilot/broadcast", icon: Megaphone, label: "Broadcast" },
  { to: "/pilot/leave", icon: CalendarDays, label: "Leave" },
  { to: "/pilot/trips", icon: History, label: "My Trips" },
  { to: "/pilot/report", icon: FileText, label: "My Report" },
];

export default function PilotShell({ children }) {
  return (
    <WebLayout navItems={TABS} portalLabel="PILOT PORTAL">
      {children}
    </WebLayout>
  );
}