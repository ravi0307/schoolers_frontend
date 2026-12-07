import { useState } from "react";
import { useNavigate } from "react-router-dom";
import MasterShell from "../../components/layout/MasterShell";
import { useToast } from "../../context/ToastContext";
import * as schoolsApi from "../../api/schools";
import { apiErrorMessage } from "../../api/client";
import { LOCATION_DATA, countries } from "../../data/locations";
import { isValidPhone, isValidEmail } from "../../utils/validation";
import PageHeader from "../../components/ui/PageHeader";
import Select from "../../components/ui/Select";
import Stepper from "../../components/ui/Stepper";
import { FEATURES } from "../../features/registry";

const STEPS = [
  { key: "basics", title: "Basics", subtitle: "School identity & admin" },
  { key: "address", title: "Address", subtitle: "Location & contact" },
  { key: "features", title: "Features", subtitle: "Enable modules for this school" },
];

export default function MasterSchoolOnboard() {
  const navigate = useNavigate();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [locationData] = useState(LOCATION_DATA);
  const [form, setForm] = useState({
    // Basics
    name: "",
    code: "",
    school_type: "",
    category: "",
    established_year: "",
    first_name: "",
    last_name: "",
    // Address
    address: "",
    pincode: "",
    country: "India",
    state: "",
    city: "",
    primary_contact: "",
    primary_email: "",
    alternative_contact: "",
    alternative_email: "",
    // Features
    route_enabled: false,
    website_enabled: false,
    library_enabled: false,
    fees_enabled: false,
    salary_enabled: false,
    examinations_enabled: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [locationError, setLocationError] = useState("");

  const states = locationData?.[form.country] ? Object.keys(locationData[form.country]) : [];
  const cities = locationData?.[form.country]?.[form.state] || [];

  function updateLocation(field, value) {
    if (field === "country") {
      setForm({ ...form, country: value, state: "", city: "" });
    } else if (field === "state") {
      setForm({ ...form, state: value, city: "" });
    }
    setLocationError("");
  }

  function validateStep(stepToValidate = step) {
    if (stepToValidate === 0) {
      if (!form.name.trim()) return "Enter a school name";
      if (!form.first_name.trim()) return "Enter admin first name";
      if (!form.last_name.trim()) return "Enter admin last name";
      if (!validateYear(form.established_year)) {
        return "Established year must be an integer between 1800 and 2100";
      }
    }
    if (stepToValidate === 1) {
      if (!form.address.trim()) return "Enter address";
      if (!form.pincode.trim()) return "Enter pincode";
      if (!form.primary_contact.trim()) return "Enter a primary contact number";
      if (!isValidPhone(form.primary_contact)) return "Enter a valid primary contact number";
      if (!form.primary_email.trim()) return "Enter a primary email address";
      if (!isValidEmail(form.primary_email)) return "Enter a valid primary email address";
      if (form.alternative_contact && !isValidPhone(form.alternative_contact)) return "Enter a valid alternate contact number";
      if (form.alternative_email && !isValidEmail(form.alternative_email)) return "Enter a valid alternate email address";
      if (!states.length || !states.includes(form.state)) {
        setLocationError("Select a country with states first");
        return "Select a valid state";
      }
      if (!cities.length || !cities.includes(form.city)) {
        setLocationError("Select a state with cities first");
        return "Select a valid city";
      }
    }
    return null;
  }

  function validateYear(yearStr) {
    if (!yearStr) return true; // Year is optional
    const year = Number(yearStr);
    return Number.isInteger(year) && year >= 1800 && year <= 2100;
  }

  async function submit() {
    const validationError = validateStep(0) || validateStep(1);
    if (validationError) {
      toast(validationError);
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        code: form.code.trim().toUpperCase() || undefined,
        school_type: form.school_type.trim() || undefined,
        category: form.category.trim() || undefined,
        established_year: form.established_year ? parseInt(form.established_year, 10) : undefined,
        address: form.address.trim(),
        pincode: form.pincode.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        country: form.country.trim(),
        primary_contact: form.primary_contact.trim(),
        primary_email: form.primary_email.trim(),
        alternative_contact: form.alternative_contact.trim() || undefined,
        alternative_email: form.alternative_email.trim() || undefined,
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        route_enabled: form.route_enabled,
        website_enabled: form.website_enabled,
        library_enabled: form.library_enabled,
        fees_enabled: form.fees_enabled,
        salary_enabled: form.salary_enabled,
        examinations_enabled: form.examinations_enabled,
      };
      const school = await schoolsApi.createSchool(payload);
      const login = school.admin_username && school.admin_password
        ? ` — login ${school.admin_username} / ${school.admin_password}`
        : "";
      toast(`School created${login}`);
      navigate(`/master/schools/${school.school_id}`);
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  function next() {
    const err = validateStep();
    if (err) {
      toast(err);
      return;
    }
    setStep((s) => s + 1);
  }

  function prev() {
    setStep((s) => s - 1);
  }

  return (
    <MasterShell>
      <PageHeader title="Add School" subtitle="Onboard a new school in three steps" />
      <div className="card" style={{ maxWidth: "52rem" }}>
        <Stepper steps={STEPS} current={step} />
        <form onSubmit={(e) => {
          e.preventDefault();
          if (step < STEPS.length - 1) {
            next();
          } else {
            submit();
          }
        }}>
          <div className="step-content" style={{ marginTop: "1.5rem" }}>
            {step === 0 && (
              <div className="step-panel">
                <div className="field">
                  <label htmlFor="school-name">School Name <span className="required">*</span></label>
                  <input
                    id="school-name"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                    placeholder="e.g. Sunrise International School"
                  />
                </div>
                <div className="field">
                  <label htmlFor="school-code">Short Code</label>
                  <input
                    id="school-code"
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    maxLength={20}
                    placeholder="e.g. SUNRISE01 (optional, unique when set)"
                    style={{ textTransform: "uppercase" }}
                  />
                </div>
                <div className="grid2">
                  <div className="field">
                    <label htmlFor="school-type">School Type</label>
                    <input
                      id="school-type"
                      value={form.school_type}
                      onChange={(e) => setForm({ ...form, school_type: e.target.value })}
                      maxLength={40}
                      placeholder="e.g. CBSE, ICSE, State Board (optional)"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="school-category">Category</label>
                    <input
                      id="school-category"
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                      maxLength={40}
                      placeholder="e.g. K-12, Preschool, College (optional)"
                    />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="established-year">Established Year</label>
                  <input
                    id="established-year"
                    type="number"
                    value={form.established_year}
                    onChange={(e) => setForm({ ...form, established_year: e.target.value })}
                    min={1800}
                    max={2100}
                    placeholder="e.g. 2005 (optional)"
                  />
                </div>
                <div className="grid2">
                  <div className="field">
                    <label htmlFor="admin-first-name">Admin First Name <span className="required">*</span></label>
                    <input
                      id="admin-first-name"
                      value={form.first_name}
                      onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                      required
                      placeholder="e.g. Ravi"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="admin-last-name">Admin Last Name <span className="required">*</span></label>
                    <input
                      id="admin-last-name"
                      value={form.last_name}
                      onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                      required
                      placeholder="e.g. Kumar"
                    />
                  </div>
                </div>
              </div>
            )}
            {step === 1 && (
              <div className="step-panel">
                <div className="field">
                  <label htmlFor="address">Address <span className="required">*</span></label>
                  <textarea
                    id="address"
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    required
                    rows={3}
                    placeholder="Full street address"
                  />
                </div>
                <div className="grid2">
                  <div className="field">
                    <label htmlFor="pincode">Pincode <span className="required">*</span></label>
                    <input
                      id="pincode"
                      value={form.pincode}
                      onChange={(e) => setForm({ ...form, pincode: e.target.value })}
                      required
                      inputMode="numeric"
                      maxLength={12}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="country">Country <span className="required">*</span></label>
                    <Select
                      id="country"
                      value={form.country}
                      onChange={(e) => updateLocation("country", e.target.value)}
                      required
                      aria-label="Country"
                    >
                      <option value="">Select country</option>
                      {countries.map((country) => (
                        <option key={country} value={country}>{country}</option>
                      ))}
                    </Select>
                  </div>
                </div>
                {locationError && <p className="error-hint">{locationError}</p>}
                <div className="grid2">
                  <div className="field">
                    <label htmlFor="state">State <span className="required">*</span></label>
                    <Select
                      id="state"
                      value={form.state}
                      onChange={(e) => updateLocation("state", e.target.value)}
                      disabled={!states.length}
                      required
                      aria-label="State"
                    >
                      <option value="">Select state</option>
                      {states.map((state) => (
                        <option key={state} value={state}>{state}</option>
                      ))}
                    </Select>
                  </div>
                  <div className="field">
                    <label htmlFor="city">City <span className="required">*</span></label>
                    <Select
                      id="city"
                      value={form.city}
                      onChange={(e) => {
                        setForm({ ...form, city: e.target.value });
                        setLocationError("");
                      }}
                      disabled={!cities.length}
                      required
                      aria-label="City"
                    >
                      <option value="">Select city</option>
                      {cities.map((city) => (
                        <option key={city} value={city}>{city}</option>
                      ))}
                    </Select>
                  </div>
                </div>
                <div className="grid2">
                  <div className="field">
                    <label htmlFor="primary-contact">Primary Contact <span className="required">*</span></label>
                    <input
                      id="primary-contact"
                      type="tel"
                      value={form.primary_contact}
                      onChange={(e) => setForm({ ...form, primary_contact: e.target.value })}
                      required
                      inputMode="numeric"
                      maxLength={15}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="primary-email">Primary Email <span className="required">*</span></label>
                    <input
                      id="primary-email"
                      type="email"
                      value={form.primary_email}
                      onChange={(e) => setForm({ ...form, primary_email: e.target.value })}
                      required
                    />
                  </div>
                </div>
                <div className="grid2">
                  <div className="field">
                    <label htmlFor="alternate-contact">Alternate Contact</label>
                    <input
                      id="alternate-contact"
                      type="tel"
                      value={form.alternative_contact}
                      onChange={(e) => setForm({ ...form, alternative_contact: e.target.value })}
                      inputMode="numeric"
                      maxLength={15}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="alternate-email">Alternate Email</label>
                    <input
                      id="alternate-email"
                      type="email"
                      value={form.alternative_email}
                      onChange={(e) => setForm({ ...form, alternative_email: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            )}
            {step === 2 && (
              <div className="step-panel">
                <p className="step-hint">
                  Choose which modules this school can access. Features can be changed later
                  from the school's details page.
                </p>
                <div className="features-grid">
                  {FEATURES.map((f) => (
                    <label key={f.key} className="feature-toggle">
                      <input
                        id={`feature-${f.key}`}
                        type="checkbox"
                        checked={form[f.key]}
                        onChange={(e) => setForm({ ...form, [f.key]: e.target.checked })}
                      />
                      <span>{f.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="cta-row" style={{ marginTop: "1.5rem", borderTop: "var(--border-width-thin) solid var(--color-border)", paddingTop: "1rem" }}>
            {step > 0 && (
              <button className="btn ghost" type="button" onClick={prev} disabled={submitting}>
                ← Back
              </button>
            )}
            {step < STEPS.length - 1 ? (
              <button className="btn primary" type="button" onClick={next} disabled={submitting}>
                Next →
              </button>
            ) : (
              <button className="btn primary" type="submit" disabled={submitting}>
                {submitting ? "Creating…" : "Create School"}
              </button>
            )}
            <button className="btn ghost" type="button" onClick={() => navigate("/master/schools")} disabled={submitting}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </MasterShell>
  );
}