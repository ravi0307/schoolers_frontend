import {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
} from "react";
import AdminShell from "../../components/layout/AdminShell";
import { useAuth } from "../../context/AuthContext";
import { useApi } from "../../hooks/useApi";
import * as peopleApi from "../../api/people";
import * as attendanceApi from "../../api/attendance";
import { useToast } from "../../context/ToastContext";
import {
  Spinner,
  ErrorBanner,
  Empty,
  initials,
  ConfirmDialog,
} from "../../components/ui/Primitives";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import PageHeader from "../../components/ui/PageHeader";
import Select from "../../components/ui/Select";
import DatePicker from "../../components/ui/DatePicker";
import RightDrawer from "../../components/ui/RightDrawer";
import { apiErrorMessage } from "../../api/client";
import {
  isValidPhone,
  isValidEmail,
  isValidAadhaar,
  normalizeAadhaar,
  isNotFutureDate,
} from "../../utils/validation";
import styles from "./AdminStaff.module.css";
import {
  Users,
  Calendar,
  Search as SearchIcon,
  Filter as FilterIcon,
  Plus,
  Edit as EditIcon,
  Trash2 as TrashIcon,
  Eye as EyeIcon,
  CheckCircle,
  XCircle,
  Clock,
  FileText,
  User as UserIcon,
  Briefcase,
  Phone,
  MapPin,
  Mail,
  AlertCircle,
} from "lucide-react";

const today = new Date().toISOString().slice(0, 10);

const ROLE_TONE = {
  Teacher: "roleTeacher",
  Pilot: "rolePilot",
  "Office Assistant": "roleOffice",
  "Sub-Admin": "roleSubAdmin",
};

const ATTENDANCE_TONE = {
  Present: "attendancePresent",
  Absent: "attendanceAbsent",
  "On leave": "attendanceLeave",
  "Half day": "attendanceHalf",
  "Not Marked": "attendanceNotMarked",
};

const ATTENDANCE_ICON = {
  Present: CheckCircle,
  Absent: XCircle,
  "On leave": Clock,
  "Half day": Clock,
  "Not Marked": Clock,
};

function roleClass(role) {
  return styles[ROLE_TONE[role]] || styles.roleOther;
}

function attendanceClass(status) {
  return styles[ATTENDANCE_TONE[status]] || styles.attendanceNotMarked;
}

function attendanceIcon(status) {
  return ATTENDANCE_ICON[status] || Clock;
}

