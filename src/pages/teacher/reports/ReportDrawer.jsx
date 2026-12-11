/**
 * Right-side report detail drawer.
 *
 * A thin adapter over the shared SideDrawer so report details inherit the same
 * backdrop, Escape handling, focus trap and focus restoration as every other
 * right drawer in the app. Callers keep the familiar `open`/`icon` API.
 */
import { CalendarDays } from "lucide-react";
import SideDrawer from "../../../components/ui/SideDrawer";
import styles from "./MyReports.module.css";

export default function ReportDrawer({
  open,
  onClose,
  title,
  subtitle,
  icon: Icon = CalendarDays,
  actions,
  children,
}) {
  if (!open) return null;

  return (
    <SideDrawer
      title={title}
      subtitle={subtitle}
      icon={<Icon size={20} aria-hidden="true" />}
      onClose={onClose}
      closeLabel="Close report details"
      size="wide"
      panelClassName={styles.drawerTheme}
      bodyClassName={styles.drawerBody}
      actions={actions ? <div className={styles.drawerActions}>{actions}</div> : null}
    >
      {children}
    </SideDrawer>
  );
}
