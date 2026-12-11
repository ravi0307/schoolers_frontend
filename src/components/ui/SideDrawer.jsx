import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import styles from "./SideDrawer.module.css";
import getFocusableElements from "./focusableElements";

/**
 * The single right-side drawer shell for the app.
 *
 * It owns the dimmed backdrop, the fixed right-hand panel with a scrollable
 * body and an optional sticky footer, Escape to close, a focus trap, body
 * scroll locking, and focus returned to the trigger on close. Callers only
 * supply the heading, optional header extras, and the body/footer content, so
 * every drawer in the app cannot drift apart visually or behaviourally.
 *
 * Sizes: "compact" (read-only details), "default" (workspace), "narrow"
 * (task panel) and "wide" (long forms and reports).
 */
export default function SideDrawer({
  title,
  subtitle,
  eyebrow,
  icon,
  onClose,
  closeLabel = "Close drawer",
  closeDisabled = false,
  size = "default",
  panelClassName = "",
  headerClassName = "",
  bodyClassName = "",
  returnFocusRef,
  initialFocusRef,
  footer,
  actions,
  headerExtra,
  bodyHeader,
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
    // Capture the opener before focusing anything so dismissal returns focus to
    // it. Callers may request a specific initial target (the first form field);
    // everything else starts on Close so the shell has a predictable entry.
    const initialTarget = initialFocusRef?.current;
    if (initialTarget instanceof HTMLElement) initialTarget.focus();
    else closeRef.current?.focus();

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        // Escape must respect the same busy lock as the close button and the
        // backdrop, or a pending save could outlive the drawer it started in.
        if (!closeDisabledRef.current) onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      // The date picker portals its open calendar to document.body. While that
      // dialog is open it becomes the Tab scope, so Tab and Shift+Tab cycle
      // inside it instead of reaching the background page through the portal.
      const active = document.activeElement;
      const calendar = active instanceof Element
        ? active.closest("[data-date-calendar]")
        : null;
      // A confirmation dialog rendered inside the panel (the discard prompt)
      // is the active modal while it is open, but it has no Tab trap of its
      // own. Make it the trap scope so Tab cannot reach the obscured controls
      // behind the overlay.
      const nestedModal = panelRef.current?.querySelector("[role='alertdialog']");
      // A dialog outside this drawer (for example a ConfirmDialog stacked above
      // it) owns focus while it is open; leave Tab handling to that trap.
      const externalModal = active instanceof Element
        ? active.closest("[role='dialog']")
        : null;
      if (
        !calendar &&
        externalModal &&
        externalModal !== panelRef.current &&
        !panelRef.current?.contains(externalModal)
      ) {
        return;
      }
      const scope = calendar || nestedModal || panelRef.current;
      const focusable = getFocusableElements(scope);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      // A missing activeElement (focus on body) is pulled back into the scope.
      if (event.shiftKey && (active === first || !scope.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !scope.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      // An explicit return target (for example the row-menu trigger that
      // opened this drawer after the menu item itself unmounted) wins when it
      // is still connected. Otherwise fall back to whatever held focus on
      // open, then the page heading.
      const explicit = returnFocusRef?.current;
      const fallback = document.querySelector(
        "[data-drawer-return-focus], main h1",
      );
      const target =
        explicit instanceof HTMLElement && explicit.isConnected
          ? explicit
          : previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected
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

  const panelClass = [styles.panel, styles[size], panelClassName]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      <div
        className={styles.backdrop}
        onClick={closeDisabled ? undefined : onClose}
        aria-hidden="true"
      />
      <aside
        ref={panelRef}
        className={panelClass}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subtitle ? subtitleId : undefined}
        data-ui-surface="light"
      >
        <header className={[styles.top, headerClassName].filter(Boolean).join(" ")}>
          <div className={styles.topRow}>
            <div className={styles.headingRow}>
              {icon && <span className={styles.headingIcon} aria-hidden="true">{icon}</span>}
              <div className={styles.heading}>
                {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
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
          </div>
          {headerExtra && <div className={styles.headerExtra}>{headerExtra}</div>}
        </header>
        {bodyHeader && <div className={styles.bodyHeader}>{bodyHeader}</div>}
        <div className={[styles.scroll, bodyClassName].filter(Boolean).join(" ")} tabIndex={0}>
          {actions && <div className={styles.actions}>{actions}</div>}
          {children}
        </div>
        {footer && <footer className={styles.footer}>{footer}</footer>}
      </aside>
    </>
  );
}
