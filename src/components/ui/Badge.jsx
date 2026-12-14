import styles from "./Badge.module.css";

export default function Badge({ variant = "default", className = "", children, ...rest }) {
  const variantClass = styles[variant] || styles.default;
  return (
    <span className={[styles.badge, variantClass, className].filter(Boolean).join(" ")} {...rest}>
      {children}
    </span>
  );
}