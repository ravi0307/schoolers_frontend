import styles from "./DrawerOverlay.module.css";

export default function DrawerOverlay({ className = "", ...rest }) {
  return <div className={`${styles.overlay} ${className}`.trim()} {...rest} aria-hidden="true" />;
}