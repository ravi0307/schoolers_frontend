import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, CloudUpload, School } from "lucide-react";
import { useToast } from "../../context/ToastContext";
import * as schoolsApi from "../../api/schools";
import { uploadImage } from "../../api/uploads";
import { apiErrorMessage } from "../../api/client";
import { LOCATION_DATA, countries } from "../../data/locations";
import { isValidPhone, isValidEmail } from "../../utils/validation";
import SideDrawer from "../../components/ui/SideDrawer";
import Select from "../../components/ui/Select";
import { FEATURES } from "../../features/registry";
import styles from "./SchoolManagement.module.css";

const STEPS = [
  { title: "Basic Details", description: "School identity and logo" },
  { title: "Address", description: "Location and address" },
  { title: "Administrator", description: "Primary school contact" },
  { title: "Feature Access", description: "Enabled school modules" },
  { title: "Review & Create", description: "Confirm the information" },
];

// Kept as a curated list instead of free text so every school is categorised
// consistently and reports/filters can group schools reliably.
const SCHOOL_TYPE_OPTIONS = ["Co-educational", "Boys", "Girls"];

const SCHOOL_CATEGORY_OPTIONS = [
  "Government",
  "Government Aided",
  "Private Unaided",
  "Private Aided",
  "Central Government",
  "Trust / Society",
  "Other",
];

const NO_SCHOOLS = [];

// The code is a short human-readable identifier, so it is generated from the
// school name (initials, padded to at least three characters) plus a random
// suffix that keeps new schools apart even when their names match.
const CODE_SUFFIX_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomCodeSuffix(length = 4) {
  let suffix = "";
  for (let index = 0; index < length; index += 1) {
    suffix += CODE_SUFFIX_ALPHABET[Math.floor(Math.random() * CODE_SUFFIX_ALPHABET.length)];
  }
  return suffix;
}

// School names are often written in Devanagari. Codes stay ASCII, so transliterate
// the name before deriving initials instead of falling back to the generic SCH.
const DEVANAGARI_LATIN = {
  "अ": "a", "आ": "aa", "इ": "i", "ई": "ee", "उ": "u", "ऊ": "oo", "ऋ": "ri",
  "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au",
  "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n",
  "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "n",
  "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n",
  "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
  "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m",
  "य": "y", "र": "r", "ल": "l", "व": "v", "ळ": "l",
  "श": "sh", "ष": "sh", "स": "s", "ह": "h",
  "क़": "q", "ख़": "kh", "ग़": "g", "ज़": "z", "ड़": "r", "ढ़": "rh", "फ़": "f",
  "ा": "a", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "ृ": "ri",
  "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e",
  "ं": "n", "ँ": "n", "ः": "h", "्": "",
  "०": "0", "१": "1", "२": "2", "३": "3", "४": "4",
  "५": "5", "६": "6", "७": "7", "८": "8", "९": "9",
  "।": " ", "॥": " ",
};

function transliterateName(name) {
  return Array.from(name)
    .map((char) => {
      if (char in DEVANAGARI_LATIN) return DEVANAGARI_LATIN[char];
      const code = char.codePointAt(0);
      return code >= 0x0900 && code <= 0x097f ? "" : char;
    })
    .join("");
}

function schoolCodeBase(name) {
  const words = transliterateName(name)
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return "SCH";

  let base = words.map((word) => word[0]).join("");
  if (base.length < 3) base = words.join("").slice(0, 3);
  return base.slice(0, 6) || "SCH";
}

function isDuplicateCodeError(err) {
  const status = err?.response?.status;
  if (status !== 400 && status !== 409) return false;
  const message = String(err?.response?.data?.detail || err?.message || "").toLowerCase();
  return message.includes("code")
    && ["duplicate", "already", "exist", "unique", "taken"].some((word) => message.includes(word));
}

function buildSchoolCode(name, seed, existingCodes) {
  const base = schoolCodeBase(name);
  const taken = new Set((existingCodes || []).map((code) => String(code).toUpperCase()));
  let candidate = `${base}-${seed}`;
  let counter = 2;
  while (taken.has(candidate)) {
    candidate = `${base}-${seed}${counter}`;
    counter += 1;
  }
  return candidate.slice(0, 20);
}

const INITIAL_FORM = {
  name: "",
  school_type: "",
  category: "",
  established_year: "",
  status: "Active",
  address: "",
  city: "",
  state: "",
  country: "India",
  pincode: "",
  first_name: "",
  last_name: "",
  primary_contact: "",
  primary_email: "",
  alternative_contact: "",
  alternative_email: "",
  route_enabled: false,
  website_enabled: false,
  library_enabled: false,
  fees_enabled: false,
  salary_enabled: false,
  examinations_enabled: false,
};

