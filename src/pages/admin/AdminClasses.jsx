import {
  useState,
  useEffect,
  useMemo,
  useCallback,
} from "react";
import AdminShell from "../../components/layout/AdminShell";
import { useAuth } from "../../context/AuthContext";
import { useApi } from "../../hooks/useApi";
import * as academicsApi from "../../api/academics";
import * as peopleApi from "../../api/people";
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
import Modal from "../../components/ui/Modal";
import { apiErrorMessage } from "../../api/client";
import styles from "./AdminClasses.module.css";
import {
  Users,
  GraduationCap,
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
  FileText,
  Mail,
  Phone,
  MapPin,
  Shield,
  AlertCircle,
  BookOpen,
  Layout,
  ArrowRight,
  ChevronRight,
} from "lucide-react";

const today = new Date().toISOString().slice(0, 10);

const STATUS_COLORS = {
  Active: { bg: "#dff3ec", text: "#176b49", border: "#a8d9bd" },
  Inactive: { bg: "#f7e3e1", text: "#9e302c", border: "#e5b3ad" },
};

function statusStyle(status) {
  return STATUS_COLORS[status] || STATUS_COLORS.Active;
}

function getPersonValue(person, keys) {
  for (const key of keys) {
    const value = person?.[key];
    if (value !== null && value !== undefined && value !== "") return value;
  }
  return "Not provided";
}

