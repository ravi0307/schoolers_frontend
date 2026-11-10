import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import AdminShell from "../../components/layout/AdminShell";
import { useApi } from "../../hooks/useApi";
import * as peopleApi from "../../api/people";
import * as academicsApi from "../../api/academics";
import { useAuth } from "../../context/AuthContext";
import { Spinner, ErrorBanner, Empty, Pill, initials } from "../../components/ui/Primitives";
import { usePagination } from "../../components/ui/Pagination";
import PageHeader from "../../components/ui/PageHeader";
import Select from "../../components/ui/Select";
import FormField from "../../components/ui/FormField";
import DatePicker from "../../components/ui/DatePicker";
import { resolveMediaUrl } from "../../api/client";
import styles from "./AdminStudents.module.css";
import StudentViewDrawer from "../../components/admin/StudentViewDrawer";
import StudentEditDrawer from "../../components/admin/StudentEditDrawer";
import StudentAddDrawer from "../../components/admin/StudentAddDrawer";

const STATUS_OPTIONS = [
  { value: "", label: "All Status" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

const GENDER_OPTIONS = [
  { value: "", label: "All Genders" },
  { value: "Male", label: "Male" },
  { value: "Female", label: "Female" },
  { value: "Other", label: "Other" },
];

const EMPTY_STUDENTS = [];

export default function AdminStudents() {
  const { user } = useAuth();
  const _schoolId = user?.schoolId;
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [genderFilter, setGenderFilter] = useState("");
  const [attendanceDate, setAttendanceDate] = useState("");
  const [applied, setApplied] = useState({
    search: "",
    classId: "",
    status: "",
    gender: "",
    attendanceDate: "",
  });
  const [pageSize, setPageSize] = useState(10);
  const [sort, setSort] = useState("name");
  const [sortDir, setSortDir] = useState("asc");

  const [openView, setOpenView] = useState(false);
  const [openEdit, setOpenEdit] = useState(false);
  const [openAdd, setOpenAdd] = useState(false);
  const [viewStudent, setViewStudent] = useState(null);
  const [editStudent, setEditStudent] = useState(null);
  const [rowMenu, setRowMenu] = useState(null);
  const rowMenuRef = useRef(null);

  const [classes, setClasses] = useState([]);
  const [summary, setSummary] = useState(null);
  const { data, loading, error, refetch } = useApi(
    () => peopleApi.listStudents({
      search: applied.search || undefined,
      class_id: applied.classId || undefined,
      attendance_date: applied.attendanceDate || undefined,
      // The admin directory shows inactive students too so the Status filter
      // and "Inactive" badges are meaningful. Other consumers keep the
      // active-only default.
      include_inactive: true,
    }),
    [applied.search, applied.classId, applied.attendanceDate]
  );

  const students = data || EMPTY_STUDENTS;

  useEffect(() => {
    academicsApi.listClasses().then((d) => setClasses(d || [])).catch(() => setClasses([]));
  }, []);

  useEffect(() => {
    peopleApi.getStudentsSummary({ date: applied.attendanceDate || undefined }).then(setSummary).catch(() => setSummary(null));
  }, [applied.attendanceDate]);

  const classNameFor = useCallback((classId) => {
    if (!classId) return "Unassigned";
    const c = (classes || []).find((x) => x.class_id === classId);
    return c ? c.name : "Unassigned";
  }, [classes]);

  const filteredByStatus = useMemo(() => {
    if (!applied.status) return students;
    return students.filter((s) => {
      const isActive = s.is_active !== false;
      if (applied.status === "active") return isActive;
      if (applied.status === "inactive") return !isActive;
      return true;
    });
  }, [students, applied.status]);

  const filteredByGender = useMemo(() => {
    if (!applied.gender) return filteredByStatus;
    return filteredByStatus.filter((s) => s.gender === applied.gender);
  }, [filteredByStatus, applied.gender]);

  const sorted = useMemo(() => {
    return [...filteredByGender].sort((a, b) => {
      let av, bv;
      switch (sort) {
        case "admission_no":
          av = a.admission_no || ""; bv = b.admission_no || ""; break;
        case "roll_number":
          av = a.roll_number || ""; bv = b.roll_number || ""; break;
        case "class": {
          av = classNameFor(a.class_id); bv = classNameFor(b.class_id); break;
        }
        case "status": {
          av = a.is_active !== false ? 1 : 0; bv = b.is_active !== false ? 1 : 0; break;
        }
        case "name":
        default:
          av = a.name; bv = b.name; break;
      }
      if (typeof av === "string" && typeof bv === "string") {
        return av.localeCompare(bv, undefined, { sensitivity: "base" }) * (sortDir === "asc" ? 1 : -1);
      }
      return (av > bv ? 1 : av < bv ? -1 : 0) * (sortDir === "asc" ? 1 : -1);
    });
  }, [filteredByGender, sort, sortDir, classNameFor]);

  const pager = usePagination(sorted, pageSize);
  const pageCount = pager.pageCount;
  const pageNumbers = pageCount <= 7
    ? Array.from({ length: pageCount }, (_, i) => i + 1)
    : [...new Set([1, pageCount, pager.page - 1, pager.page, pager.page + 1].filter((n) => n >= 1 && n <= pageCount))].sort((a, b) => a - b);

  function setSortField(field) {
    setSortDir(sort === field && sortDir === "asc" ? "desc" : "asc");
    setSort(field);
  }

  function sortIconClass(field) {
    if (sort !== field) return "";
    return sortDir === "asc" ? styles.sortAsc : styles.sortDesc;
  }

  const handleOpenView = useCallback((student) => {
    setRowMenu(null);
    setViewStudent(student);
    setOpenView(true);
  }, []);

  const handleOpenEdit = useCallback((student) => {
    setRowMenu(null);
    setOpenView(false);
    setViewStudent(null);
    setEditStudent(student);
    setOpenEdit(true);
  }, []);

  useEffect(() => {
    if (!rowMenu) return undefined;
    const onDocumentMouseDown = (event) => {
      if (rowMenuRef.current?.contains(event.target)) return;
      if (event.target.closest?.("[data-row-menu-trigger]")) return;
      setRowMenu(null);
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") setRowMenu(null);
    };
    document.addEventListener("mousedown", onDocumentMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocumentMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [rowMenu]);

  useLayoutEffect(() => {
    const el = rowMenuRef.current;
    if (!el || !rowMenu) return;
    el.style.top = `${rowMenu.top}px`;
    el.style.left = `${rowMenu.left}px`;
  }, [rowMenu]);

  const toggleRowMenu = useCallback((event, student) => {
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    setRowMenu((current) => {
      if (current?.student.student_id === student.student_id) return null;
      return {
        student,
        top: Math.min(rect.bottom + 4, window.innerHeight - 120),
        left: Math.max(8, rect.right - 176),
      };
    });
  }, []);

  const handleCloseView = useCallback(() => {
    setOpenView(false);
    setViewStudent(null);
  }, []);

  const handleCloseEdit = useCallback(() => {
    setOpenEdit(false);
    setEditStudent(null);
  }, []);

  const handleOpenAdd = useCallback(() => {
    setOpenAdd(true);
  }, []);

  const handleCloseAdd = useCallback(() => {
    setOpenAdd(false);
  }, []);

  const handleSaved = useCallback(() => {
    refetch();
    peopleApi
      .getStudentsSummary({ date: applied.attendanceDate || undefined })
      .then(setSummary)
      .catch(() => setSummary(null));
  }, [refetch, applied.attendanceDate]);

  const handleClearFilters = useCallback(() => {
    setSearch("");
    setClassFilter("");
    setStatusFilter("");
    setGenderFilter("");
    setAttendanceDate("");
    setApplied({ search: "", classId: "", status: "", gender: "", attendanceDate: "" });
    pager.setPage(1);
  }, [pager]);

  const handleApplyFilters = useCallback(() => {
    setApplied({
      search: search.trim(),
      classId: classFilter,
      status: statusFilter,
      gender: genderFilter,
      attendanceDate,
    });
    pager.setPage(1);
  }, [search, classFilter, statusFilter, genderFilter, attendanceDate, pager]);

  const attendanceLabel = (status) => {
    if (status === "present") return "Present";
    if (status === "absent") return "Absent";
    return "Not Marked";
  };

  const attendanceTone = (status) => {
    if (status === "present") return "ok";
    if (status === "absent") return "warn";
    return "mute";
  };

  const statusTone = (isActive) => (isActive !== false ? "ok" : "mute");
  const statusLabel = (isActive) => (isActive !== false ? "Active" : "Inactive");

  return (
    <AdminShell>
      <PageHeader
        title="Student Management"
        subtitle="Manage student records, admissions, class assignments and attendance."
        action={
          <button className="btn gold" type="button" onClick={handleOpenAdd}>
            + Add Student
          </button>
        }
      />

      {/* Summary cards */}
      <div className={styles.summaryGrid}>
        <div className={styles.summaryCard}>
          <div className={`${styles.cardIcon} ${styles.total}`}>
            <span aria-hidden="true">👥</span>
          </div>
          <div className={styles.cardContent}>
            <div className={styles.cardLabel}>Total Students</div>
            <div className={styles.cardValue}>{summary?.total_students ?? (loading ? "–" : students.length)}</div>
          </div>
        </div>
        <div className={styles.summaryCard}>
          <div className={`${styles.cardIcon} ${styles.active}`}>
            <span aria-hidden="true">🎓</span>
          </div>
          <div className={styles.cardContent}>
            <div className={styles.cardLabel}>Active Students</div>
            <div className={styles.cardValue}>{summary?.active_students ?? (loading ? "–" : students.length)}</div>
          </div>
        </div>
        <div className={styles.summaryCard}>
          <div className={`${styles.cardIcon} ${styles.present}`}>
            <span aria-hidden="true">✓</span>
          </div>
          <div className={styles.cardContent}>
            <div className={styles.cardLabel}>Present Today</div>
            <div className={styles.cardValue}>{summary?.present_today ?? (loading ? "–" : 0)}</div>
          </div>
        </div>
        <div className={styles.summaryCard}>
          <div className={`${styles.cardIcon} ${styles.absent}`}>
            <span aria-hidden="true">✗</span>
          </div>
          <div className={styles.cardContent}>
            <div className={styles.cardLabel}>Absent Today</div>
            <div className={styles.cardValue}>{summary?.absent_today ?? (loading ? "–" : 0)}</div>
          </div>
        </div>
      </div>

      {/* Search & filter toolbar */}
      <div className={styles.filterBar}>
        <div className={`${styles.filterField} ${styles.searchField}`}>
          <label className={styles.filterLabel}>Search</label>
          <input
            className={styles.filterInput}
            placeholder="Name, admission no. or roll no."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") handleApplyFilters(); }}
          />
        </div>
        <div className={styles.filterField}>
          <FormField label="Class">
            <Select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              aria-label="Filter by class"
            >
              <option value="">All classes</option>
              {(classes || []).map((c) => (
                <option key={c.class_id} value={c.class_id}>{c.name}</option>
              ))}
            </Select>
          </FormField>
        </div>
        <div className={styles.filterField}>
          <label className={styles.filterLabel}>Status</label>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
        </div>
        <div className={styles.filterField}>
          <label className={styles.filterLabel}>Gender</label>
          <Select value={genderFilter} onChange={(e) => setGenderFilter(e.target.value)} aria-label="Filter by gender">
            {GENDER_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
        </div>
        <div className={styles.filterField}>
          <label className={styles.filterLabel}>Attendance Date</label>
          <DatePicker type="date" value={attendanceDate} onChange={(e) => setAttendanceDate(e.target.value)} aria-label="Attendance date" />
        </div>
        <div className={styles.filterActions}>
          <button type="button" className={styles.applyButton} onClick={handleApplyFilters}>
            Apply Filters
          </button>
          <button type="button" className={styles.clearButton} onClick={handleClearFilters}>
            Clear Filters
          </button>
        </div>
      </div>

      {/* Student directory table */}
      <div className={styles.tableWrap}>
        <div className={styles.tableHeader}>
          <h2 className={styles.tableTitle}>Student Directory</h2>
        </div>

        {loading && <Spinner />}
        <ErrorBanner message={error} />
        {!loading && !error && (
          <>
            <div className={styles.tableScroll}>
              <table className={styles.directoryTable}>
              <colgroup>
                <col className={styles.colStudent} />
                <col className={styles.colRoll} />
                <col className={styles.colClass} />
                <col className={styles.colGender} />
                <col className={styles.colParent} />
                <col className={styles.colContact} />
                <col className={styles.colAttendance} />
                <col className={styles.colStatus} />
                <col className={styles.colActions} />
              </colgroup>
              <thead>
                <tr>
                  <th onClick={() => setSortField("name")} className={styles.sortable}>
                    Name <span className={`${styles.sortIcon} ${sortIconClass("name")}`} aria-hidden="true"></span>
                  </th>
                  <th onClick={() => setSortField("roll_number")} className={`${styles.sortable} ${styles.rollCell}`}>
                    Roll Number <span className={`${styles.sortIcon} ${sortIconClass("roll_number")}`} aria-hidden="true"></span>
                  </th>
                  <th onClick={() => setSortField("class")} className={`${styles.sortable} ${styles.classCell}`}>
                    Class <span className={`${styles.sortIcon} ${sortIconClass("class")}`} aria-hidden="true"></span>
                  </th>
                  <th onClick={() => setSortField("gender")} className={`${styles.sortable} ${styles.genderCell}`}>
                    Gender <span className={`${styles.sortIcon} ${sortIconClass("gender")}`} aria-hidden="true"></span>
                  </th>
                  <th className={styles.parentCell}>Parent / Guardian</th>
                  <th className={styles.contactCell}>Contact</th>
                  <th className={styles.attCell}>Attendance</th>
                  <th className={styles.statusCell}>Status</th>
                  <th className={styles.actionsCell}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pager.pageItems.length ? (
                  pager.pageItems.map((s, index) => {
                    if (!s) return null;
                    const isActive = s.is_active !== false;
                    const att = attendanceLabel(s.attendance_status);
                    const attTone = attendanceTone(s.attendance_status);
                    const className = classNameFor(s.class_id);
                    return (
                      <tr key={s?.student_id || `row-${index}`} className={styles.studentRow}>
                        <td className={styles.studentCell}>
                          <div className={styles.studentAvatar}>
                            {s.photo_url ? (
                              <img src={resolveMediaUrl(s.photo_url)} alt={s.name} className={styles.avatarImg} />
                            ) : (
                              <div className={styles.avatarCircle}>{initials(s.name)}</div>
                            )}
                          </div>
                          <div className={styles.studentText}>
                            <div className={styles.studentName}>{s.name}</div>
                            <div className={styles.studentAdmission}>Adm. No: {s.admission_no}</div>
                          </div>
                        </td>
                        <td className={styles.rollCell}>{s.roll_number || "—"}</td>
                        <td className={styles.classCell}>{className}</td>
                        <td className={styles.genderCell}>{s.gender || "—"}</td>
                        <td className={styles.parentCell}>{s.parent_name || "Not provided"}</td>
                        <td className={styles.contactCell}>{s.parent_phone || "—"}</td>
                        <td className={styles.attCell}>
                          <Pill tone={attTone}>{att}</Pill>
                        </td>
                        <td className={styles.statusCell}>
                          <Pill tone={statusTone(isActive)}>{statusLabel(isActive)}</Pill>
                        </td>
                        <td className={styles.actionsCell}>
                          <div className={styles.actionGroup}>
                            <button type="button" className={styles.iconButton} aria-label={`View student ${s.name}`} title="View student" onClick={() => handleOpenView(s)}>
                              👁
                            </button>
                            <button type="button" className={styles.iconButton} aria-label={`Edit student ${s.name}`} title="Edit student" onClick={() => handleOpenEdit(s)}>
                              ✎
                            </button>
                            <button
                              type="button"
                              className={styles.iconButton}
                              aria-label={`More actions ${s.name}`}
                              aria-haspopup="menu"
                              aria-expanded={rowMenu?.student.student_id === s.student_id}
                              title="More actions"
                              data-row-menu-trigger
                              onClick={(event) => toggleRowMenu(event, s)}
                            >
                              ⋮
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={9}><Empty>No students match.</Empty></td>
                  </tr>
                )}
              </tbody>
              </table>
            </div>

            <div className={styles.paginationRow}>
              <div className={styles.paginationInfo}>
                Showing {students.length ? pager.start + 1 : 0}–{pager.end} of {pager.total} students
              </div>
              <div className={styles.paginationControls}>
                <label className={styles.pageSizeLabel}>Rows per page:</label>
                <select
                  value={pager.pageSize}
                  onChange={(e) => { setPageSize(Number(e.target.value)); }}
                  className={styles.pageSizeSelect}
                  aria-label="Rows per page"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
                <div className={styles.pageButtons}>
                  <button
                    type="button"
                    className={styles.pageButton}
                    disabled={pager.page <= 1}
                    onClick={() => pager.setPage(pager.page - 1)}
                    aria-label="Previous page"
                  >
                    ‹
                  </button>
                  {pageNumbers.map((n) => {
                    const prev = pageNumbers[pageNumbers.indexOf(n) - 1];
                    return (
                      <span key={n} className="pager-num-wrap">
                        {prev && n - prev > 1 && <span className={styles.pagerEllipsis}>…</span>}
                        <button
                          type="button"
                          className={`${styles.pageButton} ${pager.page === n ? styles.pageButtonActive : ""}`}
                          aria-current={pager.page === n ? "page" : undefined}
                          onClick={() => pager.setPage(n)}
                        >
                          {n}
                        </button>
                      </span>
                    );
                  })}
                  {pageCount > 1 && (
                    <button
                      type="button"
                      className={styles.pageButton}
                      disabled={pager.page >= pageCount}
                      onClick={() => pager.setPage(pager.page + 1)}
                      aria-label="Next page"
                    >
                      ›
                    </button>
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {rowMenu && (
        <div
          ref={rowMenuRef}
          className={styles.rowMenu}
          role="menu"
          aria-label={`Actions for ${rowMenu.student.name}`}
        >
          <button
            type="button"
            role="menuitem"
            className={styles.rowMenuItem}
            onClick={() => handleOpenView(rowMenu.student)}
          >
            View details
          </button>
          <button
            type="button"
            role="menuitem"
            className={styles.rowMenuItem}
            onClick={() => handleOpenEdit(rowMenu.student)}
          >
            Edit student
          </button>
        </div>
      )}

      <StudentViewDrawer
        student={viewStudent}
        onClose={handleCloseView}
        onEdit={handleOpenEdit}
        open={openView}
      />
      <StudentEditDrawer
        student={editStudent}
        onClose={handleCloseEdit}
        onSaved={handleSaved}
        open={openEdit}
      />
      <StudentAddDrawer
        onClose={handleCloseAdd}
        onSaved={handleSaved}
        open={openAdd}
      />
    </AdminShell>
  );
}
