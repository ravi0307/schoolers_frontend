import styles from "./ProfileCards.module.css";

/** Shared card shell: icon tile, title, optional subtitle and header action. */
export default function InfoCard({
  icon: Icon,
  title,
  subtitle,
  action,
  children,
  className = "",
}) {
  return (
    <section className={`${styles.card} ${className}`.trim()} data-ui-surface="light">
      <header className={styles.cardHead}>
        <div className={styles.cardHeading}>
          {Icon ? (
            <span className={styles.cardIcon} aria-hidden="true">
              <Icon size={18} />
            </span>
          ) : null}
          <div className={styles.cardHeadingText}>
            <h2 className={styles.cardTitle}>{title}</h2>
            {subtitle ? <p className={styles.cardSubtitle}>{subtitle}</p> : null}
          </div>
        </div>
        {action ? <div className={styles.cardAction}>{action}</div> : null}
      </header>
      <div className={styles.cardBody}>{children}</div>
    </section>
  );
}

/** A definition list for label/value rows inside an InfoCard. */
export function InfoList({ children }) {
  return <dl className={styles.infoList}>{children}</dl>;
}

export function InfoRow({ label, value, children, emptyLabel = "Not provided" }) {
  const text = value === null || value === undefined ? "" : String(value).trim();
  const empty = !text && !children;
  return (
    <div className={styles.infoRow}>
      <dt className={styles.infoLabel}>{label}</dt>
      <dd className={`${styles.infoValue} ${empty ? styles.infoValueEmpty : ""}`.trim()}>
        {children || (empty ? emptyLabel : text)}
      </dd>
    </div>
  );
}
