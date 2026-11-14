import { useState } from "react";
import { CalendarCheck2, Download, UserRound, Wallet, X } from "lucide-react";
import { useApi } from "../../hooks/useApi";
import { Spinner, ErrorBanner, Empty, Pill, Avatar } from "../ui/Primitives";
import * as reportsApi from "../../api/reports";
import {
  attendanceLabel,
  attendanceRangeLabel,
  attendanceTone,
  formatAmount,
  formatDay,
  monthLabel,
  salaryHeadline,
  salaryRows,
  salaryWindowLabel,
  statusTone,
} from "../../utils/staffReport";
import { downloadStaffReport } from "../../utils/staffReportPdf";
import { useReportDialogAccessibility } from "./useReportDialogAccessibility";
import Tabs from "../ui/Tabs";
import AttendanceHeatmap from "./AttendanceHeatmap";
import styles from "./StaffReportDialog.module.css";

function Detail({ label, value }) {
  return (
    <div className={styles.detail}>
      <div className={styles.detailLabel}>{label}</div>
      <div className={styles.detailValue}>{value || "—"}</div>
    </div>
  );
}

function ProfileTab({ staff }) {
  return (
    <div className={styles.tabPanel} role="tabpanel">
      <section className={styles.card}>
        <h3 className={styles.cardTitle}>
          <UserRound className={styles.cardIcon} aria-hidden="true" />
          Staff Profile
        </h3>

        <div className={styles.profileGrid}>
          <div className={styles.photoWrap}>
            <Avatar name={staff?.name || ""} size={92} />
          </div>
          <div className={styles.detailsGrid}>
            <Detail label="Designation" value={staff.designation} />
            <Detail label="Phone" value={staff.phone} />
            <Detail label="Email" value={staff.email} />
            <Detail
              label="Date of Birth"
              value={staff.date_of_birth ? formatDay(staff.date_of_birth) : ""}
            />
            <Detail
              label="Gender"
              value={staff.gender ? staff.gender.charAt(0).toUpperCase() + staff.gender.slice(1) : ""}
            />
            <Detail label="Marital Status" value={staff.marital_status} />
            <Detail label="Present Address" value={staff.present_address} />
            <Detail label="Permanent Address" value={staff.permanent_address} />
            <Detail label="Aadhaar Card" value={staff.aadhaar_card} />
            <Detail label="Emergency Number" value={staff.emergency_number} />
            <Detail label="Driving License" value={staff.driving_license} />
            <Detail
              label="Recorded On"
              value={staff.recorded_on ? formatDay(staff.recorded_on) : ""}
            />
          </div>
        </div>
      </section>

      <div className={styles.sourceLink}>
        <a href={`/admin/staff?search=${encodeURIComponent(staff.name)}`} target="_blank" rel="noopener noreferrer">
          View in Staff module →
        </a>
      </div>
    </div>
  );
}

