import { useState, useCallback, useEffect } from "react";
import { initials } from "../../components/ui/Primitives";
import { resolveMediaUrl } from "../../api/client";
import styles from "./StudentViewDrawer.module.css";

export default function StudentViewDrawer({ student, onClose, onEdit, open = false }) {
  const [activeTab, setActiveTab] = useState("overview");

  const tabs = [
    { id: "overview", label: "Overview" },
    { id: "parent", label: "Parent / Guardian" },
    { id: "documents", label: "Documents" },
    { id: "academic", label: "Academic" },
  ];

  const handleClose = useCallback(() => {
    onClose();
  }, [onClose]);

  const handleEdit = useCallback(() => {
    onEdit(student);
  }, [student, onEdit]);

  useEffect(() => {
    setActiveTab("overview");
  }, [student?.student_id]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !student) return null;

  const formatDate = (value) => {
    if (!value) return "Not provided";
    return new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
  };

  const getStatusTone = (isActive) => (isActive !== false ? "ok" : "mute");
  const getStatusLabel = (isActive) => (isActive !== false ? "Active" : "Inactive");

  const attendanceLabel = () => {
    const s = student.attendance_status;
    if (s === "present") return "Present";
    if (s === "absent") return "Absent";
    return "Not Marked";
  };

  const attendanceTone = () => {
    const s = student.attendance_status;
    if (s === "present") return "ok";
    if (s === "absent") return "error";
    return "mute";
  };

  return (
    <>
      <div className={styles.backdrop} onClick={handleClose} aria-hidden="true" />
      <div className={styles.drawer} role="dialog" aria-modal="true" aria-labelledby="student-details-title">
        <div className={styles.drawerHeader}>
          <div className={styles.drawerHeadline}>
            <h2 id="student-details-title" className={styles.drawerTitle}>Student Details</h2>
            <button
              type="button"
              className={styles.closeButton}
              aria-label="Close student details"
              onClick={handleClose}
            >
              ✕
            </button>
          </div>
          <div className={styles.studentMeta}>
            <div className={styles.avatarStack}>
              {student.photo_url ? (
                <img src={resolveMediaUrl(student.photo_url)} alt={student.name} className={styles.avatarImg} />
              ) : (
                <div className={styles.avatarCircle}>{initials(student.name)}</div>
              )}
              <span className={`${styles.statusChip} ${styles[getStatusTone(student.is_active)]}`}>
                {getStatusLabel(student.is_active)}
              </span>
            </div>
            <div className={styles.studentInfo}>
              <h3 className={styles.studentName}>{student.name}</h3>
              <div className={styles.studentSub}>
                <span>Admission No: {student.admission_no}</span>
                <span>Roll No: {student.roll_number || "—"}</span>
                <span>Class: {student.class_name || "Unassigned"}</span>
              </div>
            </div>
            <button type="button" className={styles.editButton} onClick={handleEdit}>
              ✎ Edit Student
            </button>
          </div>
        </div>

        <div className={styles.drawerBody}>
          <div className={styles.tabs}>
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`${styles.tabButton} ${activeTab === tab.id ? styles.tabActive : ""}`}
                onClick={() => setActiveTab(tab.id)}
                role="tab"
                aria-selected={activeTab === tab.id}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className={styles.tabContent}>
            {activeTab === "overview" && (
              <>
                <div className={styles.section}>
                  <h4 className={styles.sectionTitle}>Personal Information</h4>
                  <div className={styles.infoGrid}>
                    <div className={styles.infoRow}>
                      <span className={styles.infoLabel}>Full Name</span>
                      <span className={styles.infoValue}>{student.name}</span>
                    </div>
                    <div className={styles.infoRow}>
                      <span className={styles.infoLabel}>Date of Birth</span>
                      <span className={styles.infoValue}>{formatDate(student.date_of_birth)}</span>
                    </div>
                    <div className={styles.infoRow}>
                      <span className={styles.infoLabel}>Gender</span>
                      <span className={styles.infoValue}>{student.gender || "Not provided"}</span>
                    </div>
                    <div className={styles.infoRow}>
                      <span className={styles.infoLabel}>Admission Number</span>
                      <span className={styles.infoValue}>{student.admission_no}</span>
                    </div>
                    <div className={styles.infoRow}>
                      <span className={styles.infoLabel}>Roll Number</span>
                      <span className={styles.infoValue}>{student.roll_number || "Not provided"}</span>
                    </div>
                    <div className={styles.infoRow}>
                      <span className={styles.infoLabel}>Class</span>
                      <span className={styles.infoValue}>{student.class_name || "Unassigned"}</span>
                    </div>
                    <div className={styles.infoRow}>
                      <span className={styles.infoLabel}>Aadhaar Number</span>
                      <span className={styles.infoValue}>{student.aadhaar_number || "Not provided"}</span>
                    </div>
                  </div>
                </div>

                <div className={styles.section}>
                  <h4 className={styles.sectionTitle}>Admission Information</h4>
                  <div className={styles.infoGrid}>
                    <div className={styles.infoRow}>
                      <span className={styles.infoLabel}>Admission Number</span>
                      <span className={styles.infoValue}>{student.admission_no}</span>
                    </div>
                    <div className={styles.infoRow}>
                      <span className={styles.infoLabel}>Roll Number</span>
                      <span className={styles.infoValue}>{student.roll_number || "Not provided"}</span>
                    </div>
                    <div className={styles.infoRow}>
                      <span className={styles.infoLabel}>Class</span>
                      <span className={styles.infoValue}>{student.class_name || "Unassigned"}</span>
                    </div>
                    <div className={styles.infoRow}>
                      <span className={styles.infoLabel}>Date of Admission</span>
                      <span className={styles.infoValue}>{formatDate(student.admission_date)}</span>
                    </div>
                  </div>
                </div>

                <div className={styles.section}>
                  <h4 className={styles.sectionTitle}>Contact &amp; Address</h4>
                  <div className={styles.infoGrid}>
                    <div className={styles.infoRow}>
                      <span className={styles.infoLabel}>Parent / Guardian</span>
                      <span className={styles.infoValue}>{student.parent_name || "Not provided"}</span>
                    </div>
                    <div className={styles.infoRow}>
                      <span className={styles.infoLabel}>Phone</span>
                      <span className={styles.infoValue}>{student.parent_phone || "Not provided"}</span>
                    </div>
                    <div className={styles.infoRow}>
                      <span className={styles.infoLabel}>Email</span>
                      <span className={styles.infoValue}>{student.parent_email || "Not provided"}</span>
                    </div>
                    <div className={styles.infoRow}>
                      <span className={styles.infoLabel}>Emergency Contact</span>
                      <span className={styles.infoValue}>{student.parent_emergency_number || "Not provided"}</span>
                    </div>
                    <div className={styles.infoRow}>
                      <span className={styles.infoLabel}>Address</span>
                      <span className={styles.infoValue}>{student.parent_address || "Not provided"}</span>
                    </div>
                  </div>
                </div>

                <div className={styles.section}>
                  <h4 className={styles.sectionTitle}>Attendance</h4>
                  <div className={styles.infoGrid}>
                    <div className={styles.infoRow}>
                      <span className={styles.infoLabel}>Status</span>
                      <span className={`${styles.infoValue} ${styles[attendanceTone()]}`}>{attendanceLabel()}</span>
                    </div>
                    <div className={styles.infoRow}>
                      <span className={styles.infoLabel}>Marked Present</span>
                      <span className={styles.infoValue}>{student.attendance_status === "present" ? "Yes" : "No"}</span>
                    </div>
                  </div>
                </div>
              </>
            )}

            {activeTab === "parent" && (
              <div className={styles.section}>
                <h4 className={styles.sectionTitle}>Parent / Guardian Details</h4>
                <div className={styles.infoGrid}>
                  <div className={styles.infoRow}>
                    <span className={styles.infoLabel}>Parent Name</span>
                    <span className={styles.infoValue}>{student.parent_name || "Not provided"}</span>
                  </div>
                  <div className={styles.infoRow}>
                    <span className={styles.infoLabel}>Phone</span>
                    <span className={styles.infoValue}>{student.parent_phone || "Not provided"}</span>
                  </div>
                  <div className={styles.infoRow}>
                    <span className={styles.infoLabel}>Email</span>
                    <span className={styles.infoValue}>{student.parent_email || "Not provided"}</span>
                  </div>
                  <div className={styles.infoRow}>
                    <span className={styles.infoLabel}>Address</span>
                    <span className={styles.infoValue}>{student.parent_address || "Not provided"}</span>
                  </div>
                  <div className={styles.infoRow}>
                    <span className={styles.infoLabel}>Emergency Number</span>
                    <span className={styles.infoValue}>{student.parent_emergency_number || "Not provided"}</span>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "documents" && (
              <div className={styles.section}>
                <h4 className={styles.sectionTitle}>Documents</h4>
                <div className={styles.docGrid}>
                  <div className={styles.docItem}>
                    <span className={styles.docLabel}>Student Photograph</span>
                    {student.photo_url ? (
                      <>
                        <img src={resolveMediaUrl(student.photo_url)} alt="Student photo" className={styles.docThumb} />
                        <a href={resolveMediaUrl(student.photo_url)} target="_blank" rel="noreferrer" className={styles.docAction}>Preview</a>
                        <a href={resolveMediaUrl(student.photo_url)} download className={styles.docAction}>Download</a>
                      </>
                    ) : (
                      <span className={styles.docEmpty}>Not provided</span>
                    )}
                  </div>
                  <div className={styles.docItem}>
                    <span className={styles.docLabel}>Birth Certificate</span>
                    <span className={styles.docValue}>{student.birth_certificate_number || "Not provided"}</span>
                  </div>
                  <div className={styles.docItem}>
                    <span className={styles.docLabel}>Uploaded Documents</span>
                    {Array.isArray(student.documents) && student.documents.length ? (
                      <>
                        {student.documents.map((doc, i) => (
                          <div key={i} className={styles.docLinkRow}>
                            <a href={resolveMediaUrl(doc)} target="_blank" rel="noreferrer" className={styles.docLink}>
                              {doc.split("/").pop() || doc}
                            </a>
                            <a href={resolveMediaUrl(doc)} download className={styles.docAction}>Download</a>
                          </div>
                        ))}
                      </>
                    ) : (
                      <span className={styles.docEmpty}>No documents uploaded</span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeTab === "academic" && (
              <div className={styles.section}>
                <h4 className={styles.sectionTitle}>Academic Information</h4>
                <div className={styles.infoGrid}>
                  <div className={styles.infoRow}>
                    <span className={styles.infoLabel}>Class</span>
                    <span className={styles.infoValue}>{student.class_name || "Unassigned"}</span>
                  </div>
                  <div className={styles.infoRow}>
                    <span className={styles.infoLabel}>Enrollment Status</span>
                    <span className={styles.infoValue}>{getStatusLabel(student.is_active)}</span>
                  </div>
                </div>
                <div className={styles.emptyState}>No examination results available.</div>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
