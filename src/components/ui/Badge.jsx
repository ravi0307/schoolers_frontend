import styles from "./Badge.module.css";

export default function Badge({ variant = "default", className, children, ...rest }) {
  return (
    <span className={`${styles.badge} ${styles[variant]} ${className || ""}`.trim()} {...rest}>
      {children}
    </span>
  );
}