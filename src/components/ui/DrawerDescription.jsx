import styles from "./DrawerDescription.module.css";

export default function DrawerDescription({ className, children, ...rest }) {
  return <p className={`${styles.description} ${className || ""}`.trim()} {...rest}>{children}</p>;
}