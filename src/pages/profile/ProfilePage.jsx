import { useMemo, useState } from "react";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import Button from "../../components/ui/Button";
import LoadingState from "../../components/ui/LoadingState";
import { ErrorBanner } from "../../components/ui/Primitives";
import { useApi } from "../../hooks/useApi";
import { useAuth } from "../../context/AuthContext";
import * as profileApi from "../../api/profile";
import ProfileHeader from "./ProfileHeader";
import ProfileTabs from "./ProfileTabs";
import ProfileOverview from "./ProfileOverview";
import PersonalInfoTab from "./PersonalInfoTab";
import RoleInfoTab from "./RoleInfoTab";
import ContactInfoTab from "./ContactInfoTab";
import ChildrenTab from "./ChildrenTab";
import SecurityTab from "./SecurityTab";
import EditProfileDialog from "./EditProfileDialog";
import AvatarDialog from "./AvatarDialog";
import { tabsForRole } from "./profileConfig";
import styles from "./Profile.module.css";

function TabPanel({ tab, profile, onEdit }) {
  switch (tab) {
    case "overview":
      return <ProfileOverview profile={profile} />;
    case "personal":
      return <PersonalInfoTab profile={profile} onEdit={onEdit} />;
    case "professional":
      return <RoleInfoTab profile={profile} variant="professional" />;
    case "contact":
      return <ContactInfoTab profile={profile} onEdit={onEdit} />;
    case "children":
      return <ChildrenTab />;
    case "administrative":
      return <RoleInfoTab profile={profile} variant="administrative" />;
    case "permissions":
      return <RoleInfoTab profile={profile} variant="permissions" />;
    case "platform":
      return <RoleInfoTab profile={profile} variant="platform" />;
    case "delegated":
      return <RoleInfoTab profile={profile} variant="delegated" />;
    case "role":
      return <RoleInfoTab profile={profile} variant="role" />;
    case "security":
      return <SecurityTab profile={profile} />;
    default:
      return null;
  }
}

/**
 * The unified My Profile page.
 *
 * One component serves every role: the server decides which fields the account
 * may change (`editable_fields`), and the config decides which sections make
 * sense for the role. Identity comes from the session on the server, so nothing
 * here can point the page at another person.
 */
export default function ProfilePage({ home = "/" }) {
  const { user, retryMe } = useAuth();
  const { data, loading, error, refetch, setData } = useApi(
    () => profileApi.getMyProfile(),
    []
  );
  const [activeTab, setActiveTab] = useState("overview");
  const [editOpen, setEditOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);

  const profile = data;
  const role = profile?.role || user?.role;
  const tabs = useMemo(() => tabsForRole(role), [role]);
  const currentTab = tabs.some((tab) => tab.id === activeTab)
    ? activeTab
    : tabs[0]?.id;

  function handleSaved(updated) {
    setData(updated);
    // The sidebar greeting comes from /auth/me; a name edit has to refresh it.
    retryMe();
  }

  function handleAvatar(avatarUrl) {
    setData((current) => (current ? { ...current, avatar_url: avatarUrl } : current));
  }

  return (
    <div className={`${styles.page} ${role === "parent" ? styles.pageLight : ""}`.trim()}>
      <div className={styles.topbar}>
        <Link to={home} className={styles.backLink}>
          <ArrowLeft size={15} aria-hidden="true" />
          Back to dashboard
        </Link>
      </div>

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
        <div className={styles.card}>
          <ProfileHeader
            profile={profile}
            onEdit={() => setEditOpen(true)}
            onChangePassword={() => setActiveTab("security")}
            onEditAvatar={() => setAvatarOpen(true)}
          />
          <ProfileTabs
            tabs={tabs}
            value={currentTab}
            onChange={setActiveTab}
          >
            <TabPanel
              tab={currentTab}
              profile={profile}
              onEdit={() => setEditOpen(true)}
            />
          </ProfileTabs>
        </div>
      ) : null}

      {editOpen && profile && (
        <EditProfileDialog
          profile={profile}
          onClose={() => setEditOpen(false)}
          onSaved={handleSaved}
        />
      )}

      {avatarOpen && profile && (
        <AvatarDialog
          profile={profile}
          onClose={() => setAvatarOpen(false)}
          onSaved={handleAvatar}
        />
      )}
    </div>
  );
}
