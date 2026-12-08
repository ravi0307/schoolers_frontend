import styles from "./FormActions.module.css";

export default function FormActions({ children, align = "end", className = "", ...props }) {
  return (
    <div
      {...props}
      className={[styles.actions, styles[align] || "", className].filter(Boolean).join(" ")}
    >
      {children}
    </div>
  );
}
