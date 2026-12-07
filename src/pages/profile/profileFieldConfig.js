/**
 * Field metadata shared by every profile edit surface.
 *
 * The teacher page's right-side drawers and the shared EditProfileDialog read
 * the same config, so a field cannot be labelled or validated differently
 * depending on where it is edited. Only fields the server advertises in
 * `editable_fields` are ever rendered; this file never grants edit rights.
 */

export const FIELD_CONFIG = {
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

/** Every editable field, in a stable display order. */
export const ALL_EDITABLE_ORDER = [
  "full_name",
  "phone",
  "date_of_birth",
  "gender",
  "marital_status",
  "present_address",
  "permanent_address",
  "address",
  "emergency_number",
];

/** The personal-information card's editable subset. */
export const PERSONAL_FIELD_ORDER = [
  "full_name",
  "date_of_birth",
  "gender",
  "marital_status",
  "present_address",
];

/** The contact-information card's editable subset (email is read-only). */
export const CONTACT_FIELD_ORDER = [
  "phone",
  "emergency_number",
  "permanent_address",
  "address",
];

export function todayIso() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * Trim the way the backend trims (`_text`), so "  " and "" both compare equal
 * to a missing value and an unchanged field never produces a pointless PATCH.
 */
export function normalizeValue(value) {
  if (value === null || value === undefined) return "";
  return typeof value === "string" ? value.trim() : String(value);
}

/** Intersect a desired display order with what the server allows this role. */
export function editableFields(profile, order) {
  const allowed = new Set(profile?.editable_fields || []);
  return order.filter((field) => allowed.has(field) && FIELD_CONFIG[field]);
}

/**
 * Current value for a form field.
 *
 * The read model exposes the person's name as `display_name` while the write
 * contract accepts `full_name`, so the two names must be bridged here rather
 * than copied into every form's seed code.
 */
export function profileFieldValue(profile, field) {
  if (!profile) return "";
  if (field === "full_name") {
    return profile.full_name ?? profile.display_name ?? "";
  }
  return profile[field] ?? "";
}
