import { Pencil } from "lucide-react";
import Button from "../../components/ui/Button";
import { InfoField, InfoGrid, Section } from "./ProfileFields";
import styles from "./Profile.module.css";

export default function ContactInfoTab({ profile, onEdit }) {
  const canEdit = (profile.editable_fields || []).includes("address");

  return (
    <div className={styles.tabBody}>
      <Section
        title="Contact details"
        hint="The school uses these details for announcements and emergencies."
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
          <InfoField label="Phone number" value={profile.phone} />
          <InfoField label="Email address" value={profile.email} />
          <InfoField
            label="Emergency contact number"
            value={profile.emergency_number}
          />
          <InfoField
            label="Address"
            value={profile.address}
            className={styles.infoFieldWide}
          />
        </InfoGrid>
      </Section>
    </div>
  );
}
