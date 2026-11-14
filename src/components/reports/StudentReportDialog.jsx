import { useEffect, useState, useRef } from "react";
import { BarChart3, CalendarCheck2, Download, FileText, UserRound, UsersRound, X } from "lucide-react";
import { useApi } from "../../hooks/useApi";
import { Spinner, ErrorBanner, Empty, Pill, Avatar } from "../ui/Primitives";
import * as reportsApi from "../../api/reports";
import {
  attendanceLabel,
  attendanceRangeLabel,
  attendanceTone,
  averageLabel,
  formatDay,
  subjectCoverage,
  termsForSelector,
} from "../../utils/studentReport";
import { downloadStudentReport } from "../../utils/studentReportPdf";
import { useReportDialogAccessibility } from "./useReportDialogAccessibility";
import Select from "../ui/Select";
import Tabs from "../ui/Tabs";
import AttendanceHeatmap from "./AttendanceHeatmap";
import styles from "./StudentReportDialog.module.css";

function Detail({ label, value }) {
  return (
    <div className={styles.detail}>
      <div className={styles.detailLabel}>{label}</div>
      <div className={styles.detailValue}>{value || "—"}</div>
    </div>
  );
}

function ScorePill({ score }) {
  if (score === null || score === undefined) return <span className={styles.noRecords}>—</span>;
  const n = Number(score);
  if (!Number.isFinite(n)) return <span className={styles.noRecords}>—</span>;
  const tone = n >= 80 ? "ok" : n >= 50 ? "info" : "warn";
  return <Pill tone={tone}>{n}</Pill>;
}

