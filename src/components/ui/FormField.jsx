import { Children, cloneElement, Fragment, isValidElement, useId } from "react";
import styles from "./FormField.module.css";

const NATIVE_CONTROLS = new Set(["input", "select", "textarea"]);

function countNativeControls(children) {
  let count = 0;
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    if (typeof child.type === "string" && NATIVE_CONTROLS.has(child.type)) {
      count += 1;
    } else if (child.type === Fragment || typeof child.type === "string") {
      count += countNativeControls(child.props.children);
    }
  });
  return count;
}

function countCustomControls(children) {
  let count = 0;
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === Fragment || typeof child.type === "string") {
      count += countCustomControls(child.props.children);
    } else if (
      child.props.id != null
      || child.props.name != null
      || child.props["aria-label"] != null
      || child.props.value !== undefined
      || child.props.defaultValue !== undefined
      || child.props.checked !== undefined
      || child.props.defaultChecked !== undefined
      || typeof child.props.onChange === "function"
      || child.props.children !== undefined
    ) {
      count += 1;
    }
  });
  return count;
}

function findControlId(children) {
  let controlId;
  Children.forEach(children, (child) => {
    if (controlId || !isValidElement(child)) return;
    if (typeof child.type === "string" && NATIVE_CONTROLS.has(child.type)) {
      controlId = child.props.id;
      return;
    }
    if (child.type !== Fragment && typeof child.type !== "string") {
      controlId = child.props.id;
      return;
    }
    controlId = findControlId(child.props.children);
  });
  return controlId;
}

function connectControl(child, {
  id,
  required,
  error,
  describedBy,
  canAssignNativeId,
  canAssignCustomId,
}) {
  if (!isValidElement(child)) return child;

  const nativeControl = typeof child.type === "string" && NATIVE_CONTROLS.has(child.type);
  const customControl = typeof child.type !== "string" && child.type !== Fragment;
  const matchingControl = id !== undefined && child.props.id === id;
  if (nativeControl || matchingControl || (customControl && canAssignCustomId)) {
    const childDescribedBy = [...new Set([
      child.props["aria-describedby"],
      describedBy,
    ].filter(Boolean).flatMap((value) => value.split(/\s+/)))].join(" ");

    return cloneElement(child, {
      ...(child.props.id == null && id && (nativeControl ? canAssignNativeId : canAssignCustomId)
        ? { id }
        : {}),
      required: required || child.props.required || undefined,
      "aria-describedby": childDescribedBy || undefined,
      "aria-invalid": error ? true : child.props["aria-invalid"],
    });
  }

  if (child.props.children === undefined) return child;

  return cloneElement(
    child,
    {},
    Children.map(child.props.children, (nestedChild) => connectControl(nestedChild, {
      id,
      required,
      error,
      describedBy,
      canAssignNativeId,
      canAssignCustomId,
    })),
  );
}

export default function FormField({
  id,
  label,
  hint,
  error,
  required = false,
  className = "",
  children,
}) {
  const generatedId = useId();
  const nativeControlCount = countNativeControls(children);
  const customControlCount = countCustomControls(children);
  const topLevelChildren = Children.toArray(children);
  const directCustomControl = topLevelChildren.length === 1
    && isValidElement(topLevelChildren[0])
    && typeof topLevelChildren[0].type !== "string"
    && topLevelChildren[0].type !== Fragment;
  const wrappedCustomControl = topLevelChildren.length > 0
    && topLevelChildren.every((child) =>
      isValidElement(child) && (child.type === Fragment || typeof child.type === "string")
    )
    && nativeControlCount === 0
    && customControlCount === 1;
  const canAssignCustomId = directCustomControl || wrappedCustomControl;
  const controlId = id
    ?? findControlId(children)
    ?? ((nativeControlCount === 1 || canAssignCustomId) ? generatedId : undefined);
  const hintId = controlId && hint ? `${controlId}-hint` : undefined;
  const errorId = controlId && error ? `${controlId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ");
  const controls = Children.map(children, (child) => connectControl(child, {
    id: controlId,
    required,
    error,
    describedBy,
    canAssignNativeId: nativeControlCount === 1,
    canAssignCustomId,
  }));

  return (
    <div className={`${styles.field} ${className}`.trim()}>
      <label htmlFor={controlId}>
        {label}
        {required && <span className={styles.required} aria-hidden="true"> *</span>}
      </label>
      {controls}
      {hint && <p className={styles.hint} id={hintId}>{hint}</p>}
      {error && <p className={styles.error} id={errorId} role="alert">{error}</p>}
    </div>
  );
}
