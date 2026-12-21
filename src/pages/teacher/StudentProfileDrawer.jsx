import { UserRound } from "lucide-react";
import RightDrawer from "../../components/ui/RightDrawer";
import { Avatar, Empty, ErrorBanner, Pill, Spinner } from "../../components/ui/Primitives";
import { asArray } from "../../utils/teacherPortal";
import styles from "./TeacherPortal.module.css";

const shortDate = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function formatDate(value) {
  if (!value) return "—";
  const parsed = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? String(value) : shortDate.format(parsed);
}

function percentLabel(value) {
  return typeof value === "number" && Number.isFinite(value) ? `${Math.round(value)}%` : "—";
}

function Ring({ percent, size = 88 }) {
  const value = typeof percent === "number" && Number.isFinite(percent)
    ? Math.min(100, Math.max(0, percent))
    : null;
  return (
    <div
      className={styles.ring}
      style={{
        width: size,
        height: size,
        background: value === null
          ? "#dbeaf3"
          : `conic-gradient(var(--tp-teal) ${value}%, #c8efdb 0)`,
      }}
      aria-label={value === null ? "No marked attendance" : `${Math.round(value)} percent`}
    >
      <span className={styles.ringValue}>{value === null ? "—" : `${Math.round(value)}%`}</span>
    </div>
  );
}

function Detail({ label, value }) {
  return (
    <div className={styles.detailItem}>
      <span className={styles.detailLabel}>{label}</span>
      <span className={styles.detailValue}>{value == null || value === "" ? "—" : value}</span>
    </div>
  );
}

function AttendanceSummary({ attendance }) {
  if (!attendance) {
    return (
      <Empty
        title="No attendance in this window"
        description="Unmarked days are not counted, so nothing is shown until attendance is recorded."
      />
    );
  }

  const total = attendance.total_marked ?? 0;
  return (
    <>
      <div className={styles.attendanceCard}>
        <Ring percent={attendance.percent} size={88} />
        <div className={styles.attendanceStats}>
          <div>
            <b className={styles.attendanceStatValue}>{attendance.present ?? 0}</b>
            <span className={styles.attendanceStatLabel}>Present</span>
          </div>
          <div>
            <b className={styles.attendanceStatValue}>{attendance.absent ?? 0}</b>
            <span className={styles.attendanceStatLabel}>Absent</span>
          </div>
          <div>
            <b className={styles.attendanceStatValue}>{attendance.leave ?? 0}</b>
            <span className={styles.attendanceStatLabel}>Leave</span>
          </div>
          <div>
            <b className={styles.attendanceStatValue}>{total}</b>
            <span className={styles.attendanceStatLabel}>Days marked</span>
          </div>
        </div>
      </div>
      {(attendance.date_from || attendance.date_to) && (
        <p className={styles.dateRange}>
          {formatDate(attendance.date_from)} – {formatDate(attendance.date_to)} · {percentLabel(attendance.percent)} attendance
        </p>
      )}
    </>
  );
}

export default function StudentProfileDrawer({
  studentId,
  detail,
  loading,
  error,
  onClose,
  onRetry,
}) {
  const subjects = asArray(detail?.subjects);

  return (
    <RightDrawer open
      className={styles.drawerTheme}
      title={detail?.name || "Student profile"}
      description={detail
        ? `${detail.class_name || "Class unavailable"} · ${detail.admission_no || `Student #${studentId}`}`
        : "Read-only view of your assigned students"}
      icon={<UserRound size={18} aria-hidden="true" />}
      onClose={onClose}
      closeLabel="Close student profile"
      footer={
        <div className={styles.drawerFooter}>
          <button
            className={styles.drawerCloseButton}
            type="button"
            onClick={onClose}
          >
            Close
          </button>
        </div>
      }
    >
      <div className={styles.drawerBody}>
        {error && (
          <div className={`${styles.drawerState} ${styles.drawerError}`}>
            <ErrorBanner message="This student profile is unavailable or outside your assigned classes." />
            <button className={styles.clearButton} type="button" onClick={onRetry}>
              Retry profile
            </button>
          </div>
        )}
        {!error && loading && (
          <div className={styles.drawerState}>
            <Spinner label="Loading student profile..." />
          </div>
        )}
        {!error && !loading && !detail && (
          <div className={styles.drawerState}>
            <Empty
              title="Student profile unavailable"
              description="The student may no longer be in one of your assigned classes."
            />
          </div>
        )}

        {!error && detail && (
          <>
            <section className={styles.identityCard}>
              <Avatar name={detail.name} src={detail.photo_url} size={64} />
              <div>
                <h3 className={styles.identityName}>{detail.name || `Student #${studentId}`}</h3>
                <p className={styles.identityMeta}>
                  {detail.class_name || "Class unavailable"}
                  {detail.roll_number ? ` · Roll ${detail.roll_number}` : ""}
                </p>
                <div className={styles.identityPills}>
                  <Pill tone={detail.is_active ? "ok" : "mute"}>
                    {detail.is_active ? "Active" : "Inactive"}
                  </Pill>
                  {detail.gender && <Pill tone="mute">{detail.gender}</Pill>}
                </div>
              </div>
            </section>

            <section className={styles.drawerSection}>
              <h4 className={styles.sectionTitle}>Student details</h4>
              <div className={styles.detailGrid}>
                <Detail label="Admission no." value={detail.admission_no} />
                <Detail label="Roll number" value={detail.roll_number} />
                <Detail label="Date of birth" value={formatDate(detail.date_of_birth)} />
                <Detail label="Class" value={detail.class_name} />
                <Detail label="Class teacher" value={detail.class_teacher_name} />
                <Detail
                  label="Academic year"
                  value={detail.academic_year_name || detail.academic_year_id}
                />
              </div>
            </section>

            <section className={`${styles.drawerSection} ${styles.drawerSectionWide}`}>
              <h4 className={styles.sectionTitle}>Attendance</h4>
              <AttendanceSummary attendance={detail.attendance} />
            </section>

            <section className={`${styles.drawerSection} ${styles.drawerSectionWide}`}>
              <h4 className={styles.sectionTitle}>Subjects</h4>
              {subjects.length ? (
                <div className={styles.subjectList}>
                  {subjects.map((subject) => (
                    <div key={subject.subject_id} className={styles.subjectRow}>
                      <span className={styles.subjectName}>
                        {subject.subject_name || `Subject #${subject.subject_id}`}
                      </span>
                      <Pill tone={subject.ownership === "teaches" ? "ok" : "mute"}>
                        {subject.ownership === "teaches" ? "Teaches" : "Read only"}
                      </Pill>
                    </div>
                  ))}
                </div>
              ) : (
                <Empty
                  title="No subjects listed"
                  description="Subject assignments for this class are not available yet."
                />
              )}
            </section>
          </>
        )}
      </div>
    </RightDrawer>
  );
}
