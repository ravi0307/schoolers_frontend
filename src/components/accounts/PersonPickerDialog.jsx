/**
 * A person picker for the tab-level "record payment" action.
 *
 * The row action already knows who it is about. The button in the filter bar
 * does not, so it asks first instead of guessing or opening a form for whoever
 * happens to be first on the page.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import styles from "./PersonPickerDialog.module.css";

function initials(name) {
  return String(name || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "—";
}

export default function PersonPickerDialog({
  title,
  searchLabel,
  people,
  onClose,
  onPick,
  // "modal" centers the panel; "drawer" slides in from the right
  mode = "modal",
}) {
  const [query, setQuery] = useState("");
  const inputRef = useRef(null);
  const boxRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    function trap(event) {
      if (event.key !== "Tab") return;
      const box = boxRef.current;
      if (!box) return;
      const focusable = [...box.querySelectorAll(
        'button:not([disabled]), input:not([disabled])',
      )].filter((element) => element.getClientRects().length > 0);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        event.preventDefault();
        box.focus();
      } else if (event.shiftKey && (document.activeElement === first || document.activeElement === box)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === box)) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", trap);
    return () => document.removeEventListener("keydown", trap);
  }, []);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return people;
    return people.filter((person) =>
      `${person.name} ${person.meta || ""} ${person.label || ""}`
        .toLowerCase()
        .includes(needle)
    );
  }, [people, query]);

  // Choose panel class based on mode: "modal" centers, "drawer" slides from right
  const panelClass = mode === "drawer" ? styles.drawerPanel : styles.panel;

  return (
    <div
      className={styles.overlay}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={boxRef}
        className={panelClass}
        role="dialog"
        aria-modal="true"
        aria-labelledby="person-picker-title"
      >
        <header className={styles.head}>
          <h2 id="person-picker-title" className={styles.title}>{title}</h2>
          <button
            type="button"
            className={styles.close}
            onClick={onClose}
            aria-label="Close person picker"
          >
            ×
          </button>
        </header>

        <div className={styles.searchWrap}>
          <Search size={16} aria-hidden="true" />
          <input
            ref={inputRef}
            className={styles.search}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={searchLabel}
            aria-label={searchLabel}
          />
        </div>

        <div className={styles.list}>
          {visible.length === 0 ? (
            <p className={styles.empty}>No one matches “{query.trim()}”.</p>
          ) : (
            visible.map((person) => (
              <button
                key={person.id}
                type="button"
                className={styles.person}
                onClick={() => onPick(person)}
              >
                <span className={styles.avatar} aria-hidden="true">
                  {initials(person.name)}
                </span>
                <span className={styles.copy}>
                  <span className={styles.name}>{person.name}</span>
                  {person.meta && <span className={styles.meta}>{person.meta}</span>}
                </span>
              </button>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
