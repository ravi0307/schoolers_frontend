import styles from "./DrawerHeader.module.css";

export default function DrawerHeader({ children, className, ...rest }) {
  return <header className={`${styles.header} ${className}`.trim()} {...rest}>{children}</header>;
}