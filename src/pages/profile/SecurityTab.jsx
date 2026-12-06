import { useState } from "react";
import { LockKeyhole, ShieldCheck } from "lucide-react";
import Button from "../../components/ui/Button";
import PasswordInput from "../../components/ui/PasswordInput";
import { apiErrorMessage } from "../../api/client";
import * as authApi from "../../api/auth";
import { useToast } from "../../context/ToastContext";
import { InfoField } from "./ProfileFields";
import styles from "./Profile.module.css";

function validate({ currentPassword, newPassword, confirmPassword }) {
  if (!currentPassword) return "Enter your current password";
  if (newPassword.length < 8) return "The new password must be at least 8 characters";
  if (newPassword !== confirmPassword) return "The two new passwords do not match";
  return null;
}

function PasswordForm() {
  const toast = useToast();
  const [form, setForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const set = (key) => (event) => {
    setForm((current) => ({ ...current, [key]: event.target.value }));
    setFormError("");
  };

  async function submit(event) {
    event.preventDefault();
    const problem = validate(form);
    if (problem) {
      setFormError(problem);
      toast(problem);
      return;
    }
    setSaving(true);
    try {
      await authApi.changePassword(form.currentPassword, form.newPassword);
      toast("Your password has been changed");
      // Clear the box rather than leaving a now-stale current password in it.
      setForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
    } catch (err) {
      const message = apiErrorMessage(err);
      setFormError(message);
      toast(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className={styles.passwordForm} onSubmit={submit}>
      <PasswordInput
        id="profile-current-password"
        label="Current password"
        autoComplete="current-password"
        value={form.currentPassword}
        onChange={set("currentPassword")}
      />
      <PasswordInput
        id="profile-new-password"
        label="New password"
        autoComplete="new-password"
        value={form.newPassword}
        onChange={set("newPassword")}
        hint="Use at least 8 characters."
      />
      <PasswordInput
        id="profile-confirm-password"
        label="Confirm new password"
        autoComplete="new-password"
        value={form.confirmPassword}
        onChange={set("confirmPassword")}
      />
      {formError && (
        <p className={styles.formError} role="alert">
          {formError}
        </p>
      )}
      <div className={styles.formActions}>
        <Button type="submit" variant="teal" loading={saving}>
          {saving ? "Saving…" : "Change password"}
        </Button>
      </div>
    </form>
  );
}

export default function SecurityTab({ profile }) {
  return (
    <div className={styles.tabBody}>
      <div className={styles.securityGrid}>
        <section className={styles.panelCard}>
          <h2 className={styles.panelTitle}>
            <LockKeyhole size={17} aria-hidden="true" />
            Password
          </h2>
          <p className={styles.panelHint}>
            Choose a strong password you do not reuse on another site.
          </p>
          <PasswordForm />
        </section>

        <section className={styles.panelCard}>
          <h2 className={styles.panelTitle}>
            <ShieldCheck size={17} aria-hidden="true" />
            Sign-in security
          </h2>
          <div className={styles.mfaRow}>
            <div>
              <p className={styles.mfaTitle}>Two-factor authentication</p>
              <p className={styles.mfaHint}>
                Not available for this account yet.
              </p>
            </div>
            <span className={styles.badgeMuted}>Not available</span>
          </div>
          <div className={styles.securityMeta}>
            <InfoField label="Username" value={profile.username} />
            <InfoField label="Account status" value={profile.account_status} />
          </div>
        </section>
      </div>
    </div>
  );
}
