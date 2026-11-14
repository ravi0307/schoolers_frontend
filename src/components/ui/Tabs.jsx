import { useState, useRef, useEffect } from "react";
import styles from "./Tabs.module.css";

/**
 * Accessible tabs component with keyboard navigation.
 * Follows WAI-ARIA tabs pattern.
 *
 * Props:
 * - tabs: [{ id, label, icon? }]
 * - variant: "underline" (default) | "pills"
 * - hidePanel: render only the tab list (the caller renders panels itself)
 * - header: optional node rendered to the left of the tab list
 */
export default function Tabs({
  tabs,
  value,
  onChange,
  className,
  children,
  renderPanel,
  variant = "underline",
  hidePanel = false,
  header = null,
}) {
  const [activeTab, setActiveTab] = useState(value || tabs[0]?.id);
  const tabRefs = useRef({});
  const panelRef = useRef(null);

  useEffect(() => {
    if (value !== undefined && value !== activeTab) {
      setActiveTab(value);
    }
  }, [value]);

  const handleTabClick = (tabId) => {
    setActiveTab(tabId);
    onChange?.(tabId);
  };

  const handleKeyDown = (e, tabId, index) => {
    let newIndex = index;
    switch (e.key) {
      case "ArrowRight":
        e.preventDefault();
        newIndex = (index + 1) % tabs.length;
        break;
      case "ArrowLeft":
        e.preventDefault();
        newIndex = (index - 1 + tabs.length) % tabs.length;
        break;
      case "Home":
        e.preventDefault();
        newIndex = 0;
        break;
      case "End":
        e.preventDefault();
        newIndex = tabs.length - 1;
        break;
      default:
        return;
    }
    const newTabId = tabs[newIndex].id;
    setActiveTab(newTabId);
    onChange?.(newTabId);
    tabRefs.current[newTabId]?.focus();
  };

  const tablist = (
    <div
      role="tablist"
      className={[styles.tabList, styles[variant]].join(" ")}
      aria-label={tabs.length > 1 ? "Report sections" : undefined}
    >
      {tabs.map((tab, index) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            ref={(el) => { tabRefs.current[tab.id] = el; }}
            role="tab"
            id={`tab-${tab.id}`}
            aria-controls={`panel-${tab.id}`}
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            className={[styles.tab, isActive ? styles.active : ""].join(" ")}
            onClick={() => handleTabClick(tab.id)}
            onKeyDown={(e) => handleKeyDown(e, tab.id, index)}
          >
            {Icon && <Icon className={styles.tabIcon} aria-hidden="true" />}
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className={[styles.tabsContainer, hidePanel ? styles.headless : "", className].filter(Boolean).join(" ")}>
      {header ? (
        <div className={styles.tabHeaderRow}>
          <div className={styles.headerSlot}>{header}</div>
          {tablist}
        </div>
      ) : (
        tablist
      )}

      {!hidePanel && (
        <div
          ref={panelRef}
          role="tabpanel"
          id={`panel-${activeTab}`}
          aria-labelledby={`tab-${activeTab}`}
          className={styles.tabPanel}
          tabIndex={0}
        >
          {renderPanel ? renderPanel(activeTab) : children}
        </div>
      )}
    </div>
  );
}
