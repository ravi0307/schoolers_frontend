import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  BookOpen,
  CalendarDays,
  ChartNoAxesColumn,
  CheckCircle2,
  CircleAlert,
  RefreshCw,
  School,
  Search,
  UserRoundCheck,
  UsersRound,
  X,
  ChevronRight,
} from "lucide-react";
import TeacherShell from "../../components/layout/TeacherShell";
import PageHeader from "../../components/ui/PageHeader";
import { useApi } from "../../hooks/useApi";
import * as reportsApi from "../../api/reports";
import { Empty, ErrorBanner, Spinner } from "../../components/ui/Primitives";
import { asArray, hasTeachingAssignment } from "../../utils/teacherPortal";
import styles from "./TeacherPortal.module.css";

function percentLabel(value) {
  return typeof value === "number" && Number.isFinite(value) ? `${Math.round(value)}%` : "—";
}

function classAverage(insight) {
  const values = asArray(insight?.subject_performance)
    .map((row) => row?.average)
    .filter((value) => typeof value === "number" && Number.isFinite(value));
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function Metric({ icon: Icon, label, value, tone }) {
  return (
    <div
      className={[
        styles.metric,
        tone === "green" ? styles.metricGreen : "",
        tone === "warn" ? styles.metricWarn : "",
      ].filter(Boolean).join(" ")}
    >
      <span className={styles.metricIcon}><Icon size={21} aria-hidden="true" /></span>
      <span className={styles.metricCopy}>
        <span className={styles.metricLabel}>{label}</span>
        <b className={styles.metricValue}>{value}</b>
      </span>
    </div>
  );
}

export default function TeacherClasses() {
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("all");
  const {
    data,
    loading,
    error,
    refetch,
  } = useApi(() => reportsApi.teacherDashboard(), [], {
    clearOnChange: true,
    clearOnError: true,
  });

  const classes = useMemo(() => asArray(data?.classes), [data?.classes]);
  const insightByClass = useMemo(() => {
    const map = new Map();
    for (const insight of asArray(data?.class_insights)) {
      if (insight?.class_id != null) map.set(String(insight.class_id), insight);
    }
    return map;
  }, [data?.class_insights]);
  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return classes.filter((item) => {
      if (role === "class" && !item.is_class_teacher) return false;
      if (role === "subject" && !hasTeachingAssignment(item)) return false;
      if (!needle) return true;
      const subjects = asArray(item.subjects)
        .map((subject) => subject.subject_name || "")
        .join(" ");
      return `${item.class_name || ""} ${subjects}`.toLowerCase().includes(needle);
    });
  }, [classes, role, search]);

  const classTeacherCount = classes.filter((item) => item.is_class_teacher).length;
  const subjectAssignmentCount = classes.filter(hasTeachingAssignment).length;
  const studentTotal = classes.reduce(
    (sum, item) => sum + (Number(item.student_count) || 0),
    0
  );
  const hasLinkedRecord = data?.staff_id != null;
  const activeSearch = search.trim();
  const activeRole = role === "class"
    ? "Class Teacher"
    : role === "subject"
      ? "Subject Teacher"
      : null;

  return (
    <TeacherShell>
      <div className={styles.page}>
        <PageHeader
          className={styles.pageHeader}
          icon={<UsersRound size={26} aria-hidden="true" />}
          title="My Classes"
          subtitle="Manage your assigned classes and teaching responsibilities."
          badge={classes.length ? `${classes.length} assigned` : undefined}
          action={
            <div className={styles.headerActions}>
              <Link to="/teacher/students" className={styles.headerButton}>
                <UsersRound size={15} aria-hidden="true" /> Student directory
              </Link>
              <button
                className={`${styles.headerButton} ${styles.headerPrimary}`}
                type="button"
                onClick={refetch}
              >
                <RefreshCw size={15} aria-hidden="true" /> Refresh
              </button>
            </div>
          }
        />

        {error && (
          <div style={{ display: "grid", gap: 8 }}>
            <ErrorBanner message={`My classes could not be loaded: ${error}`} />
            <button className={styles.clearButton} type="button" onClick={refetch}>
              Retry classes
            </button>
          </div>
        )}
        {loading && <Spinner />}

        {!loading && !error && !hasLinkedRecord && (
          <Empty
            title="No teacher record linked"
            description="Your account is not linked to an active teacher record. Contact your school administrator."
          />
        )}

        {hasLinkedRecord && (
          <>
            <div className={styles.summaryGrid}>
              <div className={styles.summaryCard}>
                <span className={styles.summaryIcon}><School size={23} aria-hidden="true" /></span>
                <span className={styles.summaryCopy}>
                  <span className={styles.summaryValue}>{classes.length}</span>
                  <span className={styles.summaryLabel}>Total Classes</span>
                  <span className={styles.summaryHint}>classes in scope</span>
                </span>
              </div>
              <div className={`${styles.summaryCard} ${styles.toneGreen}`}>
                <span className={styles.summaryIcon}><UsersRound size={23} aria-hidden="true" /></span>
                <span className={styles.summaryCopy}>
                  <span className={styles.summaryValue}>{studentTotal}</span>
                  <span className={styles.summaryLabel}>Total Students</span>
                  <span className={styles.summaryHint}>across assigned classes</span>
                </span>
              </div>
              <div className={`${styles.summaryCard} ${styles.toneCyan}`}>
                <span className={styles.summaryIcon}><UserRoundCheck size={23} aria-hidden="true" /></span>
                <span className={styles.summaryCopy}>
                  <span className={styles.summaryValue}>{classTeacherCount}</span>
                  <span className={styles.summaryLabel}>Class Teacher Assignments</span>
                  <span className={styles.summaryHint}>coordinated classes</span>
                </span>
              </div>
              <div className={`${styles.summaryCard} ${styles.tonePurple}`}>
                <span className={styles.summaryIcon}><BookOpen size={23} aria-hidden="true" /></span>
                <span className={styles.summaryCopy}>
                  <span className={styles.summaryValue}>{subjectAssignmentCount}</span>
                  <span className={styles.summaryLabel}>Subject Teacher Assignments</span>
                  <span className={styles.summaryHint}>teaching responsibilities</span>
                </span>
              </div>
            </div>

            <section className={`card white ${styles.filterPanel}`} aria-label="Class filters">
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  setSearch(search.trim());
                }}
              >
                <label className={styles.searchBox}>
                  <Search size={18} aria-hidden="true" />
                  <input
                    className={styles.searchInput}
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search classes (e.g. Grade 6) or subjects"
                    aria-label="Search classes or subjects"
                  />
                </label>
                <div className={styles.filterGrid}>
                  <label className={styles.filterField}>
                    <span className={styles.fieldLabel}>Role</span>
                    <select
                      className={styles.control}
                      value={role}
                      onChange={(event) => setRole(event.target.value)}
                      aria-label="Filter by role"
                    >
                      <option value="all">All roles</option>
                      <option value="class">Class Teacher</option>
                      <option value="subject">Subject Teacher</option>
                    </select>
                  </label>
                </div>
                <div className={styles.filterActions}>
                  <button className={styles.applyButton} type="submit">
                    <Search size={15} aria-hidden="true" /> Apply Filters
                  </button>
                  <button
                    className={styles.textButton}
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setRole("all");
                    }}
                  >
                    Clear Filters
                  </button>
                </div>
                <div className={styles.activeFilters}>
                  <b>Active Filters:</b>
                  {activeSearch && (
                    <button
                      type="button"
                      className={styles.filterChip}
                      onClick={() => setSearch("")}
                    >
                      Search: {activeSearch} <X size={12} aria-hidden="true" />
                    </button>
                  )}
                  {activeRole && (
                    <button
                      type="button"
                      className={styles.filterChip}
                      onClick={() => setRole("all")}
                    >
                      Role: {activeRole} <X size={12} aria-hidden="true" />
                    </button>
                  )}
                  {!activeSearch && !activeRole && (
                    <span className={styles.filterChipMuted}>All assigned classes</span>
                  )}
                </div>
              </form>
            </section>

            {filtered.length ? (
              <div className={styles.classGrid}>
                {filtered.map((item) => {
                  const insight = insightByClass.get(String(item.class_id));
                  const subjects = asArray(item.subjects)
                    .map((subject) => subject.subject_name || "")
                    .filter(Boolean);
                  const attentionCount = insight ? asArray(insight.attention_students).length : null;
                  return (
                    <article
                      key={item.class_id}
                      className={`${styles.classCard} ${item.is_class_teacher ? styles.featured : ""}`}
                    >
                      <div className={styles.classTop}>
                        <span className={styles.classIcon}><UsersRound size={25} aria-hidden="true" /></span>
                        <span className={styles.classTitleWrap}>
                          <b className={styles.classTitle}>{item.class_name || `Class #${item.class_id}`}</b>
                          <span className={styles.classRole}>Assigned class</span>
                        </span>
                        <span
                          className={`${styles.rolePill} ${
                            item.is_class_teacher ? styles.classRolePill : styles.subjectRolePill
                          }`}
                        >
                          {item.is_class_teacher
                            ? <School size={14} aria-hidden="true" />
                            : <BookOpen size={14} aria-hidden="true" />}
                          {item.is_class_teacher ? "Class Teacher" : "Subject Teacher"}
                        </span>
                        <span className={styles.statusPill}>
                          <CheckCircle2 size={13} aria-hidden="true" /> Active
                        </span>
                      </div>

                      <div className={styles.classMeta}>
                        <span className={styles.metaItem}>
                          <UsersRound size={16} aria-hidden="true" />
                          <b>{item.student_count ?? 0} Students</b>
                        </span>
                        <span className={styles.metaItem}>
                          <BookOpen size={16} aria-hidden="true" />
                          <b>My subjects:</b> {subjects.length ? subjects.join(", ") : "None assigned"}
                        </span>
                      </div>

                      <div className={styles.classMetrics}>
                        <Metric
                          icon={CalendarDays}
                          label="Attendance"
                          value={percentLabel(item.attendance?.percent)}
                          tone="green"
                        />
                        <Metric
                          icon={ChartNoAxesColumn}
                          label="Class Average"
                          value={percentLabel(classAverage(insight))}
                        />
                        <Metric
                          icon={CircleAlert}
                          label="Needs Attention"
                          value={insight ? `${attentionCount} Students` : "—"}
                          tone="warn"
                        />
                      </div>

                      <div className={styles.cardActions}>
                        <Link
                          to={item.is_class_teacher ? `/teacher/classes/${item.class_id}` : "/teacher/workspace"}
                          className={`${styles.actionLink} ${styles.actionPrimary}`}
                        >
                          {item.is_class_teacher ? "Open Class Workspace" : "Open Teaching Workspace"}
                          <ChevronRight size={15} aria-hidden="true" />
                        </Link>
                        <Link
                          to={`/teacher/students?class_id=${item.class_id}`}
                          className={styles.actionLink}
                        >
                          <UsersRound size={15} aria-hidden="true" /> View Students
                        </Link>
                        <Link to="/teacher/attendance" className={styles.actionLink}>
                          <CalendarDays size={15} aria-hidden="true" /> View Attendance
                        </Link>
                        <Link to="/teacher/marks" className={styles.actionLink}>
                          <ChartNoAxesColumn size={15} aria-hidden="true" /> Performance
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <Empty
                title="No classes match"
                description="Try a different class or subject, or clear the role filter."
              >
                <button
                  className={styles.clearButton}
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setRole("all");
                  }}
                >
                  Clear filters
                </button>
              </Empty>
            )}

            <div className={styles.bottomNote}>
              <Activity size={17} aria-hidden="true" />
              Class and student information is shown according to your active teaching assignments
              and permissions.
            </div>
          </>
        )}
      </div>
    </TeacherShell>
  );
}
