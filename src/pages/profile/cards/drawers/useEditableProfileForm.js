import { useEffect, useMemo, useState } from "react";
import { apiErrorMessage } from "../../../../api/client";
import * as profileApi from "../../../../api/profile";
import { useToast } from "../../../../context/ToastContext";
import { normalizeValue, profileFieldValue } from "../../profileFieldConfig";

/**
 * Form state for a whitelisted self-service profile edit.
 *
 * `fields` must already be intersected with the server's `editable_fields`.
 * Only changed values are sent, and an unchanged form simply closes the
 * drawer instead of making a no-op request.
 */
export function useEditableProfileForm({ profile, fields, onSaved, onClose }) {
  const toast = useToast();
  const initial = useMemo(
    () => Object.fromEntries(fields.map((field) => [field, profileFieldValue(profile, field)])),
    [fields, profile]
  );
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Re-seed if the profile refreshes while the drawer is open.
  useEffect(() => {
    setForm(initial);
  }, [initial]);

  const setField = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setError("");
  };

  const dirty = fields.some(
    (field) => normalizeValue(form[field]) !== normalizeValue(initial[field])
  );

  async function submit(event) {
    event?.preventDefault?.();

    const payload = {};
    for (const field of fields) {
      const next = normalizeValue(form[field]) || null;
      const original = normalizeValue(initial[field]) || null;
      if (next !== original) payload[field] = next;
    }

    if (fields.includes("full_name") && !normalizeValue(form.full_name)) {
      setError("Full name cannot be empty.");
      return;
    }

    if (!Object.keys(payload).length) {
      onClose();
      return;
    }

    setSaving(true);
    try {
      const updated = await profileApi.updateMyProfile(payload);
      toast("Your profile has been updated");
      onSaved(updated);
      onClose();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return { form, setField, dirty, saving, error, submit };
}