function ProfileTab({ student }) {
  return (
    <div className={styles.tabPanel} role="tabpanel">
      <section className={styles.card}>
        <h3 className={styles.cardTitle}>
          <UserRound className={styles.cardIcon} aria-hidden="true" />
          Student Profile
        </h3>

        <div className={styles.profileGrid}>
          <div className={styles.photoWrap}>
            <Avatar name={student?.name || ""} size={92} />
          </div>
          <div className={styles.detailsGrid}>
            <Detail label="Admission No" value={student.admission_no} />
            <Detail label="Class" value={student.class_name} />
            <Detail
              label="Date of Birth"
              value={student.date_of_birth ? formatDay(student.date_of_birth) : ""}
            />
            <Detail
              label="Gender"
              value={student.gender ? student.gender.charAt(0).toUpperCase() + student.gender.slice(1) : ""}
            />
            <Detail
              label="Recorded On"
              value={student.recorded_on ? formatDay(student.recorded_on) : ""}
            />
          </div>
        </div>
      </section>

      <section className={styles.card}>
        <h3 className={styles.cardTitle}>
          <UsersRound className={styles.cardIcon} aria-hidden="true" />
          Guardian Information
        </h3>

        {student.guardians?.length ? (
          <div className={styles.guardiansList}>
            {student.guardians.map((guardian) => (
              <div key={guardian.parent_id} className={styles.guardianCard}>
                <div className={styles.guardianHeader}>
                  <span className={styles.guardianRole}>{guardian.relationship || "Guardian"}</span>
                  <span className={styles.guardianName}>{guardian.name}</span>
                </div>
                <div className={styles.guardianGrid}>
                  {guardian.phone ? <Detail label="Phone" value={guardian.phone} /> : null}
                  {guardian.email ? <Detail label="Email" value={guardian.email} /> : null}
                  {guardian.address ? <Detail label="Present Address" value={guardian.address} /> : null}
                  {guardian.emergency_number ? (
                    <Detail label="Emergency Contact" value={guardian.emergency_number} />
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className={styles.note}>No guardian is linked to this student.</p>
        )}
      </section>

      <div className={styles.sourceLink}>
        <a href={`/admin/students?search=${encodeURIComponent(student.admission_no || student.name)}`} target="_blank" rel="noopener noreferrer">
          View in Students module →
        </a>
      </div>
    </div>
  );
}

function AcademicTab({ report, term, onTermChange }) {
  const terms = report.terms || [];
  const byTerm = (report.marks_by_term || []).find((item) => item.term === term);

  if (!terms.length) {
    return (
      <div className={styles.tabPanel} role="tabpanel">
        <Empty>No marks recorded for this student yet.</Empty>
      </div>
    );
  }

  return (
    <div className={styles.tabPanel} role="tabpanel">
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h3 className={styles.cardTitle}>
            <BarChart3 className={styles.cardIcon} aria-hidden="true" />
            {term || "Academic Performance"}
          </h3>
          {terms.length > 1 ? (
            <Select
              className={styles.termSelect}
              value={term || ""}
              onChange={(event) => onTermChange(event.target.value)}
              aria-label="Term"
            >
              {termsForSelector(terms).map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </Select>
          ) : null}
        </div>

        <div className={styles.tableWrapper}>
          <table className={styles.dataTable} role="grid">
            <thead>
              <tr>
                <th scope="col">Subject</th>
                <th scope="col" className={styles.numCol}>Max Marks</th>
                <th scope="col" className={styles.numCol}>Marks Obtained</th>
                <th scope="col" className={styles.numCol}>Percentage</th>
                {byTerm?.subjects?.[0]?.grade !== undefined ? (
                  <th scope="col" className={styles.numCol}>Grade</th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {(byTerm?.subjects || []).map((subject) => (
                <tr key={subject.subject_id}>
                  <th scope="row">{subject.subject_name || `Subject ${subject.subject_id}`}</th>
                  <td className={styles.numCol}>{subject.max_marks !== undefined ? subject.max_marks : "—"}</td>
                  <td className={styles.numCol}><ScorePill score={subject.score} /></td>
                  <td className={styles.numCol}>
                    {subject.percentage !== undefined && subject.percentage !== null ? (
                      <Pill tone={subject.percentage >= 80 ? "ok" : subject.percentage >= 50 ? "info" : "warn"}>
                        {Number(subject.percentage).toFixed(1)}%
                      </Pill>
                    ) : (
                      <span className={styles.noRecords}>—</span>
                    )}
                  </td>
                  {byTerm?.subjects?.[0]?.grade !== undefined ? (
                    <td className={styles.numCol}>{subject.grade || "—"}</td>
                  ) : null}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">
                  Total
                  {subjectCoverage(byTerm) ? (
                    <span className={styles.coverage}>{subjectCoverage(byTerm)}</span>
                  ) : null}
                </th>
                <td className={styles.numCol}>{byTerm?.total_max !== undefined ? byTerm.total_max : "—"}</td>
                <td className={styles.numCol}>
                  {byTerm?.total_obtained !== undefined ? byTerm.total_obtained : "—"}
                </td>
                <td className={styles.numCol}><span className={styles.average}>{averageLabel(byTerm)}%</span></td>
                {byTerm?.subjects?.[0]?.grade !== undefined ? <td className={styles.numCol}>—</td> : null}
              </tr>
            </tfoot>
          </table>
        </div>

        <p className={styles.note}>
          Terms are named as entered in the system. There are no grade bands configured,
          so no letter grade or pass/fail is shown. Scores are out of max marks per subject.
        </p>
      </section>

      {byTerm?.examinations?.length ? (
        <section className={styles.card}>
          <h3 className={styles.cardTitle}>Examinations in this Term</h3>
          <div className={styles.examList}>
            {byTerm.examinations.map((exam) => (
              <div key={exam.examination_id} className={styles.examItem}>
                <span className={styles.examName}>{exam.name}</span>
                <span className={styles.examDate}>{exam.date ? formatDay(exam.date) : ""}</span>
                {exam.max_marks ? <span className={styles.examMax}>Max: {exam.max_marks}</span> : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <div className={styles.sourceLink}>
        <a href={`/admin/exam-results?search=${encodeURIComponent(report.student?.admission_no || report.student?.name)}`} target="_blank" rel="noopener noreferrer">
          View in Exam Results module →
        </a>
      </div>
    </div>
  );
}

const ATTENDANCE_TILES = [
  { key: "attendance", label: "Attendance", tone: "attendance" },
  { key: "present", label: "Days Present", tone: "present" },
  { key: "absent", label: "Days Absent", tone: "absent" },
  { key: "leave", label: "On Leave", tone: "leave" },
  { key: "half", label: "Half Days", tone: "half" },
  { key: "marked", label: "Days Marked", tone: "marked" },
];

function AttendanceTab({ attendance }) {
  const pct = attendanceLabel(attendance);
  const range = attendanceRangeLabel(attendance);

  if (!attendance?.marked_days) {
    return (
      <div className={styles.tabPanel} role="tabpanel">
        <section className={styles.card}>
          <h3 className={styles.cardTitle}>
            <CalendarCheck2 className={styles.cardIcon} aria-hidden="true" />
            Attendance
          </h3>
          <p className={styles.note}>
            No attendance has been recorded for this student. This is not a
            percentage of zero, it is an absence of records.
          </p>
        </section>
        <div className={styles.sourceLink}>
          <a href={`/admin/attendance?student=${attendance?.student_id}`} target="_blank" rel="noopener noreferrer">
            View in Attendance module →
          </a>
        </div>
      </div>
    );
  }

  const values = {
    attendance: pct,
    present: attendance.present,
    absent: attendance.absent,
    leave: attendance.on_leave || 0,
    half: attendance.half_day || 0,
    marked: attendance.marked_days,
  };

  return (
    <div className={styles.tabPanel} role="tabpanel">
      <div className={styles.statsGrid}>
        {ATTENDANCE_TILES.map((tile) => (
          <div key={tile.key} className={[styles.stat, styles[tile.tone]].join(" ")}>
            <span className={styles.statValue}>{values[tile.key]}</span>
            <span className={styles.statLabel}>{tile.label}</span>
          </div>
        ))}
      </div>

      <section className={styles.card}>
        <h3 className={styles.cardTitle}>
          <CalendarCheck2 className={styles.cardIcon} aria-hidden="true" />
          Attendance
          {range ? <span className={styles.range}>({range})</span> : null}
        </h3>

        <AttendanceHeatmap attendance={attendance} />

        <p className={styles.note}>
          {range} — the only days with a record. Days nobody marked are not counted as absences.
        </p>
      </section>

      {attendance.recent?.length > 0 ? (
        <section className={styles.card}>
          <h3 className={styles.cardTitle}>Most Recent Days</h3>
          <ul className={styles.daysList}>
            {attendance.recent.map((day) => (
              <li key={day.date} className={styles.dayItem}>
                <span className={styles.dayDate}>{formatDay(day.date)}</span>
                <Pill tone={day.status === "Present" ? "ok" : day.status === "Absent" ? "warn" : "info"}>
                  {day.status}
                </Pill>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className={styles.sourceLink}>
        <a href={`/admin/students?search=${encodeURIComponent(attendance.student_id)}`} target="_blank" rel="noopener noreferrer">
          View student in Students module →
        </a>
      </div>
    </div>
  );
}

function AdditionalTab({ student }) {
  return (
    <div className={styles.tabPanel} role="tabpanel">
      <section className={styles.card}>
        <h3 className={styles.cardTitle}>
          <FileText className={styles.cardIcon} aria-hidden="true" />
          Documents
        </h3>
        {student.documents?.length ? (
          <ul className={styles.documentsList}>
            {student.documents.map((document) => (
              <li key={document.document_id} className={styles.documentItem}>
                <span className={styles.documentName}>{document.name || document.document_type}</span>
                {document.verified !== undefined ? (
                  <Pill tone={document.verified ? "ok" : "warn"}>
                    {document.verified ? "Verified" : "Pending"}
                  </Pill>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.note}>No documents uploaded.</p>
        )}
      </section>

      <section className={styles.card}>
        <h3 className={styles.cardTitle}>Fee Status</h3>
        {student.fee_summary ? (
          <div className={styles.feeSummary}>
            <div className={styles.feeRow}>
              <span>Total Due</span>
              <span>{student.fee_summary.total_due ? `₹${student.fee_summary.total_due.toLocaleString()}` : "—"}</span>
            </div>
            <div className={styles.feeRow}>
              <span>Total Paid</span>
              <span>{student.fee_summary.total_paid ? `₹${student.fee_summary.total_paid.toLocaleString()}` : "—"}</span>
            </div>
            <div className={styles.feeRow}>
              <span>Balance</span>
              <span>
                {student.fee_summary.balance !== undefined
                  ? `₹${student.fee_summary.balance.toLocaleString()}`
                  : "—"}
              </span>
            </div>
            <div className={styles.feeRow}>
              <span>Status</span>
              <span>
                <Pill
                  tone={
                    student.fee_summary.status === "paid"
                      ? "ok"
                      : student.fee_summary.status === "partial"
                        ? "info"
                        : "warn"
                  }
                >
                  {student.fee_summary.status || "—"}
                </Pill>
              </span>
            </div>
          </div>
        ) : (
          <p className={styles.note}>No fee records found.</p>
        )}
      </section>

      <div className={styles.sourceLink}>
        <a
          href={`/admin/accounts?search=${encodeURIComponent(student.admission_no || student.name)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          View in Accounts module →
        </a>
      </div>
    </div>
  );
}

export function StudentReportDialog({ studentId, onClose, schoolName, schoolLogoUrl, filterParams }) {
  const { data, loading, error } = useApi(
    () => reportsApi.studentReport(studentId, filterParams), // reportsApi.studentReport(studentId)
    [studentId, filterParams]
  );
  const boxRef = useReportDialogAccessibility(onClose);
  const [term, setTerm] = useState(null);
  const [activeTab, setActiveTab] = useState("profile");

  useEffect(() => {
    if (!term && data?.marks_by_term?.length) {
      setTerm(data.marks_by_term[data.marks_by_term.length - 1].term);
    }
    if (data?.terms?.length && !term) {
      setTerm(data.terms[data.terms.length - 1]);
    }
  }, [term, data?.marks_by_term, data?.terms]);

  const student = data?.student;

  const handleDownload = () => {
    if (data) {
      downloadStudentReport(data, term, undefined, { schoolName, schoolLogoUrl });
    }
  };

  return (
    <div className={styles.overlay} onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <div
        className={styles.dialog}
        onClick={(e) => e.stopPropagation()}
        ref={boxRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={student ? `Report for ${student.name}` : "Student report"}
      >
        <header className={styles.header}>
          <div className={styles.identity}>
            <Avatar name={student?.name || ""} size={46} />
            <div className={styles.identityText}>
              <h2 className={styles.name}>{student?.name || "Student report"}</h2>
              <p className={styles.sub}>
                {student
                  ? [student.admission_no, student.class_name].filter(Boolean).join(" · ")
                  : "Building report..."}
              </p>
            </div>
          </div>

          <div className={styles.headerActions}>
            <div className="sr-actions">
              {data ? (
                <button className="btn primary" type="button" onClick={handleDownload}>
                  <Download className={styles.buttonIcon} aria-hidden="true" />
                  Download PDF
                </button>
              ) : null}
              <button className="btn ghost" type="button" onClick={onClose}>
                <X className={styles.buttonIcon} aria-hidden="true" />
                Close
              </button>
            </div>
          </div>
        </header>

        <div className={styles.body}>
          {loading ? <Spinner label="Building report..." /> : null}
          {error ? <ErrorBanner message={error} /> : null}

          {data ? (
            <Tabs
              variant="pills"
              value={activeTab}
              onChange={setActiveTab}
              tabs={[
                { id: "profile", label: "Profile", icon: UserRound },
                { id: "academic", label: "Academic Performance", icon: BarChart3 },
                { id: "attendance", label: "Attendance", icon: CalendarCheck2 },
                { id: "additional", label: "Additional Information", icon: FileText },
              ]}
              className={styles.tabs}
              renderPanel={(tab) => {
                switch (tab) {
                  case "profile":
                    return <ProfileTab student={student} />;
                  case "academic":
                    return <AcademicTab key={term} report={data} term={term} onTermChange={setTerm} />;
                  case "attendance":
                    return <AttendanceTab attendance={data.attendance} />;
                  case "additional":
                    return <AdditionalTab student={student} />;
                  default:
                    return null;
                }
              }}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
