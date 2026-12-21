import { useState, useCallback, useEffect } from "react";
import * as peopleApi from "../../api/people";
import * as academicsApi from "../../api/academics";
import { useToast } from "../../context/ToastContext";
import { resolveMediaUrl } from "../../api/client";
import ImageUpload from "../../components/ui/ImageUpload";
import DocumentUpload from "../../components/ui/DocumentUpload";
import Select from "../../components/ui/Select";
import DatePicker from "../../components/ui/DatePicker";
import RightDrawer from "../../components/ui/RightDrawer";
import { isValidPhone, isValidEmail, isValidAadhaar, normalizeAadhaar, isNotFutureDate } from "../../utils/validation";
import styles from "./StudentEditDrawer.module.css";

export default function StudentEditDrawer({ student, onClose, onSaved, open = false }) {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [formErrors, setFormErrors] = useState({});
  const [dirty, setDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [classes, setClasses] = useState([]);

  const [name, setName] = useState(student?.name || "");
  const [classId, setClassId] = useState(student?.class_id ? String(student.class_id) : "");
  const [dateOfBirth, setDateOfBirth] = useState(student?.date_of_birth || "");
  const [gender, setGender] = useState(student?.gender || "");
  const [photoUrl, setPhotoUrl] = useState(student?.photo_url || "");
  const [aadhaarNumber, setAadhaarNumber] = useState(student?.aadhaar_number || "");
  const [birthCertificateNumber, setBirthCertificateNumber] = useState(student?.birth_certificate_number || "");
  const [documents, setDocuments] = useState(Array.isArray(student?.documents) ? student.documents : []);
  const [parentName, setParentName] = useState(student?.parent_name || "");
  const [parentPhone, setParentPhone] = useState(student?.parent_phone || "");
  const [parentEmail, setParentEmail] = useState(student?.parent_email || "");
  const [parentAddress, setParentAddress] = useState(student?.parent_address || "");
  const [parentEmergencyNumber, setParentEmergencyNumber] = useState(student?.parent_emergency_number || "");

  useEffect(() => {
    academicsApi.listClasses().then((data) => setClasses(data || [])).catch(() => setClasses([]));
  }, []);

  const populateFromStudent = useCallback(() => {
    setName(student?.name || "");
    setClassId(student?.class_id ? String(student.class_id) : "");
    setDateOfBirth(student?.date_of_birth || "");
    setGender(student?.gender || "");
    setPhotoUrl(student?.photo_url || "");
    setAadhaarNumber(student?.aadhaar_number || "");
    setBirthCertificateNumber(student?.birth_certificate_number || "");
    setDocuments(Array.isArray(student?.documents) ? student.documents : []);
    setParentName(student?.parent_name || "");
    setParentPhone(student?.parent_phone || "");
    setParentEmail(student?.parent_email || "");
    setParentAddress(student?.parent_address || "");
    setParentEmergencyNumber(student?.parent_emergency_number || "");
  }, [student]);

  useEffect(() => {
    if (!open || !student) return;
    populateFromStudent();
    setDirty(false);
    setFormErrors({});
    setConfirmDiscard(false);
  }, [open, student, populateFromStudent]);

  const handleClose = useCallback(() => {
    if (dirty) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  }, [dirty, onClose]);

  const validate = useCallback(() => {
    const errors = {};
    const nameTrimmed = name.trim();
    if (!nameTrimmed) {
      errors.name = "Full name is required";
    } else if (nameTrimmed.length < 2) {
      errors.name = "Name must be at least 2 characters";
    }
    if (!classId) {
      errors.classId = "Please select a class";
    }
    if (dateOfBirth && !isNotFutureDate(dateOfBirth)) {
      errors.dateOfBirth = "Date of birth cannot be in the future";
    }
    if (parentEmail && !isValidEmail(parentEmail)) {
      errors.parentEmail = "Enter a valid email address";
    }
    if (parentPhone && !isValidPhone(parentPhone)) {
      errors.parentPhone = "Phone must have 10 to 15 digits";
    }
    if (parentEmergencyNumber && !isValidPhone(parentEmergencyNumber)) {
      errors.parentEmergencyNumber = "Emergency number must have 10 to 15 digits";
    }
    // Only changed Aadhaar input must pass the 12-digit rule. Stored values
    // from older data may not be 12 digits (or may be formatted with spaces
    // or dashes); leaving them untouched must not block an unrelated save.
    // Compare the raw input against the raw stored value so the changed
    // decision matches the PATCH logic, and validate before normalizing so
    // separator-only input like "----" cannot silently clear the value.
    const aadhaarChanged = aadhaarNumber.trim() !== (student?.aadhaar_number ?? "").trim();
    if (aadhaarChanged && !isValidAadhaar(aadhaarNumber)) {
      errors.aadhaarNumber = "Aadhaar must be exactly 12 digits";
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  }, [name, classId, dateOfBirth, parentEmail, parentPhone, parentEmergencyNumber, aadhaarNumber, student]);

  const handleSave = useCallback(async () => {
    if (!validate()) return;

    // Only send fields that actually changed. This keeps PATCH semantics safe and
    // avoids clearing values the user never touched (notably optional documents).
    const same = (a, b) => (a ?? "") === (b ?? "");
    const updates = {};
    const nextName = name.trim();
    // Same raw comparison as validate(): an untouched formatted legacy value
    // is neither validated nor included in the PATCH.
    const aadhaarChanged = aadhaarNumber.trim() !== (student.aadhaar_number ?? "").trim();
    if (!same(nextName, student.name)) updates.name = nextName;
    if (!same(classId, student.class_id)) updates.class_id = Number(classId);
    if (!same(dateOfBirth, student.date_of_birth)) updates.date_of_birth = dateOfBirth || null;
    if (!same(gender, student.gender)) updates.gender = gender || null;
    if (!same(photoUrl, student.photo_url)) updates.photo_url = photoUrl || null;
    if (aadhaarChanged) updates.aadhaar_number = normalizeAadhaar(aadhaarNumber) || null;
    if (!same(birthCertificateNumber, student.birth_certificate_number)) updates.birth_certificate_number = birthCertificateNumber || null;
    if (JSON.stringify(documents) !== JSON.stringify(Array.isArray(student.documents) ? student.documents : [])) {
      updates.documents = documents.length ? documents : null;
    }
    if (!same(parentName, student.parent_name)) updates.parent_name = parentName || null;
    if (!same(parentPhone, student.parent_phone)) updates.parent_phone = parentPhone || null;
    if (!same(parentEmail, student.parent_email)) updates.parent_email = parentEmail || null;
    if (!same(parentAddress, student.parent_address)) updates.parent_address = parentAddress || null;
    if (!same(parentEmergencyNumber, student.parent_emergency_number)) updates.parent_emergency_number = parentEmergencyNumber || null;

    if (!Object.keys(updates).length) {
      setDirty(false);
      toast("No changes to save");
      return;
    }

    setLoading(true);
    try {
      await peopleApi.updateStudent(student.student_id, updates);
      setDirty(false);
      toast("Student updated successfully");
      onSaved();
      onClose();
    } catch (err) {
      toast(err?.message || "Failed to save student");
    } finally {
      setLoading(false);
    }
  }, [validate, student, name, classId, dateOfBirth, gender, photoUrl, aadhaarNumber, birthCertificateNumber, documents, parentName, parentPhone, parentEmail, parentAddress, parentEmergencyNumber, toast, onSaved, onClose]);

  const trackDirty = useCallback(() => {
    setDirty(true);
  }, []);

  const discardChanges = useCallback(() => {
    setName(student?.name || "");
    setClassId(student?.class_id ? String(student.class_id) : "");
    setDateOfBirth(student?.date_of_birth || "");
    setGender(student?.gender || "");
    setPhotoUrl(student?.photo_url || "");
    setAadhaarNumber(student?.aadhaar_number || "");
    setBirthCertificateNumber(student?.birth_certificate_number || "");
    setDocuments(Array.isArray(student?.documents) ? student.documents : []);
    setParentName(student?.parent_name || "");
    setParentPhone(student?.parent_phone || "");
    setParentEmail(student?.parent_email || "");
    setParentAddress(student?.parent_address || "");
    setParentEmergencyNumber(student?.parent_emergency_number || "");
    setDirty(false);
    setFormErrors({});
  }, [student]);

  const formatLabel = (value, fallback = "Not provided") => value || fallback;

  if (!open || !student) return null;

  return (
    <RightDrawer open
      title="Edit Student"
      onClose={handleClose}
      closeLabel="Close edit drawer"
      size="wide"
    >
        <div className={styles.drawerHeader}>
          <div className={styles.studentMeta}>
            <div className={styles.avatarStack}>
              {student.photo_url ? (
                <img src={resolveMediaUrl(student.photo_url)} alt={student.name} className={styles.avatarImg} />
              ) : (
                <div className={styles.avatarCircle}>{student.name ? student.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase() : "?"}</div>
              )}
            </div>
            <div className={styles.studentInfo}>
              <h3 className={styles.studentName}>{student.name}</h3>
              <div className={styles.studentSub}>
                <span>Admission No: {formatLabel(student.admission_no)}</span>
                <span>Roll No: {formatLabel(student.roll_number)}</span>
                <span>Class: {formatLabel(student.class_name)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className={styles.drawerBody}>
          <form onSubmit={(e) => { e.preventDefault(); handleSave(); }} noValidate>
            <div className={styles.formGrid}>
              <div className={styles.field}>
                <label>Full name</label>
                <input
                  value={name}
                  onChange={(e) => { setName(e.target.value); trackDirty(); }}
                  placeholder="Full name"
                  aria-label="Full name"
                  aria-invalid={formErrors.name ? "true" : undefined}
                  aria-describedby={formErrors.name ? "edit-student-name-error" : undefined}
                />
                {formErrors.name && <span id="edit-student-name-error" className={styles.errorText}>{formErrors.name}</span>}
              </div>

              <div className={styles.field}>
                <label>Class</label>
                <Select value={classId} onChange={(e) => { setClassId(e.target.value); trackDirty(); }} aria-label="Class"
                  aria-invalid={formErrors.classId ? "true" : undefined}
                  aria-describedby={formErrors.classId ? "edit-student-class-error" : undefined}
                >
                  <option value="">Select a class</option>
                  {(classes || []).map((c) => (
                    <option key={c.class_id} value={c.class_id}>{c.name}</option>
                  ))}
                </Select>
                {formErrors.classId && <span id="edit-student-class-error" className={styles.errorText}>{formErrors.classId}</span>}
              </div>

              <div className={styles.field}>
                <label>Date of birth</label>
                <DatePicker type="date" value={dateOfBirth} onChange={(e) => { setDateOfBirth(e.target.value); trackDirty(); }} aria-label="Date of birth"
                  aria-invalid={formErrors.dateOfBirth ? "true" : undefined}
                  aria-describedby={formErrors.dateOfBirth ? "edit-student-dob-error" : undefined}
                />
                {formErrors.dateOfBirth && <span id="edit-student-dob-error" className={styles.errorText}>{formErrors.dateOfBirth}</span>}
              </div>

              <div className={styles.field}>
                <label>Gender</label>
                <Select value={gender} onChange={(e) => { setGender(e.target.value); trackDirty(); }} aria-label="Gender">
                  <option value="">Select gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </Select>
              </div>

              <div className={styles.field}>
                <label>Photograph</label>
                <ImageUpload
                  label="Student photograph"
                  hint="Recent passport-size photo"
                  value={photoUrl}
                  onChange={(v) => { setPhotoUrl(v); trackDirty(); }}
                  onError={toast}
                />
              </div>

              <div className={`${styles.field} span-2`}>
                <label>Aadhaar card number</label>
                <input
                  value={aadhaarNumber}
                  onChange={(e) => { setAadhaarNumber(e.target.value); trackDirty(); }}
                  maxLength="20"
                  placeholder="1234 5678 9012 or 1234-5678-9012"
                  aria-label="Aadhaar card number"
                  aria-invalid={formErrors.aadhaarNumber ? "true" : undefined}
                  aria-describedby={formErrors.aadhaarNumber ? "edit-student-aadhaar-error" : undefined}
                />
                {formErrors.aadhaarNumber && <span id="edit-student-aadhaar-error" className={styles.errorText}>{formErrors.aadhaarNumber}</span>}
              </div>

              <div className={`${styles.field} span-2`}>
                <label>Birth certificate number</label>
                <input
                  value={birthCertificateNumber}
                  onChange={(e) => { setBirthCertificateNumber(e.target.value); trackDirty(); }}
                  maxLength="40"
                  placeholder="Birth certificate number"
                  aria-label="Birth certificate number"
                />
              </div>

              <div className={`${styles.field} span-2 full-width`}>
                <DocumentUpload
                  label="Documents"
                  value={documents}
                  onChange={(v) => { setDocuments(v); trackDirty(); }}
                  onError={toast}
                />
              </div>

              <div className={styles.section}>
                <h4 className={styles.sectionTitle}>Parent / Guardian Information</h4>
                <div className={styles.parentGrid}>
                  <div className={styles.field}>
                    <label>Parent name</label>
                    <input
                      value={parentName}
                      onChange={(e) => { setParentName(e.target.value); trackDirty(); }}
                      placeholder="Parent / guardian name"
                      aria-label="Parent name"
                    />
                  </div>
                  <div className={styles.field}>
                    <label>Parent phone</label>
                    <input
                      value={parentPhone}
                      onChange={(e) => { setParentPhone(e.target.value); trackDirty(); }}
                      placeholder="e.g. 98xxxx0000"
                      aria-label="Parent phone"
                      aria-invalid={formErrors.parentPhone ? "true" : undefined}
                      aria-describedby={formErrors.parentPhone ? "edit-student-parent-phone-error" : undefined}
                    />
                    {formErrors.parentPhone && <span id="edit-student-parent-phone-error" className={styles.errorText}>{formErrors.parentPhone}</span>}
                  </div>
                  <div className={styles.field}>
                    <label>Parent email</label>
                    <input type="email"
                      value={parentEmail}
                      onChange={(e) => { setParentEmail(e.target.value); trackDirty(); }}
                      placeholder="parent@example.com"
                      aria-label="Parent email"
                      aria-invalid={formErrors.parentEmail ? "true" : undefined}
                      aria-describedby={formErrors.parentEmail ? "edit-student-parent-email-error" : undefined}
                    />
                    {formErrors.parentEmail && <span id="edit-student-parent-email-error" className={styles.errorText}>{formErrors.parentEmail}</span>}
                  </div>
                  <div className={styles.field}>
                    <label>Emergency number</label>
                    <input
                      value={parentEmergencyNumber}
                      onChange={(e) => { setParentEmergencyNumber(e.target.value); trackDirty(); }}
                      placeholder="e.g. 98xxxx0000"
                      aria-label="Emergency number"
                      aria-invalid={formErrors.parentEmergencyNumber ? "true" : undefined}
                      aria-describedby={formErrors.parentEmergencyNumber ? "edit-student-emergency-error" : undefined}
                    />
                    {formErrors.parentEmergencyNumber && <span id="edit-student-emergency-error" className={styles.errorText}>{formErrors.parentEmergencyNumber}</span>}
                  </div>
                  <div className={`${styles.field} span-2 full-width`}>
                    <label>Address</label>
                    <textarea rows={3}
                      value={parentAddress}
                      onChange={(e) => { setParentAddress(e.target.value); trackDirty(); }}
                      placeholder="Parent address"
                      aria-label="Address"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className={styles.ctaRow}>
              <button type="button" className={styles.cancelButton} onClick={() => { discardChanges(); onClose(); }}>
                Cancel
              </button>
              <button type="submit" className={styles.saveButton} disabled={loading || !dirty}>
                {loading ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </form>
        </div>

        {confirmDiscard && (
          <div className={styles.confirmOverlay} role="alertdialog" aria-modal="true" aria-labelledby="discard-title">
            <div className={styles.confirmCard}>
              <h3 id="discard-title" className={styles.confirmTitle}>Discard unsaved changes?</h3>
              <p className={styles.confirmText}>Your edits to this student have not been saved.</p>
              <div className={styles.confirmActions}>
                <button type="button" className={styles.cancelButton} onClick={() => setConfirmDiscard(false)}>
                  Keep editing
                </button>
                <button
                  type="button"
                  className={styles.discardButton}
                  onClick={() => { setConfirmDiscard(false); discardChanges(); onClose(); }}
                >
                  Discard changes
                </button>
              </div>
            </div>
          </div>
        )}
    </RightDrawer>
  );
}
