import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  BookOpen,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  GraduationCap,
  Megaphone,
  Pencil,
  RefreshCw,
  Trophy,
  UserRoundCheck,
  Users,
} from "lucide-react";
import TeacherShell, { useTeacherNotifications } from "../../components/layout/TeacherShell";
import { useAuth } from "../../context/AuthContext";
import { useApi } from "../../hooks/useApi";
import * as reportsApi from "../../api/reports";
import * as communicationApi from "../../api/communication";
import { Avatar, Empty, ErrorBanner, Pill, Spinner } from "../../components/ui/Primitives";
import styles from "./TeacherDashboard.module.css";

const longDateFormat = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const headerDateFormat = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const shortDateFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
});

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function parseDate(value) {
  if (!value) return null;
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDate(value) {
  const parsed = parseDate(value);
  return parsed ? shortDateFormat.format(parsed) : "—";
}

function relativeDateLabel(value, todayValue) {
  const parsed = parseDate(value);
  const today = parseDate(todayValue);
  if (!parsed) return "—";
  if (today) {
    const days = Math.round((parsed.getTime() - today.getTime()) / 86_400_000);
    if (days === 0) return "Today";
    if (days === 1) return "Tomorrow";
    if (days === -1) return "Yesterday";
  }
  return shortDateFormat.format(parsed);
}

function formatClockTime(value) {
  if (!value) return "—";
  const [hours, minutes] = String(value).split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return String(value);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function minutesFromTime(value) {
  const [hours, minutes] = String(value || "").split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  return hours * 60 + minutes;
}

function nextLocalTime(value, from) {
  const minutes = minutesFromTime(value);
  if (minutes == null) return null;
  const next = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  next.setMinutes(minutes, 0, 0);
  return next > from ? next : null;
}

// The snapshot's is_current flag is only true at fetch time. Deriving the
// badge from period times keeps "Current" accurate until the next boundary tick.
function periodStatus(period, now) {
  const start = minutesFromTime(period?.start_time);
  const end = minutesFromTime(period?.end_time);
  if (start == null || end == null || end <= start) {
    return period?.is_current ? "now" : period?.is_upcoming ? "upcoming" : "done";
  }
  const current = now.getHours() * 60 + now.getMinutes();
  if (current >= start && current < end) return "now";
  if (current < start) return "upcoming";
  return "done";
}

function percentLabel(value) {
  return typeof value === "number" ? `${Math.round(value)}%` : "—";
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

function Ring({ percent, size = 44 }) {
  const value = typeof percent === "number" ? Math.min(100, Math.max(0, percent)) : null;
  const large = size >= 100;
  return (
    <div
      className={`${styles.ring}${large ? ` ${styles.ringLarge}` : ""}`}
      role="img"
      style={{
        width: size,
        height: size,
        "--ring-inset": `${Math.max(4, Math.round(size * 0.1))}px`,
        background: value === null
          ? "var(--color-neutral-100)"
          : `conic-gradient(var(--td-green) ${value}%, var(--color-neutral-100) 0)`,
      }}
      aria-label={value === null ? "No attendance data yet" : `${Math.round(value)} percent attendance`}
    >
      <span>{value === null ? "—" : `${Math.round(value)}%`}</span>
    </div>
  );
}

function KpiCard({ icon: Icon, label, value, hint, to, tone = "teal" }) {
  return (
    <Link to={to} className={styles.kpiCard} data-tone={tone}>
      <span className={styles.kpiTop}>
        <span className={styles.kpiIcon} data-tone={tone}>
          <Icon size={19} aria-hidden="true" />
        </span>
        <span className={styles.kpiLabel}>{label}</span>
      </span>
      <span className={styles.kpiValue}>{value}</span>
      <span className={styles.kpiHint}>
        {hint}
        <ArrowRight size={12} aria-hidden="true" />
      </span>
    </Link>
  );
}

function QuickAction({ to, icon: Icon, children }) {
  return (
    <Link to={to} className={styles.quickAction}>
      <Icon size={17} aria-hidden="true" />
      <span>{children}</span>
    </Link>
  );
}

function Panel({ title, subtitle, action, children, className = "" }) {
  return (
    <section className={`${styles.panel} ${className}`.trim()}>
      <div className={styles.panelHead}>
        <div className={styles.panelCopy}>
          <h2 className={styles.panelTitle}>{title}</h2>
          {subtitle && <p className={styles.panelSub}>{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function PanelLink({ to, children }) {
  return (
    <Link to={to} className={styles.linkBtn}>
      {children} <ChevronRight size={13} aria-hidden="true" />
    </Link>
  );
}

export default function TeacherDashboard() {
  const { user, meStatus, retryMe } = useAuth();
  const { unreadCount } = useTeacherNotifications();
  const [dashboardVersion, setDashboardVersion] = useState(0);
  const [clock, setClock] = useState(() => new Date());
  const [insightClassId, setInsightClassId] = useState(null);
  const {
    data,
    loading,
    error,
    refetch: refetchDashboard,
  } = useApi(() => reportsApi.teacherDashboard(), [dashboardVersion], {
    // At day rollover, yesterday's snapshot must not linger under "today".
    clearOnChange: true,
    clearOnError: true,
  });
  const {
    data: broadcasts,
    loading: broadcastsLoading,
    error: broadcastsError,
    refetch: refetchBroadcasts,
  } = useApi(() => communicationApi.listBroadcasts(), []);

  const snapshot = data || {};
  const classes = asArray(snapshot.classes);
  const timetable = snapshot.timetable || {};
  const periods = useMemo(() => asArray(timetable.periods), [timetable.periods]);
  const pendingAttendance = snapshot.pending_attendance || {};
  const pendingMarks = snapshot.pending_marks || {};
  const classInsights = asArray(snapshot.class_insights);
  const subjectInsights = asArray(snapshot.subject_insights);
  const leaveVisibility = asArray(snapshot.leave_visibility);
  const activities = asArray(snapshot.upcoming_activities);
  const recentBroadcasts = asArray(broadcasts).slice(0, 4);

  // A snapshot can arrive after a boundary has already passed. Sample the
  // clock again when it lands so the first render uses the current time and a
  // missed boundary cannot leave a stale "Current" badge.
  useEffect(() => {
    setClock(new Date());
  }, [data]);

  // Re-render at the next lesson start/end so a fetched is_current flag cannot
  // linger past the period. The day timer refetches the whole schedule at
  // rollover so tomorrow's timetable replaces today's rows.
  useEffect(() => {
    const now = new Date();
    const times = [...new Set(
      periods.flatMap((period) => [period.start_time, period.end_time]).filter(Boolean)
    )];
    const boundaries = times
      .map((time) => nextLocalTime(time, now))
      .filter(Boolean)
      .sort((left, right) => left - right);
    const next = boundaries[0];
    if (!next) return undefined;
    const timer = setTimeout(() => setClock(new Date()), next.getTime() - now.getTime() + 25);
    return () => clearTimeout(timer);
  }, [periods, clock]);

  useEffect(() => {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = setTimeout(() => {
      setClock(new Date());
      setDashboardVersion((version) => version + 1);
    }, midnight.getTime() - now.getTime() + 1000);
    return () => clearTimeout(timer);
  }, [dashboardVersion]);

  const classTeacherClasses = classes.filter((row) => row.is_class_teacher);
  const classTeacherCount = classTeacherClasses.length;
  const displayName = user?.displayName || snapshot.name || "Teacher";
  const markingLabel = snapshot.marking_system
    ? snapshot.marking_system === "grades" ? "Grades" : "Marks"
    : "—";
  // /auth/me fills `features` after login. Until then the flag is unknown, not
  // false: the dashboard must not announce that examinations are disabled.
  // A failed /auth/me load is a third state with its own message and retry.
  const examinationFlag = user?.features?.examinations_enabled;
  const examsKnown = typeof examinationFlag === "boolean";
  const examinationsEnabled = examinationFlag === true;
  const examsFailed = meStatus === "error";
  const examStatusLabel = examsFailed
    ? "Unavailable"
    : !examsKnown ? "—" : examinationsEnabled ? "Enabled" : "Disabled";
  const pendingMarksHint = examsFailed
    ? "school settings unavailable"
    : !examsKnown
      ? "exam availability loading"
      : examinationsEnabled
        ? "exam sessions with gaps"
        : "examinations disabled";

  const todayDate = parseDate(snapshot.today);
  const headerDate = todayDate || clock;
  const headerDateLabel = headerDateFormat.format(headerDate);
  const headerDateTitle = longDateFormat.format(headerDate);

  const subjectNames = useMemo(() => {
    const names = new Map();
    for (const item of classes) {
      for (const subject of asArray(item.subjects)) {
        if (subject.subject_id == null) continue;
        names.set(
          String(subject.subject_id),
          subject.subject_name || `Subject #${subject.subject_id}`,
        );
      }
    }
    for (const row of subjectInsights) {
      if (row.subject_id == null || names.has(String(row.subject_id))) continue;
      names.set(String(row.subject_id), row.subject_name || `Subject #${row.subject_id}`);
    }
    return [...names.values()];
  }, [classes, subjectInsights]);

  const subjectRoleLabel = subjectNames.length
    ? subjectNames.length === 1
      ? `${subjectNames[0]} Teacher`
      : `${subjectNames[0]} + ${subjectNames.length - 1} ${
          subjectNames.length - 1 === 1 ? "subject" : "subjects"
        }`
    : null;

  const upcomingExamCount = activities.filter((activity) => {
    if (activity.activity_type !== "exam") return false;
    if (!todayDate) return true;
    const date = parseDate(activity.date);
    return Boolean(date && date >= todayDate);
  }).length;
  const examsValue = examsFailed || !examsKnown
    ? "—"
    : examinationsEnabled
      ? upcomingExamCount
      : "—";
  const examsHint = examsFailed
    ? "settings unavailable"
    : !examsKnown
      ? "loading"
      : examinationsEnabled
        ? "View exams"
        : "Examinations disabled";

  const pendingAttendanceItems = asArray(pendingAttendance.items);
  const pendingMarksItems = asArray(pendingMarks.items);
  const pendingAttendanceCount = pendingAttendance.count ?? pendingAttendanceItems.length;
  const pendingMarksCount = pendingMarks.count ?? pendingMarksItems.length;
  const firstAttendance = pendingAttendanceItems[0];
  const firstMark = pendingMarksItems[0];

  const attendanceTaskDetail = pendingAttendanceCount
    ? [
        firstAttendance?.class_name,
        firstAttendance?.subject_name,
        formatDate(firstAttendance?.date),
      ].filter(Boolean).join(" · ") || "Open the attendance workspace"
    : "All attendance sheets are submitted";
  const marksTaskDetail = examsFailed
    ? "School settings unavailable"
    : !examsKnown
      ? "Checking exam availability"
      : !examinationsEnabled
        ? "Examinations are disabled"
        : pendingMarksCount
          ? [
              firstMark?.class_name,
              firstMark?.subject_name || firstMark?.exam_name,
              formatDate(firstMark?.date),
            ].filter(Boolean).join(" · ") || "Open the marks workspace"
          : "No missing scores";
  const marksTaskCount = examsFailed || !examsKnown ? "—" : pendingMarksCount;

  const activeInsight = classInsights.find(
    (row) => String(row.class_id) === String(insightClassId),
  ) || classInsights[0] || null;

  // The chart only draws subjects with a numeric average, so the fallback
  // class must be chosen from that same set; otherwise a class whose first
  // subject has no average would be selected and render no rows at all.
  const fallbackPerformanceRow = subjectInsights.find(
    (row) => typeof row.performance?.average === "number",
  );
  const performanceClassId = activeInsight?.class_id
    ?? fallbackPerformanceRow?.class_id
    ?? null;
  const performanceClassName = activeInsight?.class_name
    || fallbackPerformanceRow?.class_name
    || null;

  const performanceRows = useMemo(() => {
    const fromInsight = asArray(activeInsight?.subject_performance)
      .filter((row) => typeof row.average === "number");
    if (fromInsight.length) return fromInsight;
    if (performanceClassId == null) return [];
    const seen = new Set();
    return subjectInsights
      .filter((row) => (
        String(row.class_id) === String(performanceClassId)
        && row.performance
        && typeof row.performance.average === "number"
      ))
      .filter((row) => {
        const key = String(row.subject_id);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((row) => ({
        subject_id: row.subject_id,
        subject_name: row.subject_name || row.performance.subject_name,
        average: row.performance.average,
        entered: row.performance.entered,
        total: row.performance.total,
      }));
  }, [activeInsight, performanceClassId, subjectInsights]);

  // role="img" makes the bar labels presentational, so the accessible name
  // has to carry the data itself.
  const performanceSummary = [
    `Subject performance${performanceClassName ? ` for ${performanceClassName}` : ""}`,
    performanceRows
      .map((row) => `${row.subject_name || `Subject #${row.subject_id}`} ${percentLabel(row.average)}`)
      .join(", "),
  ].join(": ");

  const leaveItems = leaveVisibility.flatMap((group) => (
    asArray(group.items).map((item) => ({ ...item, class_name: group.class_name }))
  ));

  function refreshDashboard() {
    refetchDashboard();
    refetchBroadcasts();
    if (examsFailed) retryMe();
  }

  return (
    <TeacherShell>
      <div className={styles.dashboard}>
        <header className={styles.topbar}>
          <div className={styles.topbarCopy}>
            <h1 className={styles.topbarTitle}>Teacher Dashboard</h1>
            <p className={styles.topbarSub}>
              Your teaching activities, classes and academic responsibilities
            </p>
          </div>
          <div className={styles.topbarMeta}>
            <span className={styles.topbarDate} title={headerDateTitle}>
              <CalendarDays size={17} aria-hidden="true" />
              {headerDateLabel}
            </span>
            <span className={styles.topbarDivider} aria-hidden="true" />
            <span className={styles.schoolName}>{user?.schoolName || "School"}</span>
            <Link
              to="/teacher/notifications"
              className={styles.bell}
              aria-label={`Notifications, ${unreadCount} unread`}
            >
              <Bell size={19} aria-hidden="true" />
              {unreadCount > 0 && <span className={styles.bellBadge}>{unreadCount}</span>}
            </Link>
            <button
              className={styles.refreshButton}
              type="button"
              onClick={refreshDashboard}
              disabled={loading}
            >
              <RefreshCw
                size={16}
                className={loading ? styles.spin : ""}
                aria-hidden="true"
              />
              Refresh
            </button>
          </div>
        </header>

        <div className={styles.board}>
          {error && (
            <div className={styles.dashboardError}>
              <ErrorBanner message={`Dashboard could not be loaded: ${error}`} />
              <button className={styles.retryButton} type="button" onClick={refetchDashboard}>
                Retry dashboard
              </button>
            </div>
          )}
          {loading && <Spinner />}

          {snapshot.staff_id != null && (
            <>
              <section className={styles.hero} aria-labelledby="teacher-welcome">
                <div className={styles.heroIdentity}>
                  <span className={styles.heroAvatar}>
                    <Avatar name={displayName} size={72} />
                  </span>
                  <div className={styles.heroCopy}>
                    <h2 id="teacher-welcome" className={styles.heroTitle}>
                      {greeting()}, {displayName}! <span aria-hidden="true">👋</span>
                    </h2>
                    <p className={styles.heroSub}>
                      Let&apos;s make today productive and inspiring.
                    </p>
                  </div>
                </div>
                <div className={styles.heroSide}>
                  <div className={styles.heroRoles}>
                    {classTeacherClasses.length > 0 && (
                      <span className={styles.roleChip}>
                        <Users size={15} aria-hidden="true" />
                        Class Teacher · {classTeacherClasses[0].class_name}
                        {classTeacherClasses.length > 1
                          ? ` +${classTeacherClasses.length - 1}`
                          : ""}
                      </span>
                    )}
                    {subjectRoleLabel && (
                      <span className={styles.roleChip}>
                        <BookOpen size={15} aria-hidden="true" />
                        {subjectRoleLabel}
                      </span>
                    )}
                  </div>
                  <div className={styles.featureRow}>
                    <span className={styles.metaChip}>
                      Marking system <b>{markingLabel}</b>
                    </span>
                    <span className={styles.metaChip}>
                      Examinations <b>{examStatusLabel}</b>
                    </span>
                  </div>
                </div>
              </section>

              <div className={styles.kpiGrid}>
                <KpiCard
                  icon={Users}
                  label="My classes"
                  value={classes.length}
                  hint={`${classTeacherCount} as class teacher`}
                  to="/teacher/classes"
                  tone="blue"
                />
                <KpiCard
                  icon={BookOpen}
                  label="My subjects"
                  value={subjectNames.length}
                  hint="Across your classes"
                  to="/teacher/workspace"
                  tone="green"
                />
                <KpiCard
                  icon={CalendarDays}
                  label="Today's periods"
                  value={periods.length}
                  hint={timetable.is_holiday ? "Holiday" : timetable.day_of_week || "—"}
                  to="/teacher/timetable"
                  tone="purple"
                />
                <KpiCard
                  icon={ClipboardCheck}
                  label="Pending attendance"
                  value={pendingAttendanceCount}
                  hint="Take attendance"
                  to="/teacher/academics/attendance"
                  tone="orange"
                />
                <KpiCard
                  icon={Pencil}
                  label="Pending marks"
                  value={examsFailed || !examsKnown ? "—" : pendingMarksCount}
                  hint={pendingMarksHint}
                  to="/teacher/academics/marks"
                  tone="blue"
                />
                <KpiCard
                  icon={Trophy}
                  label="Upcoming exams"
                  value={examsValue}
                  hint={examsHint}
                  to="/teacher/academics/marks"
                  tone="green"
                />
              </div>

              <section className={styles.quickPanel} aria-labelledby="teacher-quick-access">
                <div className={styles.quickHead}>
                  <h2 id="teacher-quick-access">Quick Access</h2>
                  <p>Jump straight into your daily work</p>
                </div>
                <div className={styles.quickGrid}>
                  <QuickAction to="/teacher/academics/attendance" icon={UserRoundCheck}>
                    Take Attendance
                  </QuickAction>
                  <QuickAction to="/teacher/academics/marks" icon={Pencil}>
                    Enter Marks
                  </QuickAction>
                  <QuickAction to="/teacher/timetable" icon={CalendarDays}>
                    View Timetable
                  </QuickAction>
                  <QuickAction to="/teacher/classes" icon={ClipboardList}>
                    My Classes
                  </QuickAction>
                  <QuickAction to="/teacher/broadcast" icon={Megaphone}>
                    Create Announcement
                  </QuickAction>
                  <QuickAction to="/teacher/report" icon={BarChart3}>
                    View Reports
                  </QuickAction>
                </div>
              </section>

              <div className={styles.mainGrid}>
                <Panel
                  title="Today's timetable"
                  subtitle={timetable.is_holiday
                    ? `Holiday · ${timetable.holiday_name || "No classes"}`
                    : `Read-only view · ${timetable.day_of_week || "—"}`}
                  action={<PanelLink to="/teacher/timetable">View Full Timetable</PanelLink>}
                >
                  {periods.length ? (
                    <div className={styles.tableScroll}>
                      <div className={styles.periodList}>
                        {periods.map((period) => {
                          const status = periodStatus(period, clock);
                          return (
                            <div
                              key={period.entry_id}
                              className={`${styles.periodRow}${status === "now" ? ` ${styles.nowRow}` : ""}`}
                            >
                              <span className={styles.periodBadge}>
                                {period.period_no != null ? `P${period.period_no}` : "—"}
                              </span>
                              <span className={styles.periodTime}>
                                {formatClockTime(period.start_time)} – {formatClockTime(period.end_time)}
                              </span>
                              <span className={styles.periodSubject}>
                                <b className={styles.subjectCell}>
                                  {period.subject_name || `Subject #${period.subject_id}`}
                                </b>
                                <span className={styles.periodClass}>{period.class_name}</span>
                              </span>
                              <span className={styles.periodStatus}>
                                {status === "now"
                                  ? <Pill tone="ok">Current</Pill>
                                  : status === "upcoming"
                                    ? <Pill tone="warn">Upcoming</Pill>
                                    : <Pill tone="mute">Done</Pill>}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <Empty
                      title="No periods today"
                      description={timetable.is_holiday
                        ? "Your school has declared a holiday."
                        : "No timetable entries are assigned to you today."}
                    />
                  )}
                </Panel>

                <Panel
                  title="My classes"
                  subtitle="Only classes you coordinate or teach"
                  action={
                    <div className={styles.panelActions}>
                      <PanelLink to="/teacher/classes">My classes</PanelLink>
                      <PanelLink to="/teacher/students">Students</PanelLink>
                    </div>
                  }
                >
                  {classes.length ? (
                    <div className={styles.classGrid}>
                      {classes.map((item) => (
                        <Link
                          key={item.class_id}
                          to={item.is_class_teacher ? `/teacher/classes/${item.class_id}` : "/teacher/workspace"}
                          className={styles.classCard}
                        >
                          <div className={styles.classTop}>
                            <span className={styles.classIcon}>
                              <GraduationCap size={18} aria-hidden="true" />
                            </span>
                            <span className={styles.classIdentity}>
                              <b className={styles.className}>{item.class_name}</b>
                              <span className={`${styles.classRole} ${
                                item.is_class_teacher
                                  ? styles.roleClassTeacher
                                  : styles.roleSubjectTeacher
                              }`}>
                                {item.is_class_teacher ? "Class Teacher" : "Subject Teacher"}
                              </span>
                            </span>
                          </div>
                          <div className={styles.classMetrics}>
                            <div className={styles.classMetric}>
                              <Users size={16} aria-hidden="true" />
                              <span>
                                <b>{item.student_count}</b>
                                <small>Students</small>
                              </span>
                            </div>
                            <div className={styles.classMetric}>
                              <Ring percent={item.attendance?.percent} size={30} />
                              <span>
                                <b>{percentLabel(item.attendance?.percent)}</b>
                                <small>Attendance</small>
                              </span>
                            </div>
                          </div>
                          {asArray(item.subjects).length > 0 && (
                            <div className={styles.classSubjects}>
                              <span className={styles.classSubjectsLabel}>Subjects:</span>{" "}
                              {asArray(item.subjects)
                                .map((subject) => subject.subject_name || `Subject #${subject.subject_id}`)
                                .join(", ")}
                            </div>
                          )}
                          <span className={styles.classAction}>
                            {item.is_class_teacher ? "Class Workspace" : "View Workspace"}
                            <ArrowRight size={14} aria-hidden="true" />
                          </span>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <Empty
                      title="No classes assigned"
                      description="Class and subject assignments will appear here once added."
                    />
                  )}
                  {classes.length > 4 && (
                    <p className={styles.classScrollHint}>
                      Scroll the list to see all {classes.length} classes
                    </p>
                  )}
                </Panel>

                <Panel
                  title="My Tasks"
                  subtitle="What needs your attention today"
                  action={<PanelLink to="/teacher/workspace">All work</PanelLink>}
                >
                  <div className={styles.taskList}>
                    <Link
                      to="/teacher/academics/attendance"
                      className={styles.taskCard}
                      data-tone="info"
                    >
                      <span className={styles.taskIcon}>
                        <CalendarCheck2 size={19} aria-hidden="true" />
                      </span>
                      <span className={styles.taskBody}>
                        <b>Pending attendance</b>
                        <span>{attendanceTaskDetail}</span>
                      </span>
                      <span className={styles.taskCount}>{pendingAttendanceCount}</span>
                    </Link>
                    <Link
                      to="/teacher/academics/marks"
                      className={styles.taskCard}
                      data-tone="warn"
                    >
                      <span className={styles.taskIcon}>
                        <Pencil size={19} aria-hidden="true" />
                      </span>
                      <span className={styles.taskBody}>
                        <b>Pending marks</b>
                        <span>{marksTaskDetail}</span>
                      </span>
                      <span className={styles.taskCount}>{marksTaskCount}</span>
                    </Link>
                  </div>

                  {examsFailed && (
                    <div className={styles.inlineError}>
                      <span>
                        School settings failed to load, so exam availability is unavailable.
                      </span>
                      <button
                        className={styles.retryButton}
                        type="button"
                        onClick={retryMe}
                      >
                        Retry school settings
                      </button>
                    </div>
                  )}
                  {!examsFailed && !examsKnown && (
                    <p className={styles.taskFootnote}>
                      Exam availability will appear once school settings load.
                    </p>
                  )}
                  {!examsFailed && examsKnown && !examinationsEnabled && (
                    <p className={styles.taskFootnote}>
                      Examinations are disabled for this school.
                    </p>
                  )}
                </Panel>
              </div>

              <div className={styles.insightsGrid}>
                <Panel
                  title="Class insights"
                  className={styles.insightPanel}
                  subtitle={activeInsight
                    ? `Attendance overview · ${activeInsight.class_name}`
                    : "Attendance overview"}
                  action={
                    <div className={styles.panelActions}>
                      {classInsights.length > 1 && (
                        <select
                          className={styles.panelSelect}
                          aria-label="Class insights class"
                          value={activeInsight ? String(activeInsight.class_id) : ""}
                          onChange={(event) => setInsightClassId(event.target.value)}
                        >
                          {classInsights.map((row) => (
                            <option key={row.class_id} value={String(row.class_id)}>
                              {row.class_name}
                            </option>
                          ))}
                        </select>
                      )}
                      <PanelLink to="/teacher/workspace">View Details</PanelLink>
                    </div>
                  }
                >
                  {activeInsight ? (
                    <>
                      <div className={styles.insightBody}>
                        <div className={styles.attendanceBlock}>
                          <Ring percent={activeInsight.attendance_percent} size={132} />
                          <ul className={styles.legend}>
                            <li>
                              <span className={`${styles.legendDot} ${styles.dotPresent}`} aria-hidden="true" />
                              Present
                              <b>{activeInsight.present}</b>
                            </li>
                            <li>
                              <span className={`${styles.legendDot} ${styles.dotAbsent}`} aria-hidden="true" />
                              Absent
                              <b>{activeInsight.absent}</b>
                            </li>
                            <li>
                              <span className={`${styles.legendDot} ${styles.dotLeave}`} aria-hidden="true" />
                              Leave
                              <b>{activeInsight.leave}</b>
                            </li>
                          </ul>
                        </div>
                        <div className={styles.attentionCard}>
                          <span className={styles.attentionIcon}>
                            <AlertTriangle size={19} aria-hidden="true" />
                          </span>
                          <div className={styles.attentionCopy}>
                            <b>Students requiring attention</b>
                            <strong>{asArray(activeInsight.attention_students).length}</strong>
                            <small>Low attendance / performance</small>
                            {asArray(activeInsight.attention_students).length > 0 && (
                              <p className={styles.attentionNames}>
                                {asArray(activeInsight.attention_students)
                                  .slice(0, 2)
                                  .map((student) => student.student_name)
                                  .join(" · ")}
                              </p>
                            )}
                          </div>
                          <PanelLink to="/teacher/workspace">View List</PanelLink>
                        </div>
                      </div>
                      <div className={styles.insightFoot}>
                        <span>{asArray(activeInsight.repeated_absences).length} repeated absences</span>
                        <span>{activeInsight.missing_marks} mark gaps</span>
                        <span>{activeInsight.total_students} students</span>
                      </div>
                    </>
                  ) : (
                    <Empty
                      title="No class to coordinate"
                      description="Attendance insights appear for your class-teacher responsibilities."
                    />
                  )}
                </Panel>

                <Panel
                  title="Academic performance"
                  subtitle={`Subject performance${performanceClassName ? ` · ${performanceClassName}` : ""}`}
                  action={<PanelLink to="/teacher/academics/marks">Marks Workspace</PanelLink>}
                >
                  {performanceRows.length ? (
                    <div className={styles.performanceWrap}>
                      <div className={styles.chart}>
                        <div className={styles.chartY} aria-hidden="true">
                          {[100, 75, 50, 25, 0].map((value) => <span key={value}>{value}</span>)}
                        </div>
                        <div className={styles.chartBody}>
                          <div className={styles.chartGrid} aria-hidden="true">
                            {[0, 1, 2, 3, 4].map((line) => <span key={line} />)}
                          </div>
                          <div
                            className={styles.chartBars}
                            role="img"
                            aria-label={performanceSummary}
                          >
                            {performanceRows.map((row, index) => {
                              const height = Math.max(2, Math.min(100, row.average));
                              return (
                                <div
                                  key={`${row.subject_id}:${index}`}
                                  className={styles.barGroup}
                                  title={`${row.subject_name || `Subject #${row.subject_id}`}: ${percentLabel(row.average)}`}
                                >
                                  <span className={styles.barValue}>{percentLabel(row.average)}</span>
                                  <span className={styles.barTrack}>
                                    <span
                                      className={`${styles.barFill} ${styles[`barTone${index % 3}`]}`}
                                      style={{ height: `${height}%` }}
                                    />
                                  </span>
                                  <span className={styles.barLabel}>
                                    {row.subject_name || `Subject #${row.subject_id}`}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                      <p className={styles.chartFoot}>
                        Based on marks already entered for {performanceClassName || "your classes"}.
                      </p>
                    </div>
                  ) : (
                    <Empty
                      title="No marks recorded yet"
                      description="Subject averages appear once marks have been entered."
                    />
                  )}
                </Panel>
              </div>

              <div className={styles.bottomGrid}>
                <Panel
                  title="Leave visibility"
                  subtitle="Approved and pending leaves in your classes"
                  action={<PanelLink to="/teacher/workspace">Class Workspace</PanelLink>}
                >
                  {leaveItems.length ? (
                    <div className={`${styles.list} ${styles.scrollList}`}>
                      {leaveItems.map((item) => (
                        <div
                          key={`${item.class_name}:${item.student_id}:${item.from_date}`}
                          className={styles.row}
                        >
                          <div className={styles.rowMain}>
                            <div className={styles.rowTitle}>
                              {item.student_name} · {item.class_name}
                            </div>
                            <div className={styles.rowMeta}>
                              {formatDate(item.from_date)} – {formatDate(item.to_date)}
                              {item.leave_type ? ` · ${item.leave_type}` : ""}
                            </div>
                          </div>
                          <div className={styles.rowAside}>
                            <Pill tone={item.status === "Approved" ? "ok" : "warn"}>
                              {item.status}
                            </Pill>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Empty
                      title="No leave requests"
                      description="Upcoming leave requests from your classes will appear here."
                    />
                  )}
                </Panel>

                <Panel
                  title="Upcoming activities"
                  subtitle="Exams, holidays and academic events that apply to you"
                  action={<PanelLink to="/teacher/timetable">View Calendar</PanelLink>}
                >
                  {activities.length ? (
                    <div className={styles.feed}>
                      {activities.map((activity) => {
                        const Icon = activity.activity_type === "exam"
                          ? Trophy
                          : activity.activity_type === "holiday"
                            ? CalendarDays
                            : CalendarClock;
                        const tone = activity.activity_type === "exam"
                          ? styles.feedExam
                          : activity.activity_type === "holiday"
                            ? styles.feedHoliday
                            : styles.feedEvent;
                        const when = relativeDateLabel(activity.date, snapshot.today);
                        const soon = when === "Today" || when === "Tomorrow";
                        return (
                          <div key={activity.activity_id} className={styles.feedItem}>
                            <span className={`${styles.feedIcon} ${tone}`}>
                              <Icon size={17} aria-hidden="true" />
                            </span>
                            <div className={styles.feedBody}>
                              <div className={styles.rowTitle}>{activity.title}</div>
                              <div className={styles.feedMeta}>
                                {[
                                  activity.class_name,
                                  activity.subject_name,
                                  activity.activity_type,
                                ].filter(Boolean).join(" · ")}
                              </div>
                            </div>
                            <span className={`${styles.activityDate}${soon ? ` ${styles.activityDateSoon}` : ""}`}>
                              {when}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <Empty
                      title="Nothing scheduled"
                      description="No upcoming exams, holidays or events apply to your classes."
                    />
                  )}
                </Panel>

                <Panel
                  title="Recent Broadcasts"
                  subtitle="Messages you are allowed to see"
                  action={<PanelLink to="/teacher/broadcast">Broadcast</PanelLink>}
                >
                  {broadcastsError ? (
                    <div className={styles.inlineError}>
                      <span>Broadcasts could not be loaded: {broadcastsError}</span>
                      <button
                        className={styles.retryButton}
                        type="button"
                        onClick={refetchBroadcasts}
                      >
                        Retry broadcasts
                      </button>
                    </div>
                  ) : broadcastsLoading ? (
                    <Spinner />
                  ) : recentBroadcasts.length ? (
                    <div className={styles.feed}>
                      {recentBroadcasts.map((broadcast) => (
                        <div key={broadcast.broadcast_id} className={styles.feedItem}>
                          <span className={`${styles.feedIcon} ${styles.feedBroadcast}`}>
                            <Megaphone size={17} aria-hidden="true" />
                          </span>
                          <div className={styles.feedBody}>
                            <div className={styles.rowTitle}>
                              {broadcast.title || broadcast.category}
                            </div>
                            <div className={styles.feedMeta}>
                              {broadcast.sender_name || "School"} · {broadcast.published_at
                                ? new Date(broadcast.published_at).toLocaleDateString("en-IN")
                                : formatDate(String(broadcast.created_at || "").slice(0, 10))}
                            </div>
                            <p className={styles.message}>{broadcast.message}</p>
                          </div>
                          <span className={styles.feedAside}>{broadcast.scope}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Empty
                      title="No broadcasts yet"
                      description="School and class messages will show up here."
                    />
                  )}
                </Panel>
              </div>
            </>
          )}

          {!loading && !error && snapshot.staff_id == null && (
            <Empty
              title="No dashboard data"
              description="Your teacher account is not linked to an active teacher record. Contact your school administrator."
            />
          )}
        </div>
      </div>
    </TeacherShell>
  );
}
