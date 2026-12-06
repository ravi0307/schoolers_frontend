import { Info } from "lucide-react";
import styles from "./Profile.module.css";

const cx = (...parts) => parts.filter(Boolean).join(" ");

/** A labelled value grid used by every profile tab. */
export function InfoGrid({ children, className = "" }) {
  return <dl className={cx(styles.infoGrid, className)}>{children}</dl>;
}

export function InfoField({
  label,
  value,
  emptyLabel = "Not provided",
  className = "",
  children,
}) {
  const text = value === null || value === undefined ? "" : String(value).trim();
  const empty = !text && !children;
  return (
    <div className={cx(styles.infoField, className)}>
      <dt className={styles.infoLabel}>{label}</dt>
      <dd className={cx(styles.infoValue, empty && styles.infoValueMuted)}>
        {children || (empty ? emptyLabel : text)}
      </dd>
    </div>
  );
}

export function Section({ title, hint, action, children, className = "" }) {
  return (
    <section className={cx(styles.section, className)}>
      <div className={styles.sectionHead}>
        <div className={styles.sectionHeading}>
          <h2 className={styles.sectionTitle}>{title}</h2>
          {hint && <p className={styles.sectionHint}>{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** A quiet explanation for read-only or not-yet-available information. */
export function Notice({ children, icon: Icon = Info }) {
  return (
    <p className={styles.notice}>
      <Icon size={16} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

export function Chip({ children }) {
  return <span className={styles.chip}>{children}</span>;
}
