import {
  Baby,
  Briefcase,
  Building2,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  ShieldCheck,
  User,
  Users,
} from "lucide-react";

/**
 * One profile contract for every role.
 *
 * The page is shared; only the tab list and the label differ. Anything a role
 * does not own is simply absent from its tab list rather than rendered empty.
 * Wave 1 shows only sections the database can actually answer: Documents,
 * Activity/Login history and non-parent notification preferences wait for the
 * backend that will own them.
 */

export const ROLE_LABEL = {
  parent: "Parent",
  teacher: "Teacher",
  admin: "School Admin",
  subadmin: "Sub-Admin",
  pilot: "Pilot",
  master: "Master Admin",
  submaster: "Sub-Master",
  staff: "Staff",
};

/** Presentational account code (e.g. TCH0001); never sent back to the API. */
export const ROLE_ID_PREFIX = {
  teacher: "TCH",
  parent: "PAR",
  admin: "ADM",
  subadmin: "SA",
  master: "MST",
  submaster: "SUB",
  pilot: "PIL",
  staff: "STF",
};

const TAB = {
  overview: { id: "overview", label: "Overview", icon: LayoutDashboard },
  personal: { id: "personal", label: "Personal", icon: User },
  professional: { id: "professional", label: "Professional", icon: Briefcase },
  contact: { id: "contact", label: "Contact", icon: Building2 },
  children: { id: "children", label: "My Children", icon: Baby },
  administrative: {
    id: "administrative",
    label: "Administrative",
    icon: Building2,
  },
  permissions: { id: "permissions", label: "Role & Permissions", icon: ShieldCheck },
  platform: { id: "platform", label: "Platform", icon: GraduationCap },
  delegated: { id: "delegated", label: "Delegated Access", icon: Users },
  role: { id: "role", label: "Role Info", icon: Briefcase },
  security: { id: "security", label: "Account & Security", icon: KeyRound },
};

const TABS_BY_ROLE = {
  teacher: ["overview", "personal", "professional", "security"],
  staff: ["overview", "personal", "professional", "security"],
  parent: ["overview", "personal", "contact", "children", "security"],
  admin: ["overview", "personal", "administrative", "security"],
  subadmin: ["overview", "personal", "permissions", "security"],
  master: ["overview", "personal", "platform", "security"],
  submaster: ["overview", "personal", "delegated", "security"],
  pilot: ["overview", "personal", "role", "security"],
};

export function tabsForRole(role) {
  const ids = TABS_BY_ROLE[role] || TABS_BY_ROLE.teacher;
  return ids.map((id) => TAB[id]).filter(Boolean);
}

export function roleLabel(role) {
  return ROLE_LABEL[role] || "Account";
}

/** A stable, human-readable account code derived from the role and user id. */
export function derivedAccountId(userId, role) {
  const prefix = ROLE_ID_PREFIX[role] || "USR";
  const id = Number(userId);
  if (!Number.isFinite(id)) return prefix;
  return `${prefix}${String(Math.trunc(id)).padStart(4, "0")}`;
}

/** First letters of the first two meaningful words, or "?" when there are none. */
export function initialsOf(name) {
  const words = String(name || "")
    .split(/\s+/)
    .filter((word) => /[a-z0-9]/i.test(word));
  if (!words.length) return "?";
  return words
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");
}

const PERSON_TYPE_LABEL = {
  teacher: "Teaching",
  pilot: "Pilot",
  admin: "School admin",
  staff: "Support staff",
};

export function personTypeLabel(value) {
  if (!value) return null;
  return PERSON_TYPE_LABEL[value] || value.charAt(0).toUpperCase() + value.slice(1);
}

/** Render an ISO date (or datetime) as "2 Jan 1990"; blank stays blank. */
export function formatDate(value) {
  if (!value) return null;
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
  const date = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Fields the server may let this role edit, in a stable display order. */
export const EDITABLE_FIELD_ORDER = [
  "full_name",
  "phone",
  "date_of_birth",
  "gender",
  "marital_status",
  "present_address",
  "permanent_address",
  "address",
  "emergency_number",
];
