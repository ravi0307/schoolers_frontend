import {
  useState,
  useEffect,
  useMemo,
  useCallback,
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
import FormField from "../../components/ui/FormField";
import DatePicker from "../../components/ui/DatePicker";
import Modal from "../../components/ui/Modal";
import { apiErrorMessage } from "../../api/client";
import {
  isValidPhone,
  isValidEmail,
  isValidAadhaar,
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
  X as XIcon,
  CheckCircle,
  XCircle,
  Clock,
  ChevronRight,
  FileText,
  Download as DownloadIcon,
} from "lucide-react";

const today = new Date().toISOString().slice(0, 10);

const ROLE_COLORS = {
  Teacher: { bg: "#dceef2", text: "#155e75", border: "#9cc3d3" },
  Pilot: { bg: "#edeaf7", text: "#5b3a9c", border: "#c7b6e8" },
  "Office Assistant": { bg: "#dff3ec", text: "#176b49", border: "#a8d9bd" },
  "Sub-Admin": { bg: "#fdeece", text: "#8a5a00", border: "#e2c48e" },
  default: { bg: "#eaf1f4", text: "#536a77", border: "#bacbd3" },
};

const ATTENDANCE_STYLES = {
  Present: { bg: "#dff3ec", text: "#176b49", border: "#a8d9bd", icon: CheckCircle },
  Absent: { bg: "#f7e3e1", text: "#9e302c", border: "#e5b3ad", icon: XCircle },
  "Not Marked": { bg: "#fffbeb", text: "#8a5a00", border: "#e2c48e", icon: Clock },
  "On leave": { bg: "#f3e8ff", text: "#7c3aed", border: "#d8b4fe", icon: Clock },
  "Half day": { bg: "#fffbeb", text: "#8a5a00", border: "#e2c48e", icon: Clock },
};

function roleStyle(role) {
  return ROLE_COLORS[role] || ROLE_COLORS.default;
}

function attendanceStyle(status) {
  return ATTENDANCE_STYLES[status] || ATTENDANCE_STYLES["Not Marked"];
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

  const [attendanceDate, setAttendanceDate] = useState(today);
  const [statuses, setStatuses] = useState({});
  const [saved, setSaved] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [attendanceFilter, setAttendanceFilter] = useState("");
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
  const [name, setName] = useState("");
  const [roleCategory, setRoleCategory] = useState("");
  const [customRoleTitle, setCustomRoleTitle] = useState("");
  const [drivingLicense, setDrivingLicense] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [maritalStatus, setMaritalStatus] = useState("");
  const [gender, setGender] = useState("");
  const [presentAddress, setPresentAddress] = useState("");
  const [permanentAddress, setPermanentAddress] = useState("");
  const [aadhaarNumber, setAadhaarNumber] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");

  // Remove dialog state
  const [removeOpen, setRemoveOpen] = useState(false);
  const [removeId, setRemoveId] = useState(null);
  const [removeSubmitting, setRemoveSubmitting] = useState(false);

  const allStaff = (data || []).map(normalizeStaffPerson);

  // Fetch attendance for the selected date
  const { data: attendanceData } = useApi(
    () => attendanceApi.getStaffAttendance(attendanceDate),
    [attendanceDate]
  );

  useEffect(() => {
    let cancelled = false;
    attendanceApi
      .getStaffAttendance(attendanceDate)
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
  }, [attendanceDate, allStaff.length]);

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

  // Drawer staff attendance summary (from historical records)
  const drawerStaffStatus = useMemo(() => {
    return statuses[drawerStaffId] || "Present";
  }, [statuses, drawerStaffId]);
  const drawerAttStyle = useMemo(() => {
    return attendanceStyle(drawerStaffStatus);
  }, [drawerStaffStatus]);
  const drawerPresentDays = useMemo(() => {
    return (drawerAttendance || []).filter((r) => r.status === "Present").length;
  }, [drawerAttendance]);
  const drawerAbsentDays = useMemo(() => {
    return (drawerAttendance || []).filter((r) => r.status === "Absent").length;
  }, [drawerAttendance]);
  const drawerNotMarkedDays = useMemo(() => {
    return (drawerAttendance || []).filter((r) => r.status === "Not Marked").length;
  }, [drawerAttendance]);

  // Filter staff
  const filteredData = useMemo(() => {
    return allStaff.filter((person) => {
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        `${person.name || ""} ${person.role_title || ""} ${person.email || ""} ${person.staff_id || person.id}`.toLowerCase().includes(q);

      const matchesRole =
        !roleFilter || person.role_category === roleFilter || person.role_title === roleFilter;

      const status = statuses[person.staff_id || person.id] || "Present";
      const matchesAttendance =
        !attendanceFilter || status === attendanceFilter;

      return matchesSearch && matchesRole && matchesAttendance;
    });
  }, [allStaff, search, roleFilter, attendanceFilter, statuses]);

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
  useEffect(() => {
    if (!drawerOpen || !drawerStaffId) return;
    let cancelled = false;
    async function load() {
      try {
        const [staffRes, attRes] = await Promise.all([
          peopleApi.listStaff().then((list) => list.find((s) => (s.staff_id || s.id) === drawerStaffId)),
          attendanceApi.getStaffAttendance(attendanceDate),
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
  }, [drawerOpen, drawerStaffId, attendanceDate]);

  async function toggleDrawerAttendance(status) {
    if (!drawerStaffId) return;
    const previous = statuses[drawerStaffId];
    setStatuses((cur) => ({ ...cur, [drawerStaffId]: status }));
    setSavingId(drawerStaffId);
    try {
      await attendanceApi.markStaffAttendance(attendanceDate, [
        { staff_id: drawerStaffId, status },
      ]);
      setSaved((cur) => ({ ...cur, [drawerStaffId]: status }));
      // Refresh drawer attendance rows
      const rows = await attendanceApi.getStaffAttendance(attendanceDate);
      setDrawerAttendance((rows || []).filter((r) => r.staff_id === drawerStaffId));
      toast(`Attendance marked as ${status}`);
    } catch (err) {
      setStatuses((cur) => ({ ...cur, [drawerStaffId]: previous }));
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
    setMaritalStatus("");
    setGender("");
    setPresentAddress("");
    setPermanentAddress("");
    setAadhaarNumber("");
    setEmergencyContact("");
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
    setMaritalStatus(getStaffValue(person, ["marital_status"]));
    setGender(getStaffValue(person, ["gender"]));
    setPresentAddress(getStaffValue(person, ["present_address", "current_address"]) || "");
    setPermanentAddress(getStaffValue(person, ["permanent_address"]) || "");
    setAadhaarNumber(normalized.aadhaar_number || "");
    setEmergencyContact(normalized.emergency_contact || "");
    setFormOpen(true);
  }

  async function submitForm(e) {
    e.preventDefault();
    if (!name.trim()) {
      toast("Enter a name");
      return;
    }
    if (!roleCategory) {
      toast("Select a role");
      return;
    }
    if (roleCategory === "Other staff" && !customRoleTitle.trim()) {
      toast("Enter the staff title");
      return;
    }
    if (roleCategory === "Pilot" && !drivingLicense.trim()) {
      toast("Enter the driving license number");
      return;
    }
    if (
      !dateOfBirth ||
      !maritalStatus ||
      !gender ||
      !phone.trim() ||
      !email.trim() ||
      !presentAddress.trim() ||
      !permanentAddress.trim() ||
      !aadhaarNumber.trim() ||
      !emergencyContact.trim()
    ) {
      toast("Complete all required staff fields");
      return;
    }
    if (phone && !isValidPhone(phone)) {
      toast("Enter a valid phone number");
      return;
    }
    if (email && !isValidEmail(email)) {
      toast("Enter a valid email ID");
      return;
    }
    if (aadhaarNumber && !isValidAadhaar(aadhaarNumber)) {
      toast("Enter a valid Aadhaar number (12 digits)");
      return;
    }
    if (emergencyContact && !isValidPhone(emergencyContact)) {
      toast("Enter a valid emergency contact number");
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
        marital_status: maritalStatus,
        gender,
        present_address: presentAddress.trim(),
        permanent_address: permanentAddress.trim(),
        aadhaar_card: aadhaarNumber.trim(),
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
    setRemoveSubmitting(true);
    try {
      await peopleApi.deleteStaff(removeId);
      toast("Staff removed");
      setExpandedId((current) => (current === removeId ? null : current));
      setRemoveOpen(false);
      setRemoveId(null);
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setRemoveSubmitting(false);
    }
  }

  async function toggleAttendance(staffId) {
    const next = statuses[staffId] === "Present" ? "Absent" : "Present";
    const previous = statuses[staffId];
    setStatuses((cur) => ({ ...cur, [staffId]: next }));
    setSavingId(staffId);
    try {
      await attendanceApi.markStaffAttendance(attendanceDate, [
        { staff_id: staffId, status: next },
      ]);
      setSaved((cur) => ({ ...cur, [staffId]: next }));
    } catch (err) {
      setStatuses((cur) => ({ ...cur, [staffId]: previous }));
      toast(apiErrorMessage(err));
    } finally {
      setSavingId(null);
    }
  }

  async function markAllPresent() {
    if (!allStaff.length) return;
    if (
      !window.confirm(
        `Mark all ${allStaff.length} staff members as Present for ${formatDateReadable(attendanceDate)}? This cannot be undone.`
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
      await attendanceApi.markStaffAttendance(attendanceDate, entries);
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

  let expandedId = null;

  const canManageRow = (person) =>
    canAssignSubAdmin || person.role_category !== "Sub-Admin";

  // Header badge + date
  const staffCountBadge = (
    <span className={styles.countBadge}>
      <Users size={14} aria-hidden="true" />
      {totalStaff} staff
    </span>
  );

  const currentDateDisplay = formatDateReadable(attendanceDate);

  // Summary cards
  const summaryCards = [
    {
      title: "Total Staff",
      value: totalStaff,
      label: "Active staff members",
      icon: Users,
      color: "#104863",
    },
    {
      title: "Present",
      value: presentCount,
      label: "Marked present today",
      icon: CheckCircle,
      color: "#176b49",
    },
    {
      title: "Absent",
      value: absentCount,
      label: "Marked absent today",
      icon: XCircle,
      color: "#9e302c",
    },
    {
      title: "Not Marked",
      value: notMarkedCount,
      label: "Attendance not recorded",
      icon: Clock,
      color: "#8a5a00",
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
        badge={staffCountBadge}
        action={
          <>
            <span className={styles.headerDate}>
              <Calendar size={14} aria-hidden="true" />
              {currentDateDisplay}
            </span>
            <button
              className={`btn primary ${styles.addStaffBtn}`}
              type="button"
              onClick={() => {
                resetForm();
                setFormOpen(true);
              }}
            >
              <Plus size={14} aria-hidden="true" />
              <span>+ Add Staff</span>
            </button>
          </>
        }
      />

      {/* Add / Edit Staff Modal */}
      {formOpen && (
        <Modal
          onClose={resetForm}
          titleId="staff-modal-title"
          panelClassName={styles.staffModal}
        >
          <div className={styles.modalHeader}>
            <h2 id="staff-modal-title" className={styles.modalTitle}>
              {editingId ? "Edit Staff" : "Add Staff"}
            </h2>
            <button
              className="btn ghost sm"
              type="button"
              onClick={resetForm}
              aria-label="Close"
            >
              <XIcon size={16} aria-hidden="true" />
            </button>
          </div>
          <form className={`${styles.staffForm} card`} onSubmit={submitForm}>
            <div className={styles.formGrid}>
              <div className={styles.field}>
                <label>Full name <span className={styles.required}>*</span></label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Aanya Sen"
                />
              </div>
              <div className={styles.field}>
                <label>Role / Title <span className={styles.required}>*</span></label>
                <Select
                  required
                  value={roleCategory}
                  onChange={(e) => {
                    setRoleCategory(e.target.value);
                    if (e.target.value !== "Other staff") setCustomRoleTitle("");
                  }}
                  aria-label="Role / Title"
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
              </div>
              {roleCategory === "Other staff" ? (
                <div className={`${styles.field} ${styles.fieldSpan2}`}>
                  <label>Staff title <span className={styles.required}>*</span></label>
                  <input
                    required
                    value={customRoleTitle}
                    onChange={(e) => setCustomRoleTitle(e.target.value)}
                    placeholder="e.g. Admin Assistant"
                  />
                </div>
              ) : null}
              {roleCategory === "Pilot" ? (
                <div className={`${styles.field} ${styles.fieldSpan2}`}>
                  <label>Driving License <span className={styles.required}>*</span></label>
                  <input
                    required
                    value={drivingLicense}
                    onChange={(e) => setDrivingLicense(e.target.value)}
                    placeholder="Enter driving license number"
                  />
                </div>
              ) : null}
              <div className={styles.field}>
                <label>Phone <span className={styles.required}>*</span></label>
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. 98xxxx0000"
                  inputMode="numeric"
                  maxLength={15}
                />
              </div>
              <div className={styles.field}>
                <label>Email ID <span className={styles.required}>*</span></label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                />
              </div>
              <div className={styles.field}>
                <label>Date of birth <span className={styles.required}>*</span></label>
                <DatePicker
                  required
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  aria-label="Date of birth"
                />
              </div>
              <div className={styles.field}>
                <label>Marital status <span className={styles.required}>*</span></label>
                <Select
                  required
                  value={maritalStatus}
                  onChange={(e) => setMaritalStatus(e.target.value)}
                  aria-label="Marital status"
                >
                  <option value="">Select marital status</option>
                  <option value="Single">Single</option>
                  <option value="Married">Married</option>
                  <option value="Divorced">Divorced</option>
                  <option value="Widowed">Widowed</option>
                </Select>
              </div>
              <div className={styles.field}>
                <label>Gender <span className={styles.required}>*</span></label>
                <Select
                  required
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  aria-label="Gender"
                >
                  <option value="">Select gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </Select>
              </div>
              <div className={styles.field}>
                <label>Aadhaar card number <span className={styles.required}>*</span></label>
                <input
                  required
                  value={aadhaarNumber}
                  onChange={(e) => setAadhaarNumber(e.target.value)}
                  placeholder="XXXX XXXX XXXX"
                  inputMode="numeric"
                  maxLength={14}
                />
              </div>
              <div className={styles.field}>
                <label>Present address <span className={styles.required}>*</span></label>
                <textarea
                  required
                  value={presentAddress}
                  onChange={(e) => setPresentAddress(e.target.value)}
                  rows={3}
                  placeholder="Current residential address"
                />
              </div>
              <div className={styles.field}>
                <label>Permanent address <span className={styles.required}>*</span></label>
                <textarea
                  required
                  value={permanentAddress}
                  onChange={(e) => setPermanentAddress(e.target.value)}
                  rows={3}
                  placeholder="Permanent address"
                />
              </div>
              <div className={styles.field}>
                <label>Emergency contact number <span className={styles.required}>*</span></label>
                <input
                  required
                  value={emergencyContact}
                  onChange={(e) => setEmergencyContact(e.target.value)}
                  placeholder="e.g. 98xxxx0000"
                  inputMode="numeric"
                  maxLength={15}
                />
              </div>
            </div>
            <div className={styles.ctaRow}>
              <button
                className="btn ghost"
                type="button"
                onClick={resetForm}
                disabled={formSubmitting}
              >
                Cancel
              </button>
              <button
                className={`btn primary ${styles.saveBtn}`}
                type="submit"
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
          </form>
        </Modal>
      )}

      {loading && <Spinner />}
      <ErrorBanner message={error} />

      {!loading && !error && (
        <>
          {/* Summary Cards */}
          <div className={styles.summaryGrid}>
            {summaryCards.map((card) => (
              <div
                key={card.title}
                className={`${styles.summaryCard} ${styles[`summary${card.title.replace(/\s/g, "")}`]}`}
              >
                <div className={styles.summaryIconWrap}>
                  <card.icon size={20} aria-hidden="true" />
                </div>
                <div className={styles.summaryValue}>{card.value}</div>
                <div className={styles.summaryTitle}>{card.title}</div>
                <div className={styles.summaryLabel}>{card.label}</div>
              </div>
            ))}
          </div>

          {/* Filter Toolbar */}
          <div className={styles.filterToolbar}>
            <div className={`${styles.filterGroup} ${styles.searchGroup}`}>
              <FormField label="Search Staff">
                <div className={styles.searchInputWrap}>
                  <SearchIcon size={16} aria-hidden="true" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search by staff name, ID or email…"
                    aria-label="Search by staff name"
                  />
                </div>
              </FormField>
            </div>
            <div className={styles.filterGroup}>
              <FormField label="Role">
                <Select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  aria-label="Role"
                >
                  <option value="">All Roles</option>
                  {roleOptions.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </Select>
              </FormField>
            </div>
            <div className={styles.filterGroup}>
              <FormField label="Attendance Status">
                <Select
                  value={attendanceFilter}
                  onChange={(e) => setAttendanceFilter(e.target.value)}
                  aria-label="Attendance Status"
                >
                  <option value="">All Status</option>
                  {attendanceStatusOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </Select>
              </FormField>
            </div>
            <div className={`${styles.filterGroup} ${styles.dateGroup}`}>
              <FormField label="Attendance Date">
                <div className={styles.dateInputWrap}>
                  <Calendar size={16} aria-hidden="true" />
                  <DatePicker
                    value={attendanceDate}
                    onChange={(e) => setAttendanceDate(e.target.value)}
                    aria-label="Attendance date"
                    className={styles.datePickerInput}
                  />
                </div>
              </FormField>
            </div>
            <div className={styles.filterActions}>
              <button
                className={`btn primary sm ${styles.applyFilters}`}
                type="button"
                onClick={() => {
                  pager.setPage(1);
                  toast("Filters applied");
                }}
              >
                <FilterIcon size={14} aria-hidden="true" />
                <span>Apply Filters</span>
              </button>
              <button
                className="btn ghost sm"
                type="button"
                onClick={() => {
                  setSearch("");
                  setRoleFilter("");
                  setAttendanceFilter("");
                  setAttendanceDate(today);
                  pager.setPage(1);
                  toast("Filters cleared");
                }}
              >
                <span>Clear Filters</span>
              </button>
            </div>
          </div>

          {/* Staff Directory Table */}
          <div className={styles.tableCard}>
            <div className={styles.tableHeader}>
              <div className={styles.tableTitle}>
                <Users size={16} aria-hidden="true" />
                <span>Staff Members ({filteredData.length})</span>
              </div>
              {filteredData.length > 0 && (
                <button
                  className={`btn primary sm ${styles.markAllPresentBtn}`}
                  type="button"
                  onClick={markAllPresent}
                  disabled={
                    markingAll ||
                    (absentCount === 0 && notMarkedCount === 0)
                  }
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
                    const attStyle = attendanceStyle(status);
                    const roleSt = roleStyle(person.role_title || person.role_category || "Other staff");
                    const emailValue = person.email || "";
                    const avatarText = initials(person.name);

                    return (
                      <tr key={staffId} className={styles.staffRow}>
                        <td className={styles.colStaffMemberCell}>
                          <div className={styles.staffMemberWrap}>
                            <div className={styles.avatar}>{avatarText}</div>
                            <div className={styles.staffInfo}>
                              <div className={styles.staffName}>{person.name}</div>
                              <div className={styles.staffId}>STAFF${String(staffId).padStart(3, "0")}</div>
                            </div>
                          </div>
                        </td>
                        <td className={styles.colRoleCell}>
                          <span
                            className={styles.roleBadge}
                            style={{
                              backgroundColor: roleSt.bg,
                              color: roleSt.text,
                              borderColor: roleSt.border,
                            }}
                          >
                            {person.role_title || person.role_category || "Other staff"}
                          </span>
                        </td>
                        <td className={styles.colAttendanceCell}>
                          <div className={styles.attendanceCellWrap}>
                            <span className={styles.attendanceBadge}>
                              <attStyle.icon size={12} aria-hidden="true" />
                              {status}
                            </span>
                            <div className={styles.attendanceControls}>
                              <button
                                className={`btn ghost sm ${styles.attendanceBtn} ${status === "Present" ? styles.attendanceBtnActive : ""}`}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleDrawerAttendance("Present");
                                }}
                                disabled={savingId === staffId}
                                title="Mark present"
                                aria-pressed={status === "Present"}
                              >
                                <CheckCircle size={12} aria-hidden="true" />
                                Present
                              </button>
                              <button
                                className={`btn ghost sm ${styles.attendanceBtn} ${status === "Absent" ? styles.attendanceBtnActive : ""}`}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleDrawerAttendance("Absent");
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
                        <td className={styles.colContactCell}>
                          {emailValue ? (
                            <a href={`mailto:${emailValue}`} className={styles.contactLink}>
                              {emailValue}
                            </a>
                          ) : (
                            <span className={styles.contactNotProvided}>Not provided</span>
                          )}
                        </td>
                        <td className={styles.colActionsCell}>
                          <div className={styles.actionsWrap}>
                            <button
                              className="btn ghost sm"
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openDrawer(staffId);
                              }}
                              title="View Details"
                              aria-label={`View details for ${person.name}`}
                            >
                              <EyeIcon size={14} aria-hidden="true" />
                            </button>
                            {canManageRow(person) ? (
                              <>
                                <button
                                  className="btn ghost sm"
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    startEdit(person);
                                  }}
                                  title="Edit"
                                  aria-label={`Edit ${person.name}`}
                                >
                                  <EditIcon size={14} aria-hidden="true" />
                                </button>
                                <button
                                  className={`btn ghost sm ${styles.removeBtn}`}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setRemoveId(staffId);
                                    setRemoveOpen(true);
                                  }}
                                  title="Remove"
                                  aria-label={`Remove ${person.name}`}
                                >
                                  <TrashIcon size={14} aria-hidden="true" />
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
            ) : (
              <div className={styles.emptyState}>
                <Empty>No staff members match your search or filters.</Empty>
              </div>
            )}

            {/* Pagination Footer */}
            <Pagination
              {...pager}
              pageSize={pageSize}
              pageSizeOptions={[5, 10, 20]}
              onPageSizeChange={(size) => {
                setPageSize(size);
                pager.setPage(1);
              }}
              className={styles.paginationFooter}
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
        <>
          <div
            className={styles.drawerBackdrop}
            onClick={closeDrawer}
            aria-hidden="true"
          />
          <div
            className={`${styles.drawerPanel} ${drawerLoading ? styles.drawerLoading : ""}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="drawer-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.drawerHeader}>
              <div className={styles.drawerHeaderTop}>
                <span className={styles.drawerHeaderTitle}>Staff Details</span>
                <button
                  className="btn ghost sm"
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeDrawer();
                  }}
                  aria-label="Close"
                >
                  <XIcon size={16} aria-hidden="true" />
                </button>
              </div>
                <div className={styles.drawerAvatarWrap}>
                  <div className={styles.drawerAvatar}>
                    {drawerStaff ? initials(drawerStaff.name) : "?"}
                  </div>
                </div>
                <div className={styles.drawerInfo}>
                  <h2 id="drawer-title" className={styles.drawerName}>
                    {drawerStaff ? drawerStaff.name : "Loading…"}
                  </h2>
                  <div className={styles.drawerStaffId}>
                    STAFF{String(drawerStaffId).padStart(3, "0")}
                  </div>
                  <div className={styles.drawerRoleBadge}>
                    <span
                      className={styles.roleBadge}
                      style={{
                        backgroundColor: roleStyle(
                          drawerStaff?.role_title ||
                          drawerStaff?.role_category ||
                          "Other staff"
                        ).bg,
                        color: roleStyle(
                          drawerStaff?.role_title ||
                          drawerStaff?.role_category ||
                          "Other staff"
                        ).text,
                        borderColor: roleStyle(
                          drawerStaff?.role_title ||
                          drawerStaff?.role_category ||
                          "Other staff"
                        ).border,
                      }}
                    >
                      {drawerStaff
                        ? drawerStaff.role_title ||
                          drawerStaff.role_category ||
                          "Other staff"
                        : ""}
                    </span>
                    <span
                      className={styles.employmentStatus}
                      style={{
                        backgroundColor:
                          drawerStaff?.is_active === false
                            ? "#f7e3e1"
                            : "#dff3ec",
                        color:
                          drawerStaff?.is_active === false
                            ? "#9e302c"
                            : "#176b49",
                        borderColor:
                          drawerStaff?.is_active === false
                            ? "#e5b3ad"
                            : "#a8d9bd",
                      }}
                    >
                      {drawerStaff?.is_active === false ? "Inactive" : "Active"}
                    </span>
                  </div>
                  {canManageRow(
                    drawerStaff || { role_category: "Other staff" }
                  ) && (
                    <button
                      className={`btn ghost sm ${styles.editDrawerBtn}`}
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
                        if (drawerStaff) startEdit(drawerStaff);
                      }}
                      title="Edit staff"
                      aria-label="Edit staff"
                    >
                      <EditIcon size={14} aria-hidden="true" />
                      Edit
                    </button>
                  )}
                </div>
              </div>

            <div className={styles.drawerTabs}>
              <button
                className={styles.drawerTabBtn + (drawerTab === "profile" ? " " + styles.drawerTabActive : "")}
                type="button"
                onClick={() => setDrawerTab("profile")}
                role="tab"
                aria-selected={drawerTab === "profile"}
              >
                <Users size={14} aria-hidden="true" />
                Profile
              </button>
              <button
                className={styles.drawerTabBtn + (drawerTab === "attendance" ? " " + styles.drawerTabActive : "")}
                type="button"
                onClick={() => setDrawerTab("attendance")}
                role="tab"
                aria-selected={drawerTab === "attendance"}
              >
                <Clock size={14} aria-hidden="true" />
                Attendance
              </button>
              <button
                className={styles.drawerTabBtn + (drawerTab === "documents" ? " " + styles.drawerTabActive : "")}
                type="button"
                onClick={() => setDrawerTab("documents")}
                role="tab"
                aria-selected={drawerTab === "documents"}
              >
                <FileText size={14} aria-hidden="true" />
                Documents
              </button>
            </div>

            <div className={styles.drawerContent}>
              {drawerLoading ? (
                <div className={styles.drawerLoadingState}>
                  <Spinner label="Loading staff details…" />
                </div>
              ) : drawerTab === "profile" ? (
                <div className={styles.drawerSection}>
                  <h3 className={styles.drawerSectionTitle}>Profile</h3>

                  {/* Personal Information */}
                  <div className={styles.drawerSectionCard}>
                    <h4 className={styles.drawerSectionCardTitle}>Personal Information</h4>
                    <div className={styles.drawerSectionCardGrid}>
                      <div className={styles.drawerCardFieldRow}>
                        <span className={styles.drawerCardFieldLabel}>Full Name</span>
                        <span className={styles.drawerCardFieldValue}>
                          {drawerStaff?.name || "Not provided"}
                        </span>
                      </div>
                      <div className={styles.drawerCardFieldRow}>
                        <span className={styles.drawerCardFieldLabel}>Date of Birth</span>
                        <span className={styles.drawerCardFieldValue}>
                          {drawerStaff?.date_of_birth || "Not provided"}
                        </span>
                      </div>
                      <div className={styles.drawerCardFieldRow}>
                        <span className={styles.drawerCardFieldLabel}>Gender</span>
                        <span className={styles.drawerCardFieldValue}>
                          {drawerStaff?.gender || "Not provided"}
                        </span>
                      </div>
                      <div className={styles.drawerCardFieldRow}>
                        <span className={styles.drawerCardFieldLabel}>Marital Status</span>
                        <span className={styles.drawerCardFieldValue}>
                          {drawerStaff?.marital_status || "Not provided"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Employment Information */}
                  <div className={styles.drawerSectionCard}>
                    <h4 className={styles.drawerSectionCardTitle}>Employment Information</h4>
                    <div className={styles.drawerSectionCardGrid}>
                      <div className={styles.drawerCardFieldRow}>
                        <span className={styles.drawerCardFieldLabel}>Staff ID</span>
                        <span className={styles.drawerCardFieldValue}>
                          STAFF{String(drawerStaffId).padStart(3, "0")}
                        </span>
                      </div>
                      <div className={styles.drawerCardFieldRow}>
                        <span className={styles.drawerCardFieldLabel}>Role / Designation</span>
                        <span className={styles.drawerCardFieldValue}>
                          {drawerStaff?.role_title || drawerStaff?.role_category || "Not provided"}
                        </span>
                      </div>
                      <div className={styles.drawerCardFieldRow}>
                        <span className={styles.drawerCardFieldLabel}>Joining Date</span>
                        <span className={styles.drawerCardFieldValue}>Not provided</span>
                      </div>
                      <div className={styles.drawerCardFieldRow}>
                        <span className={styles.drawerCardFieldLabel}>Employment Status</span>
                        <span className={styles.drawerCardFieldValue}>
                          {drawerStaff?.is_active === false ? "Inactive" : "Active"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Contact Information */}
                  <div className={styles.drawerSectionCard}>
                    <h4 className={styles.drawerSectionCardTitle}>Contact Information</h4>
                    <div className={styles.drawerSectionCardGrid}>
                      <div className={styles.drawerCardFieldRow}>
                        <span className={styles.drawerCardFieldLabel}>Phone Number</span>
                        <span className={styles.drawerCardFieldValue}>
                          {drawerStaff?.phone || "Not provided"}
                        </span>
                      </div>
                      <div className={styles.drawerCardFieldRow}>
                        <span className={styles.drawerCardFieldLabel}>Email Address</span>
                        <span className={styles.drawerCardFieldValue}>
                          {drawerStaff?.email || "Not provided"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Address Information */}
                  <div className={styles.drawerSectionCard}>
                    <h4 className={styles.drawerSectionCardTitle}>Address Information</h4>
                    <div className={styles.drawerSectionCardGrid}>
                      <div className={styles.drawerCardFieldRow}>
                        <span className={styles.drawerCardFieldLabel}>Present Address</span>
                        <span className={styles.drawerCardFieldValue}>
                          {drawerStaff?.present_address || "Not provided"}
                        </span>
                      </div>
                      <div className={styles.drawerCardFieldRow}>
                        <span className={styles.drawerCardFieldLabel}>Permanent Address</span>
                        <span className={styles.drawerCardFieldValue}>
                          {drawerStaff?.permanent_address || "Not provided"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Emergency Contact */}
                  <div className={styles.drawerSectionCard}>
                    <h4 className={styles.drawerSectionCardTitle}>Emergency Contact</h4>
                    <div className={styles.drawerSectionCardGrid}>
                      <div className={styles.drawerCardFieldRow}>
                        <span className={styles.drawerCardFieldLabel}>Contact Person</span>
                        <span className={styles.drawerCardFieldValue}>Not provided</span>
                      </div>
                      <div className={styles.drawerCardFieldRow}>
                        <span className={styles.drawerCardFieldLabel}>Relationship</span>
                        <span className={styles.drawerCardFieldValue}>Not provided</span>
                      </div>
                      <div className={styles.drawerCardFieldRow}>
                        <span className={styles.drawerCardFieldLabel}>Phone Number</span>
                        <span className={styles.drawerCardFieldValue}>
                          {drawerStaff?.emergency_contact || "Not provided"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : drawerTab === "attendance" ? (
                <div className={styles.drawerSection}>
                  <h3 className={styles.drawerSectionTitle}>Attendance</h3>
                  <div className={styles.drawerAttendanceSummary}>
                    <span className={styles.drawerAttLabel}>Present</span>
                    <span className={styles.drawerAttValue}>{drawerPresentDays}</span>
                    <span className={styles.drawerAttLabel}>Absent</span>
                    <span className={styles.drawerAttValue}>{drawerAbsentDays}</span>
                    <span className={styles.drawerAttLabel}>Not Marked</span>
                    <span className={styles.drawerAttValue}>{drawerNotMarkedDays}</span>
                    <span className={styles.drawerAttLabel}>Current Status</span>
                    <span
                      className={styles.drawerAttBadge}
                      style={{
                        backgroundColor: drawerAttStyle.bg,
                        color: drawerAttStyle.text,
                        borderColor: drawerAttStyle.border,
                      }}
                    >
                      <drawerAttStyle.icon size={12} aria-hidden="true" />
                      {drawerStaffStatus}
                    </span>
                  </div>
                  <div className={styles.drawerAttendanceControls}>
                    <button
                      className={`btn primary sm ${styles.drawerAttBtn}`}
                      type="button"
                      onClick={() => toggleDrawerAttendance("Present")}
                      disabled={savingId === drawerStaffId}
                    >
                      <CheckCircle size={14} aria-hidden="true" />
                      Mark Present
                    </button>
                    <button
                      className={`btn ghost sm ${styles.drawerAttBtn} ${styles.drawerAttBtnDanger}`}
                      type="button"
                      onClick={() => toggleDrawerAttendance("Absent")}
                      disabled={savingId === drawerStaffId}
                    >
                      <XCircle size={14} aria-hidden="true" />
                      Mark Absent
                    </button>
                  </div>
                  <div className={styles.drawerAttendanceHistory}>
                    <h4 className={styles.drawerHistoryTitle}>Attendance History</h4>
                    {drawerAttendance.length > 0 ? (
                      <table className={styles.drawerHistoryTable}>
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {drawerAttendance.map((row) => {
                            const rowStyle = attendanceStyle(row.status);
                            return (
                              <tr key={row.attendance_id}>
                                <td>{formatDateReadable(row.date)}</td>
                                <td>
                                  <span
                                    className={styles.attendanceBadge}
                                    style={{
                                      backgroundColor: rowStyle.bg,
                                      color: rowStyle.text,
                                      borderColor: rowStyle.border,
                                    }}
                                  >
                                    {row.status}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    ) : (
                      <div className={styles.drawerEmpty}>
                        <Empty>No attendance history recorded.</Empty>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className={styles.drawerSection}>
                  <h3 className={styles.drawerSectionTitle}>Documents</h3>
                  <div className={styles.drawerEmpty}>
                    <Empty>No documents available for this staff member.</Empty>
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </AdminShell>
  );
}
