import styles from "./DrawerFooter.module.css";

export default function DrawerFooter({ children, className, ...rest }) {
  return <footer className={`${styles.footer} ${className || ""}`.trim()} {...rest}>{children}</footer>;
}