import { useState, useCallback, useEffect, useRef } from "react";
import * as peopleApi from "../../api/people";
import * as academicsApi from "../../api/academics";
import { useToast } from "../../context/ToastContext";
import ImageUpload from "../../components/ui/ImageUpload";
import DocumentUpload from "../../components/ui/DocumentUpload";
import Select from "../../components/ui/Select";
import DatePicker from "../../components/ui/DatePicker";
import SideDrawer from "../../components/ui/SideDrawer";
import styles from "./StudentAddDrawer.module.css";

export default function StudentAddDrawer({ onClose, onSaved, open = false, returnFocusRef }) {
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
      handleOpenDiscard();
      return;
    }
    onClose();
  }, [isDirty, onClose, handleOpenDiscard]);

  // The discard prompt is the active modal while it is open: it takes focus on
  // entry, the shell's close control and backdrop are disabled so Escape and
  // the backdrop cannot fight it, and the form is made inert so keyboard users
  // cannot activate the obscured Save button. Choosing Keep editing restores
  // focus to the control that opened the prompt.
  const keepEditingRef = useRef(null);
  const discardInitiateRef = useRef(null);

  // Capture the initiating control before opening the discard prompt.
  // This is needed because the prompt's close button is disabled and the
  // form is inert, so focus cannot be restored synchronously after
  // setConfirmDiscard(false) - React processes state updates asynchronously.
  const handleOpenDiscard = useCallback(() => {
    discardInitiateRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setConfirmDiscard(true);
  }, []);

  // Focus the Keep editing button when the discard prompt is shown.
  useEffect(() => {
    if (!confirmDiscard) return undefined;
    keepEditingRef.current?.focus();
    return undefined;
  }, [confirmDiscard]);

  // Restore focus to initiating control after the confirm dialog is dismissed.
  // The close button becomes disabled and the form is inert, so synchronous
  // focus restoration would fail. Use setTimeout to ensure React has processed
  // the state update that removes the inert/disabled attributes.
  const dismissDiscard = useCallback(() => {
    setConfirmDiscard(false);
    if (discardInitiateRef.current instanceof HTMLElement) {
      setTimeout(() => {
        if (discardInitiateRef.current?.isConnected) {
          discardInitiateRef.current.focus();
        }
      }, 0);
    }
  }, []);

  const handleDiscard = useCallback(() => {
    setConfirmDiscard(false);
    if (discardInitiateRef.current instanceof HTMLElement) {
      setTimeout(() => {
        if (discardInitiateRef.current?.isConnected) {
          discardInitiateRef.current.focus();
        }
      }, 0);
    }
    reset();
    onClose();
  }, [reset, onClose]);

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
    if (dateOfBirth) {
      const dob = new Date(dateOfBirth);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (dob > today) {
        errors.dateOfBirth = "Date of birth cannot be in the future";
      }
    }
    if (parentEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(parentEmail.trim())) {
      errors.parentEmail = "Invalid email address";
    }
    if (parentPhone) {
      const digits = parentPhone.replace(/\D/g, "");
      if (digits.length < 10 || digits.length > 15) {
        errors.parentPhone = "Phone must have 10 to 15 digits";
      }
    }
    if (parentEmergencyNumber) {
      const digits = parentEmergencyNumber.replace(/\D/g, "");
      if (digits.length < 10 || digits.length > 15) {
        errors.parentEmergencyNumber = "Emergency number must have 10 to 15 digits";
      }
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  }, [name, classId, dateOfBirth, parentEmail, parentPhone, parentEmergencyNumber]);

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
        aadhaar_number: aadhaarNumber || null,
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
    <SideDrawer
      title="Add Student"
      onClose={handleClose}
      closeLabel="Close add drawer"
      size="wide"
      closeDisabled={confirmDiscard}
      bodyClassName={styles.drawerBody}
      returnFocusRef={returnFocusRef}
    >
          <form
            onSubmit={(e) => { e.preventDefault(); handleSave(); }}
            noValidate
            inert={confirmDiscard || undefined}
          >
            <div className={styles.formGrid}>
              <div className={styles.field}>
                <label>Full name</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Aisha Verma"
                  aria-label="Full name"
                />
                {formErrors.name && <span className={styles.errorText}>{formErrors.name}</span>}
              </div>

              <div className={styles.field}>
                <label>Class</label>
                <Select value={classId} onChange={(e) => setClassId(e.target.value)} aria-label="Class">
                  <option value="">Select a class</option>
                  {(classes || []).map((c) => (
                    <option key={c.class_id} value={c.class_id}>{c.name}</option>
                  ))}
                </Select>
                {formErrors.classId && <span className={styles.errorText}>{formErrors.classId}</span>}
              </div>

              <div className={styles.field}>
                <label>Date of birth</label>
                <DatePicker type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} aria-label="Date of birth" />
                {formErrors.dateOfBirth && <span className={styles.errorText}>{formErrors.dateOfBirth}</span>}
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
                  placeholder="12-digit Aadhaar number"
                />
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
                    />
                    {formErrors.parentPhone && <span className={styles.errorText}>{formErrors.parentPhone}</span>}
                  </div>
                  <div className={styles.field}>
                    <label>Parent email</label>
                    <input type="email"
                      value={parentEmail}
                      onChange={(e) => setParentEmail(e.target.value)}
                      placeholder="parent@example.com"
                    />
                    {formErrors.parentEmail && <span className={styles.errorText}>{formErrors.parentEmail}</span>}
                  </div>
                  <div className={styles.field}>
                    <label>Emergency number</label>
                    <input
                      value={parentEmergencyNumber}
                      onChange={(e) => setParentEmergencyNumber(e.target.value)}
                      placeholder="e.g. 98xxxx0000"
                    />
                    {formErrors.parentEmergencyNumber && <span className={styles.errorText}>{formErrors.parentEmergencyNumber}</span>}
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

        {confirmDiscard && (
          <div className={styles.confirmOverlay} role="alertdialog" aria-modal="true" aria-labelledby="discard-add-title">
            <div className={styles.confirmCard}>
              <h3 id="discard-add-title" className={styles.confirmTitle}>Discard this new student?</h3>
              <p className={styles.confirmText}>The details you entered have not been saved.</p>
              <div className={styles.confirmActions}>
                <button
                  type="button"
                  ref={keepEditingRef}
                  className={styles.cancelButton}
                  onClick={dismissDiscard}
                >
                  Keep editing
                </button>
                <button
                  type="button"
                  className={styles.discardButton}
                  onClick={handleDiscard}
                >
                  Discard
                </button>
              </div>
            </div>
          </div>
        )}
    </SideDrawer>
  );
}
