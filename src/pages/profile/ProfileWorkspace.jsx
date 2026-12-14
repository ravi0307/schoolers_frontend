import { useState } from "react";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import Button from "../../components/ui/Button";
import LoadingState from "../../components/ui/LoadingState";
import { ErrorBanner } from "../../components/ui/Primitives";
import { useApi } from "../../hooks/useApi";
import { useAuth } from "../../context/AuthContext";
import * as profileApi from "../../api/profile";
import {
  ALL_EDITABLE_ORDER,
  CONTACT_FIELD_ORDER,
  PERSONAL_FIELD_ORDER,
} from "./profileFieldConfig";
import ProfileSummaryCard from "./cards/ProfileSummaryCard";
import PersonalInformationCard from "./cards/PersonalInformationCard";
import ProfessionalInformationCard from "./cards/ProfessionalInformationCard";
import RoleInformationCard from "./cards/RoleInformationCard";
import ChildrenCard from "./cards/ChildrenCard";
import ContactInformationCard from "./cards/ContactInformationCard";
import DocumentsCard from "./cards/DocumentsCard";
import AccountSecurityCard from "./cards/AccountSecurityCard";
import NotificationPreferencesCard from "./cards/NotificationPreferencesCard";
import EditProfileDrawer from "./cards/drawers/EditProfileDrawer";
import ChangePasswordDrawer from "./cards/drawers/ChangePasswordDrawer";
import ProfilePhotoDrawer from "./cards/drawers/ProfilePhotoDrawer";
import styles from "./cards/ProfileCards.module.css";

const STAFF_ROLES = new Set(["teacher", "staff", "pilot"]);
const PLATFORM_ROLES = new Set(["master", "submaster"]);

function pageDescription(role) {
  if (role === "parent") {
    return "View and manage your family, contact and account information.";
  }
  if (PLATFORM_ROLES.has(role)) {
    return "View and manage your profile, access level and account information.";
  }
  return "View and manage your personal, professional and account information.";
}

/**
 * Card-based My Profile for every portal role.
 *
 * The teacher page introduced this layout; the same six-card grid now serves
 * the other roles with role-appropriate cards. Identity and edit rights still
 * come from the server (`GET /auth/me/profile`), and every edit happens in a
 * right-side drawer. Cards are only rendered when the role can actually answer
 * them, so a Parent never sees an employee record and a Master never sees a
 * class assignment.
 */
export default function ProfileWorkspace({ home = "/" }) {
  const { user, retryMe } = useAuth();
  const { data: profile, loading, error, refetch, setData } = useApi(
    () => profileApi.getMyProfile(),
    []
  );
  const [drawer, setDrawer] = useState(null);

  const role = profile?.role || user?.role;
  const isParent = role === "parent";
  const isStaff = STAFF_ROLES.has(role);

  function handleSaved(updated) {
    setData(updated);
    // A name edit also changes the sidebar greeting, which reads /auth/me.
    retryMe();
  }

  function handleAvatar(avatarUrl) {
    setData((current) =>
      current ? { ...current, avatar_url: avatarUrl } : current
    );
  }

  const close = () => setDrawer(null);

  return (
    <div className={`${styles.page} ${isParent ? styles.pageLight : ""}`.trim()}>
      <header className={styles.pageHeader}>
        <div className={styles.pageHeading}>
          <h1 className={styles.pageTitle}>My Profile</h1>
          <p className={styles.pageSubtitle}>{pageDescription(role)}</p>
        </div>
        <Link to={home} className={styles.backLink}>
          <ArrowLeft size={15} aria-hidden="true" />
          {isParent ? "Back to Home" : "Back to Dashboard"}
        </Link>
      </header>

      {loading ? (
        <div className={styles.stateCard}>
          <LoadingState label="Loading your profile…" />
        </div>
      ) : error ? (
        <div className={styles.stateCard}>
          <ErrorBanner message={error} />
          <Button
            variant="outline"
            onClick={() => {
              refetch().catch(() => {});
            }}
          >
            <RefreshCw size={15} aria-hidden="true" />
            Try again
          </Button>
        </div>
      ) : profile ? (
        <>
          <ProfileSummaryCard
            profile={profile}
            onEditProfile={() => setDrawer("profile")}
            onChangePassword={() => setDrawer("password")}
            onEditPhoto={() => setDrawer("photo")}
          />

          <div className={styles.cardGrid}>
            <PersonalInformationCard
              profile={profile}
              onEdit={() => setDrawer("personal")}
            />

            {isParent ? (
              <ChildrenCard />
            ) : isStaff ? (
              <ProfessionalInformationCard
                profile={profile}
                showAssignments={role === "teacher"}
                subtitle={
                  role === "pilot"
                    ? "Pilot details are maintained on the staff record by your school admin."
                    : "Employment details are maintained by your school admin."
                }
              />
            ) : (
              <RoleInformationCard profile={profile} variant={role} />
            )}

            <ContactInformationCard
              profile={profile}
              onEdit={() => setDrawer("contact")}
            />

            {isParent ? (
              <NotificationPreferencesCard role={role} />
            ) : (
              <DocumentsCard
                subtitle={
                  PLATFORM_ROLES.has(role)
                    ? "Platform accounts do not hold school documents."
                    : "Employment documents are maintained by your school admin."
                }
                emptyText={
                  PLATFORM_ROLES.has(role)
                    ? "Document storage isn't available for platform accounts yet."
                    : "Document uploads aren't available for these accounts yet. Ask your school admin to add qualifications and certificates to your staff record."
                }
              />
            )}

            <AccountSecurityCard
              profile={profile}
              onChangePassword={() => setDrawer("password")}
              className={isParent ? styles.cardWide : ""}
            />

            {isParent ? null : <NotificationPreferencesCard role={role} />}
          </div>
        </>
      ) : null}

      {drawer === "profile" && profile ? (
        <EditProfileDrawer
          profile={profile}
          order={ALL_EDITABLE_ORDER}
          onClose={close}
          onSaved={handleSaved}
        />
      ) : null}

      {drawer === "personal" && profile ? (
        <EditProfileDrawer
          profile={profile}
          order={PERSONAL_FIELD_ORDER}
          title="Edit personal information"
          subtitle="These details appear on your own profile only."
          onClose={close}
          onSaved={handleSaved}
        />
      ) : null}

      {drawer === "contact" && profile ? (
        <EditProfileDrawer
          profile={profile}
          order={CONTACT_FIELD_ORDER}
          title="Edit contact information"
          subtitle="Keep your contact numbers and address up to date."
          onClose={close}
          onSaved={handleSaved}
        />
      ) : null}

      {drawer === "password" ? <ChangePasswordDrawer onClose={close} /> : null}

      {drawer === "photo" && profile ? (
        <ProfilePhotoDrawer
          profile={profile}
          onClose={close}
          onSaved={handleAvatar}
        />
      ) : null}
    </div>
  );
}
