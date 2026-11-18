import { useLayoutEffect } from "react";

// Both row menus use fixed body portals. Measure after commit, before paint.
export function useRowMenu(anchor, menuRef, close) {
  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!anchor || !menu) return undefined;
    if (!anchor.isConnected) {
      close();
      return undefined;
    }
    const rect = anchor.getBoundingClientRect();
    const { width, height } = menu.getBoundingClientRect();
    const margin = 8;
    const gap = 6;
    const below = window.innerHeight - rect.bottom - gap - margin;
    const above = rect.top - gap - margin;
    const openUp = height > below && above > below;
    const available = Math.max(0, openUp ? above : below);
    const visibleHeight = Math.min(height, available);
    Object.assign(menu.style, {
      left: `${Math.max(margin, Math.min(rect.right - width, window.innerWidth - width - margin))}px`,
      top: `${openUp ? rect.top - gap - visibleHeight : rect.bottom + gap}px`,
      maxHeight: `${available}px`,
      visibility: "visible",
    });
    menu.querySelector('[role="menuitem"]')?.focus({ preventScroll: true });

    // A scroll or resize can move or replace the row beneath a fixed portal.
    const onScroll = (event) => {
      if (event.target instanceof Node && menu.contains(event.target)) return;
      const current = anchor.getBoundingClientRect();
      if (!anchor.isConnected || current.top !== rect.top || current.left !== rect.left) close();
    };
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", close);
    };
  }, [anchor, menuRef, close]);

  const onKeyDown = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
      if (anchor?.isConnected) anchor.focus({ preventScroll: true });
      return;
    }
    if (event.key === "Tab") {
      if (anchor?.isConnected) anchor.focus({ preventScroll: true });
      close();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const items = [...event.currentTarget.querySelectorAll('[role="menuitem"]:not(:disabled)')];
    if (!items.length) return;
    const index = items.indexOf(document.activeElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
      : (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    const item = items[next];
    const menu = event.currentTarget;
    item.focus({ preventScroll: true });
    const menuRect = menu.getBoundingClientRect();
    const itemRect = item.getBoundingClientRect();
    const visibleTop = menuRect.top + menu.clientTop;
    const visibleBottom = visibleTop + menu.clientHeight;
    if (itemRect.top < visibleTop) menu.scrollTop += itemRect.top - visibleTop;
    else if (itemRect.bottom > visibleBottom) menu.scrollTop += itemRect.bottom - visibleBottom;
  };

  return {
    style: { position: "fixed", top: 0, left: 0, width: 180, minWidth: 0, maxWidth: "calc(100vw - 16px)", overflowY: "auto", zIndex: 60, visibility: "hidden" },
    onKeyDown,
  };
}
