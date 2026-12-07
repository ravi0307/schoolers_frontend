import { Briefcase, ShieldCheck } from "lucide-react";
import { formatDate, roleLabel } from "../profileConfig";
import InfoCard, { InfoList, InfoRow } from "./InfoCard";
import styles from "./ProfileCards.module.css";

const VARIANTS = {
  admin: {
    title: "Administrative Information",
    subtitle: "Your school's record, shown here read-only.",
    note: "The school name, contact numbers and address are edited from the school record. Ask the platform administrator if something is wrong.",
    rows: (profile) => [
      ["School", profile.school_name],
      ["Role", roleLabel(profile.role)],
      ["Email Address", profile.email],
      ["Phone Number", profile.phone],
      ["Address", profile.address],
      ["Account Status", profile.account_status],
      ["Account Created", formatDate(profile.account_created_at)],
    ],
  },
  subadmin: {
    title: "Role & Permissions",
    subtitle: "Sub-Admin accounts share the school admin portal.",
    note: "Account status, role and school assignment are managed by the school admin. You can update your own personal and sign-in details here.",
    rows: (profile) => [
      ["Role", roleLabel(profile.role)],
      ["School", profile.school_name],
      ["Email Address", profile.email],
      ["Account Status", profile.account_status],
      ["Account Created", formatDate(profile.account_created_at)],
    ],
  },
  master: {
    title: "Platform Access",
    subtitle: "This account operates across every school.",
    note: "Platform accounts are not tied to a school. The account itself and its access level are managed outside the school portal.",
    rows: (profile) => [
      ["Role", roleLabel(profile.role)],
      ["Scope", "Platform-wide"],
      ["Username", profile.username],
      ["Email Address", profile.email],
      ["Account Status", profile.account_status],
      ["Account Created", formatDate(profile.account_created_at)],
    ],
  },
  submaster: {
    title: "Delegated Access",
    subtitle: "Sub-Master access is granted by the Master Admin.",
    note: "Delegated access covers the schools surface but not privileged account management, which stays with the Master Admin.",
    rows: (profile) => [
      ["Role", roleLabel(profile.role)],
      ["Scope", "Platform-wide"],
      ["School Access", "All schools"],
      ["Email Address", profile.email],
      ["Account Status", profile.account_status],
      ["Account Created", formatDate(profile.account_created_at)],
    ],
  },
};

const FALLBACK = {
  title: "Role Information",
  subtitle: "Role details are maintained by your school admin.",
  note: null,
  rows: (profile) => [
    ["Role", roleLabel(profile.role)],
    ["School", profile.school_name],
    ["Email Address", profile.email],
    ["Account Status", profile.account_status],
    ["Account Created", formatDate(profile.account_created_at)],
  ],
};

/** Read-only role/administrative card for accounts without a staff record. */
export default function RoleInformationCard({ profile, variant }) {
  const config = VARIANTS[variant] || FALLBACK;
  const rows = config.rows(profile).filter(([, value]) =>
    value !== null && value !== undefined && String(value).trim() !== ""
  );

  return (
    <InfoCard
      icon={Briefcase}
      title={config.title}
      subtitle={config.subtitle}
    >
      <InfoList>
        {rows.map(([label, value]) => (
          <InfoRow key={label} label={label} value={value} />
        ))}
      </InfoList>
      {config.note ? (
        <p className={styles.cardNotice}>
          <ShieldCheck size={15} aria-hidden="true" />
          <span>{config.note}</span>
        </p>
      ) : null}
    </InfoCard>
  );
}
