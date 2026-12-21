/**
 * Right-side report detail drawer.
 *
 * Built on the shared RightDrawer: fixed to the viewport so the dark backdrop
 * dims the whole app, Escape and a backdrop click both close it, and focus is
 * trapped inside and restored to the trigger on close.
 */
import { CalendarDays } from "lucide-react";
import RightDrawer from "../../../components/ui/RightDrawer";
import styles from "./MyReports.module.css";

export default function ReportDrawer({ open, onClose, title, subtitle, icon: Icon = CalendarDays, actions, children }) {
  if (!open) return null;

  return (
    <RightDrawer open
      title={title}
      description={subtitle}
      icon={<Icon size={20} aria-hidden="true" />}
      onClose={onClose}
      closeLabel="Close report details"
    >
      {actions && <div className={styles.drawerActions}>{actions}</div>}
      {children}
    </RightDrawer>
  );
}
