import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import styles from "./RightDrawer.module.css";
import { lockBodyScroll, releaseBodyScroll } from "./bodyScrollLock";
import getFocusableElements from "./focusableElements";

const CHILD_OVERLAY_SELECTOR = '[data-date-calendar="true"], [role="dialog"][aria-modal="true"]:not([data-right-drawer]), [role="alertdialog"][aria-modal="true"]';

/** Accessible shared right-side drawer with backdrop, Escape handling and focus containment. */
export default function RightDrawer({
  open,
  title,
  description,
  icon,
  onClose,
  onBeforeClose,
  closeLabel = "Close drawer",
  closeDisabled = false,
  initialFocusRef,
  suspended = false,
  className = "",
  children,
  footer,
  size = "default",
}) {
  const panelRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const beforeCloseRef = useRef(onBeforeClose);
  beforeCloseRef.current = onBeforeClose;
  const closeDisabledRef = useRef(closeDisabled);
  closeDisabledRef.current = closeDisabled;
  const suspendedRef = useRef(suspended);
  suspendedRef.current = suspended;
  const requestClose = () => {
    if (closeDisabledRef.current || suspendedRef.current) return;
    if (beforeCloseRef.current?.() === false) return;
    closeRef.current?.();
  };
  const titleId = useId();
  const descriptionId = useId();

  // Sentinel focus boundaries let native controls (video controls, <summary>,
  // contenteditable) keep their own Tab handling while still wrapping focus
  // back into the panel when it leaves the drawer. When a child overlay owns
  // focus, redirect within that overlay instead of stealing it back.
  const focusEdge = (edge) => {
    if (suspendedRef.current) return;
    const childOverlays = Array.from(document.querySelectorAll(CHILD_OVERLAY_SELECTOR))
      .filter((overlay) => overlay.getClientRects().length > 0);
    const scope = childOverlays.at(-1) || panelRef.current;
    const items = getFocusableElements(scope);
    if (!items.length) return;
    if (edge === "last") items.at(-1).focus();
    else items[0].focus();
  };

  useEffect(() => {
    if (!open) return undefined;
    const previousFocus = document.activeElement;
    lockBodyScroll();
    const initialTarget = initialFocusRef?.current
      ?? panelRef.current?.querySelector("button, input, select, textarea, [tabindex='0']");
    initialTarget?.focus();
    const focusable = () => getFocusableElements(panelRef.current);
    const onKeyDown = (event) => {
      if (suspendedRef.current) return;
      const drawers = document.querySelectorAll("[data-right-drawer]");
      // Every open drawer installs a document listener. Only the topmost
      // portal should own keyboard input; otherwise nested drawers can fight
      // over focus and Escape can close both at once.
      if (drawers[drawers.length - 1] !== panelRef.current) return;
      const active = document.activeElement;
      const target = event.target instanceof Element ? event.target : null;
      const inChildOverlay = (element) => Boolean(element?.closest?.(CHILD_OVERLAY_SELECTOR));
      const childOverlayOpen = Array.from(document.querySelectorAll(CHILD_OVERLAY_SELECTOR))
        .some((overlay) => overlay.getClientRects().length > 0);
      // Portaled DatePicker calendars and nested confirmation dialogs sit above
      // the drawer. Let them own keyboard navigation and Escape while active.
      if (childOverlayOpen || inChildOverlay(active) || inChildOverlay(target)) return;
      if (event.key === "Escape") requestClose();
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) return event.preventDefault();
      // A focused element can drop out of the focus list (e.g. a submit button
      // that becomes disabled while saving) and leave focus orphaned on <body>.
      // Treat focus outside the panel as a wrap case so Tab returns inside.
      const outside = !panelRef.current?.contains(active);
      // Native media controls move focus internally; let the browser handle
      // those keys and rely on the sentinels to wrap when focus leaves.
      const nativeControl = active instanceof Element
        && active.matches("video[controls], audio[controls], [contenteditable='true']");
      if (outside || (!items.includes(active) && !nativeControl)) {
        event.preventDefault();
        (event.shiftKey ? items.at(-1) : items[0]).focus();
      }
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
      const target = isVisible(previousFocus) ? previousFocus : fallback;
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
  }, [open, initialFocusRef]);

  if (!open) return null;
  return createPortal(
    <div className={`${styles.overlay} ${className}`.trim()} data-right-drawer-overlay onMouseDown={(event) => event.target === event.currentTarget && requestClose()}>
      {!suspended && (
        <span
          tabIndex={0}
          className={styles.sentinel}
          data-drawer-sentinel="start"
          onFocus={() => focusEdge("last")}
        />
      )}
      <section
        ref={panelRef}
        data-right-drawer
        className={`${styles.panel} ${styles[size] || ""}`}
        role="dialog"
        aria-modal="true"
        aria-hidden={suspended ? "true" : undefined}
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        data-ui-surface="light"
        inert={suspended}
      >
        <header className={styles.header}>
          {icon && <span className={styles.icon} aria-hidden="true">{icon}</span>}
          <div className={styles.heading}><h2 id={titleId}>{title}</h2>{description && <p id={descriptionId}>{description}</p>}</div>
          <button
            type="button"
            className={styles.close}
            onClick={requestClose}
            aria-label={closeLabel}
            disabled={closeDisabled}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <div className={styles.body}>{children}</div>
        {footer && <footer className={styles.footer}>{footer}</footer>}
      </section>
      {!suspended && (
        <span
          tabIndex={0}
          className={styles.sentinel}
          data-drawer-sentinel="end"
          onFocus={() => focusEdge("first")}
        />
      )}
    </div>, document.body,
  );
}