function isValidYear(value) {
  if (!value) return true;
  const year = Number(value);
  return Number.isInteger(year) && year >= 1800 && year <= 2100;
}

export default function MasterSchoolOnboard({
  onClose,
  onCreated,
  existingSchools = NO_SCHOOLS,
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [furthestStep, setFurthestStep] = useState(0);
  const [form, setForm] = useState(INITIAL_FORM);
  const [codeSeed] = useState(() => randomCodeSuffix());
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [locationError, setLocationError] = useState("");
  const formRef = useRef(null);
  const logoInputRef = useRef(null);

  const existingCodes = useMemo(
    () => (existingSchools || NO_SCHOOLS).map((school) => school.code).filter(Boolean),
    [existingSchools],
  );
  const generatedCode = useMemo(
    () => (form.name.trim()
      ? buildSchoolCode(form.name, codeSeed, existingCodes)
      : ""),
    [form.name, codeSeed, existingCodes],
  );

  const states = form.country ? Object.keys(LOCATION_DATA[form.country] || {}) : [];
  const cities = form.country && form.state
    ? LOCATION_DATA[form.country]?.[form.state] || []
    : [];

  useEffect(() => {
    if (!logoFile) {
      setLogoPreview("");
      return undefined;
    }
    const preview = URL.createObjectURL(logoFile);
    setLogoPreview(preview);
    return () => URL.revokeObjectURL(preview);
  }, [logoFile]);

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateLocation(field, value) {
    if (field === "country") {
      setForm((current) => ({ ...current, country: value, state: "", city: "" }));
    } else if (field === "state") {
      setForm((current) => ({ ...current, state: value, city: "" }));
    } else {
      setForm((current) => ({ ...current, city: value }));
    }
    setLocationError("");
  }

  function validateStep(stepToValidate = step) {
    if (stepToValidate === 0) {
      if (!form.name.trim()) return "Enter a school name";
      if (!form.school_type) return "Select a school type";
      if (!form.category) return "Select a school category";
      if (!isValidYear(form.established_year)) {
        return "Established year must be an integer between 1800 and 2100";
      }
    }
    if (stepToValidate === 1) {
      if (!form.address.trim()) return "Enter the school address";
      if (!form.pincode.trim()) return "Enter a pincode";
      if (!form.country) return "Select a country";
      if (!states.includes(form.state)) {
        setLocationError("Select a country and state from the available locations.");
        return "Select a valid state";
      }
      if (!cities.includes(form.city)) {
        setLocationError("Select a state and city from the available locations.");
        return "Select a valid city";
      }
    }
    if (stepToValidate === 2) {
      if (!form.first_name.trim()) return "Enter the administrator's first name";
      if (!form.last_name.trim()) return "Enter the administrator's last name";
      if (!form.primary_contact.trim() || !isValidPhone(form.primary_contact)) {
        return "Enter a valid primary contact number";
      }
      if (!form.primary_email.trim() || !isValidEmail(form.primary_email)) {
        return "Enter a valid primary email address";
      }
      if (form.alternative_contact && !isValidPhone(form.alternative_contact)) {
        return "Enter a valid alternate contact number";
      }
      if (form.alternative_email && !isValidEmail(form.alternative_email)) {
        return "Enter a valid alternate email address";
      }
    }
    return null;
  }

  function next() {
    const validationError = validateStep();
    if (validationError) {
      toast(validationError);
      return;
    }
    const nextStep = Math.min(step + 1, STEPS.length - 1);
    setStep(nextStep);
    setFurthestStep((furthest) => Math.max(furthest, nextStep));
  }

  function previous() {
    setStep((current) => Math.max(current - 1, 0));
  }

  function closeDrawer() {
    if (submitting) return;
    const hasInput = Object.entries(form).some(([key, value]) => {
      if (key === "country" || key === "status" || key.endsWith("_enabled")) return false;
      return Boolean(value);
    });
    if (hasInput || logoFile) {
      if (!window.confirm("Discard this school onboarding and its unsaved changes?")) return;
    }
    onClose?.();
  }

  function handleLogoChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const allowedTypes = ["image/jpeg", "image/png"];
    if (!allowedTypes.includes(file.type)) {
      toast("Choose a PNG or JPG logo.");
      event.target.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast("School logo must be 2 MB or smaller.");
      event.target.value = "";
      return;
    }
    setLogoFile(file);
    event.target.value = "";
  }

  async function submit(event) {
    event?.preventDefault();
    for (let index = 0; index < 3; index += 1) {
      const validationError = validateStep(index);
      if (validationError) {
        setStep(index);
        toast(validationError);
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        school_type: form.school_type,
        category: form.category,
        established_year: form.established_year ? Number(form.established_year) : undefined,
        status: form.status,
        address: form.address.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        country: form.country.trim(),
        pincode: form.pincode.trim(),
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        primary_contact: form.primary_contact.trim(),
        primary_email: form.primary_email.trim(),
        alternative_contact: form.alternative_contact.trim() || undefined,
        alternative_email: form.alternative_email.trim() || undefined,
        route_enabled: form.route_enabled,
        website_enabled: form.website_enabled,
        library_enabled: form.library_enabled,
        fees_enabled: form.fees_enabled,
        salary_enabled: form.salary_enabled,
        examinations_enabled: form.examinations_enabled,
      };
      // The database enforces code uniqueness across every school, including
      // rows this browser's snapshot cannot see. Retry with a fresh suffix when
      // the server rejects the candidate as a duplicate rather than making the
      // admin resubmit the read-only value.
      let school = null;
      let attemptCode = generatedCode;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          school = await schoolsApi.createSchool({ ...payload, code: attemptCode });
          break;
        } catch (err) {
          if (attempt === 2 || !isDuplicateCodeError(err)) throw err;
          attemptCode = buildSchoolCode(
            form.name,
            randomCodeSuffix(),
            [...existingCodes, attemptCode],
          );
        }
      }
      if (!school) throw new Error("School creation failed");
      if (logoFile) {
        try {
          await uploadImage(logoFile, school.school_id);
        } catch (uploadError) {
          onCreated?.();
          toast(`School created, but its logo could not be uploaded: ${apiErrorMessage(uploadError)}`);
          navigate(`/master/schools/${school.school_id}`);
          return;
        }
      }
      onCreated?.();
      toast("School created successfully");
      navigate(`/master/schools/${school.school_id}`);
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  const featureNames = FEATURES
    .filter((feature) => form[feature.key])
    .map((feature) => feature.label);

  return (
    <SideDrawer
      title="Add New School"
      subtitle="Onboard a new school to the platform."
      icon={<School size={21} aria-hidden="true" />}
      panelClassName={styles.schoolDrawer}
      onClose={closeDrawer}
      footer={
        <div className={styles.drawerFooter}>
          {step > 0 && (
            <button className="btn ghost" type="button" onClick={previous} disabled={submitting}>
              ← Back
            </button>
          )}
          <button className="btn ghost" type="button" onClick={closeDrawer} disabled={submitting}>
            Cancel
          </button>
          {step < STEPS.length - 1 ? (
            <button className="btn primary" type="button" onClick={next} disabled={submitting}>
              Next: {STEPS[step + 1].title} →
            </button>
          ) : (
            <button
              className="btn primary"
              type="button"
              onClick={() => formRef.current?.requestSubmit()}
              disabled={submitting}
            >
              {submitting ? "Creating…" : <><Check size={16} aria-hidden="true" /> Create School</>}
            </button>
          )}
        </div>
      }
    >
      <div className={styles.onboardLayout}>
        <nav className={styles.stepNavigation} aria-label="School onboarding steps">
          <ol>
            {STEPS.map((item, index) => (
              <li key={item.title}>
                <button
                  type="button"
                  className={[
                    styles.stepButton,
                    step === index ? styles.stepButtonActive : "",
                    step > index ? styles.stepButtonComplete : "",
                  ].filter(Boolean).join(" ")}
                  disabled={index > furthestStep || submitting}
                  aria-current={step === index ? "step" : undefined}
                  onClick={() => setStep(index)}
                >
                  <span className={styles.stepNumber}>
                    {step > index ? <Check size={13} aria-hidden="true" /> : index + 1}
                  </span>
                  <span>{item.title}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <main className={styles.onboardMain}>
          <form id="school-onboard-form" ref={formRef} onSubmit={submit} noValidate>
            <div className={styles.stepHeading}>
              <h3>{step === 0 ? "Basic School Information" : STEPS[step].title}</h3>
              <p>{step === 0 ? "Enter the key details of the school." : STEPS[step].description}</p>
            </div>

            {step === 0 && (
              <div className={styles.formGrid}>
                <div className="field">
                  <label htmlFor="school-name">School Name <span className="required">*</span></label>
                  <input
                    id="school-name"
                    value={form.name}
                    onChange={(event) => updateField("name", event.target.value)}
                    required
                    maxLength={150}
                    autoComplete="organization"
                    placeholder="Enter school name"
                  />
                </div>
                <div className="field">
                  <label htmlFor="school-code">School Code</label>
                  <input
                    id="school-code"
                    value={generatedCode}
                    readOnly
                    aria-readonly="true"
                    className={styles.codeInput}
                    autoComplete="off"
                    aria-describedby="school-code-hint"
                    placeholder="Generated from school name"
                  />
                  <p id="school-code-hint" className={styles.fieldHint}>
                    Generated automatically from the school name and cannot be edited.
                  </p>
                </div>
                <div className="field">
                  <label htmlFor="school-type">School Type <span className="required">*</span></label>
                  <Select
                    id="school-type"
                    value={form.school_type}
                    onChange={(event) => updateField("school_type", event.target.value)}
                    required
                  >
                    <option value="">Select school type</option>
                    {SCHOOL_TYPE_OPTIONS.map((option) => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </Select>
                </div>
                <div className="field">
                  <label htmlFor="school-category">School Category <span className="required">*</span></label>
                  <Select
                    id="school-category"
                    value={form.category}
                    onChange={(event) => updateField("category", event.target.value)}
                    required
                  >
                    <option value="">Select school category</option>
                    {SCHOOL_CATEGORY_OPTIONS.map((option) => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </Select>
                </div>
                <div className="field">
                  <label htmlFor="established-year">Establishment Year</label>
                  <input
                    id="established-year"
                    type="number"
                    min={1800}
                    max={2100}
                    value={form.established_year}
                    onChange={(event) => updateField("established_year", event.target.value)}
                    placeholder="e.g. 2010"
                  />
                </div>
                <div className="field">
                  <label htmlFor="school-status">School Status <span className="required">*</span></label>
                  <Select
                    id="school-status"
                    value={form.status}
                    onChange={(event) => updateField("status", event.target.value)}
                    required
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </Select>
                </div>
                <div className={`field ${styles.fullRow}`}>
                  <label>School Logo</label>
                  {logoFile ? (
                    <div className={styles.filePreview}>
                      <img src={logoPreview} alt="Selected school logo preview" />
                      <span>{logoFile.name} ({Math.ceil(logoFile.size / 1024)} KB)</span>
                      <button
                        className="btn ghost sm"
                        type="button"
                        onClick={() => setLogoFile(null)}
                        disabled={submitting}
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <button
                      className={styles.fileUpload}
                      type="button"
                      aria-label="Upload school logo"
                      onClick={() => logoInputRef.current?.click()}
                      disabled={submitting}
                    >
                      <CloudUpload size={23} aria-hidden="true" />
                      <strong>Upload Logo</strong>
                      <span>PNG or JPG up to 2 MB</span>
                    </button>
                  )}
                  <input
                    ref={logoInputRef}
                    id="school-logo"
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={handleLogoChange}
                    hidden
                  />
                </div>
              </div>
            )}

            {step === 1 && (
              <div className={styles.formGrid}>
                <div className={`field ${styles.fullRow}`}>
                  <label htmlFor="school-address">Address <span className="required">*</span></label>
                  <input
                    id="school-address"
                    value={form.address}
                    onChange={(event) => updateField("address", event.target.value)}
                    required
                    maxLength={255}
                    autoComplete="street-address"
                  />
                </div>
                <div className="field">
                  <label htmlFor="school-country">Country <span className="required">*</span></label>
                  <Select
                    id="school-country"
                    value={form.country}
                    onChange={(event) => updateLocation("country", event.target.value)}
                    required
                  >
                    <option value="">Select country</option>
                    {countries.map((option) => <option key={option} value={option}>{option}</option>)}
                  </Select>
                </div>
                <div className="field">
                  <label htmlFor="school-state">State <span className="required">*</span></label>
                  <Select
                    id="school-state"
                    value={form.state}
                    onChange={(event) => updateLocation("state", event.target.value)}
                    required
                    disabled={!states.length}
                  >
                    <option value="">Select state</option>
                    {states.map((option) => <option key={option} value={option}>{option}</option>)}
                  </Select>
                </div>
                <div className="field">
                  <label htmlFor="school-city">City <span className="required">*</span></label>
                  <Select
                    id="school-city"
                    value={form.city}
                    onChange={(event) => updateLocation("city", event.target.value)}
                    required
                    disabled={!cities.length}
                  >
                    <option value="">Select city</option>
                    {cities.map((option) => <option key={option} value={option}>{option}</option>)}
                  </Select>
                </div>
                {locationError && <p className={`${styles.errorNote} ${styles.fullRow}`} role="alert">{locationError}</p>}
                <div className="field">
                  <label htmlFor="school-pincode">Pincode <span className="required">*</span></label>
                  <input
                    id="school-pincode"
                    value={form.pincode}
                    onChange={(event) => updateField("pincode", event.target.value)}
                    required
                    inputMode="numeric"
                    maxLength={12}
                    autoComplete="postal-code"
                  />
                </div>
              </div>
            )}

            {step === 2 && (
              <div className={styles.formGrid}>
                <div className="field">
                  <label htmlFor="admin-first-name">Admin First Name <span className="required">*</span></label>
                  <input
                    id="admin-first-name"
                    value={form.first_name}
                    onChange={(event) => updateField("first_name", event.target.value)}
                    required
                    autoComplete="given-name"
                  />
                </div>
                <div className="field">
                  <label htmlFor="admin-last-name">Admin Last Name <span className="required">*</span></label>
                  <input
                    id="admin-last-name"
                    value={form.last_name}
                    onChange={(event) => updateField("last_name", event.target.value)}
                    required
                    autoComplete="family-name"
                  />
                </div>
                <div className="field">
                  <label htmlFor="primary-contact">Primary Contact <span className="required">*</span></label>
                  <input
                    id="primary-contact"
                    type="tel"
                    value={form.primary_contact}
                    onChange={(event) => updateField("primary_contact", event.target.value)}
                    required
                    maxLength={15}
                    autoComplete="tel"
                  />
                </div>
                <div className="field">
                  <label htmlFor="primary-email">Primary Email <span className="required">*</span></label>
                  <input
                    id="primary-email"
                    type="email"
                    value={form.primary_email}
                    onChange={(event) => updateField("primary_email", event.target.value)}
                    required
                    autoComplete="email"
                  />
                </div>
                <div className="field">
                  <label htmlFor="alternate-contact">Alternate Contact</label>
                  <input
                    id="alternate-contact"
                    type="tel"
                    value={form.alternative_contact}
                    onChange={(event) => updateField("alternative_contact", event.target.value)}
                    maxLength={15}
                  />
                </div>
                <div className="field">
                  <label htmlFor="alternate-email">Alternate Email</label>
                  <input
                    id="alternate-email"
                    type="email"
                    value={form.alternative_email}
                    onChange={(event) => updateField("alternative_email", event.target.value)}
                  />
                </div>
              </div>
            )}

            {step === 3 && (
              <div className={styles.featureList}>
                {FEATURES.map((feature) => (
                  <label className={styles.featureRow} key={feature.key}>
                    <span className={styles.featureText}>
                      <span className={styles.featureName}>{feature.label}</span>
                      <span className={styles.featureDescription}>Enable {feature.label.toLowerCase()} for this school</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={form[feature.key]}
                      onChange={(event) => updateField(feature.key, event.target.checked)}
                      aria-label={feature.label}
                    />
                  </label>
                ))}
              </div>
            )}

            {step === 4 && (
              <div className={styles.reviewList}>
                <section className={styles.reviewSection}>
                  <h4>Basic School Information</h4>
                  <p><strong>School:</strong> {form.name} ({generatedCode || "code unavailable"})</p>
                  <p><strong>Type / Category:</strong> {form.school_type} / {form.category}</p>
                  <p><strong>Establishment Year:</strong> {form.established_year || "Not provided"}</p>
                  <p><strong>Status:</strong> {form.status}</p>
                  <p><strong>Logo:</strong> {logoFile?.name || "Not provided"}</p>
                </section>
                <section className={styles.reviewSection}>
                  <h4>School Address</h4>
                  <p>{form.address}, {form.city}, {form.state}, {form.country} {form.pincode}</p>
                </section>
                <section className={styles.reviewSection}>
                  <h4>Administrator</h4>
                  <p>{form.first_name} {form.last_name}</p>
                  <p>{form.primary_contact} · {form.primary_email}</p>
                  {(form.alternative_contact || form.alternative_email) && (
                    <p>{form.alternative_contact || "—"} · {form.alternative_email || "—"}</p>
                  )}
                </section>
                <section className={styles.reviewSection}>
                  <h4>Enabled Features</h4>
                  <p>{featureNames.length ? featureNames.join(", ") : "No optional features selected"}</p>
                </section>
              </div>
            )}
          </form>
        </main>
      </div>
    </SideDrawer>
  );
}
