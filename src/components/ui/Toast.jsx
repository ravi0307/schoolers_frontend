import styles from "./Toast.module.css";

const VARIANTS = {
  info: styles.info,
  success: styles.success,
  warning: styles.warning,
  danger: styles.danger,
};

export default function Toast({ children, variant = "info", className = "" }) {
  return (
    <div
      className={[styles.toast, VARIANTS[variant] || VARIANTS.info, className, "toast"].filter(Boolean).join(" ")}
      role={variant === "danger" ? "alert" : "status"}
      aria-live={variant === "danger" ? "assertive" : "polite"}
      aria-atomic="true"
    >
      {children}
    </div>
  );
}
