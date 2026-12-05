/**
 * Right-side report detail drawer.
 *
 * Fixed to the viewport so the dark backdrop dims the whole app, including the
 * sidebar and header. The white panel sits above the backdrop with rounded left
 * corners and a scrollable body. Escape and a backdrop click both close it.
 */
import { useEffect } from "react";
import { CalendarDays, X } from "lucide-react";
import styles from "./MyReports.module.css";

export default function ReportDrawer({ open, onClose, title, subtitle, icon: Icon = CalendarDays, actions, children }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className={styles.drawerOverlay} role="presentation" onMouseDown={onClose}>
      <aside
        className={styles.drawerPanel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className={styles.drawerHead}>
          <span className={styles.drawerHeadIcon}>
            <Icon size={20} aria-hidden="true" />
          </span>
          <div className={styles.drawerTitleWrap}>
            <h2 className={styles.drawerTitle}>{title}</h2>
            {subtitle && <p className={styles.drawerSub}>{subtitle}</p>}
          </div>
          <button type="button" className={styles.drawerClose} onClick={onClose} aria-label="Close report details">
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className={styles.drawerBody}>
          {actions && <div className={styles.drawerActions}>{actions}</div>}
          {children}
        </div>
      </aside>
    </div>
  );
}
