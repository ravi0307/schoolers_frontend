import styles from "./DrawerContent.module.css";

export default function DrawerContent({ children, className, ...rest }) {
  return <div className={`${styles.content} ${className || ""}`.trim()} {...rest}>{children}</div>;
}