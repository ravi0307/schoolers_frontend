import styles from "./Tab.module.css";

export default function Tab({ children, className, ...rest }) {
  return (
    <div className={`${styles.tab} ${className || ""}`.trim()} {...rest}>
      {children}
    </div>
  );
}