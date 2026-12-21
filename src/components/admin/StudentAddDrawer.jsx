import { useState, useCallback, useEffect } from "react";
import * as peopleApi from "../../api/people";
import * as academicsApi from "../../api/academics";
import { useToast } from "../../context/ToastContext";
import ImageUpload from "../../components/ui/ImageUpload";
import DocumentUpload from "../../components/ui/DocumentUpload";
import Select from "../../components/ui/Select";
import DatePicker from "../../components/ui/DatePicker";
import RightDrawer from "../../components/ui/RightDrawer";
import { isValidPhone, isValidEmail, isValidAadhaar, normalizeAadhaar, isNotFutureDate } from "../../utils/validation";
import styles from "./StudentAddDrawer.module.css";

export default function StudentAddDrawer({ onClose, onSaved, open = false }) {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [formErrors, setFormErrors] = useState({});
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [classes, setClasses] = useState([]);

  const [name, setName] = useState("");
  const [classId, setClassId] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [gender, setGender] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [aadhaarNumber, setAadhaarNumber] = useState("");
  const [birthCertificateNumber, setBirthCertificateNumber] = useState("");
  const [documents, setDocuments] = useState([]);
  const [parentName, setParentName] = useState("");
  const [parentPhone, setParentPhone] = useState("");
  const [parentEmail, setParentEmail] = useState("");
  const [parentAddress, setParentAddress] = useState("");
  const [parentEmergencyNumber, setParentEmergencyNumber] = useState("");

  useEffect(() => {
    academicsApi.listClasses().then((data) => setClasses(data || [])).catch(() => setClasses([]));
  }, []);

  const isDirty = Boolean(
    name || classId || dateOfBirth || gender || photoUrl || aadhaarNumber ||
    birthCertificateNumber || documents.length || parentName || parentPhone ||
    parentEmail || parentAddress || parentEmergencyNumber
  );

  const handleClose = useCallback(() => {
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  }, [isDirty, onClose]);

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
    if (aadhaarNumber && !isValidAadhaar(aadhaarNumber)) {
      errors.aadhaarNumber = "Aadhaar must be exactly 12 digits";
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  }, [name, classId, dateOfBirth, parentEmail, parentPhone, parentEmergencyNumber, aadhaarNumber]);

  const reset = useCallback(() => {
    setName("");
    setClassId("");
    setDateOfBirth("");
    setGender("");
    setPhotoUrl("");
    setAadhaarNumber("");
    setBirthCertificateNumber("");
    setDocuments([]);
    setParentName("");
    setParentPhone("");
    setParentEmail("");
    setParentAddress("");
    setParentEmergencyNumber("");
    setFormErrors({});
  }, []);

  const handleSave = useCallback(async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      const result = await peopleApi.createStudent({
        name: name.trim(),
        class_id: Number(classId),
        date_of_birth: dateOfBirth || null,
        gender: gender || null,
        photo_url: photoUrl || null,
        aadhaar_number: normalizeAadhaar(aadhaarNumber) || null,
        birth_certificate_number: birthCertificateNumber || null,
        documents: documents.length ? documents : null,
        parent_name: parentName || null,
        parent_phone: parentPhone || null,
        parent_email: parentEmail || null,
        parent_address: parentAddress || null,
        parent_emergency_number: parentEmergencyNumber || null,
      });
      toast(`${name.trim()} added — Roll No: ${result.roll_number || "generated"}`);
      reset();
      onSaved();
      onClose();
    } catch (err) {
      toast(err?.message || "Failed to add student");
    } finally {
      setLoading(false);
    }
  }, [validate, name, classId, dateOfBirth, gender, photoUrl, aadhaarNumber, birthCertificateNumber, documents, parentName, parentPhone, parentEmail, parentAddress, parentEmergencyNumber, toast, reset, onSaved, onClose]);

  if (!open) return null;

  return (
    <RightDrawer open
      title="Add Student"
      onClose={handleClose}
      closeLabel="Close add drawer"
      size="wide"
    >
        <div className={styles.drawerBody}>
          <form onSubmit={(e) => { e.preventDefault(); handleSave(); }} noValidate>
            <div className={styles.formGrid}>
              <div className={styles.field}>
                <label>Full name</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Aisha Verma"
                  aria-label="Full name"
                  aria-invalid={formErrors.name ? "true" : undefined}
                  aria-describedby={formErrors.name ? "add-student-name-error" : undefined}
                />
                {formErrors.name && <span id="add-student-name-error" className={styles.errorText}>{formErrors.name}</span>}
              </div>

              <div className={styles.field}>
                <label>Class</label>
                <Select value={classId} onChange={(e) => setClassId(e.target.value)} aria-label="Class"
                  aria-invalid={formErrors.classId ? "true" : undefined}
                  aria-describedby={formErrors.classId ? "add-student-class-error" : undefined}
                >
                  <option value="">Select a class</option>
                  {(classes || []).map((c) => (
                    <option key={c.class_id} value={c.class_id}>{c.name}</option>
                  ))}
                </Select>
                {formErrors.classId && <span id="add-student-class-error" className={styles.errorText}>{formErrors.classId}</span>}
              </div>

              <div className={styles.field}>
                <label>Date of birth</label>
                <DatePicker type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} aria-label="Date of birth"
                  aria-invalid={formErrors.dateOfBirth ? "true" : undefined}
                  aria-describedby={formErrors.dateOfBirth ? "add-student-dob-error" : undefined}
                />
                {formErrors.dateOfBirth && <span id="add-student-dob-error" className={styles.errorText}>{formErrors.dateOfBirth}</span>}
              </div>

              <div className={styles.field}>
                <label>Gender</label>
                <Select value={gender} onChange={(e) => setGender(e.target.value)} aria-label="Gender">
                  <option value="">Select gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </Select>
              </div>

              <div className={`${styles.field} span-2`}>
                <ImageUpload
                  label="Student photograph"
                  hint="Recent passport-size photo. JPEG, PNG, GIF, WebP, or SVG up to 5 MB."
                  value={photoUrl}
                  onChange={setPhotoUrl}
                  onError={toast}
                />
              </div>

              <div className={`${styles.field} span-2`}>
                <label>Aadhaar card number</label>
                <input
                  value={aadhaarNumber}
                  onChange={(e) => setAadhaarNumber(e.target.value)}
                  maxLength="20"
                  placeholder="1234 5678 9012 or 1234-5678-9012"
                  aria-label="Aadhaar card number"
                  aria-invalid={formErrors.aadhaarNumber ? "true" : undefined}
                  aria-describedby={formErrors.aadhaarNumber ? "add-student-aadhaar-error" : undefined}
                />
                {formErrors.aadhaarNumber && <span id="add-student-aadhaar-error" className={styles.errorText}>{formErrors.aadhaarNumber}</span>}
              </div>

              <div className={`${styles.field} span-2`}>
                <label>Birth certificate number</label>
                <input
                  value={birthCertificateNumber}
                  onChange={(e) => setBirthCertificateNumber(e.target.value)}
                  maxLength="40"
                  placeholder="Birth certificate number"
                />
              </div>

              <div className={`${styles.field} span-2 full-width`}>
                <DocumentUpload
                  label="Documents"
                  value={documents}
                  onChange={setDocuments}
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
                      onChange={(e) => setParentName(e.target.value)}
                      placeholder="e.g. Anvi Swaminathan"
                    />
                  </div>
                  <div className={styles.field}>
                    <label>Parent phone</label>
                    <input
                      value={parentPhone}
                      onChange={(e) => setParentPhone(e.target.value)}
                      placeholder="e.g. 98xxxx0000"
                      aria-label="Parent phone"
                      aria-invalid={formErrors.parentPhone ? "true" : undefined}
                      aria-describedby={formErrors.parentPhone ? "add-student-parent-phone-error" : undefined}
                    />
                    {formErrors.parentPhone && <span id="add-student-parent-phone-error" className={styles.errorText}>{formErrors.parentPhone}</span>}
                  </div>
                  <div className={styles.field}>
                    <label>Parent email</label>
                    <input type="email"
                      value={parentEmail}
                      onChange={(e) => setParentEmail(e.target.value)}
                      placeholder="parent@example.com"
                      aria-label="Parent email"
                      aria-invalid={formErrors.parentEmail ? "true" : undefined}
                      aria-describedby={formErrors.parentEmail ? "add-student-parent-email-error" : undefined}
                    />
                    {formErrors.parentEmail && <span id="add-student-parent-email-error" className={styles.errorText}>{formErrors.parentEmail}</span>}
                  </div>
                  <div className={styles.field}>
                    <label>Emergency number</label>
                    <input
                      value={parentEmergencyNumber}
                      onChange={(e) => setParentEmergencyNumber(e.target.value)}
                      placeholder="e.g. 98xxxx0000"
                      aria-label="Emergency number"
                      aria-invalid={formErrors.parentEmergencyNumber ? "true" : undefined}
                      aria-describedby={formErrors.parentEmergencyNumber ? "add-student-emergency-error" : undefined}
                    />
                    {formErrors.parentEmergencyNumber && <span id="add-student-emergency-error" className={styles.errorText}>{formErrors.parentEmergencyNumber}</span>}
                  </div>
                  <div className={`${styles.field} span-2 full-width`}>
                    <label>Address</label>
                    <textarea rows={3}
                      value={parentAddress}
                      onChange={(e) => setParentAddress(e.target.value)}
                      placeholder="Parent address"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className={styles.ctaRow}>
              <button type="button" className={styles.cancelButton} onClick={() => { reset(); onClose(); }}>
                Cancel
              </button>
              <button type="submit" className={styles.saveButton} disabled={loading}>
                {loading ? "Adding…" : "Add Student"}
              </button>
            </div>
          </form>
        </div>

        {confirmDiscard && (
          <div className={styles.confirmOverlay} role="alertdialog" aria-modal="true" aria-labelledby="discard-add-title">
            <div className={styles.confirmCard}>
              <h3 id="discard-add-title" className={styles.confirmTitle}>Discard this new student?</h3>
              <p className={styles.confirmText}>The details you entered have not been saved.</p>
              <div className={styles.confirmActions}>
                <button type="button" className={styles.cancelButton} onClick={() => setConfirmDiscard(false)}>
                  Keep editing
                </button>
                <button
                  type="button"
                  className={styles.discardButton}
                  onClick={() => { setConfirmDiscard(false); reset(); onClose(); }}
                >
                  Discard
                </button>
              </div>
            </div>
          </div>
        )}
    </RightDrawer>
  );
}
