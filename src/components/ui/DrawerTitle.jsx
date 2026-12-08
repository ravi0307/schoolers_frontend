import styles from "./DrawerTitle.module.css";

export default function DrawerTitle({ className = "", children, ...rest }) {
  return <h3 className={`${styles.title} ${className}`.trim()} {...rest}>{children}</h3>;
}