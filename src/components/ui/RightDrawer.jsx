import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import styles from "./RightDrawer.module.css";

/** Accessible shared right-side drawer with backdrop, Escape handling and focus containment. */
export default function RightDrawer({ open, title, description, icon, onClose, onBeforeClose, children, footer, size = "default" }) {
  const panelRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const beforeCloseRef = useRef(onBeforeClose);
  beforeCloseRef.current = onBeforeClose;
  const requestClose = () => {
    if (beforeCloseRef.current?.() === false) return;
    closeRef.current?.();
  };
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.querySelector("button, input, select, textarea, [tabindex='0']")?.focus();
    const focusable = () => Array.from(panelRef.current?.querySelectorAll(
      'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
    ) || []);
    const onKeyDown = (event) => {
      const drawers = document.querySelectorAll("[data-right-drawer]");
      // Every open drawer installs a document listener. Only the topmost
      // portal should own keyboard input; otherwise nested drawers can fight
      // over focus and Escape can close both at once.
      if (drawers[drawers.length - 1] !== panelRef.current) return;
      if (event.key === "Escape") requestClose();
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) return event.preventDefault();
      const active = document.activeElement;
      // A focused element can drop out of the focus list (e.g. a submit button
      // that becomes disabled while saving) and leave focus orphaned on <body>.
      // Treat focus outside the panel as a wrap case so Tab returns inside.
      const outside = !panelRef.current?.contains(active);
      if (outside || !items.includes(active) || (event.shiftKey && active === items[0])) {
        event.preventDefault();
        (event.shiftKey ? items.at(-1) : items[0]).focus();
      } else if (!event.shiftKey && active === items.at(-1)) {
        event.preventDefault(); items[0].focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div className={styles.overlay} onMouseDown={(event) => event.target === event.currentTarget && requestClose()}>
      <section ref={panelRef} data-right-drawer className={`${styles.panel} ${styles[size] || ""}`} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={description ? descriptionId : undefined}>
        <header className={styles.header}>
          {icon && <span className={styles.icon} aria-hidden="true">{icon}</span>}
          <div className={styles.heading}><h2 id={titleId}>{title}</h2>{description && <p id={descriptionId}>{description}</p>}</div>
          <button type="button" className={styles.close} onClick={requestClose} aria-label="Close drawer"><X size={20} /></button>
        </header>
        <div className={styles.body}>{children}</div>
        {footer && <footer className={styles.footer}>{footer}</footer>}
      </section>
    </div>, document.body,
  );
}
