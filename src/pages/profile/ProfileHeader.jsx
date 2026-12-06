import { useEffect, useState } from "react";
import { Camera, KeyRound, Pencil } from "lucide-react";
import Button from "../../components/ui/Button";
import { resolveMediaUrl } from "../../api/client";
import { derivedAccountId, initialsOf, roleLabel } from "./profileConfig";
import styles from "./Profile.module.css";

export default function ProfileHeader({
  profile,
  onEdit,
  onChangePassword,
  onEditAvatar,
}) {
  const avatarUrl = profile.avatar_url || "";
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [avatarUrl]);

  const src = avatarUrl ? resolveMediaUrl(avatarUrl) : "";
  const showImage = Boolean(src) && !failed;
  const name = profile.display_name || profile.username || "Your account";
  const canEdit = (profile.editable_fields || []).length > 0;
  const school = profile.school_name;
  const meta = [school, profile.email].filter(Boolean);

  return (
    <header className={styles.hero}>
      <div className={styles.identity}>
        <button
          type="button"
          className={styles.avatarButton}
          onClick={onEditAvatar}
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

        <div className={styles.identityBody}>
          <h1 className={styles.name}>{name}</h1>
          <div className={styles.badgeRow}>
            <span className={styles.roleBadge}>{roleLabel(profile.role)}</span>
            <span className={styles.accountId}>
              {derivedAccountId(profile.user_id, profile.role)}
            </span>
          </div>
          {meta.length > 0 && (
            <p className={styles.meta}>{meta.join(" · ")}</p>
          )}
        </div>
      </div>

      <div className={styles.headerActions}>
        {canEdit && (
          <Button variant="teal" onClick={onEdit}>
            <Pencil size={16} aria-hidden="true" />
            Edit Profile
          </Button>
        )}
        <Button variant="outline" onClick={onChangePassword}>
          <KeyRound size={16} aria-hidden="true" />
          Change Password
        </Button>
      </div>
    </header>
  );
}
