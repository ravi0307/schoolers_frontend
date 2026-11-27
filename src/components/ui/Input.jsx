import styles from "./Input.module.css";

export default function Input({ id, placeholder, value, onChange, disabled = false, className, rightIcon, leftIcon, type = "text", ...rest }) {
  return (
    <div className={`${styles.input} ${className}`.trim()} {...rest}>
      <input
        id={id}
        type={type}
        placeholder={placeholder}
        value={value ?? ""}
        onChange={onChange}
        disabled={disabled}
        className={styles.inputField}
        aria-invalid={false}
      />
      {rightIcon || leftIcon && (
        <div className={styles.iconContainer}>
          {rightIcon ? (
            <span className={styles.icon} aria-hidden="true">{rightIcon}</span>
          ) : null}
          {leftIcon ? (
            <span className={styles.icon} aria-hidden="true">{leftIcon}</span>
          ) : null}
        </div>
      )}
    </div>
  );
}