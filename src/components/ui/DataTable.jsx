import styles from "./DataTable.module.css";

export default function DataTable({
  label,
  "aria-label": ariaLabel,
  className = "",
  children,
  ...props
}) {
  return (
    <div
      {...props}
      className={`${styles.viewport} ${className}`.trim()}
      role="region"
      aria-label={label ?? ariaLabel}
      tabIndex={0}
    >
      {children}
    </div>
  );
}
