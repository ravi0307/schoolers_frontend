import styles from "./Input.module.css";

export default function Input({
  id,
  placeholder,
  value,
  defaultValue,
  onChange,
  disabled = false,
  readOnly = false,
  size = "md",
  className = "",
  inputClassName = "",
  rightIcon,
  leftIcon,
  type = "text",
  error,
  invalid = false,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
  ...inputProps
}) {
  const isInvalid = invalid || Boolean(error) || ariaInvalid === true || ariaInvalid === "true";
  const wrapperClassName = [
    styles.input,
    styles[size] || styles.md,
    isInvalid ? styles.invalid : "",
    disabled ? styles.disabled : "",
    readOnly ? styles.readOnly : "",
    className,
  ].filter(Boolean).join(" ");

  const valueProps = value !== undefined
    ? { value }
    : defaultValue !== undefined
      ? { defaultValue }
      : {};
  const describedBy = [
    ariaDescribedBy,
    error && id ? `${id}-error` : "",
  ].filter(Boolean).join(" ") || undefined;

  return (
    <div className={wrapperClassName}>
      {leftIcon && (
        <span className={`${styles.icon} ${styles.leftIcon}`} aria-hidden="true">
          {leftIcon}
        </span>
      )}
      <input
        {...inputProps}
        {...valueProps}
        id={id}
        type={type}
        placeholder={placeholder}
        onChange={onChange}
        disabled={disabled}
        readOnly={readOnly}
        className={`${styles.inputField} ${inputClassName}`.trim()}
        aria-invalid={ariaInvalid ?? (isInvalid || undefined)}
        aria-describedby={describedBy}
      />
      {rightIcon && (
        <span className={`${styles.icon} ${styles.rightIcon}`} aria-hidden="true">
          {rightIcon}
        </span>
      )}
    </div>
  );
}