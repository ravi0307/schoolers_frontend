import { useState } from "react";
import { KeyRound } from "lucide-react";
import PasswordInput from "../../../../components/ui/PasswordInput";
import { apiErrorMessage } from "../../../../api/client";
import * as authApi from "../../../../api/auth";
import { useToast } from "../../../../context/ToastContext";
import DrawerShell from "./DrawerShell";

function validate({ currentPassword, newPassword, confirmPassword }) {
  if (!currentPassword) return "Enter your current password.";
  if (newPassword.length < 8) return "The new password must be at least 8 characters.";
  if (newPassword !== confirmPassword) return "The two new passwords do not match.";
  return null;
}

export default function ChangePasswordDrawer({ onClose }) {
  const toast = useToast();
  const [form, setForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const dirty = Boolean(
    form.currentPassword || form.newPassword || form.confirmPassword
  );

  const set = (key) => (event) => {
    setForm((current) => ({ ...current, [key]: event.target.value }));
    setError("");
  };

  async function submit(event) {
    event.preventDefault();
    const problem = validate(form);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    try {
      await authApi.changePassword(form.currentPassword, form.newPassword);
      toast("Your password has been changed");
      setForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      onClose();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <DrawerShell
      title="Change password"
      subtitle="Re-enter your current password to set a new one."
      icon={<KeyRound size={20} aria-hidden="true" />}
      onClose={onClose}
      dirty={dirty}
      saving={saving}
      error={error}
      submitLabel="Change password"
      onSubmit={submit}
    >
      <PasswordInput
        id="teacher-current-password"
        label="Current password"
        autoComplete="current-password"
        value={form.currentPassword}
        onChange={set("currentPassword")}
      />
      <PasswordInput
        id="teacher-new-password"
        label="New password"
        autoComplete="new-password"
        value={form.newPassword}
        onChange={set("newPassword")}
        hint="Use at least 8 characters."
      />
      <PasswordInput
        id="teacher-confirm-password"
        label="Confirm new password"
        autoComplete="new-password"
        value={form.confirmPassword}
        onChange={set("confirmPassword")}
      />
    </DrawerShell>
  );
}
