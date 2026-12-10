import styles from "./PageHeader.module.css";

export default function PageHeader({ title, subtitle, badge, action, icon, className = "" }) {
  return (
    <header className={`${styles.header} ${className}`.trim()}>
      <div className={styles.copy}>
        <div className={styles.titleRow}>
          {icon && <span className={styles.titleIcon}>{icon}</span>}
          <h1 className={`${styles.title} scr-title page-title`}>{title}</h1>
          {badge != null && badge !== "" && <span className={styles.badge}>{badge}</span>}
        </div>
        {subtitle && <p className={`scr-sub ${styles.subtitle}`}>{subtitle}</p>}
      </div>
      {action && <div className={styles.action}>{action}</div>}
    </header>
  );
}
