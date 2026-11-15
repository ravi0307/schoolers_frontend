import styles from "./DrawerContent.module.css";

export default function DrawerContent({ className, ...rest }) {
  return <div className={`${styles.content} ${className || ""}`.trim()} {...rest} />;
}