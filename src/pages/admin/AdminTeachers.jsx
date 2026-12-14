import { useState } from "react";
import AdminShell from "../../components/layout/AdminShell";
import { useApi } from "../../hooks/useApi";
import * as peopleApi from "../../api/people";
import { useToast } from "../../context/ToastContext";
import { Spinner, ErrorBanner, Empty, initials } from "../../components/ui/Primitives";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import PageHeader from "../../components/ui/PageHeader";
import Select from "../../components/ui/Select";
import FormField from "../../components/ui/FormField";
import DatePicker from "../../components/ui/DatePicker";
import { apiErrorMessage } from "../../api/client";
import { isValidPhone, isValidEmail, isNotFutureDate } from "../../utils/validation";
import styles from "./AdminTeachers.module.css";

function getValue(obj, keys) {
  for (const key of keys) {
    const value = obj?.[key];
    if (value !== null && value !== undefined && value !== "") return value;
  }
  return "";
}

function normalizeTeacher(person) {
  return {
    ...person,
    role_title: getValue(person, ["role_title", "role"]) || "Subject Teacher",
    email: getValue(person, ["email", "email_id"]) || "",
    emergency_number: getValue(person, ["emergency_number", "emergency_contact", "emergency_contact_number"]) || "",
    present_address: getValue(person, ["present_address", "current_address"]) || "",
    permanent_address: getValue(person, ["permanent_address"]) || "",
    date_of_birth: getValue(person, ["date_of_birth", "dob"]) || "",
    gender: getValue(person, ["gender"]) || "",
  };
}

