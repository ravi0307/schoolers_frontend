import { useEffect, useState } from "react";
import {
  Building2,
  Camera,
  KeyRound,
  Mail,
  Pencil,
  Phone,
} from "lucide-react";
import Button from "../../../components/ui/Button";
import { resolveMediaUrl } from "../../../api/client";
import { derivedAccountId, initialsOf, roleLabel } from "../profileConfig";
import styles from "./ProfileCards.module.css";

function MetaItem({ icon: Icon, value }) {
  if (!value) return null;
  return (
    <span className={styles.summaryMetaItem}>
      <Icon size={15} aria-hidden="true" />
      <span>{value}</span>
    </span>
  );
}

export default function ProfileSummaryCard({
  profile,
  onEditProfile,
  onChangePassword,
  onEditPhoto,
}) {
  const avatarUrl = profile.avatar_url || "";
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [avatarUrl]);

  const src = avatarUrl ? resolveMediaUrl(avatarUrl) : "";
  const showImage = Boolean(src) && !failed;
  const name = profile.display_name || profile.username || "Your account";
  const active = profile.account_status === "Active";
  const canEdit = (profile.editable_fields || []).length > 0;

  return (
    <section className={styles.summary} data-ui-surface="light">
      <div className={styles.summaryIdentity}>
        <button
          type="button"
          className={styles.avatarButton}
          onClick={onEditPhoto}
          aria-label="Change profile photo"
        >
          {showImage ? (
            <img
              className={styles.avatarImage}
              src={src}
              alt=""
              onError={() => setFailed(true)}
            />
          ) : (
            <span className={styles.avatarInitials} aria-hidden="true">
              {initialsOf(name)}
            </span>
          )}
          <span className={styles.avatarEdit} aria-hidden="true">
            <Camera size={14} />
          </span>
        </button>

        <div className={styles.summaryBody}>
          <div className={styles.summaryNameRow}>
            <h2 className={styles.summaryName}>{name}</h2>
            <span className={styles.roleBadge}>{roleLabel(profile.role)}</span>
            <span className={styles.accountId}>
              {derivedAccountId(profile.user_id, profile.role)}
            </span>
          </div>
          <div className={styles.summaryMeta}>
            <MetaItem icon={Building2} value={profile.school_name} />
            <MetaItem icon={Mail} value={profile.email} />
            <MetaItem icon={Phone} value={profile.phone} />
          </div>
        </div>
      </div>

      <div className={styles.summaryActions}>
        <span
          className={`${styles.statusPill} ${active ? styles.statusActive : ""}`.trim()}
        >
          <span className={styles.statusDot} aria-hidden="true" />
          {profile.account_status || (profile.is_active ? "Active" : "Inactive")}
        </span>
        {canEdit ? (
          <Button variant="teal" onClick={onEditProfile}>
            <Pencil size={16} aria-hidden="true" />
            Edit Profile
          </Button>
        ) : null}
        <Button variant="outline" onClick={onChangePassword}>
          <KeyRound size={16} aria-hidden="true" />
          Change Password
        </Button>
      </div>
    </section>
  );
}
