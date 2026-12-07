import { useMemo } from "react";
import { UserRound } from "lucide-react";
import {
  ALL_EDITABLE_ORDER,
  editableFields,
} from "../../profileFieldConfig";
import DrawerShell from "./DrawerShell";
import ProfileEditFields from "./ProfileEditFields";
import { useEditableProfileForm } from "./useEditableProfileForm";
import styles from "../ProfileCards.module.css";

/**
 * Edit Profile / Edit Personal Information.
 *
 * `order` narrows the form to a card's subset; the server's `editable_fields`
 * narrows it again, so a protected employment field can never be submitted
 * from here even if a future card asked for it.
 */
export default function EditProfileDrawer({
  profile,
  order = ALL_EDITABLE_ORDER,
  title = "Edit profile",
  subtitle = "Update the personal details your account is allowed to change.",
  onClose,
  onSaved,
}) {
  const fields = useMemo(
    () => editableFields(profile, order),
    [profile, order]
  );
  const formState = useEditableProfileForm({ profile, fields, onSaved, onClose });

  return (
    <DrawerShell
      title={title}
      subtitle={subtitle}
      icon={<UserRound size={20} aria-hidden="true" />}
      onClose={onClose}
      dirty={formState.dirty}
      saving={formState.saving}
      error={formState.error}
      onSubmit={formState.submit}
    >
      <p className={styles.drawerNotice}>
        Only fields your account can change are shown. Your email, employee
        record and school details are maintained by the school admin.
      </p>
      <ProfileEditFields
        fields={fields}
        form={formState.form}
        onChange={formState.setField}
        disabled={formState.saving}
      />
    </DrawerShell>
  );
}
