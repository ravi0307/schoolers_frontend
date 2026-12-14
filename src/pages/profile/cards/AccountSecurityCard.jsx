import { KeyRound, ShieldCheck } from "lucide-react";
import Button from "../../../components/ui/Button";
import InfoCard, { InfoList, InfoRow } from "./InfoCard";
import styles from "./ProfileCards.module.css";

export default function AccountSecurityCard({ profile, onChangePassword, className = "" }) {
  return (
    <InfoCard
      icon={ShieldCheck}
      title="Account & Security"
      className={className}
      action={
        <Button variant="outline" onClick={onChangePassword} className={styles.cardEditButton}>
          <KeyRound size={15} aria-hidden="true" />
          Change Password
        </Button>
      }
    >
      <InfoList>
        <InfoRow label="Username" value={profile.username} />
        <InfoRow label="Account Status">
          <span
            className={`${styles.statusPill} ${
              profile.account_status === "Active" ? styles.statusActive : ""
            }`.trim()}
          >
            <span className={styles.statusDot} aria-hidden="true" />
            {profile.account_status || (profile.is_active ? "Active" : "Inactive")}
          </span>
        </InfoRow>
        <InfoRow label="Password">
          <span className={styles.masked} aria-label="Password is hidden">
            ••••••••
          </span>
        </InfoRow>
        <InfoRow label="Two-Factor Authentication">
          <span className={styles.badgeMuted}>Not available</span>
        </InfoRow>
      </InfoList>
    </InfoCard>
  );
}
