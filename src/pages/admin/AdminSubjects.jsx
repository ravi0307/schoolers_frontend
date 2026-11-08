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
import styles from "./AdminSubjects.module.css";
import {
  BookOpen,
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
  Layout,
  ChevronRight,
} from "lucide-react";

const today = new Date().toISOString().slice(0, 10);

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

export default function AdminSubjects() {
  const { data, loading, error, refetch } = useApi(
    () => academicsApi.listSubjects(),
    []
  );
  const toast = useToast();
  const { user } = useAuth();
  const canManage = user?.role === "admin";

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sortBy, setSortBy] = useState("A-Z");
  const [pageSize, setPageSize] = useState(10);

  // Modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");

  // Activate/deactivate dialog state
  const [toggleOpen, setToggleOpen] = useState(false);
  const [toggleId, setToggleId] = useState(null);
  const [toggleToActive, setToggleToActive] = useState(true);
  const [toggleSubmitting, setToggleSubmitting] = useState(false);

  const allSubjects = (data || []).map((s) => ({
    ...s,
    classes_assigned: s.classes_assigned ?? 0,
  }));

  const totalSubjects = allSubjects.length;
  const activeCount = allSubjects.filter((s) => s.is_active).length;
  const inactiveCount = totalSubjects - activeCount;
  const classesAssignedTotal = allSubjects.reduce(
    (acc, s) => acc + (s.classes_assigned || 0),
    0
  );

  const filteredData = useMemo(() => {
    return allSubjects.filter((s) => {
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        `${s.name || ""} ${s.code || ""}`.toLowerCase().includes(q);

      const isActive = s.is_active === true;
      const matchesStatus =
        !statusFilter ||
        (statusFilter === "Active" && isActive) ||
        (statusFilter === "Inactive" && !isActive);

      return matchesSearch && matchesStatus;
    });
  }, [allSubjects, search, statusFilter]);

  const sortedData = useMemo(() => {
    return [...filteredData].sort((a, b) => {
      if (sortBy === "A-Z") return (a.name || "").localeCompare(b.name || "");
      if (sortBy === "Z-A") return (b.name || "").localeCompare(a.name || "");
      if (sortBy === "Newest") return 0; // stable, newest first via backend order
      if (sortBy === "Oldest") return 0;
      return 0;
    });
  }, [filteredData, sortBy]);

  const pager = usePagination(sortedData, pageSize);

  function resetForm() {
    setEditingId(null);
    setFormOpen(false);
    setName("");
    setCode("");
    setDescription("");
  }

  function startEdit(subject) {
    setEditingId(subject.subject_id);
    setName(subject.name || "");
    setCode(subject.code || "");
    setDescription(subject.description || "");
    setFormOpen(true);
  }

  async function submitForm(e) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      toast("Enter a subject name");
      return;
    }
    setFormSubmitting(true);
    try {
      const payload = { name: trimmed, code: code.trim() || undefined, description: description.trim() || undefined };
      if (editingId) {
        await academicsApi.updateSubject(editingId, payload);
        toast(`"${trimmed}" updated`);
      } else {
        await academicsApi.createSubject(payload);
        toast(`"${trimmed}" added`);
      }
      resetForm();
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setFormSubmitting(false);
    }
  }

  async function toggleSubject(subjectId, toActive) {
    setToggleSubmitting(true);
    try {
      if (toActive) {
        await academicsApi.activateSubject(subjectId);
        toast("Subject activated");
      } else {
        await academicsApi.deactivateSubject(subjectId);
        toast("Subject deactivated");
      }
      setToggleOpen(false);
      setToggleId(null);
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setToggleSubmitting(false);
    }
  }

  function openToggle(subjectId, toActive) {
    setToggleId(subjectId);
    setToggleToActive(toActive);
    setToggleOpen(true);
  }

  const summaryCards = [
    {
      title: "Total Subjects",
      value: totalSubjects,
      label: "All subjects in your school",
      icon: BookOpen,
    },
    {
      title: "Active Subjects",
      value: activeCount,
      label: "Currently available for classes",
      icon: CheckCircle,
    },
    {
      title: "Inactive Subjects",
      value: inactiveCount,
      label: "Not in use",
      icon: XCircle,
    },
    {
      title: "Classes Assigned",
      value: classesAssignedTotal,
      label: "Total class-subject assignments",
      icon: Layout,
    },
  ];

  const statusOptions = ["Active", "Inactive"];
  const sortOptions = ["A-Z", "Z-A", "Newest", "Oldest"];

  const staffCountBadge = (
    <span className={styles.countBadge}>
      <BookOpen size={14} aria-hidden="true" />
      {totalSubjects} subjects
    </span>
  );

  return (
    <AdminShell>
      <PageHeader
        title="Subjects"
        subtitle="Manage academic subjects offered by your school."
        badge={staffCountBadge}
        action={
          <>
            <span className={styles.headerDate}>
              <Calendar size={14} aria-hidden="true" />
              {formatDateReadable(today)}
            </span>
            <button
              className={`btn primary ${styles.addSubjectBtn}`}
              type="button"
              onClick={() => {
                resetForm();
                setFormOpen(true);
              }}
            >
              <Plus size={14} aria-hidden="true" />
              <span>+ Add Subject</span>
            </button>
          </>
        }
      />

      {/* Add / Edit Subject Modal */}
      {formOpen && (
        <Modal
          onClose={resetForm}
          titleId="subject-modal-title"
          panelClassName={styles.subjectModal}
        >
          <div className={styles.modalHeader}>
            <h2 id="subject-modal-title" className={styles.modalTitle}>
              {editingId ? "Edit Subject" : "Add Subject"}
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
          <form className={`${styles.subjectForm} card`} onSubmit={submitForm}>
            <div className={styles.formGrid}>
              <div className={`${styles.field} ${styles.fieldSpan2}`}>
                <label>Subject name <span className={styles.required}>*</span></label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Mathematics"
                />
              </div>
              <div className={styles.field}>
                <label>Subject code <span className={styles.optional}>Optional</span></label>
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="e.g. MATH"
                />
                <span className={styles.fieldHint}>
                  Short subject identifier (max 20 chars).
                </span>
              </div>
              <div className={`${styles.field} ${styles.fieldSpan2}`}>
                <label>Description <span className={styles.optional}>Optional</span></label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Brief description about the subject..."
                  rows={3}
                />
                <span className={styles.fieldHint}>
                  Free-text subject summary (max 200 chars).
                </span>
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
                    : "Save Subject"}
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
              <FormField label="Search Subject">
                <div className={styles.searchInputWrap}>
                  <SearchIcon size={16} aria-hidden="true" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search by subject name…"
                    aria-label="Search by subject name"
                  />
                </div>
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
                  {sortOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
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
                  setStatusFilter("");
                  setSortBy("A-Z");
                  pager.setPage(1);
                  toast("Filters cleared");
                }}
              >
                <span>Clear Filters</span>
              </button>
            </div>
          </div>

          {/* Subject Listing Table */}
          <div className={styles.tableCard}>
            <div className={styles.tableHeader}>
              <div className={styles.tableTitle}>
                <BookOpen size={16} aria-hidden="true" />
                <span>Subjects ({filteredData.length})</span>
              </div>
            </div>

            {sortedData.length ? (
              <table className={styles.staffTable}>
                <thead>
                  <tr>
                    <th className={styles.colSubject}>Subject</th>
                    <th className={styles.colCode}>Subject Code</th>
                    <th className={styles.colClasses}>Classes Assigned</th>
                    <th className={styles.colStatus}>Status</th>
                    <th className={styles.colCreated}>Created</th>
                    <th className={styles.colActions}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pager.pageItems.map((subject) => {
                    const subjectId = subject.subject_id;
                    const isActive = subject.is_active === true;
                    const avatarText = initials(subject.name);

                    return (
                      <tr key={subjectId} className={styles.subjectRow}>
                        <td className={styles.colSubjectCell}>
                          <div className={styles.subjectMemberWrap}>
                            <div className={styles.avatar}>{avatarText}</div>
                            <div className={styles.subjectInfo}>
                              <div className={styles.subjectName}>{subject.name}</div>
                              <div className={styles.subjectId}>
                                #{String(subjectId).padStart(3, "0")}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className={styles.colCodeCell}>
                          <span className={styles.codeValue}>
                            {subject.code || "—"}
                          </span>
                        </td>
                        <td className={styles.colClassesCell}>
                          <span className={styles.classCount}>
                            {subject.classes_assigned || 0}
                          </span>
                        </td>
                        <td className={styles.colStatusCell}>
                          <span
                            className={`${styles.statusBadge} ${
                              isActive ? styles.statusActive : styles.statusInactive
                            }`}
                          >
                            {isActive ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className={styles.colCreatedCell}>
                          <span className={styles.createdValue}>
                            Not provided
                          </span>
                        </td>
                        <td className={styles.colActionsCell}>
                          <div className={styles.actionsWrap}>
                            <button
                              className="btn ghost sm"
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                startEdit(subject);
                              }}
                              title="Edit"
                              aria-label={`Edit ${subject.name}`}
                            >
                              <EditIcon size={14} aria-hidden="true" />
                            </button>
                            {canManage ? (
                              <button
                                className="btn ghost sm"
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openToggle(subjectId, !isActive);
                                }}
                                title={isActive ? "Deactivate" : "Activate"}
                                aria-label={`${isActive ? "Deactivate" : "Activate"} ${subject.name}`}
                              >
                                <XCircle size={14} aria-hidden="true" />
                                {isActive ? "Deactivate" : "Activate"}
                              </button>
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
                <Empty>No subjects match your search or filters.</Empty>
              </div>
            )}

            {/* Pagination Footer */}
            <Pagination
              {...pager}
              pageSize={pageSize}
              pageSizeOptions={[5, 10, 20, 50]}
              onPageSizeChange={(size) => {
                setPageSize(size);
                pager.setPage(1);
              }}
              className={styles.paginationFooter}
            />
          </div>
        </>
      )}

      {/* Activate / Deactivate confirmation dialog */}
      {toggleOpen && (
        <ConfirmDialog
          open={toggleOpen}
          title={
            toggleToActive
              ? "Activate subject"
              : "Deactivate subject"
          }
          message={
            toggleToActive
              ? "Activate this subject so it becomes available for classes again?"
              : "Deactivating this subject will hide it from class offerings. Marks and timetable history are preserved. Continue?"
          }
          confirmLabel={toggleToActive ? "Activate" : "Deactivate"}
          destructive={!toggleToActive}
          onConfirm={() => toggleSubject(toggleId, toggleToActive)}
          onCancel={() => { setToggleOpen(false); setToggleId(null); }}
        />
      )}
    </AdminShell>
  );
}
