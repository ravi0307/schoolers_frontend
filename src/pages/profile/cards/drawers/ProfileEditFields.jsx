import DatePicker from "../../../../components/ui/DatePicker";
import FormField from "../../../../components/ui/FormField";
import Select from "../../../../components/ui/Select";
import { FIELD_CONFIG, todayIso } from "../../profileFieldConfig";
import styles from "../ProfileCards.module.css";

/** Renders the inputs for a list of already-authorized profile fields. */
export default function ProfileEditFields({ fields, form, onChange, disabled = false }) {
  return (
    <div className={styles.formGrid}>
      {fields.map((field) => {
        const config = FIELD_CONFIG[field];
        if (!config) return null;
        const id = `teacher-profile-${field}`;
        return (
          <FormField
            key={field}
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
                onChange={onChange(field)}
                placeholder={config.placeholder}
                disabled={disabled}
              />
            ) : config.type === "select" ? (
              <Select
                id={id}
                value={form[field] ?? ""}
                onChange={onChange(field)}
                disabled={disabled}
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
                onChange={onChange(field)}
                max={todayIso()}
                autoComplete={config.autoComplete}
                disabled={disabled}
              />
            ) : (
              <input
                id={id}
                className={styles.input}
                type={config.type}
                value={form[field] ?? ""}
                onChange={onChange(field)}
                autoComplete={config.autoComplete}
                placeholder={config.placeholder}
                required={config.required}
                disabled={disabled}
              />
            )}
          </FormField>
        );
      })}
    </div>
  );
}
