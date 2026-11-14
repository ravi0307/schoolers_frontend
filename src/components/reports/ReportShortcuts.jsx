import {
  BookOpenCheck,
  CalendarCheck2,
  ChevronRight,
  ReceiptText,
  Wallet,
} from "lucide-react";
import styles from "./ReportShortcuts.module.css";

const SHORTCUTS = [
  {
    id: "student-progress",
    label: "Student Progress Report",
    icon: BookOpenCheck,
    tab: "students",
  },
  {
    id: "staff-salary",
    label: "Staff Salary Report",
    icon: Wallet,
    tab: "staff",
  },
  {
    id: "attendance-summary",
    label: "Attendance Summary",
    icon: CalendarCheck2,
    tab: "analytics",
  },
  {
    id: "fee-collection",
    label: "Fee Collection Report",
    icon: ReceiptText,
    tab: "analytics",
  },
];

function ReportShortcuts({ activeTab, onTabChange }) {
  return (
    <ul className={styles.container} aria-label="Report shortcuts">
      {SHORTCUTS.map((shortcut) => {
        const Icon = shortcut.icon;
        const isActive = activeTab === shortcut.tab;
        return (
          <li key={shortcut.id}>
            <button
              type="button"
              className={[styles.shortcut, isActive ? styles.active : ""].join(" ")}
              onClick={() => onTabChange?.(shortcut.tab)}
              aria-current={isActive ? "true" : undefined}
            >
              <span className={styles.iconWrapper}>
                <Icon className={styles.icon} aria-hidden="true" />
              </span>
              <span className={styles.label}>{shortcut.label}</span>
              <ChevronRight className={styles.chevron} aria-hidden="true" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export default ReportShortcuts;
