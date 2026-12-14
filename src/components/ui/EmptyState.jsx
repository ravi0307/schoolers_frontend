import { Inbox } from "lucide-react";
import styles from "./EmptyState.module.css";

export default function EmptyState({ children = "Nothing here yet.", className = "", icon }) {
  const displayedIcon = icon ?? <Inbox aria-hidden="true" size={24} />;

  return (
    <div className={`${styles.empty} empty ${className}`.trim()} role="status">
      <span className={styles.icon} aria-hidden="true">{displayedIcon}</span>
      <span>{children}</span>
    </div>
  );
}