function formatDateShort(iso) {
  if (!iso) return "";
  const date = new Date(iso + "T00:00:00");
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function DetailRow({ label, value, children }) {
  const empty = value === null || value === undefined || value === "";
  return (
    <div className={styles.detailRow}>
      <span className={styles.detailLabel}>{label}</span>
      <span className={`${styles.detailValue} ${empty && !children ? styles.detailEmpty : ""}`}>
        {children || (empty ? "Not provided" : value)}
      </span>
    </div>
  );
}

function DetailCard({ icon: Icon, title, children }) {
  return (
    <section className={styles.detailCard}>
      <h3 className={styles.detailCardTitle}>
        <span className={styles.detailCardIcon}>
          <Icon size={16} aria-hidden="true" />
        </span>
        {title}
      </h3>
      <div className={styles.detailList}>{children}</div>
    </section>
  );
}

function formatDateReadable(iso) {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function isoDaysAgo(iso, days) {
  if (!iso) return "";
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

function getStaffValue(person, keys) {
  for (const key of keys) {
    const value = person?.[key];
    if (value !== null && value !== undefined && value !== "") return value;
  }
  return "";
}

function normalizeStaffPerson(person) {
  const storedRole = getStaffValue(person, ["role_title", "role"]);
  const roleCategory =
    storedRole.replace(/[^a-z]/gi, "").toLowerCase() === "subadmin"
      ? "Sub-Admin"
      : storedRole === "Teacher" || storedRole.toLowerCase().includes("teacher")
        ? "Teacher"
        : storedRole === "Pilot" || storedRole.toLowerCase().includes("pilot")
          ? "Pilot"
          : "Other staff";

  return {
    ...person,
    role_title: storedRole || "Other staff",
    role_category: roleCategory,
    custom_role_title: roleCategory === "Other staff" && storedRole !== "Other staff" ? storedRole : "",
    email: getStaffValue(person, ["email", "email_id"]) || "",
    date_of_birth: getStaffValue(person, ["date_of_birth", "dob"]) || "",
    date_of_joining: getStaffValue(person, ["date_of_joining", "joining_date"]) || "",
    marital_status: getStaffValue(person, ["marital_status"]) || "",
    driving_license: getStaffValue(person, ["driving_license", "dl_number"]) || "",
    gender: getStaffValue(person, ["gender"]) || "",
    emergency_contact: getStaffValue(person, ["emergency_number", "emergency_contact", "emergency_contact_number"]) || "",
    aadhaar_number: getStaffValue(person, ["aadhaar_card", "aadhaar_number", "aadhaar_card_number"]) || "",
  };
}

export default function AdminStaff() {
  const { data, loading, error, refetch } = useApi(() => peopleApi.listStaff(), []);
  const toast = useToast();
  const { user } = useAuth();
  const canAssignSubAdmin = user?.role === "admin";

  const [statuses, setStatuses] = useState({});
  const [saved, setSaved] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [attendanceFilter, setAttendanceFilter] = useState("");
  const [attendanceDate, setAttendanceDate] = useState(today);
  const [applied, setApplied] = useState({
    search: "",
    role: "",
    attendance: "",
    date: today,
  });
  const [pageSize, setPageSize] = useState(10);

  // Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerStaffId, setDrawerStaffId] = useState(null);
  const [drawerTab, setDrawerTab] = useState("profile");
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerStaff, setDrawerStaff] = useState(null);
  const [drawerAttendance, setDrawerAttendance] = useState([]);

  // Add / Edit staff form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const nameFieldRef = useRef(null);
  const [name, setName] = useState("");
  const [roleCategory, setRoleCategory] = useState("");
  const [customRoleTitle, setCustomRoleTitle] = useState("");
  const [drivingLicense, setDrivingLicense] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [dateOfJoining, setDateOfJoining] = useState("");
  const [maritalStatus, setMaritalStatus] = useState("");
  const [gender, setGender] = useState("");
  const [presentAddress, setPresentAddress] = useState("");
  const [permanentAddress, setPermanentAddress] = useState("");
  const [aadhaarNumber, setAadhaarNumber] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [formErrors, setFormErrors] = useState({});

  // Remove dialog state
  const [removeOpen, setRemoveOpen] = useState(false);
  const [removeId, setRemoveId] = useState(null);

  const allStaff = (data || []).map(normalizeStaffPerson);

  // Fetch attendance for the selected date
  useEffect(() => {
    let cancelled = false;
    attendanceApi
      .getStaffAttendance(applied.date)
      .then((rows) => {
        if (cancelled) return;
        const seeded = {};
        const recorded = {};
        (rows || []).forEach((r) => {
          seeded[r.staff_id] = r.status;
          recorded[r.staff_id] = r.status;
        });
        allStaff.forEach((person) => {
          const id = person.staff_id || person.id;
          if (!seeded[id]) seeded[id] = "Present";
        });
        setStatuses(seeded);
        setSaved(recorded);
      })
      .catch((err) => toast(apiErrorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [applied.date, allStaff.length]);

  // Summary counts from actual attendance records
  const totalStaff = allStaff.length;
  const recordedCount = useMemo(() => Object.keys(saved).length, [saved]);
  const presentCount = useMemo(() => {
    return Object.entries(saved).filter(([, s]) => s === "Present").length;
  }, [saved]);
  const absentCount = useMemo(() => {
    return Object.entries(saved).filter(([, s]) => s === "Absent").length;
  }, [saved]);
  const notMarkedCount = totalStaff - recordedCount;

  // Drawer staff attendance summary (last 30 days ending on the applied date)
  const drawerStaffStatus = useMemo(() => {
    return statuses[drawerStaffId] || "Present";
  }, [statuses, drawerStaffId]);
  const drawerPresentDays = useMemo(() => {
    return (drawerAttendance || []).filter((r) => r.status === "Present").length;
  }, [drawerAttendance]);
  const drawerAbsentDays = useMemo(() => {
    return (drawerAttendance || []).filter((r) => r.status === "Absent").length;
  }, [drawerAttendance]);
  const drawerRecordedDays = useMemo(() => {
    return new Set((drawerAttendance || []).map((r) => r.date)).size;
  }, [drawerAttendance]);

  // Filter staff
  const filteredData = useMemo(() => {
    return allStaff.filter((person) => {
      const q = applied.search.toLowerCase();
      const matchesSearch =
        !q ||
        `${person.name || ""} ${person.role_title || ""} ${person.email || ""} ${person.staff_id || person.id}`.toLowerCase().includes(q);

      const matchesRole =
        !applied.role || person.role_category === applied.role || person.role_title === applied.role;

      const status = statuses[person.staff_id || person.id] || "Present";
      const matchesAttendance =
        !applied.attendance || status === applied.attendance;

      return matchesSearch && matchesRole && matchesAttendance;
    });
  }, [allStaff, applied, statuses]);

  const pager = usePagination(filteredData, pageSize);

  // --- Drawer actions ---

  const openDrawer = useCallback((staffId) => {
    setDrawerStaffId(staffId);
    setDrawerTab("profile");
    setDrawerLoading(true);
    setDrawerOpen(true);
  }, []);

  const closeDrawer = useCallback(() => {
    document.body.style.overflow = "";
    setDrawerOpen(false);
    setDrawerStaffId(null);
    setDrawerStaff(null);
    setDrawerAttendance([]);
    setDrawerLoading(false);
  }, []);

  // Close drawer on Escape key + lock background scroll while open
  useEffect(() => {
    if (!drawerOpen) return;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => {
      if (event.key === "Escape") closeDrawer();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [drawerOpen, closeDrawer]);

  // Escape closes the add/edit drawer and the page scroll stays locked while
  // either the details drawer or the staff form is open.
  useEffect(() => {
    if (!formOpen) return undefined;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => {
      if (event.key === "Escape") resetForm();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [formOpen]);

  useEffect(() => {
    if (!drawerOpen || !drawerStaffId) return;
    let cancelled = false;
    async function load() {
      try {
        const [staffRes, attRes] = await Promise.all([
          peopleApi.listStaff().then((list) => list.find((s) => (s.staff_id || s.id) === drawerStaffId)),
          attendanceApi.getStaffAttendanceRange(isoDaysAgo(applied.date, 29), applied.date),
        ]);
        if (cancelled) return;
        const staff = staffRes ? normalizeStaffPerson(staffRes) : null;
        setDrawerStaff(staff);
        // Filter attendance rows for this staff member
        const rows = (attRes || []).filter((r) => r.staff_id === drawerStaffId);
        setDrawerAttendance(rows);
      } catch (err) {
        toast(apiErrorMessage(err));
      } finally {
        if (!cancelled) setDrawerLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [drawerOpen, drawerStaffId, applied.date]);

  async function toggleDrawerAttendance(status, staffId = drawerStaffId) {
    if (!staffId) return;
    const previous = statuses[staffId];
    setStatuses((cur) => ({ ...cur, [staffId]: status }));
    setSavingId(staffId);
    try {
      await attendanceApi.markStaffAttendance(applied.date, [
        { staff_id: staffId, status },
      ]);
      setSaved((cur) => ({ ...cur, [staffId]: status }));
      if (staffId === drawerStaffId) {
        const rows = await attendanceApi.getStaffAttendanceRange(isoDaysAgo(applied.date, 29), applied.date);
        setDrawerAttendance((rows || []).filter((r) => r.staff_id === staffId));
      }
      toast(`Attendance marked as ${status}`);
    } catch (err) {
      setStatuses((cur) => ({ ...cur, [staffId]: previous }));
      toast(apiErrorMessage(err));
    } finally {
      setSavingId(null);
    }
  }

  function resetForm() {
    setEditingId(null);
    setFormOpen(false);
    setName("");
    setRoleCategory("");
    setCustomRoleTitle("");
    setDrivingLicense("");
    setPhone("");
    setEmail("");
    setDateOfBirth("");
    setDateOfJoining("");
    setMaritalStatus("");
    setGender("");
    setPresentAddress("");
    setPermanentAddress("");
    setAadhaarNumber("");
    setEmergencyContact("");
    setFormErrors({});
  }

  function startEdit(person) {
    const normalized = normalizeStaffPerson(person);
    setEditingId(person.staff_id || person.id);
    setName(person.name || "");
    setRoleCategory(normalized.role_category);
    setCustomRoleTitle(normalized.custom_role_title);
    setDrivingLicense(getStaffValue(person, ["driving_license", "dl_number"]));
    setPhone(person.phone || "");
    setEmail(normalized.email || "");
    setDateOfBirth(getStaffValue(person, ["date_of_birth", "dob"]));
    setDateOfJoining(getStaffValue(person, ["date_of_joining", "joining_date"]));
    setMaritalStatus(getStaffValue(person, ["marital_status"]));
    setGender(getStaffValue(person, ["gender"]));
    setPresentAddress(getStaffValue(person, ["present_address", "current_address"]) || "");
    setPermanentAddress(getStaffValue(person, ["permanent_address"]) || "");
    setAadhaarNumber(normalized.aadhaar_number || "");
    setEmergencyContact(normalized.emergency_contact || "");
    setFormErrors({});
    setFormOpen(true);
  }

  function clearFieldError(field) {
    setFormErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function validateStaffForm() {
    const errors = {};
    if (!name.trim()) errors.name = "Full name is required";
    if (!roleCategory) errors.roleCategory = "Select a role";
    if (roleCategory === "Other staff" && !customRoleTitle.trim()) {
      errors.customRoleTitle = "Staff title is required";
    }
    if (roleCategory === "Pilot" && !drivingLicense.trim()) {
      errors.drivingLicense = "Driving license number is required";
    }
    if (!phone.trim()) errors.phone = "Phone number is required";
    else if (!isValidPhone(phone)) errors.phone = "Phone must have 10 to 15 digits";
    if (!email.trim()) errors.email = "Email ID is required";
    else if (!isValidEmail(email)) errors.email = "Enter a valid email address";
    if (!dateOfBirth) errors.dateOfBirth = "Date of birth is required";
    else if (!isNotFutureDate(dateOfBirth)) errors.dateOfBirth = "Date of birth cannot be in the future";
    if (dateOfJoining && !isNotFutureDate(dateOfJoining)) {
      errors.dateOfJoining = "Joining date cannot be in the future";
    } else if (dateOfJoining && dateOfBirth && dateOfJoining < dateOfBirth) {
      errors.dateOfJoining = "Joining date cannot be before the date of birth";
    }
    if (!maritalStatus) errors.maritalStatus = "Select a marital status";
    if (!gender) errors.gender = "Select a gender";
    if (!aadhaarNumber.trim()) errors.aadhaarNumber = "Aadhaar number is required";
    else if (!isValidAadhaar(aadhaarNumber)) errors.aadhaarNumber = "Aadhaar must be exactly 12 digits";
    if (!presentAddress.trim()) errors.presentAddress = "Present address is required";
    if (!permanentAddress.trim()) errors.permanentAddress = "Permanent address is required";
    if (!emergencyContact.trim()) errors.emergencyContact = "Emergency contact number is required";
    else if (!isValidPhone(emergencyContact)) errors.emergencyContact = "Emergency number must have 10 to 15 digits";
    return errors;
  }

  async function submitForm(e) {
    e.preventDefault();
    const errors = validateStaffForm();
    setFormErrors(errors);
    if (Object.keys(errors).length) {
      toast("Please fix the highlighted fields before saving");
      return;
    }

    setFormSubmitting(true);
    try {
      const payload = {
        name,
        role: roleCategory === "Other staff" ? customRoleTitle.trim() : roleCategory,
        phone: phone.trim(),
        email: email.trim(),
        date_of_birth: dateOfBirth,
        date_of_joining: dateOfJoining || null,
        marital_status: maritalStatus,
        gender,
        present_address: presentAddress.trim(),
        permanent_address: permanentAddress.trim(),
        aadhaar_card: normalizeAadhaar(aadhaarNumber),
        emergency_number: emergencyContact.trim(),
        driving_license: roleCategory === "Pilot" ? drivingLicense.trim() : null,
      };

      if (editingId) {
        await peopleApi.updateStaff(editingId, payload);
        toast(name + " updated");
      } else {
        await peopleApi.createStaff(payload);
        toast(name + " added");
      }

      resetForm();
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setFormSubmitting(false);
    }
  }

  async function removeStaff() {
    if (!removeId) return;
    try {
      await peopleApi.deleteStaff(removeId);
      toast("Staff removed");
      setRemoveOpen(false);
      setRemoveId(null);
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    }
  }

  async function markAllPresent() {
    if (!allStaff.length) return;
    if (
      !window.confirm(
        `Mark all ${allStaff.length} staff members as Present for ${formatDateReadable(applied.date)}? This cannot be undone.`
      )
    ) {
      return;
    }
    const entries = allStaff.map((person) => ({
      staff_id: person.staff_id || person.id,
      status: "Present",
    }));
    setMarkingAll(true);
    try {
      await attendanceApi.markStaffAttendance(applied.date, entries);
      setStatuses(
        (cur) => ({ ...cur, ...Object.fromEntries(entries.map((e) => [e.staff_id, "Present"])) })
      );
      setSaved(
        (cur) => ({ ...cur, ...Object.fromEntries(entries.map((e) => [e.staff_id, "Present"])) })
      );
      toast(`Attendance saved — ${entries.length} marked present`);
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setMarkingAll(false);
    }
  }

  const canManageRow = (person) =>
    canAssignSubAdmin || person.role_category !== "Sub-Admin";

  // Header badge + date
  const staffCountBadge = (
    <span className={styles.countBadge}>
      <Users size={14} aria-hidden="true" />
      {totalStaff} staff
    </span>
  );

  const currentDateDisplay = formatDateReadable(applied.date);

  // Draft filter values are committed by Apply Filters so typing a search
  // does not reshuffle the table on every keystroke.
  function applyFilters() {
    setApplied({
      search: search.trim().toLowerCase(),
      role: roleFilter,
      attendance: attendanceFilter,
      date: attendanceDate,
    });
    pager.setPage(1);
  }

  function clearFilters() {
    setSearch("");
    setRoleFilter("");
    setAttendanceFilter("");
    setAttendanceDate(today);
    setApplied({ search: "", role: "", attendance: "", date: today });
    pager.setPage(1);
  }

  // Summary cards
  const summaryCards = [
    {
      key: "total",
      tone: "summaryTotal",
      title: "Total Staff",
      value: totalStaff,
      label: "Active staff members",
      icon: Users,
    },
    {
      key: "present",
      tone: "summaryPresent",
      title: "Present",
      value: presentCount,
      label: "Marked present today",
      icon: CheckCircle,
    },
    {
      key: "absent",
      tone: "summaryAbsent",
      title: "Absent",
      value: absentCount,
      label: "Marked absent today",
      icon: XCircle,
    },
    {
      key: "notMarked",
      tone: "summaryNotMarked",
      title: "Not Marked",
      value: notMarkedCount,
      label: "Attendance not recorded",
      icon: Clock,
    },
  ];

  const roleOptions = useMemo(() => {
    const roles = new Set();
    allStaff.forEach((p) => {
      if (p.role_category) roles.add(p.role_category);
      if (p.role_title && p.role_category === "Other staff") roles.add(p.role_title);
    });
    return Array.from(roles).sort();
  }, [allStaff]);

  const attendanceStatusOptions = ["Present", "Absent", "Not Marked", "On leave", "Half day"];

  return (
    <AdminShell>
      <PageHeader
        title="Staff Directory"
        subtitle="Manage staff members, their roles and daily attendance."
        icon={<Users size={22} aria-hidden="true" />}
        badge={staffCountBadge}
        action={
          <div className={styles.headerActions}>
            <span className={styles.headerDate}>
              <Calendar size={14} aria-hidden="true" />
              {currentDateDisplay}
            </span>
            <button
              className={styles.addStaffBtn}
              type="button"
              onClick={() => {
                resetForm();
                setFormOpen(true);
              }}
            >
              <Plus size={16} aria-hidden="true" />
              <span>Add Staff</span>
            </button>
          </div>
        }
      />

      {/* Add / Edit Staff Drawer */}
      {formOpen && (
        <RightDrawer open
          title={editingId ? "Edit Staff" : "Add Staff"}
          description={editingId
            ? "Update this staff member's details."
            : "Add a new staff member to your school."}
          onClose={resetForm}
          closeLabel="Close staff form"
          initialFocusRef={nameFieldRef}
          footer={
            <div className={styles.formDrawerFooter}>
              <div className="cta-row">
                <button
                  className={`btn ${styles.cancelButton}`}
                  type="button"
                  onClick={resetForm}
                  disabled={formSubmitting}
                >
                  Cancel
                </button>
                <button
                  className={`btn primary ${styles.saveBtn}`}
                  type="submit"
                  form="staff-form"
                  disabled={formSubmitting}
                >
                  {formSubmitting
                    ? editingId
                      ? "Saving…"
                      : "Adding…"
                    : editingId
                      ? "Save Changes"
                      : "Add Staff"}
                </button>
              </div>
            </div>
          }
        >
            {/* Custom validation is the single submit gate; native required
                checks would block submit before inline errors can render. */}
            <form id="staff-form" className={styles.staffForm} onSubmit={submitForm} noValidate>
              <div className={styles.formDrawerBody}>
                <div className="grid2 form-grid">
                  <div className="field">
                    <label>Full name <span className={styles.required}>*</span></label>
                    <input
                      ref={nameFieldRef}
                      required
                      value={name}
                      onChange={(e) => { setName(e.target.value); clearFieldError("name"); }}
                      placeholder="e.g. Aanya Sen"
                      aria-invalid={formErrors.name ? "true" : undefined}
                      aria-describedby={formErrors.name ? "staff-name-error" : undefined}
                    />
                    {formErrors.name && <span id="staff-name-error" className={styles.errorText}>{formErrors.name}</span>}
                  </div>
                  <div className="field">
                    <label>Role / Title <span className={styles.required}>*</span></label>
                    <Select
                      required
                      value={roleCategory}
                      onChange={(e) => {
                        setRoleCategory(e.target.value);
                        clearFieldError("roleCategory");
                        if (e.target.value !== "Other staff") setCustomRoleTitle("");
                      }}
                      aria-label="Role / Title"
                      aria-invalid={formErrors.roleCategory ? "true" : undefined}
                      aria-describedby={formErrors.roleCategory ? "staff-role-error" : undefined}
                    >
                      <option value="">Select role</option>
                      <option value="Teacher">Teacher</option>
                      <option value="Pilot">Pilot</option>
                      <option value="Office Assistant">Office Assistant</option>
                      <option value="Other staff">Other staff</option>
                      {canAssignSubAdmin || roleCategory === "Sub-Admin" ? (
                        <option value="Sub-Admin">Sub-Admin</option>
                      ) : null}
                    </Select>
                    {formErrors.roleCategory && <span id="staff-role-error" className={styles.errorText}>{formErrors.roleCategory}</span>}
                  </div>
                  {roleCategory === "Other staff" ? (
                    <div className="field span-2">
                      <label>Staff title <span className={styles.required}>*</span></label>
                      <input
                        required
                        value={customRoleTitle}
                        onChange={(e) => { setCustomRoleTitle(e.target.value); clearFieldError("customRoleTitle"); }}
                        placeholder="e.g. Admin Assistant"
                        aria-invalid={formErrors.customRoleTitle ? "true" : undefined}
                        aria-describedby={formErrors.customRoleTitle ? "staff-title-error" : undefined}
                      />
                      {formErrors.customRoleTitle && <span id="staff-title-error" className={styles.errorText}>{formErrors.customRoleTitle}</span>}
                    </div>
                  ) : null}
                  {roleCategory === "Pilot" ? (
                    <div className="field span-2">
                      <label>Driving License <span className={styles.required}>*</span></label>
                      <input
                        required
                        value={drivingLicense}
                        onChange={(e) => { setDrivingLicense(e.target.value); clearFieldError("drivingLicense"); }}
                        placeholder="Enter driving license number"
                        aria-invalid={formErrors.drivingLicense ? "true" : undefined}
                        aria-describedby={formErrors.drivingLicense ? "staff-license-error" : undefined}
                      />
                      {formErrors.drivingLicense && <span id="staff-license-error" className={styles.errorText}>{formErrors.drivingLicense}</span>}
                    </div>
                  ) : null}
                  <div className="field">
                    <label>Phone <span className={styles.required}>*</span></label>
                    <input
                      required
                      value={phone}
                      onChange={(e) => { setPhone(e.target.value); clearFieldError("phone"); }}
                      placeholder="e.g. 98xxxx0000"
                      inputMode="numeric"
                      maxLength={15}
                      aria-invalid={formErrors.phone ? "true" : undefined}
                      aria-describedby={formErrors.phone ? "staff-phone-error" : undefined}
                    />
                    {formErrors.phone && <span id="staff-phone-error" className={styles.errorText}>{formErrors.phone}</span>}
                  </div>
                  <div className="field">
                    <label>Email ID <span className={styles.required}>*</span></label>
                    <input
                      required
                      type="email"
                      value={email}
                      onChange={(e) => { setEmail(e.target.value); clearFieldError("email"); }}
                      placeholder="name@example.com"
                      aria-invalid={formErrors.email ? "true" : undefined}
                      aria-describedby={formErrors.email ? "staff-email-error" : undefined}
                    />
                    {formErrors.email && <span id="staff-email-error" className={styles.errorText}>{formErrors.email}</span>}
                  </div>
                  <div className="field">
                    <label>Date of birth <span className={styles.required}>*</span></label>
                    <DatePicker
                      required
                      type="date"
                      value={dateOfBirth}
                      onChange={(e) => { setDateOfBirth(e.target.value); clearFieldError("dateOfBirth"); }}
                      aria-label="Date of birth"
                      aria-invalid={formErrors.dateOfBirth ? "true" : undefined}
                      aria-describedby={formErrors.dateOfBirth ? "staff-dob-error" : undefined}
                    />
                    {formErrors.dateOfBirth && <span id="staff-dob-error" className={styles.errorText}>{formErrors.dateOfBirth}</span>}
                  </div>
                  <div className="field">
                    <label>Date of joining</label>
                    <DatePicker
                      type="date"
                      value={dateOfJoining}
                      onChange={(e) => { setDateOfJoining(e.target.value); clearFieldError("dateOfJoining"); }}
                      aria-label="Date of joining"
                      aria-invalid={formErrors.dateOfJoining ? "true" : undefined}
                      aria-describedby={formErrors.dateOfJoining ? "staff-joining-error" : undefined}
                    />
                    {formErrors.dateOfJoining
                      ? <span id="staff-joining-error" className={styles.errorText}>{formErrors.dateOfJoining}</span>
                      : <span className={styles.fieldHint}>When this staff member started at the school.</span>}
                  </div>
                  <div className="field">
                    <label>Marital status <span className={styles.required}>*</span></label>
                    <Select
                      required
                      value={maritalStatus}
                      onChange={(e) => { setMaritalStatus(e.target.value); clearFieldError("maritalStatus"); }}
                      aria-label="Marital status"
                      aria-invalid={formErrors.maritalStatus ? "true" : undefined}
                      aria-describedby={formErrors.maritalStatus ? "staff-marital-error" : undefined}
                    >
                      <option value="">Select marital status</option>
                      <option value="Single">Single</option>
                      <option value="Married">Married</option>
                      <option value="Divorced">Divorced</option>
                      <option value="Widowed">Widowed</option>
                    </Select>
                    {formErrors.maritalStatus && <span id="staff-marital-error" className={styles.errorText}>{formErrors.maritalStatus}</span>}
                  </div>
                  <div className="field">
                    <label>Gender <span className={styles.required}>*</span></label>
                    <Select
                      required
                      value={gender}
                      onChange={(e) => { setGender(e.target.value); clearFieldError("gender"); }}
                      aria-label="Gender"
                      aria-invalid={formErrors.gender ? "true" : undefined}
                      aria-describedby={formErrors.gender ? "staff-gender-error" : undefined}
                    >
                      <option value="">Select gender</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </Select>
                    {formErrors.gender && <span id="staff-gender-error" className={styles.errorText}>{formErrors.gender}</span>}
                  </div>
                  <div className="field">
                    <label>Aadhaar card number <span className={styles.required}>*</span></label>
                    <input
                      required
                      value={aadhaarNumber}
                      onChange={(e) => { setAadhaarNumber(e.target.value); clearFieldError("aadhaarNumber"); }}
                      placeholder="XXXX XXXX XXXX"
                      inputMode="numeric"
                      maxLength={14}
                      aria-invalid={formErrors.aadhaarNumber ? "true" : undefined}
                      aria-describedby={formErrors.aadhaarNumber ? "staff-aadhaar-error" : undefined}
                    />
                    {formErrors.aadhaarNumber && <span id="staff-aadhaar-error" className={styles.errorText}>{formErrors.aadhaarNumber}</span>}
                  </div>
                  <div className="field">
                    <label>Present address <span className={styles.required}>*</span></label>
                    <textarea
                      required
                      value={presentAddress}
                      onChange={(e) => { setPresentAddress(e.target.value); clearFieldError("presentAddress"); }}
                      rows={3}
                      placeholder="Current residential address"
                      aria-invalid={formErrors.presentAddress ? "true" : undefined}
                      aria-describedby={formErrors.presentAddress ? "staff-present-address-error" : undefined}
                    />
                    {formErrors.presentAddress && <span id="staff-present-address-error" className={styles.errorText}>{formErrors.presentAddress}</span>}
                  </div>
                  <div className="field">
                    <label>Permanent address <span className={styles.required}>*</span></label>
                    <textarea
                      required
                      value={permanentAddress}
                      onChange={(e) => { setPermanentAddress(e.target.value); clearFieldError("permanentAddress"); }}
                      rows={3}
                      placeholder="Permanent address"
                      aria-invalid={formErrors.permanentAddress ? "true" : undefined}
                      aria-describedby={formErrors.permanentAddress ? "staff-permanent-address-error" : undefined}
                    />
                    {formErrors.permanentAddress && <span id="staff-permanent-address-error" className={styles.errorText}>{formErrors.permanentAddress}</span>}
                  </div>
                  <div className="field">
                    <label>Emergency contact number <span className={styles.required}>*</span></label>
                    <input
                      required
                      value={emergencyContact}
                      onChange={(e) => { setEmergencyContact(e.target.value); clearFieldError("emergencyContact"); }}
                      placeholder="e.g. 98xxxx0000"
                      inputMode="numeric"
                      maxLength={15}
                      aria-invalid={formErrors.emergencyContact ? "true" : undefined}
                      aria-describedby={formErrors.emergencyContact ? "staff-emergency-error" : undefined}
                    />
                    {formErrors.emergencyContact && <span id="staff-emergency-error" className={styles.errorText}>{formErrors.emergencyContact}</span>}
                  </div>
                </div>
              </div>
            </form>
        </RightDrawer>
      )}

      {loading && <Spinner />}
      <ErrorBanner message={error} />

      {!loading && !error && (
        <>
          {/* Summary Cards */}
          <div className={styles.summaryGrid}>
            {summaryCards.map((card) => (
              <div key={card.key} className={`${styles.summaryCard} ${styles[card.tone]}`}>
                <div className={styles.summaryIconWrap}>
                  <card.icon size={22} aria-hidden="true" />
                </div>
                <div className={styles.summaryContent}>
                  <div className={styles.summaryValue}>{card.value}</div>
                  <div className={styles.summaryTitle}>{card.title}</div>
                  <div className={styles.summaryLabel}>{card.label}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Filter Toolbar */}
          <div className={styles.filterBar}>
            <div className={`${styles.filterField} ${styles.searchField}`}>
              <label className={styles.filterLabel} htmlFor="staff-search">Search Staff</label>
              <div className={styles.searchWrap}>
                <SearchIcon size={16} className={styles.searchIcon} aria-hidden="true" />
                <input
                  id="staff-search"
                  className={styles.searchInput}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") applyFilters(); }}
                  placeholder="Search by staff name, ID or email…"
                />
              </div>
            </div>
            <div className={styles.filterField}>
              <label className={styles.filterLabel} htmlFor="staff-role">Role</label>
              <Select
                id="staff-role"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                aria-label="Role"
              >
                <option value="">All Roles</option>
                {roleOptions.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </Select>
            </div>
            <div className={styles.filterField}>
              <label className={styles.filterLabel} htmlFor="staff-attendance">Attendance Status</label>
              <Select
                id="staff-attendance"
                value={attendanceFilter}
                onChange={(e) => setAttendanceFilter(e.target.value)}
                aria-label="Attendance Status"
              >
                <option value="">All Status</option>
                {attendanceStatusOptions.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </Select>
            </div>
            <div className={styles.filterField}>
              <label className={styles.filterLabel} htmlFor="staff-attendance-date">Attendance Date</label>
              <DatePicker
                id="staff-attendance-date"
                value={attendanceDate}
                onChange={(e) => setAttendanceDate(e.target.value)}
                aria-label="Attendance date"
                className={styles.dateInput}
              />
            </div>
            <div className={styles.filterActions}>
              <button className={styles.applyButton} type="button" onClick={applyFilters}>
                <FilterIcon size={14} aria-hidden="true" />
                Apply Filters
              </button>
              <button className={styles.clearButton} type="button" onClick={clearFilters}>
                Clear Filters
              </button>
            </div>
          </div>

          {/* Staff Directory Table */}
          <div className={styles.tableCard}>
            <div className={styles.tableHeader}>
              <h2 className={styles.tableTitle}>
                <Users size={18} aria-hidden="true" />
                Staff Members ({filteredData.length})
              </h2>
              {filteredData.length > 0 && (
                <button
                  className={styles.markAllButton}
                  type="button"
                  onClick={markAllPresent}
                  disabled={markingAll || (absentCount === 0 && notMarkedCount === 0)}
                >
                  {markingAll ? "Saving…" : (
                    <>
                      <CheckCircle size={14} aria-hidden="true" />
                      <span>Mark All Present</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {filteredData.length ? (
              <div className={styles.tableScroll}>
                <table className={styles.staffTable}>
                  <thead>
                    <tr>
                      <th className={styles.colStaffMember}>Staff Member</th>
                      <th className={styles.colRole}>Role</th>
                      <th className={styles.colAttendance}>Attendance</th>
                      <th className={styles.colContact}>Contact</th>
                      <th className={styles.colActions}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pager.pageItems.map((person) => {
                      const staffId = person.staff_id || person.id;
                      const status = statuses[staffId] || "Present";
                      const roleLabel = person.role_title || person.role_category || "Other staff";
                      const emailValue = person.email || "";

                      return (
                        <tr key={staffId} className={styles.staffRow}>
                          <td className={styles.colStaffMember}>
                            <div className={styles.staffMemberWrap}>
                              <div className={styles.avatar}>{initials(person.name)}</div>
                              <div className={styles.staffInfo}>
                                <div className={styles.staffName}>{person.name}</div>
                                <div className={styles.staffId}>STAFF{String(staffId).padStart(3, "0")}</div>
                              </div>
                            </div>
                          </td>
                          <td className={styles.colRole}>
                            <span className={`${styles.roleBadge} ${roleClass(roleLabel)}`}>
                              {roleLabel}
                            </span>
                          </td>
                          <td className={styles.colAttendance}>
                            <div className={styles.attendanceCellWrap}>
                              <div className={styles.attendanceControls} role="group" aria-label={`Attendance for ${person.name}`}>
                                <button
                                  className={`${styles.attendanceToggle} ${status === "Present" ? styles.attendanceTogglePresent : ""}`}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleDrawerAttendance("Present", staffId);
                                  }}
                                  disabled={savingId === staffId}
                                  title="Mark present"
                                  aria-pressed={status === "Present"}
                                >
                                  <CheckCircle size={12} aria-hidden="true" />
                                  Present
                                </button>
                                <button
                                  className={`${styles.attendanceToggle} ${status === "Absent" ? styles.attendanceToggleAbsent : ""}`}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleDrawerAttendance("Absent", staffId);
                                  }}
                                  disabled={savingId === staffId}
                                  title="Mark absent"
                                  aria-pressed={status === "Absent"}
                                >
                                  <XCircle size={12} aria-hidden="true" />
                                  Absent
                                </button>
                              </div>
                            </div>
                          </td>
                          <td className={`${styles.colContact} ${styles.contactCell}`}>
                            {emailValue ? (
                              <a href={`mailto:${emailValue}`} className={styles.contactLink}>
                                <Mail size={14} aria-hidden="true" />
                                {emailValue}
                              </a>
                            ) : (
                              <span className={styles.contactNotProvided}>
                                <span aria-hidden="true">—</span> Not provided
                              </span>
                            )}
                          </td>
                          <td className={styles.colActions}>
                            <div className={styles.staffActions}>
                              <button
                                className={styles.iconButton}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openDrawer(staffId);
                                }}
                                title="View details"
                                aria-label={`View details for ${person.name}`}
                              >
                                <EyeIcon size={15} aria-hidden="true" />
                              </button>
                              {canManageRow(person) ? (
                                <>
                                  <button
                                    className={styles.iconButton}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      startEdit(person);
                                    }}
                                    title="Edit"
                                    aria-label={`Edit ${person.name}`}
                                  >
                                    <EditIcon size={15} aria-hidden="true" />
                                  </button>
                                  <button
                                    className={`${styles.iconButton} ${styles.removeButton}`}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setRemoveId(staffId);
                                      setRemoveOpen(true);
                                    }}
                                    title="Remove"
                                    aria-label={`Remove ${person.name}`}
                                  >
                                    <TrashIcon size={15} aria-hidden="true" />
                                  </button>
                                </>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className={styles.emptyState}>
                <Empty>No staff members match your search or filters.</Empty>
              </div>
            )}

            {/* Pagination Footer */}
            <Pagination {...pager}
              pageSize={pageSize}
              pageSizeOptions={[10, 20, 50]}
              label="staff members"
              onPageSizeChange={(size) => {
                setPageSize(size);
                pager.setPage(1);
              }}
            />
          </div>
        </>
      )}

      {/* Remove confirmation dialog */}
      {removeOpen && (
        <ConfirmDialog
          open={removeOpen}
          title="Remove staff member"
          message="Are you sure you want to remove this staff member? This action cannot be undone."
          confirmLabel="Remove"
          onConfirm={removeStaff}
          onCancel={() => { setRemoveOpen(false); setRemoveId(null); }}
        />
      )}

      {/* Staff Details Drawer */}
      {drawerOpen && (
        <RightDrawer open
          title="Staff Details"
          onClose={closeDrawer}
          closeLabel="Close staff details"
        >
            <div className={styles.drawerIdentity}>
              <div className={styles.drawerAvatar}>
                {drawerStaff ? initials(drawerStaff.name) : "…"}
              </div>
              <div className={styles.drawerIdentityText}>
                <h3 className={styles.drawerName}>
                  {drawerStaff ? drawerStaff.name : "Loading…"}
                </h3>
                <div className={styles.drawerStaffId}>
                  STAFF{String(drawerStaffId).padStart(3, "0")}
                </div>
                {drawerStaff && (
                  <div className={styles.drawerBadges}>
                    <span className={`${styles.roleBadge} ${roleClass(drawerStaff.role_title || drawerStaff.role_category)}`}>
                      {drawerStaff.role_title || drawerStaff.role_category || "Other staff"}
                    </span>
                    <span className={`${styles.employmentStatus} ${drawerStaff.is_active === false ? styles.employmentInactive : styles.employmentActive}`}>
                      {drawerStaff.is_active === false ? "Inactive" : "Active"}
                    </span>
                  </div>
                )}
              </div>
              {canManageRow(drawerStaff || { role_category: "Other staff" }) && (
                <button
                  className={styles.editButton}
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    if (drawerStaff) startEdit(drawerStaff);
                  }}
                  aria-label="Edit staff"
                >
                  <EditIcon size={14} aria-hidden="true" />
                  Edit
                </button>
              )}
            </div>

            <div className={styles.drawerTabs} role="tablist" aria-label="Staff details sections">
              {[
                { id: "profile", label: "Profile", icon: UserIcon },
                { id: "attendance", label: "Attendance", icon: Clock },
                { id: "documents", label: "Documents", icon: FileText },
              ].map((tab) => (
                <button
                  key={tab.id}
                  className={`${styles.drawerTab} ${drawerTab === tab.id ? styles.drawerTabActive : ""}`}
                  type="button"
                  onClick={() => setDrawerTab(tab.id)}
                  role="tab"
                  aria-selected={drawerTab === tab.id}
                >
                  <tab.icon size={15} aria-hidden="true" />
                  {tab.label}
                </button>
              ))}
            </div>

            <div className={styles.drawerBody}>
              {drawerLoading ? (
                <div className={styles.drawerLoadingState}>
                  <Spinner label="Loading staff details…" />
                </div>
              ) : drawerTab === "profile" ? (
                <div className={styles.detailStack}>
                  <DetailCard icon={UserIcon} title="Personal Information">
                    <DetailRow label="Full Name" value={drawerStaff?.name} />
                    <DetailRow label="Date of Birth" value={formatDateShort(drawerStaff?.date_of_birth)} />
                    <DetailRow label="Gender" value={drawerStaff?.gender} />
                    <DetailRow label="Marital Status" value={drawerStaff?.marital_status} />
                    <DetailRow label="Aadhaar Number" value={drawerStaff?.aadhaar_number} />
                  </DetailCard>

                  <DetailCard icon={Briefcase} title="Employment Information">
                    <DetailRow label="Staff ID" value={`STAFF${String(drawerStaffId).padStart(3, "0")}`} />
                    <DetailRow label="Role / Designation" value={drawerStaff?.role_title || drawerStaff?.role_category} />
                    <DetailRow label="Joining Date" value={formatDateShort(drawerStaff?.date_of_joining || getStaffValue(drawerStaff, ["joining_date"]))} />
                    <DetailRow label="Employment Status">
                      <span className={`${styles.employmentStatus} ${drawerStaff?.is_active === false ? styles.employmentInactive : styles.employmentActive}`}>
                        {drawerStaff?.is_active === false ? "Inactive" : "Active"}
                      </span>
                    </DetailRow>
                    {drawerStaff?.driving_license ? (
                      <DetailRow label="Driving License" value={drawerStaff.driving_license} />
                    ) : null}
                  </DetailCard>

                  <DetailCard icon={Phone} title="Contact Information">
                    <DetailRow label="Phone Number" value={drawerStaff?.phone} />
                    <DetailRow label="Email Address" value={drawerStaff?.email} />
                  </DetailCard>

                  <DetailCard icon={MapPin} title="Address Information">
                    <DetailRow label="Present Address" value={drawerStaff?.present_address} />
                    <DetailRow label="Permanent Address" value={drawerStaff?.permanent_address} />
                  </DetailCard>

                  <DetailCard icon={AlertCircle} title="Emergency Contact">
                    <DetailRow label="Phone Number" value={drawerStaff?.emergency_contact} />
                  </DetailCard>
                </div>
              ) : drawerTab === "attendance" ? (
                <div className={styles.detailStack}>
                  <div className={styles.attendanceStats}>
                    <div className={styles.attendanceStat}>
                      <span className={`${styles.attendanceStatValue} ${styles.statPresent}`}>{drawerPresentDays}</span>
                      <span className={styles.attendanceStatLabel}>Present</span>
                    </div>
                    <div className={styles.attendanceStat}>
                      <span className={`${styles.attendanceStatValue} ${styles.statAbsent}`}>{drawerAbsentDays}</span>
                      <span className={styles.attendanceStatLabel}>Absent</span>
                    </div>
                    <div className={styles.attendanceStat}>
                      <span className={styles.attendanceStatValue}>{drawerRecordedDays}</span>
                      <span className={styles.attendanceStatLabel}>Days recorded</span>
                    </div>
                  </div>

                  <DetailCard icon={Clock} title="Current Status">
                    <DetailRow label="Attendance Date" value={formatDateReadable(applied.date)} />
                    <div className={styles.currentStatusRow}>
                      <span className={styles.detailLabel}>Status</span>
                      <span className={`${styles.attendanceBadge} ${attendanceClass(drawerStaffStatus)}`}>
                        {(() => {
                          const StatusIcon = attendanceIcon(drawerStaffStatus);
                          return <StatusIcon size={12} aria-hidden="true" />;
                        })()}
                        {drawerStaffStatus}
                      </span>
                    </div>
                  </DetailCard>

                  <div className={styles.drawerAttendanceControls}>
                    <button
                      className={`${styles.drawerAttButton} ${styles.drawerAttButtonPresent}`}
                      type="button"
                      onClick={() => toggleDrawerAttendance("Present")}
                      disabled={savingId === drawerStaffId}
                    >
                      <CheckCircle size={15} aria-hidden="true" />
                      Mark Present
                    </button>
                    <button
                      className={`${styles.drawerAttButton} ${styles.drawerAttButtonAbsent}`}
                      type="button"
                      onClick={() => toggleDrawerAttendance("Absent")}
                      disabled={savingId === drawerStaffId}
                    >
                      <XCircle size={15} aria-hidden="true" />
                      Mark Absent
                    </button>
                  </div>

                  <section className={styles.detailCard}>
                    <h3 className={styles.detailCardTitle}>
                      <span className={styles.detailCardIcon}>
                        <Calendar size={16} aria-hidden="true" />
                      </span>
                      Last 30 Days
                    </h3>
                    {drawerAttendance.length > 0 ? (
                      <table className={styles.drawerHistoryTable}>
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {drawerAttendance
                            .slice()
                            .sort((a, b) => String(b.date).localeCompare(String(a.date)))
                            .map((row) => {
                              const RowIcon = attendanceIcon(row.status);
                              return (
                                <tr key={row.attendance_id || `${row.staff_id}-${row.date}`}>
                                  <td>{formatDateReadable(row.date)}</td>
                                  <td>
                                    <span className={`${styles.attendanceBadge} ${attendanceClass(row.status)}`}>
                                      <RowIcon size={12} aria-hidden="true" />
                                      {row.status}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                        </tbody>
                      </table>
                    ) : (
                      <p className={styles.detailEmpty}>No attendance recorded in the last 30 days.</p>
                    )}
                  </section>
                </div>
              ) : (
                <div className={styles.drawerEmptyCard}>
                  <span className={styles.drawerEmptyIcon}>
                    <FileText size={22} aria-hidden="true" />
                  </span>
                  <h3>No documents on file</h3>
                  <p>Documents uploaded for this staff member will appear here.</p>
                </div>
              )}
            </div>
        </RightDrawer>
      )}
    </AdminShell>
  );
}