function SalaryTab({ salary }) {
  const rows = salaryRows(salary);
  const headline = salaryHeadline(salary);
  const windowLabel = salaryWindowLabel(salary);
  const windowSize = salary?.window_size || 0;

  if (!windowSize) {
    return (
      <div className={styles.tabPanel} role="tabpanel">
        <Empty>No salary window configured for this staff member.</Empty>
        <div className={styles.sourceLink}>
          <a
            href={`/admin/accounts/staff-payroll?staff=${salary?.staff_id}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            View in Staff Payroll module →
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.tabPanel} role="tabpanel">
      <div className={styles.statsGrid}>
        <div className={`${styles.stat} ${styles.present}`}>
          <span className={styles.statValue}>{headline.monthsPaid}</span>
          <span className={styles.statLabel}>
            {headline.monthsPaid === 1 ? "Month Paid" : "Months Paid"}
          </span>
        </div>
        <div className={`${styles.stat} ${styles.absent}`}>
          <span className={styles.statValue}>{headline.outstanding}</span>
          <span className={styles.statLabel}>
            {headline.outstanding === 1 ? "Month Unpaid" : "Months Unpaid"}
          </span>
        </div>
        <div className={styles.stat}>
          <span className={styles.statValue}>{headline.total}</span>
          <span className={styles.statLabel}>Total Paid</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.statValue}>{headline.average}</span>
          <span className={styles.statLabel}>Average per Paid Month</span>
        </div>
      </div>

      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h3 className={styles.cardTitle}>
            <Wallet className={styles.cardIcon} aria-hidden="true" />
            Salary History
          </h3>
          {windowLabel ? <span className={styles.range}>{windowLabel}</span> : null}
        </div>

        <div className={styles.tableWrapper}>
          <table className={styles.dataTable} role="grid">
            <thead>
              <tr>
                <th scope="col">Month</th>
                <th scope="col" className={styles.numCol}>Amount</th>
                <th scope="col" className={styles.numCol}>Paid On</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.month}>
                  <th scope="row">{monthLabel(row.month)}</th>
                  <td className={styles.numCol}>
                    {row.record ? formatAmount(row.record.amount) : <span className={styles.noRecords}>—</span>}
                  </td>
                  <td className={styles.numCol}>
                    {row.record?.paid_on
                      ? formatDay(row.record.paid_on)
                      : row.record
                        ? <span className={styles.noRecords}>—</span>
                        : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className={styles.note}>
          The window the accounts grid calls "the last {windowSize} months". Every month without a figure
          is unpaid in that window, never a payment of zero.
        </p>
      </section>

      {!salary.records?.length ? (
        <p className={styles.note}>
          No salary is on record for this window. This is not a payment of zero, it is an absence of records.
        </p>
      ) : null}

      <div className={styles.sourceLink}>
        <a
          href={`/admin/accounts?search=${encodeURIComponent(salary?.staff_id)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          View in Accounts module →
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
            No attendance has been recorded for this staff member. This is not a percentage of zero,
            it is an absence of records.
          </p>
        </section>
        <div className={styles.sourceLink}>
          <a href={`/admin/staff?search=${encodeURIComponent(attendance?.staff_id)}`} target="_blank" rel="noopener noreferrer">
            View staff in Staff module →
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
                <span className={styles.dayDate}>
                  {formatDay(day.date)}
                  {day.check_in ? ` · ${day.check_in.slice(0, 5)}` : ""}
                  {day.check_out ? `–${day.check_out.slice(0, 5)}` : ""}
                </span>
                <Pill tone={statusTone(day.status)}>{day.status}</Pill>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className={styles.sourceLink}>
        <a href={`/admin/staff?search=${encodeURIComponent(attendance.staff_id)}`} target="_blank" rel="noopener noreferrer">
          View staff in Staff module →
        </a>
      </div>
    </div>
  );
}

export function StaffReportDialog({ staffId, onClose, schoolName, schoolLogoUrl, filterParams }) {
  const { data, loading, error } = useApi(
    () => reportsApi.staffReport(staffId, filterParams), // reportsApi.staffReport(staffId)
    [staffId, filterParams]
  );
  const boxRef = useReportDialogAccessibility(onClose);
  const [activeTab, setActiveTab] = useState("profile");

  const staff = data?.staff;

  const handleDownload = () => {
    if (data) {
      downloadStaffReport(data, undefined, { schoolName, schoolLogoUrl });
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
        aria-label={staff ? `Salary, attendance and details for ${staff.name}` : "Staff report"}
      >
        <header className={styles.header}>
          <div className={styles.identity}>
            <Avatar name={staff?.name || ""} size={46} />
            <div className={styles.identityText}>
              <h2 className={styles.name}>{staff?.name || "Staff report"}</h2>
              <p className={styles.sub}>
                {staff
                  ? [...new Set([
                      staff.designation,
                      staff.person_type
                        ? staff.person_type.charAt(0).toUpperCase() + staff.person_type.slice(1)
                        : "",
                    ].filter(Boolean))].join(" · ")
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
                { id: "salary", label: "Salary History", icon: Wallet },
                { id: "attendance", label: "Attendance", icon: CalendarCheck2 },
              ]}
              className={styles.tabs}
              renderPanel={(tab) => {
                switch (tab) {
                  case "profile":
                    return <ProfileTab staff={staff} />;
                  case "salary":
                    return <SalaryTab salary={data.salary} />;
                  case "attendance":
                    return <AttendanceTab attendance={data.attendance} />;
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
