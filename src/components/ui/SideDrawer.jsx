import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import styles from "./SideDrawer.module.css";
import getFocusableElements from "./focusableElements";

// The body scroll lock is shared by every drawer. Stacked drawers (an album
// under the media viewer) each hold a lock; the first lock captures the page's
// original overflow and only the last release restores it, so a route change
// that unmounts both in either order cannot leave the page stuck at "hidden".
let bodyScrollLocks = 0;
let bodyOverflowBeforeLock = "";

function lockBodyScroll() {
  if (bodyScrollLocks === 0) {
    bodyOverflowBeforeLock = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  bodyScrollLocks += 1;
}

function releaseBodyScroll() {
  bodyScrollLocks = Math.max(0, bodyScrollLocks - 1);
  if (bodyScrollLocks === 0) {
    document.body.style.overflow = bodyOverflowBeforeLock;
  }
}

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
  initialFocusRef,
  suspended = false,
  footer,
  children,
}) {
  const closeRef = useRef(null);
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const suspendedRef = useRef(suspended);
  const generatedId = useId();
  const titleId = `${generatedId}-title`;
  const subtitleId = `${generatedId}-subtitle`;

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    suspendedRef.current = suspended;
  }, [suspended]);

  // Focus boundaries: a sentinel on each side redirects focus back into the
  // panel. Unlike cancelling Tab on the last element, this lets native video
  // controls receive Tab and keep their own internal focus movement.
  function focusEdge(edge) {
    const focusable = getFocusableElements(panelRef.current);
    if (!focusable.length) return;
    const target = edge === "last" ? focusable[focusable.length - 1] : focusable[0];
    target.focus();
  }

  useEffect(() => {
    if (suspendedRef.current) return undefined;
    const previouslyFocused = document.activeElement;
    lockBodyScroll();
    (initialFocusRef?.current ?? closeRef.current)?.focus();

    const onKeyDown = (event) => {
      if (suspendedRef.current) return;
      if (event.key === "Escape") onCloseRef.current();
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      releaseBodyScroll();
      document.removeEventListener("keydown", onKeyDown);
      // A drawer can hide its own opener (the mobile academic-year rail closes
      // when the terms drawer opens). Skip targets that are no longer rendered
      // so focus lands on a visible control instead of a display:none button.
      const isVisible = (element) =>
        element instanceof HTMLElement && element.isConnected && element.getClientRects().length > 0;
      // Query the marked return control separately: a comma-separated selector
      // returns the first match in document order, which would pick the page
      // heading ahead of the explicitly marked Filters button.
      const marked = Array.from(
        document.querySelectorAll("[data-drawer-return-focus]"),
      ).find(isVisible);
      const heading = document.querySelector("main h1");
      const fallback = marked ?? (isVisible(heading) ? heading : null);
      const target = isVisible(previouslyFocused) ? previouslyFocused : fallback;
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
  }, [initialFocusRef]);

  return (
    <>
      <div
        className={styles.backdrop}
        onClick={closeDisabled || suspended ? undefined : onClose}
        aria-hidden="true"
      />
      {!suspended && (
        <span
          tabIndex={0}
          className={styles.sentinel}
          data-drawer-sentinel="start"
          onFocus={() => focusEdge("last")}
        />
      )}
      <aside
        ref={panelRef}
        className={`${styles.panel} ${size === "wide" ? styles.wide : ""} ${panelClassName}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-hidden={suspended ? "true" : undefined}
        aria-labelledby={titleId}
        aria-describedby={subtitle ? subtitleId : undefined}
        data-ui-surface="light"
        // When a second drawer covers this one (album under the media viewer),
        // keep it mounted for scroll state but inert so it is not a second live
        // modal for pointer or assistive-technology users.
        inert={suspended}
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
      {!suspended && (
        <span
          tabIndex={0}
          className={styles.sentinel}
          data-drawer-sentinel="end"
          onFocus={() => focusEdge("first")}
        />
      )}
    </>
  );
}
