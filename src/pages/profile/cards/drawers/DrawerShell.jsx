import { useEffect, useId, useState } from "react";
import Button from "../../../../components/ui/Button";
import RightDrawer from "../../../../components/ui/RightDrawer";
import styles from "../ProfileCards.module.css";

/**
 * The profile drawer shell: RightDrawer plus a fixed Cancel/Save footer and an
 * inline unsaved-changes guard.
 *
 * Closing with a dirty form (backdrop, Escape or Cancel) swaps the footer for
 * a "discard?" decision rendered inside the drawer. No browser confirm, no
 * second centered dialog — the interaction stays in the right-side panel.
 */
export default function DrawerShell({
  title,
  subtitle,
  icon,
  onClose,
  dirty = false,
  saving = false,
  error = "",
  submitLabel = "Save changes",
  submitDisabled = false,
  footerStart = null,
  onSubmit,
  children,
}) {
  const generatedId = useId();
  const formId = `teacher-profile-form-${generatedId.replaceAll(":", "")}`;
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);

  useEffect(() => {
    if (!dirty) setConfirmingDiscard(false);
  }, [dirty]);

  function requestClose() {
    if (saving) return;
    if (dirty) {
      setConfirmingDiscard(true);
      return;
    }
    onClose();
  }

  // A dirty form can still submit implicitly: a single input submits on Enter
  // even when the footer has been replaced by the discard decision. Block that
  // while the decision is open or a save is already in flight.
  function handleSubmit(event) {
    if (confirmingDiscard || saving) {
      event.preventDefault();
      return;
    }
    onSubmit?.(event);
  }

  const footer = confirmingDiscard ? (
    <div className={`${styles.footerRow} ${styles.footerRowBetween}`}>
      <span className={styles.footerNote}>You have unsaved changes.</span>
      <div className={styles.footerActions}>
        <Button variant="subtle" onClick={() => setConfirmingDiscard(false)}>
          Keep editing
        </Button>
        <Button variant="danger" onClick={onClose}>
          Discard changes
        </Button>
      </div>
    </div>
  ) : (
    <div className={styles.footerRow}>
      <div className={styles.footerStart}>{footerStart}</div>
      <div className={styles.footerActions}>
        <Button variant="subtle" onClick={requestClose} disabled={saving}>
          Cancel
        </Button>
        <Button
          variant="teal"
          type="submit"
          form={formId}
          loading={saving}
          disabled={submitDisabled}
        >
          {saving ? "Saving…" : submitLabel}
        </Button>
      </div>
    </div>
  );

  return (
    <RightDrawer open
      className={styles.drawerTheme}
      title={title}
      description={subtitle}
      icon={icon}
      onClose={requestClose}
      footer={footer}
    >
      <form id={formId} className={styles.drawerForm} onSubmit={handleSubmit} noValidate>
        {children}
        {error ? (
          <p className={styles.drawerError} role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </RightDrawer>
  );
}
