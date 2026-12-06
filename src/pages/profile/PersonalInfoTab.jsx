import { Pencil, ShieldCheck } from "lucide-react";
import Button from "../../components/ui/Button";
import {
  InfoField,
  InfoGrid,
  Notice,
  Section,
} from "./ProfileFields";
import styles from "./Profile.module.css";

const STAFF_LIKE = new Set(["teacher", "staff", "subadmin", "pilot"]);

export default function PersonalInfoTab({ profile, onEdit }) {
  const role = profile.role;
  const canEdit = (profile.editable_fields || []).length > 0;
  const isStaffLike = STAFF_LIKE.has(role);
  const isParent = role === "parent";
  const isAdmin = role === "admin";
  const isPlatform = role === "master" || role === "submaster";

  const hint = canEdit
    ? "Use Edit Profile to keep these details up to date."
    : isAdmin
      ? "These details come from the school record and are read-only here."
      : isPlatform
        ? "Platform accounts carry only the login record."
        : "These details are managed on your account record.";

  return (
    <div className={styles.tabBody}>
      <Section
        title="Personal information"
        hint={hint}
        action={
          canEdit ? (
            <Button variant="outline" onClick={onEdit}>
              <Pencil size={15} aria-hidden="true" />
              Edit Profile
            </Button>
          ) : null
        }
      >
        <InfoGrid>
          <InfoField label="Full name" value={profile.display_name} />

          {isPlatform ? (
            <>
              <InfoField label="Username" value={profile.username} />
              <InfoField label="Email address" value={profile.email} />
            </>
          ) : (
            <>
              <InfoField label="Email address" value={profile.email} />
              <InfoField label="Phone number" value={profile.phone} />
            </>
          )}

          {isStaffLike && (
            <>
              <InfoField
                label="Date of birth"
                value={profile.date_of_birth}
              />
              <InfoField label="Gender" value={profile.gender} />
              <InfoField label="Marital status" value={profile.marital_status} />
              <InfoField
                label="Emergency contact number"
                value={profile.emergency_number}
              />
              <InfoField
                label="Present address"
                value={profile.present_address}
                className={styles.infoFieldWide}
              />
              <InfoField
                label="Permanent address"
                value={profile.permanent_address}
                className={styles.infoFieldWide}
              />
            </>
          )}

          {isParent && (
            <>
              <InfoField
                label="Emergency contact number"
                value={profile.emergency_number}
              />
              <InfoField
                label="Address"
                value={profile.address}
                className={styles.infoFieldWide}
              />
            </>
          )}

          {isAdmin && (
            <InfoField
              label="Address"
              value={profile.address}
              className={styles.infoFieldWide}
            />
          )}
        </InfoGrid>

        {!canEdit && (
          <Notice icon={ShieldCheck}>
            {isAdmin
              ? "Your name, phone number and school address are maintained on the school record by the platform administrator."
              : "Your personal details are maintained on your account record and cannot be edited from this page."}
          </Notice>
        )}
      </Section>
    </div>
  );
}
