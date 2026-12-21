/**
 * A person picker for the tab-level "record payment" action.
 *
 * The row action already knows who it is about. The button in the filter bar
 * does not, so it asks first instead of guessing or opening a form for whoever
 * happens to be first on the page.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import RightDrawer from "../../components/ui/RightDrawer";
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
}) {
  const [query, setQuery] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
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

  return (
    <RightDrawer open title={title} onClose={onClose} closeLabel="Close person picker">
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
    </RightDrawer>
  );
}