export default function AdminClasses() {
  const { data, loading, error, refetch } = useApi(() => academicsApi.listClasses(), []);
  const toast = useToast();
  const { user } = useAuth();
  const canManage = user?.role === "admin";

  const [search, setSearch] = useState("");
  const [teacherFilter, setTeacherFilter] = useState("");
  const [studentCountFilter, setStudentCountFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sortBy, setSortBy] = useState("name");

  // Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerClassId, setDrawerClassId] = useState(null);
  const [drawerTab, setDrawerTab] = useState("overview");
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerClass, setDrawerClass] = useState(null);
  const [drawerStudents, setDrawerStudents] = useState([]);
  const [drawerSubjects, setDrawerSubjects] = useState([]);

  // Add / Edit class modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [name, setName] = useState("");
  const [classTeacherId, setClassTeacherId] = useState("");

  // Remove confirmation state
  const [removeOpen, setRemoveOpen] = useState(false);
  const [removeId, setRemoveId] = useState(null);
  const [removeSubmitting, setRemoveSubmitting] = useState(false);

  const allClasses = (data || []).map((c) => ({
    ...c,
    class_teacher_id: c.class_teacher_staff_id ?? c.class_teacher_id,
  }));

  // Load teachers for the class teacher filter and form
  const { data: teachers, loading: teachersLoading } = useApi(
    () => peopleApi.listTeachers(),
    []
  );

  // Load all students to compute per-class rosters
  const { data: allStudents } = useApi(() => peopleApi.listStudents({}), []);

  const studentsByClass = useMemo(() => {
    const map = {};
    (allStudents || []).forEach((student) => {
      const classId = student.class_id ?? student.classId;
      if (!classId) return;
      (map[classId] = map[classId] || []).push(student);
    });
    return map;
  }, [allStudents]);

  // Summary counts
  const totalClasses = allClasses.length;
  const activeClasses = allClasses.filter((c) => c.is_active !== false).length;
  const inactiveClasses = totalClasses - activeClasses;
  const classesWithTeacher = allClasses.filter((c) => c.class_teacher_id).length;
  const classesWithoutTeacher = totalClasses - classesWithTeacher;
  const totalStudents = allClasses.reduce(
    (acc, c) => acc + (c.student_count || 0),
    0
  );

  // Filtered + sorted classes
  const filteredClasses = useMemo(() => {
    return allClasses.filter((c) => {
      const q = search.trim().toLowerCase();
      const matchesSearch = !q || (c.name || "").toLowerCase().includes(q);

      const matchesTeacher = !teacherFilter || c.class_teacher_id === teacherFilter;

      const studentCount = c.student_count || 0;
      const matchesStudentCount =
        !studentCountFilter ||
        (studentCountFilter === "1-20" && studentCount >= 1 && studentCount <= 20) ||
        (studentCountFilter === "21-50" && studentCount >= 21 && studentCount <= 50) ||
        (studentCountFilter === "51+" && studentCount >= 51) ||
        (studentCountFilter === "0" && studentCount === 0);

      const isActive = c.is_active !== false;
      const matchesStatus =
        !statusFilter ||
        (statusFilter === "Active" && isActive) ||
        (statusFilter === "Inactive" && !isActive);

      return matchesSearch && matchesTeacher && matchesStudentCount && matchesStatus;
    }).sort((a, b) => {
      if (sortBy === "name") return (a.name || "").localeCompare(b.name || "");
      if (sortBy === "students") return (b.student_count || 0) - (a.student_count || 0);
      if (sortBy === "teacher") {
        const ta = (teachers || []).find((t) => t.staff_id === a.class_teacher_id)?.name || "";
        const tb = (teachers || []).find((t) => t.staff_id === b.class_teacher_id)?.name || "";
        return ta.localeCompare(tb);
      }
      return 0;
    });
  }, [allClasses, search, teacherFilter, studentCountFilter, statusFilter, sortBy, teachers]);

  const pager = usePagination(filteredClasses);

  // Drawer actions
  const openDrawer = useCallback((classId) => {
    setDrawerClassId(classId);
    setDrawerTab("overview");
    setDrawerLoading(true);
    setDrawerOpen(true);
  }, []);

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    setDrawerClassId(null);
    setDrawerClass(null);
    setDrawerStudents([]);
    setDrawerSubjects([]);
    setDrawerLoading(false);
  }, []);

  // Load drawer data when opened
  useEffect(() => {
    if (!drawerOpen || !drawerClassId) return;
    let cancelled = false;
    async function load() {
      try {
        const [classRes, studentsRes, subjectsRes] = await Promise.all([
          academicsApi.listClasses().then((list) => list.find((c) => c.class_id === drawerClassId)),
          peopleApi.listStudents({ class_id: drawerClassId }),
          academicsApi.listClassOfferings(drawerClassId),
        ]);
        if (cancelled) return;
        setDrawerClass(classRes);
        setDrawerStudents(studentsRes || []);
        setDrawerSubjects(subjectsRes || []);
      } catch (err) {
        toast(apiErrorMessage(err));
      } finally {
        if (!cancelled) setDrawerLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [drawerOpen, drawerClassId]);

  // Lock body scroll and handle Escape when drawer is open
  useEffect(() => {
    if (!drawerOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => {
      if (event.key === "Escape") closeDrawer();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [drawerOpen]);

  async function reassignTeacher(teacherId) {
    if (!drawerClassId) return;
    setDrawerLoading(true);
    try {
      await academicsApi.updateClass(drawerClassId, {
        class_teacher_staff_id: teacherId,
      });
      setDrawerLoading(false);
      setDrawerTab("overview");
      toast("Class teacher updated");
      refetch();
    } catch (err) {
      setDrawerLoading(false);
      toast(apiErrorMessage(err));
    }
  }

  function resetForm() {
    setEditingId(null);
    setFormOpen(false);
    setName("");
    setClassTeacherId("");
  }

  function startEdit(cls) {
    setEditingId(cls.class_id);
    setName(cls.name || "");
    setClassTeacherId(cls.class_teacher_id ? String(cls.class_teacher_id) : "");
    setFormOpen(true);
  }

  async function submitForm(e) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      toast("Enter a class name");
      return;
    }
    setFormSubmitting(true);
    try {
      const payload = { name: trimmed, code: code.trim() || undefined, description: description.trim() || undefined };
      if (classTeacherId) payload.class_teacher_staff_id = Number(classTeacherId);
      if (editingId) {
        await academicsApi.updateClass(editingId, payload);
        toast(`"${trimmed}" updated`);
      } else {
        await academicsApi.createClass(payload);
        toast(`"${trimmed}" created`);
      }
      resetForm();
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setFormSubmitting(false);
    }
  }

  async function removeClass(id) {
    if (!removeId) return;
    setRemoveSubmitting(true);
    try {
      await academicsApi.deleteClass(removeId);
      toast("Class removed");
      setRemoveOpen(false);
      setRemoveId(null);
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setRemoveSubmitting(false);
    }
  }

  // Header badge + counts
  const classCountBadge = (
    <span className={styles.countBadge}>
      <Users size={14} aria-hidden="true" />
      {totalClasses} classes
    </span>
  );

  const summaryCards = [
    {
      title: "Total Classes",
      value: totalClasses,
      label: "All classes in your school",
      icon: Layout,
      color: "#104863",
    },
    {
      title: "Total Students",
      value: totalStudents,
      label: "Students enrolled across classes",
      icon: Users,
      color: "#176b49",
    },
    {
      title: "Classes With Teachers",
      value: classesWithTeacher,
      label: "Have an assigned class teacher",
      icon: CheckCircle,
      color: "#155e75",
    },
    {
      title: "Classes Without Teachers",
      value: classesWithoutTeacher,
      label: "Awaiting teacher assignment",
      icon: AlertCircle,
      color: "#8a5a00",
    },
  ];

  const teacherOptions = useMemo(() => {
    return (teachers || []).map((t) => ({
      value: t.staff_id,
      label: t.name,
    }));
  }, [teachers]);

  const studentCountOptions = [
    { value: "0", label: "0 students" },
    { value: "1-20", label: "1\u201320 students" },
    { value: "21-50", label: "21\u201350 students" },
    { value: "51+", label: "51+ students" },
  ];

  const sortOptions = [
    { value: "name", label: "Class (A \u2013 Z)" },
    { value: "students", label: "Student count" },
    { value: "teacher", label: "Class teacher" },
  ];

  const statusOptions = ["Active", "Inactive"];

  return (
    <AdminShell>
      <PageHeader
        title="Class Management"
        subtitle="Manage classes, class teachers, student assignments, and class details."
        badge={classCountBadge}
        action={!formOpen && (
          <>
            <button
              className={`btn primary ${styles.addClassBtn}`}
              type="button"
              onClick={() => {
                resetForm();
                setFormOpen(true);
              }}
            >
              <Plus size={14} aria-hidden="true" />
              <span>+ Add Class</span>
            </button>
          </>
        )}
      />
      {formOpen && (
        <form className={`${styles.classForm} card`} onSubmit={submitForm}>
          <Modal
            onClose={resetForm}
            titleId="class-modal-title"
            panelClassName={styles.classModal}
          >
            <div className={styles.modalHeader}>
              <h2 id="class-modal-title" className={styles.modalTitle}>
                {editingId ? "Edit Class" : "Add Class"}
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
            <div className={styles.formGrid}>
              <div className={`${styles.field} ${styles.fieldSpan2}`}>
                <label>Class name <span className={styles.required}>*</span></label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Grade 6 - A"
                />
              </div>
              <div className={styles.field}>
                <label>Class teacher</label>
                <Select
                  value={classTeacherId}
                  onChange={(e) => setClassTeacherId(e.target.value)}
                  disabled={teachersLoading}
                  aria-label="Class teacher"
                >
                  <option value="">No class teacher</option>
                  {teacherOptions.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </Select>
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
                    ? "Saving\u2026"
                    : "Creating\u2026"
                  : editingId
                    ? "Save Changes"
                    : "Add Class"}
              </button>
            </div>
          </Modal>
        </form>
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
              <FormField label="Search by class name">
                <div className={styles.searchInputWrap}>
                  <SearchIcon size={16} aria-hidden="true" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search by class name\u2026"
                    aria-label="Search by class name"
                  />
                </div>
              </FormField>
            </div>
            <div className={styles.filterGroup}>
              <FormField label="Class Teacher">
                <Select
                  value={teacherFilter}
                  onChange={(e) => setTeacherFilter(e.target.value)}
                  aria-label="Class Teacher"
                >
                  <option value="">All Teachers</option>
                  {teacherOptions.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </Select>
              </FormField>
            </div>
            <div className={styles.filterGroup}>
              <FormField label="Student Count">
                <Select
                  value={studentCountFilter}
                  onChange={(e) => setStudentCountFilter(e.target.value)}
                  aria-label="Student Count"
                >
                  <option value="">All Sizes</option>
                  {studentCountOptions.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </FormField>
            </div>
            <div className={styles.filterGroup}>
              <FormField label="Status">
                <Select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  aria-label="Status"
                >
                  <option value="">All Status</option>
                  {statusOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </Select>
              </FormField>
            </div>
            <div className={styles.filterGroup}>
              <FormField label="Sort By">
                <Select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label="Sort by"
                >
                  {sortOptions.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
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
                  setTeacherFilter("");
                  setStudentCountFilter("");
                  setStatusFilter("");
                  setSortBy("name");
                  pager.setPage(1);
                  toast("Filters cleared");
                }}
              >
                <XIcon size={14} aria-hidden="true" />
                <span>Clear Filters</span>
              </button>
            </div>
          </div>

          {/* Class Directory Table */}
          <div className={styles.tableCard}>
            <div className={styles.tableHeader}>
              <div className={styles.tableTitle}>
                <Layout size={16} aria-hidden="true" />
                <span>Class Directory ({filteredClasses.length})</span>
              </div>
            </div>

            {filteredClasses.length ? (
              <table className={styles.classTable}>
                <thead>
                  <tr>
                    <th className={styles.colClass}>Class</th>
                    <th className={styles.colTeacher}>Class Teacher</th>
                    <th className={styles.colStudents}>Total Students</th>
                    <th className={styles.colSubjects}>Subjects</th>
                    <th className={styles.colStatus}>Status</th>
                    <th className={styles.colActions}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pager.pageItems.map((cls) => {
                    const classId = cls.class_id;
                    const teacher = (teachers || []).find((t) => t.staff_id === cls.class_teacher_id);
                    const isActive = cls.is_active !== false;
                    const st = statusStyle(isActive ? "Active" : "Inactive");
                    const avatarText = initials(cls.name);
                    const classStudents = studentsByClass[classId] || [];
                    const studentCount = classStudents.length;

                    return (
                      <tr key={classId} className={styles.classRow} onClick={() => openDrawer(classId)}>
                        <td className={styles.colClassCell}>
                          <div className={styles.classMemberWrap}>
                            <div className={styles.classAvatar}>{avatarText}</div>
                            <div className={styles.classInfo}>
                              <div className={styles.className}>{cls.name}</div>
                              <div className={styles.classIdText}>#{String(classId).padStart(3, "0")}</div>
                            </div>
                          </div>
                        </td>
                        <td className={styles.colTeacherCell}>
                          <div className={styles.teacherCellWrap}>
                            <div className={styles.classAvatar}>{teacher ? initials(teacher.name) : "?"}</div>
                            <div className={styles.teacherInfo}>
                              <div className={styles.teacherName}>{teacher ? teacher.name : "Not assigned"}</div>
                              <div className={styles.teacherRole}>Class teacher</div>
                            </div>
                          </div>
                        </td>
                        <td className={styles.colStudentsCell}>
                          <span className={styles.studentCount}>
                            {studentCount}
                          </span>
                        </td>
                        <td className={styles.colSubjectsCell}>
                          <span className={styles.subjectCount}>
                            {cls.subjects_count || 0}
                          </span>
                        </td>
                        <td className={styles.colStatusCell}>
                          <span
                            className={isActive ? styles.statusActive : styles.statusInactive}
                          >
                            {isActive ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className={styles.colActionsCell}>
                          <div className={styles.actionsWrap}>
                            <button
                              className="btn ghost sm"
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openDrawer(classId);
                              }}
                              title="View Details"
                              aria-label={`View details for ${cls.name}`}
                            >
                              <EyeIcon size={14} aria-hidden="true" />
                            </button>
                            {canManage ? (
                              <>
                                <button
                                  className="btn ghost sm"
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    startEdit(cls);
                                  }}
                                  title="Edit"
                                  aria-label={`Edit ${cls.name}`}
                                >
                                  <EditIcon size={14} aria-hidden="true" />
                                </button>
                                <button
                                  className={`btn ghost sm ${styles.removeBtn}`}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setRemoveId(classId);
                                    setRemoveOpen(true);
                                  }}
                                  title="Remove"
                                  aria-label={`Remove ${cls.name}`}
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
                <Empty>No classes match your search or filters.</Empty>
              </div>
            )}

            {/* Pagination Footer */}
            <Pagination {...pager} pageSize={10} pageSizeOptions={[5, 10, 20, 50]} onPageSizeChange={(size) => pager.setPage(1)} className={styles.paginationFooter} />
          </div>
        </>
      )}

      {/* Remove confirmation dialog */}
      {removeOpen && (
        <ConfirmDialog
          open={removeOpen}
          title="Remove class"
          message="Are you sure you want to remove this class? Student enrollments and academic records will be preserved."
          confirmLabel="Remove"
          destructive={true}
          onConfirm={() => removeClass(removeId)}
          onCancel={() => { setRemoveOpen(false); setRemoveId(null); }}
        />
      )}

      {/* Class Details Drawer */}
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
              <div className={styles.drawerHeaderContent}>
                <div className={styles.drawerBadgeWrap}>
                  <span className={styles.drawerBadge}>
                    {drawerClass?.is_active !== false ? "Active" : "Inactive"}
                  </span>
                </div>
                <div className={styles.drawerHeaderActions}>
                  <button
                    className="btn ghost sm"
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDrawerOpen(false);
                      if (drawerClass) startEdit(drawerClass);
                    }}
                    title="Edit class"
                    aria-label="Edit class"
                  >
                    <EditIcon size={14} aria-hidden="true" />
                    Edit Class
                  </button>
                  <button
                    className="btn ghost sm"
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDrawerOpen(false);
                      setRemoveId(drawerClassId);
                      setRemoveOpen(true);
                    }}
                    title="Remove class"
                    aria-label="Remove class"
                  >
                    <TrashIcon size={14} aria-hidden="true" />
                    Remove
                  </button>
                </div>
              </div>
            </div>

            <div className={styles.drawerBody}>
              <div className={styles.drawerAvatarWrap}>
                <div className={styles.drawerAvatar}>
                  {drawerClass ? initials(drawerClass.name) : "?"}
                </div>
              </div>
              <div className={styles.drawerInfo}>
                <h2 id="drawer-title" className={styles.drawerName}>
                  {drawerClass?.name || "Loading\u2026"}
                </h2>
                <div className={styles.drawerClassId}>
                  #{String(drawerClassId).padStart(3, "0")}
                </div>
                <div className={styles.drawerMetaRow}>
                  <span className={styles.drawerMetaLabel}>Class Teacher</span>
                  <span className={styles.drawerMetaValue}>
                    {(drawerClass?.class_teacher_id && (teachers || []).find((t) => t.staff_id === drawerClass.class_teacher_id)?.name) || "Not assigned"}
                  </span>
                </div>
                <div className={styles.drawerMetaRow}>
                  <span className={styles.drawerMetaLabel}>Total Students</span>
                  <span className={styles.drawerMetaValue}>
                    {drawerClass?.student_count || 0}
                  </span>
                </div>
                <div className={styles.drawerMetaRow}>
                  <span className={styles.drawerMetaLabel}>Total Subjects</span>
                  <span className={styles.drawerMetaValue}>
                    {drawerSubjects.length}
                  </span>
                </div>
              </div>
            </div>

            <div className={styles.drawerTabs}>
                <button
                  className={styles.drawerTabBtn + (drawerTab === "overview" ? " " + styles.drawerTabActive : "")}
                  type="button"
                  onClick={() => setDrawerTab("overview")}
                  role="tab"
                  aria-selected={drawerTab === "overview"}
                >
                  <Users size={14} aria-hidden="true" />
                  Overview
                </button>
                <button
                  className={styles.drawerTabBtn + (drawerTab === "students" ? " " + styles.drawerTabActive : "")}
                  type="button"
                  onClick={() => setDrawerTab("students")}
                  role="tab"
                  aria-selected={drawerTab === "students"}
                >
                  <GraduationCap size={14} aria-hidden="true" />
                  Students ({drawerStudents.length})
                </button>
                <button
                  className={styles.drawerTabBtn + (drawerTab === "subjects" ? " " + styles.drawerTabActive : "")}
                  type="button"
                  onClick={() => setDrawerTab("subjects")}
                  role="tab"
                  aria-selected={drawerTab === "subjects"}
                >
                  <BookOpen size={14} aria-hidden="true" />
                  Subjects ({drawerSubjects.length})
                </button>
                <button
                  className={styles.drawerTabBtn + (drawerTab === "teacher" ? " " + styles.drawerTabActive : "")}
                  type="button"
                  onClick={() => setDrawerTab("teacher")}
                  role="tab"
                  aria-selected={drawerTab === "teacher"}
                >
                  <Shield size={14} aria-hidden="true" />
                  Teacher
                </button>
              </div>

              <div className={styles.drawerContent}>
                {drawerLoading ? (
                  <div className={styles.drawerLoadingState}>
                    <Spinner label="Loading class details\u2026" />
                  </div>
                ) : !drawerClass ? (
                  <div className={styles.drawerEmpty}>
                    <Shield size={32} aria-hidden="true" />
                    <div className={styles.drawerEmptyText}>
                      Class details could not be loaded. Please try again.
                    </div>
                  </div>
                ) : drawerTab === "overview" ? (
                  <div className={styles.drawerSection}>
                    <h3 className={styles.drawerSectionTitle}>Class Overview</h3>
                    <div className={styles.drawerOverviewGrid}>
                      <div className={styles.drawerStatCard}>
                        <div className={styles.drawerStatValue}>{drawerClass?.name}</div>
                        <div className={styles.drawerStatLabel}>Class Name</div>
                      </div>
                      <div className={styles.drawerStatCard}>
                        <div className={styles.drawerStatValue}>{drawerClass?.student_count || 0}</div>
                        <div className={styles.drawerStatLabel}>Enrolled Students</div>
                      </div>
                      <div className={styles.drawerStatCard}>
                        <div className={styles.drawerStatValue}>{drawerSubjects.length}</div>
                        <div className={styles.drawerStatLabel}>Assigned Subjects</div>
                      </div>
                      <div className={styles.drawerStatCard}>
                        <div className={styles.drawerStatValue}>
                          {drawerClass?.is_active !== false ? "Active" : "Inactive"}
                        </div>
                        <div className={styles.drawerStatLabel}>Class Status</div>
                      </div>
                    </div>
                  </div>
                ) : drawerTab === "students" ? (
                  <div className={styles.drawerSection}>
                    <h3 className={styles.drawerSectionTitle}>Students in {drawerClass?.name}</h3>
                    <div className={styles.drawerStudentToolbar}>
                      <div className={styles.drawerSearchWrap}>
                        <SearchIcon size={14} aria-hidden="true" />
                        <input
                          type="text"
                          placeholder="Search students by name or ID\u2026"
                          className={styles.drawerSearchInput}
                        />
                      </div>
                      <button
                        className="btn ghost sm"
                        type="button"
                      >
                        <Plus size={14} aria-hidden="true" />
                        Add Student
                      </button>
                    </div>
                    <div className={styles.drawerStudentTableWrap}>
                      <table className={styles.drawerStudentTable}>
                        <thead>
                          <tr>
                            <th className={styles.drawerTableTh}>#</th>
                            <th className={styles.drawerTableTh}>Student Name</th>
                            <th className={styles.drawerTableTh}>Student ID</th>
                            <th className={styles.drawerTableTh}>Gender</th>
                            <th className={styles.drawerTableTh}>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(drawerStudents || []).map((student, idx) => (
                            <tr key={student.student_id} className={styles.drawerStudentRow}>
                              <td className={styles.drawerTableTd}>{idx + 1}</td>
                              <td className={styles.drawerTableTd}>
                                <div className={styles.drawerStudentCell}>
                                  <div className={styles.drawerStudentAvatar}>{initials(student.name)}</div>
                                  <div className={styles.drawerStudentInfo}>
                                    <div className={styles.drawerStudentName}>{student.name}</div>
                                    <div className={styles.drawerStudentId}>{student.admission_no || "\u2014"}</div>
                                  </div>
                                </div>
                              </td>
                              <td className={styles.drawerTableTd}>{student.admission_no || "\u2014"}</td>
                              <td className={styles.drawerTableTd}>{student.gender || "\u2014"}</td>
                              <td className={styles.drawerTableTd}>
                                <span className={styles.studentStatusBadge}>
                                  {student.is_active !== false ? "Active" : "Inactive"}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className={styles.drawerPagination}>
                      <span>Showing 1\u2013{Math.min(10, drawerStudents.length)} of {drawerStudents.length} students</span>
                      <div className={styles.drawerPageControls}>
                        <button className="btn ghost sm" disabled={true}>
                          <ArrowRight size={14} rotate={180} aria-hidden="true" />
                        </button>
                        <button className="btn ghost sm pager-num is-active">1</button>
                        <button className="btn ghost sm" disabled={true}>
                          <ArrowRight size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                ) : drawerTab === "teacher" ? (
                  <div className={styles.drawerSection}>
                    <h3 className={styles.drawerSectionTitle}>Class Teacher</h3>
                    <div className={styles.drawerTeacherCard}>
                      <div className={styles.drawerTeacherAvatar}>
                        {(drawerClass?.class_teacher_id && (teachers || []).find((t) => t.staff_id === drawerClass.class_teacher_id)) ? initials((teachers || []).find((t) => t.staff_id === drawerClass.class_teacher_id).name) : "?"}
                      </div>
                      <div className={styles.drawerTeacherInfo}>
                        <div className={styles.drawerTeacherName}>
                          {(drawerClass?.class_teacher_id && (teachers || []).find((t) => t.staff_id === drawerClass.class_teacher_id)?.name) || "Not assigned"}
                        </div>
                        <div className={styles.drawerTeacherRole}>Class Teacher</div>
                      </div>
                      <div className={styles.drawerTeacherActions}>
                        <button
                          className="btn ghost sm"
                          type="button"
                          onClick={() => {
                            const teacherId = drawerClass?.class_teacher_id;
                            setDrawerOpen(false);
                            if (teacherId) startEdit({ class_id: drawerClassId, name: drawerClass?.name, class_teacher_id: teacherId });
                          }}
                          title="Edit class"
                        >
                          <EditIcon size={14} aria-hidden="true" />
                          Edit Class
                        </button>
                        <button
                          className={`btn ghost sm ${styles.reassignBtn}`}
                          type="button"
                          onClick={() => {
                            // Open a simple reassignment - for now just toggle drawer
                            setDrawerOpen(false);
                            setDrawerOpen(true);
                          }}
                          title="Reassign teacher"
                        >
                          <ArrowRight size={14} aria-hidden="true" />
                          Reassign Teacher
                        </button>
                      </div>
                    </div>
                    {!drawerClass?.class_teacher_id && (
                      <div className={styles.drawerEmpty}>
                        <Shield size={32} aria-hidden="true" />
                        <div className={styles.drawerEmptyText}>No class teacher assigned.</div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className={styles.drawerSection}>
                    <h3 className={styles.drawerSectionTitle}>Subjects</h3>
                    <div className={styles.drawerSubjectsList}>
                      {(drawerSubjects || []).map((subject) => (
                        <div key={subject.subject_id} className={styles.drawerSubjectRow}>
                          <div className={styles.drawerSubjectAvatar}>
                            {initials(subject.name)}
                          </div>
                          <div className={styles.drawerSubjectInfo}>
                            <div className={styles.drawerSubjectName}>{subject.name}</div>
                            <div className={styles.drawerSubjectCode}>{subject.code || "\u2014"}</div>
                          </div>
                          <div className={styles.drawerSubjectActions}>
                            <EyeIcon size={14} aria-hidden="true" />
                          </div>
                        </div>
                      ))}
                      {(drawerSubjects || []).length === 0 && (
                        <div className={styles.drawerEmpty}>
                          <BookOpen size={32} aria-hidden="true" />
                          <div className={styles.drawerEmptyText}>No subjects assigned to this class.</div>
                        </div>
                      )}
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
