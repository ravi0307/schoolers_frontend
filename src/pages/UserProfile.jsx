import AdminShell from "../components/layout/AdminShell";
import TeacherShell from "../components/layout/TeacherShell";
import StaffShell from "../components/layout/StaffShell";
import PilotShell from "../components/layout/PilotShell";
import MasterShell from "../components/layout/MasterShell";
import ProfileWorkspace from "./profile/ProfileWorkspace";
import { useAuth } from "../context/AuthContext";

/**
 * The signed-in user's own account, inside their own portal shell.
 *
 * The shell and the "back to dashboard" destination stay here because both are
 * role-specific routing concerns. The profile body itself is one shared page
 * for every role: the server decides which fields are editable and the role
 * config decides which sections exist.
 */

/** Each role's own shell, so the page keeps that portal's nav and branding. */
const SHELLS = {
  parent: ParentContent,
  teacher: TeacherShell,
  staff: StaffShell,
  admin: AdminShell,
  subadmin: AdminShell,
  pilot: PilotShell,
  master: MasterShell,
  submaster: MasterShell,
};

const HOME_BY_ROLE = {
  parent: "/parent/home",
  teacher: "/teacher/dashboard",
  staff: "/staff/broadcast",
  admin: "/admin/dashboard",
  subadmin: "/admin/dashboard",
  pilot: "/pilot/current-status",
  master: "/master/schools",
  submaster: "/master/schools",
};

/** A role with no registered shell still renders its profile, just without nav. */
function BareShell({ children }) {
  return <div className="web-content">{children}</div>;
}

function ParentContent({ children }) {
  return children;
}

export default function UserProfile() {
  const { user } = useAuth();

  const Shell = SHELLS[user?.role] || BareShell;
  // Where "Back" goes. The signed-in role's own home rather than history(),
  // so a page opened directly from a bookmark still lands somewhere real.
  const home = HOME_BY_ROLE[user?.role] || "/";

  return (
    <Shell>
      <ProfileWorkspace home={home} />
    </Shell>
  );
}
