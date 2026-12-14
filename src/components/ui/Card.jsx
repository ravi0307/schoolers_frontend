import styles from "./Card.module.css";

const VARIANTS = {
  default: "",
  raised: styles.raised,
  muted: styles.muted,
};

const PADDINGS = {
  none: styles.paddingNone,
  sm: styles.paddingSm,
  md: "",
  lg: styles.paddingLg,
};

export default function Card({
  as: Element = "div",
  variant = "default",
  padding = "md",
  className = "",
  children,
  ...props
}) {
  return (
    <Element
      {...props}
      data-ui-surface="light"
      className={[
        styles.card,
        VARIANTS[variant] ?? VARIANTS.default,
        PADDINGS[padding] ?? PADDINGS.md,
        className,
      ].filter(Boolean).join(" ")}
    >
      {children}
    </Element>
  );
}
