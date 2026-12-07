import ProfileWorkspace from "../../profile/ProfileWorkspace";

/**
 * Teacher My Profile.
 *
 * The card layout and the right-side drawers are shared with every role; the
 * teacher route only supplies its own dashboard destination because the route
 * already renders TeacherShell.
 */
export default function TeacherProfile() {
  return <ProfileWorkspace home="/teacher/dashboard" />;
}
