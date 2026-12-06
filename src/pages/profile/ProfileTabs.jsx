import { useRef } from "react";
import styles from "./Profile.module.css";

const cx = (...parts) => parts.filter(Boolean).join(" ");

/**
 * The profile's section tabs.
 *
 * Follows the WAI-ARIA tabs pattern: one tab is reachable with Tab, the arrow
 * keys move between tabs, and each tab controls its own panel. The teal
 * underline is the active marker.
 */
export default function ProfileTabs({ tabs, value, onChange, children }) {
  const tabRefs = useRef([]);

  function selectTab(index) {
    const tab = tabs[index];
    if (!tab) return;
    onChange(tab.id);
    tabRefs.current[index]?.focus();
  }

  function handleKeyDown(event, index) {
    let next = null;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    if (next === null) return;
    event.preventDefault();
    selectTab(next);
  }

  return (
    <div className={styles.tabsWrap}>
      <div className={styles.tabList} role="tablist" aria-label="Profile sections">
        {tabs.map((tab, index) => {
          const selected = tab.id === value;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              ref={(node) => {
                tabRefs.current[index] = node;
              }}
              type="button"
              role="tab"
              id={`profile-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`profile-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              className={cx(styles.tab, selected && styles.tabActive)}
              onClick={() => onChange(tab.id)}
              onKeyDown={(event) => handleKeyDown(event, index)}
            >
              {Icon && <Icon size={15} aria-hidden="true" />}
              {tab.label}
            </button>
          );
        })}
      </div>

      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`profile-panel-${tab.id}`}
          aria-labelledby={`profile-tab-${tab.id}`}
          hidden={tab.id !== value}
          className={styles.panel}
        >
          {tab.id === value ? children : null}
        </div>
      ))}
    </div>
  );
}
