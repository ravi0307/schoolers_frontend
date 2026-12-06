import {
  Briefcase,
  Building2,
  CalendarDays,
  GraduationCap,
  ShieldCheck,
} from "lucide-react";
import { formatDate, roleLabel } from "./profileConfig";
import { InfoField, InfoGrid, Section } from "./ProfileFields";
import styles from "./Profile.module.css";

export default function ProfileOverview({ profile }) {
  const platformAccount = profile.role === "master" || profile.role === "submaster";
  const memberSince =
    formatDate(profile.joined_on || profile.account_created_at) || "Not recorded";

  const tiles = [
    {
      icon: platformAccount ? GraduationCap : Building2,
      label: platformAccount ? "Scope" : "School",
      value: platformAccount
        ? "Platform-wide"
        : profile.school_name || "Not tied to a school",
    },
    {
      icon: Briefcase,
      label: profile.role === "parent" ? "Role" : "Designation",
      value: profile.designation || roleLabel(profile.role),
    },
    {
      icon: ShieldCheck,
      label: "Account status",
      value: profile.account_status || (profile.is_active ? "Active" : "Inactive"),
    },
    { icon: CalendarDays, label: "Member since", value: memberSince },
  ];

  return (
    <div className={styles.tabBody}>
      <div className={styles.summaryGrid}>
        {tiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <div className={styles.tile} key={tile.label}>
              <span className={styles.tileIcon} aria-hidden="true">
                <Icon size={19} />
              </span>
              <span className={styles.tileText}>
                <span className={styles.tileLabel}>{tile.label}</span>
                <span className={styles.tileValue} title={tile.value}>
                  {tile.value}
                </span>
              </span>
            </div>
          );
        })}
      </div>

      <Section
        title="Profile details"
        hint="These details identify the account and are shown across the portal."
      >
        <InfoGrid>
          <InfoField label="Full name" value={profile.display_name} />
          <InfoField label="Username" value={profile.username} />
          <InfoField label="Email address" value={profile.email} />
          <InfoField
            label={platformAccount ? "School access" : "Phone number"}
            value={platformAccount ? "All schools" : profile.phone}
          />
          <InfoField
            label="School"
            value={platformAccount ? "Not tied to a school" : profile.school_name}
            emptyLabel="Not tied to a school"
          />
          <InfoField
            label="Account created"
            value={formatDate(profile.account_created_at)}
          />
        </InfoGrid>
      </Section>
    </div>
  );
}
