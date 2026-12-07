import { Pencil, User } from "lucide-react";
import Button from "../../../components/ui/Button";
import { formatDate } from "../profileConfig";
import { PERSONAL_FIELD_ORDER, editableFields } from "../profileFieldConfig";
import InfoCard, { InfoList, InfoRow } from "./InfoCard";
import styles from "./ProfileCards.module.css";

export default function PersonalInformationCard({ profile, onEdit }) {
  const canEdit = editableFields(profile, PERSONAL_FIELD_ORDER).length > 0;

  return (
    <InfoCard
      icon={User}
      title="Personal Information"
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
        <InfoRow label="Full Name" value={profile.display_name} />
        {profile.date_of_birth ? (
          <InfoRow label="Date of Birth" value={formatDate(profile.date_of_birth)} />
        ) : null}
        {profile.gender ? (
          <InfoRow label="Gender" value={profile.gender} />
        ) : null}
        {profile.marital_status ? (
          <InfoRow label="Marital Status" value={profile.marital_status} />
        ) : null}
        {profile.present_address ? (
          <InfoRow label="Present Address" value={profile.present_address} />
        ) : null}
      </InfoList>
    </InfoCard>
  );
}
