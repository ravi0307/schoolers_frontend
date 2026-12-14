import { Pencil, Phone } from "lucide-react";
import Button from "../../../components/ui/Button";
import { CONTACT_FIELD_ORDER, editableFields } from "../profileFieldConfig";
import InfoCard, { InfoList, InfoRow } from "./InfoCard";
import styles from "./ProfileCards.module.css";

export default function ContactInformationCard({ profile, onEdit }) {
  const canEdit = editableFields(profile, CONTACT_FIELD_ORDER).length > 0;
  const addressValue = profile.permanent_address || profile.address;

  return (
    <InfoCard
      icon={Phone}
      title="Contact Information"
      subtitle="Your email address is changed by the school admin."
      action={
        canEdit ? (
          <Button variant="outline" onClick={onEdit} className={styles.cardEditButton}>
            <Pencil size={15} aria-hidden="true" />
            Edit
          </Button>
        ) : null
      }
    >
      <InfoList>
        <InfoRow label="Email Address" value={profile.email} />
        {profile.phone ? <InfoRow label="Mobile Number" value={profile.phone} /> : null}
        {profile.emergency_number ? (
          <InfoRow label="Emergency Number" value={profile.emergency_number} />
        ) : null}
        {addressValue ? (
          <InfoRow
            label={profile.permanent_address ? "Permanent Address" : "Address"}
            value={addressValue}
          />
        ) : null}
      </InfoList>
    </InfoCard>
  );
}
