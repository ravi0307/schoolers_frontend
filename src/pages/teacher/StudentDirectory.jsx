import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  Eye,
  Filter,
  RefreshCw,
  School,
  Search,
  UserRoundCheck,
  UsersRound,
  X,
} from "lucide-react";
import TeacherShell from "../../components/layout/TeacherShell";
import PageHeader from "../../components/ui/PageHeader";
import Pagination from "../../components/ui/Pagination";
import { useTeacherContext } from "../../context/TeacherContext";
import { useApi } from "../../hooks/useApi";
import * as peopleApi from "../../api/people";
import * as academicsApi from "../../api/academics";
import { Avatar, Empty, ErrorBanner, Pill, Spinner } from "../../components/ui/Primitives";
import { asArray, classLabel, sameId, todayIso } from "../../utils/teacherPortal";
import StudentProfileDrawer from "./StudentProfileDrawer";
import styles from "./TeacherPortal.module.css";

const PAGE_SIZES = [25, 50, 100];
const dateFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function formatDate(value) {
  if (!value) return "—";
  const parsed = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? String(value) : dateFormat.format(parsed);
}

function percentLabel(value) {
  return typeof value === "number" && Number.isFinite(value) ? `${Math.round(value)}%` : "—";
}

function attendanceLabel(student) {
  const raw = student?.attendance_status || (student?.present_today ? "present" : null);
  if (!raw) return "Not marked";
  const text = String(raw).replaceAll("_", " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function attendanceTone(student) {
  const status = String(student?.attendance_status || "").toLowerCase();
  if (status === "present") return "ok";
  if (status === "absent" || status === "leave") return "warn";
  return "mute";
}

function normalizeFilters(patch) {
  const out = {};
  for (const [key, value] of Object.entries(patch)) {
    const isDefault =
      (key === "status" && value === "active") ||
      (key === "sort_by" && value === "name") ||
      (key === "sort_dir" && value === "asc");
    out[key] = isDefault ? null : value;
  }
  return out;
}

export default function StudentDirectory() {
  const { studentId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { classIds, canBrowseStudents, loading: contextLoading } = useTeacherContext();

  const classFilter = searchParams.get("class_id") || "";
  const yearFilter = searchParams.get("academic_year_id") || "";
  const status = searchParams.get("status") || "active";
  const attendanceDate = searchParams.get("attendance_date") || "";
  const attendanceCategory = searchParams.get("attendance_category") || "";
  const sortBy = searchParams.get("sort_by") || "name";
  const sortDir = searchParams.get("sort_dir") || "asc";
  const urlSearch = searchParams.get("search") || "";
  const requestedPage = Math.max(1, Number(searchParams.get("page")) || 1);
  const requestedPageSize = Number(searchParams.get("page_size"));
  const pageSize = PAGE_SIZES.includes(requestedPageSize) ? requestedPageSize : 25;
  const [searchDraft, setSearchDraft] = useState(urlSearch);

  useEffect(() => {
    setSearchDraft(urlSearch);
  }, [urlSearch]);

  const setParams = useCallback((patch) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === undefined || value === "" || (key === "page" && Number(value) === 1)) {
        next.delete(key);
      } else {
        next.set(key, String(value));
      }
    }
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const applyFilters = useCallback((patch) => {
    setParams({ ...normalizeFilters(patch), page: null });
  }, [setParams]);

  const clearFilters = useCallback(() => {
    setSearchDraft("");
    setParams({
      search: null,
      class_id: null,
      academic_year_id: null,
      status: null,
      attendance_date: null,
      attendance_category: null,
      sort_by: null,
      sort_dir: null,
      page: null,
      page_size: null,
    });
  }, [setParams]);

  const query = useMemo(() => ({
    page: requestedPage,
    page_size: pageSize,
    status,
    sort_by: sortBy,
    sort_dir: sortDir,
    ...(urlSearch ? { search: urlSearch } : {}),
    ...(classFilter ? { class_id: classFilter } : {}),
    ...(yearFilter ? { academic_year_id: yearFilter } : {}),
    ...(attendanceDate ? { attendance_date: attendanceDate } : {}),
    ...(attendanceCategory ? { attendance_category: attendanceCategory } : {}),
  }), [
    attendanceCategory,
    attendanceDate,
    classFilter,
    pageSize,
    requestedPage,
    sortBy,
    sortDir,
    status,
    urlSearch,
    yearFilter,
  ]);
  const queryKey = JSON.stringify(query);

  const {
    data,
    loading,
    error,
    refetch,
  } = useApi(() => peopleApi.teacherStudentsPage(query), [queryKey], {
    clearOnChange: true,
    clearOnError: true,
  });
  const {
    data: detail,
    loading: detailLoading,
    error: detailError,
    refetch: refetchDetail,
  } = useApi(
    () => (studentId ? peopleApi.teacherStudentDetail(studentId) : Promise.resolve(null)),
    [studentId],
    { clearOnChange: true, clearOnError: true }
  );
  const { data: classes, error: classesError } = useApi(
    () => academicsApi.listClasses(),
    []
  );
  const { data: years } = useApi(() => academicsApi.listAcademicYears(), []);

  const students = asArray(data?.students);
  const summary = data?.summary || {};
  const total = Math.max(0, Number(data?.total) || 0);
  const pageCount = total > 0
    ? Math.max(1, Math.ceil(total / pageSize))
    : Math.max(1, requestedPage);
  const safePage = Math.min(requestedPage, pageCount);

  useEffect(() => {
    if (safePage !== requestedPage) setParams({ page: safePage });
  }, [requestedPage, safePage, setParams]);

  const start = (safePage - 1) * pageSize;
  const end = Math.min(start + students.length, total);

  const classOptions = useMemo(() => {
    const options = classIds
      .filter((id) => id != null)
      .map((id) => ({ id, label: classLabel(id, classes) }));
    if (classFilter && !options.some((option) => sameId(option.id, classFilter))) {
      options.unshift({ id: classFilter, label: classLabel(classFilter, classes) });
    }
    return options;
  }, [classFilter, classIds, classes]);

  const yearOptions = useMemo(() => {
    const options = asArray(years).map((year) => ({
      id: year.year_id,
      label: year.name || `Year #${year.year_id}`,
    }));
    if (yearFilter && !options.some((option) => sameId(option.id, yearFilter))) {
      options.unshift({ id: yearFilter, label: yearFilter });
    }
    return options;
  }, [yearFilter, years]);

  function openStudent(student) {
    navigate(`/teacher/students/${student.student_id}${location.search}`);
  }

  function closeDrawer() {
    navigate(`/teacher/students${location.search}`, { replace: true });
  }

  function clearOneFilter(key) {
    setParams({ [key]: null, page: null });
  }

  const miniStats = [
    { icon: School, label: "My Classes", value: summary.my_classes ?? 0, tone: "" },
    { icon: UsersRound, label: "Total Students", value: summary.total_students ?? 0, tone: "toneCyan" },
    {
      icon: UserRoundCheck,
      label: "Avg. Attendance",
      value: percentLabel(summary.average_attendance),
      tone: "toneGreen",
    },
  ];

  const activeFilters = [
    urlSearch && { key: "search", label: `Search: ${urlSearch}` },
    classFilter && {
      key: "class_id",
      label: `Class: ${classLabel(classFilter, classes)}`,
    },
    yearFilter && {
      key: "academic_year_id",
      label: `Academic Year: ${yearFilter}`,
    },
    searchParams.get("status") && status !== "active" && {
      key: "status",
      label: `Status: ${status === "inactive" ? "Inactive" : "All"}`,
    },
    attendanceCategory && {
      key: "attendance_category",
      label: `Attendance: ${attendanceLabel({ attendance_status: attendanceCategory })}`,
    },
    attendanceDate && {
      key: "attendance_date",
      label: `Date: ${formatDate(attendanceDate)}`,
    },
    searchParams.get("sort_by") && sortBy !== "name" && {
      key: "sort_by",
      label: `Sort: ${sortBy.replaceAll("_", " ")}`,
    },
    searchParams.get("sort_dir") && sortDir !== "asc" && {
      key: "sort_dir",
      label: `Order: ${sortDir === "desc" ? "Descending" : "Ascending"}`,
    },
  ].filter(Boolean);

  return (
    <div className={styles.scope}>
      <TeacherShell>
        <div className={styles.page}>
          <PageHeader
            className={styles.pageHeader}
            icon={<UsersRound size={26} aria-hidden="true" />}
            title="Student Directory"
            subtitle="Search, filter and monitor students in your assigned classes."
            badge={total ? `${total} students` : undefined}
            action={
              <div className={styles.miniStats}>
                {miniStats.map(({ icon: Icon, label, value, tone }) => (
                  <div key={label} className={`${styles.miniStat} ${tone ? styles[tone] : ""}`}>
                    <span className={styles.miniIcon}><Icon size={18} aria-hidden="true" /></span>
                    <span className={styles.miniCopy}>
                      <span className={styles.miniValue}>{value}</span>
                      <span className={styles.miniLabel}>{label}</span>
                    </span>
                  </div>
                ))}
              </div>
            }
          />

          {classesError && (
            <ErrorBanner message={`Class names could not be loaded: ${classesError}`} />
          )}
          {error && (
            <div style={{ display: "grid", gap: 8 }}>
              <ErrorBanner message={`Student directory could not be loaded: ${error}`} />
              <button className={styles.clearButton} type="button" onClick={refetch}>
                Retry directory
              </button>
            </div>
          )}
          {!contextLoading && !canBrowseStudents() && (
            <p className={styles.scopeNote}>
              No class assignments are linked to your account yet. Your directory will populate once
              a class teacher or subject assignment is added.
            </p>
          )}

          <section className={`card white ${styles.filterPanel}`} aria-label="Student filters">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                applyFilters({ search: searchDraft.trim() });
              }}
            >
              <label className={styles.searchBox}>
                <Search size={18} aria-hidden="true" />
                <input
                  className={styles.searchInput}
                  type="search"
                  value={searchDraft}
                  onChange={(event) => setSearchDraft(event.target.value)}
                  placeholder="Search by student name, admission number or roll number"
                  aria-label="Search students"
                />
              </label>

              <div className={styles.filterGrid}>
                <label className={styles.filterField}>
                  <span className={styles.fieldLabel}>Class</span>
                  <select
                    className={styles.control}
                    value={classFilter}
                    onChange={(event) => applyFilters({ class_id: event.target.value })}
                    aria-label="Filter by class"
                  >
                    <option value="">All my classes</option>
                    {classOptions.map((option) => (
                      <option key={option.id} value={option.id}>{option.label}</option>
                    ))}
                  </select>
                </label>

                {yearOptions.length > 0 && (
                  <label className={styles.filterField}>
                    <span className={styles.fieldLabel}>Academic year</span>
                    <select
                      className={styles.control}
                      value={yearFilter}
                      onChange={(event) => applyFilters({ academic_year_id: event.target.value })}
                      aria-label="Filter by academic year"
                    >
                      <option value="">Current year</option>
                      {yearOptions.map((option) => (
                        <option key={option.id} value={option.id}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                )}

                <label className={styles.filterField}>
                  <span className={styles.fieldLabel}>Status</span>
                  <select
                    className={styles.control}
                    value={status}
                    onChange={(event) => applyFilters({ status: event.target.value })}
                    aria-label="Filter by student status"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="all">All</option>
                  </select>
                </label>

                <label className={styles.filterField}>
                  <span className={styles.fieldLabel}>Attendance</span>
                  <select
                    className={styles.control}
                    value={attendanceCategory}
                    onChange={(event) => applyFilters({ attendance_category: event.target.value })}
                    aria-label="Filter by attendance category"
                  >
                    <option value="">Any status</option>
                    <option value="present">Present</option>
                    <option value="absent">Absent</option>
                    <option value="leave">Leave</option>
                    <option value="not_marked">Not marked</option>
                  </select>
                </label>

                <label className={styles.filterField}>
                  <span className={styles.fieldLabel}>Date</span>
                  <input
                    className={styles.control}
                    type="date"
                    value={attendanceDate}
                    max={todayIso()}
                    onChange={(event) => applyFilters({ attendance_date: event.target.value })}
                    aria-label="Attendance date"
                  />
                </label>

                <label className={styles.filterField}>
                  <span className={styles.fieldLabel}>Sort by</span>
                  <select
                    className={styles.control}
                    value={sortBy}
                    onChange={(event) => applyFilters({ sort_by: event.target.value })}
                    aria-label="Sort students by"
                  >
                    <option value="name">Name</option>
                    <option value="admission_no">Admission no.</option>
                    <option value="roll_number">Roll number</option>
                    <option value="class_name">Class</option>
                  </select>
                </label>

                <label className={styles.filterField}>
                  <span className={styles.fieldLabel}>Order</span>
                  <select
                    className={styles.control}
                    value={sortDir}
                    onChange={(event) => applyFilters({ sort_dir: event.target.value })}
                    aria-label="Sort direction"
                  >
                    <option value="asc">Ascending</option>
                    <option value="desc">Descending</option>
                  </select>
                </label>
              </div>

              <div className={styles.filterActions}>
                <button className={styles.applyButton} type="submit">
                  <Filter size={15} aria-hidden="true" /> Apply Filters
                </button>
                <button className={styles.textButton} type="button" onClick={clearFilters}>
                  Clear Filters
                </button>
              </div>

              <div className={styles.activeFilters}>
                <b>Active Filters:</b>
                {activeFilters.length ? activeFilters.map((filter) => (
                  <button
                    key={filter.key}
                    type="button"
                    className={styles.filterChip}
                    onClick={() => clearOneFilter(filter.key)}
                  >
                    {filter.label} <X size={12} aria-hidden="true" />
                  </button>
                )) : (
                  <span className={styles.filterChipMuted}>All students in scope</span>
                )}
              </div>
            </form>
          </section>

          <div className={styles.tableHeading}>
            <div>
              <b className={styles.tableTitle}>{total} Students Found</b>
              <p className={styles.tableSub}>
                {attendanceDate
                  ? `Attendance as of ${formatDate(attendanceDate)}`
                  : "Today's attendance where marked"}
                {summary.class_average != null
                  ? ` · Class average ${percentLabel(summary.class_average)}`
                  : ""}
              </p>
            </div>
            <button className={styles.headerButton} type="button" onClick={refetch}>
              <RefreshCw size={15} aria-hidden="true" /> Refresh
            </button>
          </div>

          <section className={`card white ${styles.tablePanel}`}>
            {loading && !data ? (
              <Spinner />
            ) : students.length ? (
              <>
                <div className={styles.tableScroll}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th scope="col">Student</th>
                        <th scope="col">Admission No.</th>
                        <th scope="col">Class</th>
                        <th scope="col">Roll No.</th>
                        <th scope="col">Attendance</th>
                        <th scope="col">Date of birth</th>
                        <th scope="col">Gender</th>
                        <th scope="col">Status</th>
                        <th scope="col" aria-label="Actions" />
                      </tr>
                    </thead>
                    <tbody>
                      {students.map((student) => (
                        <tr key={student.student_id}>
                          <td>
                            <div className={styles.studentCell}>
                              <Avatar name={student.name} src={student.photo_url} size={34} />
                              <div>
                                <button
                                  type="button"
                                  className={styles.rowButton}
                                  onClick={() => openStudent(student)}
                                >
                                  {student.name || `Student #${student.student_id}`}
                                </button>
                                <span className={styles.subText}>
                                  {student.roll_number
                                    ? `Roll ${student.roll_number}`
                                    : student.admission_no || "No identifier"}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td>{student.admission_no || "—"}</td>
                          <td>{student.class_name || classLabel(student.class_id, classes)}</td>
                          <td>{student.roll_number ?? "—"}</td>
                          <td>
                            <Pill tone={attendanceTone(student)}>{attendanceLabel(student)}</Pill>
                          </td>
                          <td className={styles.mutedCell}>{formatDate(student.date_of_birth)}</td>
                          <td className={styles.mutedCell}>{student.gender || "—"}</td>
                          <td>
                            <Pill tone={student.is_active ? "ok" : "mute"}>
                              {student.is_active ? "Active" : "Inactive"}
                            </Pill>
                          </td>
                          <td>
                            <button
                              type="button"
                              className={styles.viewButton}
                              onClick={() => openStudent(student)}
                            >
                              <Eye size={14} aria-hidden="true" /> View Profile
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={safePage}
                  setPage={(nextPage) => setParams({ page: nextPage })}
                  pageCount={pageCount}
                  total={total}
                  start={start}
                  end={end}
                  pageSize={pageSize}
                  pageSizeOptions={total > pageSize ? PAGE_SIZES : undefined}
                  onPageSizeChange={(size) => setParams({ page_size: size, page: null })}
                  label="students"
                />
              </>
            ) : (
              <Empty
                title="No students match these filters"
                description="Adjust the filters, or open My Classes to choose a class first."
              >
                <button className={styles.clearButton} type="button" onClick={clearFilters}>
                  Clear filters
                </button>
              </Empty>
            )}
          </section>
        </div>
      </TeacherShell>

      {studentId && (
        <StudentProfileDrawer
          studentId={studentId}
          detail={detail}
          loading={detailLoading}
          error={detailError}
          onClose={closeDrawer}
          onRetry={refetchDetail}
        />
      )}
    </div>
  );
}
