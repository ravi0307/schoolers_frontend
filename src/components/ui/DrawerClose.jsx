import styles from "./DrawerClose.module.css";

export default function DrawerClose({ onClick, className, ...rest }) {
  const handleClick = (e) => {
    e.stopPropagation();
    if (onClick) onClick();
  };
  return <button className={`${styles.close} ${className || ""}`.trim()} onClick={handleClick} {...rest} aria-label="Close" />;
}