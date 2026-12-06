import { useMemo, useState } from "react";
import { Info, X } from "lucide-react";
import Button from "../../components/ui/Button";
import DatePicker from "../../components/ui/DatePicker";
import FormField from "../../components/ui/FormField";
import Modal from "../../components/ui/Modal";
import Select from "../../components/ui/Select";
import { apiErrorMessage } from "../../api/client";
import * as profileApi from "../../api/profile";
import { useToast } from "../../context/ToastContext";
import { EDITABLE_FIELD_ORDER } from "./profileConfig";
import styles from "./Profile.module.css";

const FIELD_CONFIG = {
  full_name: {
    label: "Full name",
    type: "text",
    span: true,
    required: true,
    autoComplete: "name",
    placeholder: "Your full name",
  },
  phone: {
    label: "Phone number",
    type: "tel",
    autoComplete: "tel",
    placeholder: "Phone number",
  },
  date_of_birth: {
    label: "Date of birth",
    type: "date",
    autoComplete: "bday",
  },
  gender: {
    label: "Gender",
    type: "select",
    options: ["Male", "Female", "Other"],
  },
  marital_status: {
    label: "Marital status",
    type: "select",
    options: ["Single", "Married", "Divorced", "Widowed"],
  },
  present_address: {
    label: "Present address",
    type: "textarea",
    span: true,
    placeholder: "Where you currently live",
  },
  permanent_address: {
    label: "Permanent address",
    type: "textarea",
    span: true,
    placeholder: "Your permanent address",
  },
  address: {
    label: "Address",
    type: "textarea",
    span: true,
    placeholder: "Your home address",
  },
  emergency_number: {
    label: "Emergency contact number",
    type: "tel",
    autoComplete: "tel",
    placeholder: "Someone we can call in an emergency",
  },
};

function todayIso() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export default function EditProfileDialog({ profile, onClose, onSaved }) {
  const toast = useToast();
  const fields = useMemo(
    () =>
      EDITABLE_FIELD_ORDER.filter((field) =>
        (profile.editable_fields || []).includes(field)
      ),
    [profile.editable_fields]
  );
  const [form, setForm] = useState(() =>
    Object.fromEntries(fields.map((field) => [field, profile[field] ?? ""]))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const set = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setError("");
  };

  async function submit(event) {
    event.preventDefault();

    if (fields.includes("full_name") && !String(form.full_name || "").trim()) {
      setError("Full name cannot be empty.");
      return;
    }

    const payload = {};
    for (const field of fields) {
      const raw = form[field];
      const value = typeof raw === "string" ? raw.trim() : raw;
      const next = value === "" ? null : value;
      const original = profile[field] ?? null;
      if (next !== original) payload[field] = next;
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

  return (
    <Modal onClose={onClose} titleId="profile-edit-title">
      <form onSubmit={submit}>
        <div className={styles.modalHeader}>
          <h2 id="profile-edit-title" className={styles.modalTitle}>
            Edit Profile
          </h2>
          <button
            type="button"
            className={styles.modalClose}
            onClick={onClose}
            aria-label="Close"
          >
            <X size={17} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.modalBody}>
          <p className={styles.modalNotice}>
            <Info size={15} aria-hidden="true" />
            <span>
              Only fields your account can change are shown. Username, email,
              role and school are managed elsewhere.
            </span>
          </p>

          <div className={styles.formGrid}>
            {fields.map((field) => {
              const config = FIELD_CONFIG[field];
              if (!config) return null;
              const id = `profile-edit-${field}`;
              return (
                <div
                  key={field}
                  className={config.span ? styles.formSpan : undefined}
                >
                  <FormField
                    id={id}
                    label={config.label}
                    required={config.required}
                  >
                    {config.type === "textarea" ? (
                      <textarea
                        id={id}
                        className={styles.input}
                        rows={3}
                        value={form[field] ?? ""}
                        onChange={set(field)}
                        placeholder={config.placeholder}
                      />
                    ) : config.type === "select" ? (
                      <Select
                        id={id}
                        value={form[field] ?? ""}
                        onChange={set(field)}
                      >
                        <option value="">Select {config.label.toLowerCase()}</option>
                        {config.options.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </Select>
                    ) : config.type === "date" ? (
                      <DatePicker
                        id={id}
                        value={form[field] ?? ""}
                        onChange={set(field)}
                        max={todayIso()}
                        autoComplete={config.autoComplete}
                        className={`${styles.input} ${styles.dateInput}`}
                      />
                    ) : (
                      <input
                        id={id}
                        className={styles.input}
                        type={config.type}
                        value={form[field] ?? ""}
                        onChange={set(field)}
                        autoComplete={config.autoComplete}
                        placeholder={config.placeholder}
                        required={config.required}
                      />
                    )}
                  </FormField>
                </div>
              );
            })}
          </div>

          {error && (
            <p className={styles.formError} role="alert">
              {error}
            </p>
          )}
        </div>

        <div className={styles.modalFooter}>
          <Button variant="subtle" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="teal" loading={saving}>
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