export default function AdminTeachers() {
  const { data, loading, error, refetch } = useApi(() => peopleApi.listTeachers(), []);
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [presentAddress, setPresentAddress] = useState("");
  const [permanentAddress, setPermanentAddress] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [emergencyNumber, setEmergencyNumber] = useState("");
  const [gender, setGender] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState({});

  const filteredData = (data || []).map(normalizeTeacher).filter((teacher) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${teacher.name || ""} ${teacher.role_title || ""} ${teacher.email || ""}`.toLowerCase().includes(q);
  });
  const pager = usePagination(filteredData);

  function resetForm() {
    setEditingId(null);
    setName("");
    setRoleTitle("");
    setPhone("");
    setEmail("");
    setPresentAddress("");
    setPermanentAddress("");
    setDateOfBirth("");
    setEmergencyNumber("");
    setGender("");
    setFormErrors({});
    setFormOpen(false);
  }

  function startEdit(person) {
    const normalized = normalizeTeacher(person);
    setEditingId(person.teacher_id || person.id);
    setName(person.name || "");
    setRoleTitle(normalized.role_title || "");
    setPhone(person.phone || "");
    setEmail(normalized.email || "");
    setPresentAddress(normalized.present_address || "");
    setPermanentAddress(normalized.permanent_address || "");
    setDateOfBirth(normalized.date_of_birth || "");
    setEmergencyNumber(normalized.emergency_number || "");
    setGender(normalized.gender || "");
    setFormErrors({});
    setFormOpen(true);
  }

  function clearFieldError(field) {
    setFormErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function validateTeacherForm() {
    const errors = {};
    if (!name.trim()) errors.name = "Full name is required";
    if (phone && !isValidPhone(phone)) errors.phone = "Phone must have 10 to 15 digits";
    if (email && !isValidEmail(email)) errors.email = "Enter a valid email address";
    if (dateOfBirth && !isNotFutureDate(dateOfBirth)) errors.dateOfBirth = "Date of birth cannot be in the future";
    if (emergencyNumber && !isValidPhone(emergencyNumber)) errors.emergencyNumber = "Emergency number must have 10 to 15 digits";
    return errors;
  }

  async function submit(e) {
    e.preventDefault();
    const errors = validateTeacherForm();
    setFormErrors(errors);
    if (Object.keys(errors).length) {
      toast("Please fix the highlighted fields before saving");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name,
        role_title: roleTitle || "Subject Teacher",
        phone: phone || null,
        email: email || null,
        present_address: presentAddress || null,
        permanent_address: permanentAddress || null,
        date_of_birth: dateOfBirth || null,
        emergency_number: emergencyNumber || null,
        gender: gender || null,
      };

      if (editingId) {
        await peopleApi.updateTeacher(editingId, payload);
        toast(name + " updated");
      } else {
        await peopleApi.createTeacher(payload);
        toast(name + " added");
      }

      resetForm();
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function remove(id) {
    try {
      await peopleApi.deleteTeacher(id);
      toast("Teacher removed");
      setExpandedId((current) => (current === id ? null : current));
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    }
  }

  function toggleExpanded(id) {
    setExpandedId((current) => (current === id ? null : id));
  }

  return (
    <AdminShell>
      <PageHeader
        title="Teacher's List"
        subtitle={data ? `${data.length} teaching staff` : ""}
        action={!formOpen && (
          <button className="btn gold" type="button" onClick={() => setFormOpen(true)}>+ Add Teacher</button>
        )}
      />

      {formOpen && (
        <form className={`card white ${styles.formCard}`} onSubmit={submit} noValidate>
          <div className={styles.teacherForm}>
            <div className="field">
              <label>Full name</label>
              <input value={name} onChange={(e) => { setName(e.target.value); clearFieldError("name"); }} placeholder="e.g. Mr. Kapoor"
                aria-invalid={formErrors.name ? "true" : undefined}
                aria-describedby={formErrors.name ? "teacher-name-error" : undefined}
              />
              {formErrors.name && <span id="teacher-name-error" className={styles.errorText}>{formErrors.name}</span>}
            </div>
            <div className="field">
              <label>Role / Title</label>
              <input value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} placeholder="e.g. Class Teacher · Grade 5-A" />
            </div>
            <div className="field">
              <label>Phone</label>
              <input value={phone} onChange={(e) => { setPhone(e.target.value); clearFieldError("phone"); }} placeholder="e.g. 98xxxx0000" inputMode="numeric" maxLength={15}
                aria-invalid={formErrors.phone ? "true" : undefined}
                aria-describedby={formErrors.phone ? "teacher-phone-error" : undefined}
              />
              {formErrors.phone && <span id="teacher-phone-error" className={styles.errorText}>{formErrors.phone}</span>}
            </div>
            <div className="field">
              <label>Email ID</label>
              <input type="email" value={email} onChange={(e) => { setEmail(e.target.value); clearFieldError("email"); }} placeholder="teacher@example.com"
                aria-invalid={formErrors.email ? "true" : undefined}
                aria-describedby={formErrors.email ? "teacher-email-error" : undefined}
              />
              {formErrors.email && <span id="teacher-email-error" className={styles.errorText}>{formErrors.email}</span>}
            </div>
            <div className={`${styles.spanTwo} field`}>
              <label>Present address</label>
              <textarea value={presentAddress} onChange={(e) => setPresentAddress(e.target.value)} rows={3} placeholder="Current address" />
            </div>
            <div className={`${styles.spanTwo} field`}>
              <label>Permanent address</label>
              <textarea value={permanentAddress} onChange={(e) => setPermanentAddress(e.target.value)} rows={3} placeholder="Permanent address" />
            </div>
            <div className="field">
              <label>Date of birth</label>
              <DatePicker type="date" value={dateOfBirth} onChange={(e) => { setDateOfBirth(e.target.value); clearFieldError("dateOfBirth"); }} aria-label="Date of birth"
                aria-invalid={formErrors.dateOfBirth ? "true" : undefined}
                aria-describedby={formErrors.dateOfBirth ? "teacher-dob-error" : undefined}
              />
              {formErrors.dateOfBirth && <span id="teacher-dob-error" className={styles.errorText}>{formErrors.dateOfBirth}</span>}
            </div>
            <div className="field">
              <label>Emergency contact number</label>
              <input value={emergencyNumber} onChange={(e) => { setEmergencyNumber(e.target.value); clearFieldError("emergencyNumber"); }} placeholder="e.g. 98xxxx0000" inputMode="numeric" maxLength={15}
                aria-invalid={formErrors.emergencyNumber ? "true" : undefined}
                aria-describedby={formErrors.emergencyNumber ? "teacher-emergency-error" : undefined}
              />
              {formErrors.emergencyNumber && <span id="teacher-emergency-error" className={styles.errorText}>{formErrors.emergencyNumber}</span>}
            </div>
            <div className="field">
              <label>Gender</label>
              <Select value={gender} onChange={(e) => setGender(e.target.value)} aria-label="Gender">
                <option value="">Select gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </Select>
            </div>
            <div className={`cta-row ${styles.ctaRow}`}>
              <button className="btn primary" type="submit" disabled={submitting}>
                {submitting ? (editingId ? "Saving..." : "Adding...") : editingId ? "Save Changes" : "Add Teacher"}
              </button>
              <button className="btn ghost" type="button" onClick={resetForm}>Cancel</button>
            </div>
          </div>
        </form>
      )}

      {loading && <Spinner />}
      <ErrorBanner message={error} />

      {!loading && !error && (
        <>
          <div className={`card ${styles.searchCard}`}>
            <div className={`field ${styles.searchField}`}>
              <FormField label="Search teacher">
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by name or role"
                />
              </FormField>
            </div>
          </div>

          <div className="card">
            {filteredData.length ? (
              pager.pageItems.map((teacher) => {
                const teacherId = teacher.teacher_id || teacher.id;
                const isExpanded = expandedId === teacherId;
                const phoneValue = teacher.phone || "Not provided";
                const emailValue = teacher.email || "Not provided";
                const presentAddressValue = teacher.present_address || "Not provided";
                const permanentAddressValue = teacher.permanent_address || "Not provided";
                const dobValue = teacher.date_of_birth || "Not provided";
                const emergencyValue = teacher.emergency_number || "Not provided";
                const genderValue = teacher.gender || "Not provided";

                return (
                  <div key={teacherId} className={`listitem ${styles.teacherRow}`} onClick={() => toggleExpanded(teacherId)}>
                    <div className={styles.teacherRowHeader}>
                      <div className="avatar y">{initials(teacher.name)}</div>

                      <div className={styles.teacherSummary}>
                        <div className={styles.teacherName}>{teacher.name}</div>
                        <div className={styles.teacherRole}>{teacher.role_title || "Subject Teacher"}</div>
                      </div>

                      <div className={`cta-row ${styles.teacherActions}`} onClick={(e) => e.stopPropagation()}>
                        <button className="btn ghost sm" onClick={() => startEdit(teacher)}>Edit</button>
                        <button className="btn ghost sm" onClick={() => remove(teacherId)}>Remove</button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className={styles.teacherDetails}>
                        <div className={styles.detailItem}>
                          <strong>Phone</strong>
                          <span>{phoneValue}</span>
                        </div>
                        <div className={styles.detailItem}>
                          <strong>Email ID</strong>
                          <span>{emailValue}</span>
                        </div>
                        <div className={`${styles.detailItem} ${styles.detailItemWide}`}>
                          <strong>Present Address</strong>
                          <span>{presentAddressValue}</span>
                        </div>
                        <div className={`${styles.detailItem} ${styles.detailItemWide}`}>
                          <strong>Permanent Address</strong>
                          <span>{permanentAddressValue}</span>
                        </div>
                        <div className={styles.detailItem}>
                          <strong>Date of Birth</strong>
                          <span>{dobValue}</span>
                        </div>
                        <div className={styles.detailItem}>
                          <strong>Emergency Number</strong>
                          <span>{emergencyValue}</span>
                        </div>
                        <div className={styles.detailItem}>
                          <strong>Gender</strong>
                          <span>{genderValue}</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <Empty>No teachers yet.</Empty>
            )}
            <Pagination {...pager} />
          </div>
        </>
      )}

    </AdminShell>
  );
}
