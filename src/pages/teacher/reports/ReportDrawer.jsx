/**
 * Right-side report detail drawer.
 *
 * Fixed to the viewport so the dark backdrop dims the whole app, including the
 * sidebar and header. The white panel sits above the backdrop with rounded left
 * corners and a scrollable body. Escape and a backdrop click both close it.
 * Focus is trapped inside and restored to the trigger on close.
 */
import { useEffect, useRef } from "react";
import { CalendarDays, X } from "lucide-react";
import styles from "./MyReports.module.css";

function focusFirstTabbable(container) {
  const focusable = container.querySelectorAll(
    'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
  );
  if (focusable.length) focusable[0].focus();
}

export default function ReportDrawer({ open, onClose, title, subtitle, icon: Icon = CalendarDays, actions, children }) {
  const panelRef = useRef(null);
  const previousActiveElement = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    // Save focus and move to drawer
    previousActiveElement.current = document.activeElement;
    // Allow browser to render, then focus
    setTimeout(() => {
      if (panelRef.current) focusFirstTabbable(panelRef.current);
    }, 0);

    const onKey = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
      // Restore focus to trigger
      if (previousActiveElement.current && typeof previousActiveElement.current.focus === "function") {
        previousActiveElement.current.focus();
      }
    };
  }, [open, onClose]);

  // Focus trap: cycle focus within drawer
  useEffect(() => {
    if (!open) return undefined;
    const handleTab = (event) => {
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusable = panelRef.current.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleTab);
    return () => document.removeEventListener("keydown", handleTab);
  }, [open]);

  if (!open) return null;

  return (
    <div className={styles.drawerOverlay} role="presentation" onMouseDown={onClose}>
      <aside
        ref={panelRef}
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
