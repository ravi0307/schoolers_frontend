import styles from "./DrawerClose.module.css";

export default function DrawerClose({
  onClick,
  className = "",
  children,
  type = "button",
  "aria-label": ariaLabel = "Close",
  ...rest
}) {
  const handleClick = (e) => {
    e.stopPropagation();
    if (onClick) onClick();
  };
  return (
    <button
      {...rest}
      type={type}
      className={[styles.close, className].filter(Boolean).join(" ")}
      onClick={handleClick}
      aria-label={ariaLabel}
    >
      {children}
    </button>
  );
}