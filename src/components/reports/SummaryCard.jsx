import {
  Users,
  UserCheck,
  CalendarCheck,
  BarChart3,
  BookOpen,
  ClipboardList,
  Wallet,
  FileText,
  Award,
  AlertTriangle,
  BarChart2,
  Trophy,
} from "lucide-react";
import styles from "./SummaryCard.module.css";

const ICON_MAP = {
  students: Users,
  staff: UserCheck,
  attendance: CalendarCheck,
  academic: BarChart3,
  classes: BookOpen,
  fees: ClipboardList,
  payroll: Wallet,
  reports: FileText,
  award: Award,
  "alert-triangle": AlertTriangle,
  "bar-chart-2": BarChart2,
  trophy: Trophy,
};

const TONE_MAP = {
  students: styles.students,
  staff: styles.staff,
  attendance: styles.attendance,
  academic: styles.academic,
  classes: styles.classes,
  fees: styles.fees,
  payroll: styles.payroll,
  reports: styles.reports,
  award: styles.academic,
  "alert-triangle": styles.attendance,
  "bar-chart-2": styles.academic,
  trophy: styles.students,
};

function SummaryCard({ label, value, subtitle, iconKey, ...rest }) {
  const Icon = ICON_MAP[iconKey] || Users;
  const tone = TONE_MAP[iconKey] || TONE_MAP.students;

  return (
    <div className={styles.card} {...rest}>
      <span className={[styles.iconWrapper, tone].join(" ")} aria-hidden="true">
        <Icon className={styles.icon} />
      </span>
      <div className={styles.cardBody}>
        <div className={styles.cardLabel}>{label}</div>
        <div className={styles.cardValue}>{value}</div>
        {subtitle ? <div className={styles.cardSubtitle}>{subtitle}</div> : null}
      </div>
    </div>
  );
}

export default SummaryCard;
