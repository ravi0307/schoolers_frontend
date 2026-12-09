import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import styles from "./SideDrawer.module.css";
import getFocusableElements from "./focusableElements";

/**
 * Right-side drawer shell shared by the Parent Portal.
 *
 * It reproduces the Leave Management drawer exactly: a dimmed backdrop, a fixed
 * right-hand panel with a scrollable body and a sticky footer, Escape to close,
 * a focus trap, and focus returned to the trigger on close. Keeping one shell
 * means Trip Details and Leave Management cannot drift apart visually.
 */
export default function SideDrawer({
  title,
  subtitle,
  icon,
  onClose,
  closeLabel = "Close drawer",
  closeDisabled = false,
  size = "default",
  panelClassName = "",
  footer,
  children,
}) {
  const closeRef = useRef(null);
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const closeDisabledRef = useRef(closeDisabled);
  const generatedId = useId();
  const titleId = `${generatedId}-title`;
  const subtitleId = `${generatedId}-subtitle`;

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    closeDisabledRef.current = closeDisabled;
  }, [closeDisabled]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        // Escape must respect the same busy lock as the close button and the
        // backdrop, or a pending save could outlive the drawer it started in.
        if (!closeDisabledRef.current) onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = getFocusableElements(panelRef.current);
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

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      const fallback = document.querySelector(
        "[data-drawer-return-focus], main h1",
      );
      const target =
        previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected
          ? previouslyFocused
          : fallback;
      if (target instanceof HTMLElement) {
        if (!target.hasAttribute("tabindex")) {
          target.setAttribute("tabindex", "-1");
          target.addEventListener(
            "blur",
            () => target.removeAttribute("tabindex"),
            { once: true },
          );
        }
        target.focus();
      }
    };
  }, []);

  return (
    <>
      <div
        className={styles.backdrop}
        onClick={closeDisabled ? undefined : onClose}
        aria-hidden="true"
      />
      <aside
        ref={panelRef}
        className={`${styles.panel} ${styles[size] || ""} ${panelClassName}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subtitle ? subtitleId : undefined}
        data-ui-surface="light"
      >
        <header className={styles.top}>
          <div className={styles.headingRow}>
            {icon && <span className={styles.headingIcon} aria-hidden="true">{icon}</span>}
            <div className={styles.heading}>
              <h2 id={titleId} className={styles.title}>{title}</h2>
              {subtitle && <p id={subtitleId} className={styles.subtitle}>{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            ref={closeRef}
            className={styles.close}
            onClick={onClose}
            aria-label={closeLabel}
            disabled={closeDisabled}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <div className={styles.scroll} tabIndex={0}>{children}</div>
        {footer && <footer className={styles.footer}>{footer}</footer>}
      </aside>
    </>
  );
}
