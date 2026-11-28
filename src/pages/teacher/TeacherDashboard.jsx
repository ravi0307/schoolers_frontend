import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Bell,
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  School,
  Trophy,
} from "lucide-react";
import TeacherShell, { useTeacherNotifications } from "../../components/layout/TeacherShell";
import PageHeader from "../../components/ui/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { useApi } from "../../hooks/useApi";
import * as reportsApi from "../../api/reports";
import * as communicationApi from "../../api/communication";
import { Avatar, Empty, ErrorBanner, Pill, Spinner } from "../../components/ui/Primitives";
import styles from "./TeacherDashboard.module.css";

const dateFormat = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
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

function formatTime(value) {
  if (!value) return "—";
  const [hours, minutes] = String(value).split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return String(value);
  const suffix = hours >= 12 ? "PM" : "AM";
  return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${suffix}`;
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
// badge from period times keeps "Now" accurate until the next boundary tick.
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
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function Ring({ percent, size = 44 }) {
  const value = typeof percent === "number" ? Math.min(100, Math.max(0, percent)) : null;
  return (
    <div
      className={styles.ring}
      style={{
        width: size,
        height: size,
        background: value === null
          ? "var(--color-neutral-100)"
          : `conic-gradient(var(--td-teal) ${value}%, var(--color-neutral-100) 0)`,
      }}
      aria-label={value === null ? "No attendance data yet" : `${Math.round(value)} percent`}
    >
      <span>{value === null ? "—" : `${Math.round(value)}%`}</span>
    </div>
  );
}

function KpiCard({ icon: Icon, label, value, hint, to }) {
  return (
    <Link to={to} className={styles.kpiCard}>
      <span className={styles.kpiIcon}><Icon size={20} aria-hidden="true" /></span>
      <span className={styles.kpiCopy}>
        <span className={styles.kpiValue}>{value}</span>
        <span className={styles.kpiLabel}>{label}</span>
        {hint && <span className={styles.kpiHint}>{hint}</span>}
      </span>
      <ChevronRight size={16} className={styles.kpiArrow} aria-hidden="true" />
    </Link>
  );
}

function Panel({ title, subtitle, action, children, className = "" }) {
  return (
    <section className={`card white ${styles.panel} ${className}`.trim()}>
      <div className={styles.panelHead}>
        <div>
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
  // missed boundary cannot leave a stale "Now" badge.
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

  const classTeacherCount = classes.filter((row) => row.is_class_teacher).length;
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
  const todayLabel = parseDate(snapshot.today) ? dateFormat.format(parseDate(snapshot.today)) : "—";

  return (
    <TeacherShell>
      <div className={styles.dashboard}>
        <PageHeader
          title={`${greeting()}, ${displayName}`}
          subtitle={todayLabel}
          badge={classTeacherCount ? "Class Teacher" : "Subject Teacher"}
          action={
            <div className={styles.headerActions}>
              <Avatar name={displayName} size={38} />
              <div className={styles.chips}>
                <span className={styles.chip}>Marking system <b>{markingLabel}</b></span>
                <span className={styles.chip}>Examinations <b>{examStatusLabel}</b></span>
              </div>
              <Link
                to="/teacher/notifications"
                className={styles.bell}
                aria-label={`Notifications, ${unreadCount} unread`}
              >
                <Bell size={19} aria-hidden="true" />
                {unreadCount > 0 && <span className={styles.bellBadge}>{unreadCount}</span>}
              </Link>
            </div>
          }
        />

        {error && (
          <div style={{ display: "grid", gap: 8 }}>
            <ErrorBanner message={`Dashboard could not be loaded: ${error}`} />
            <button className="btn ghost sm" type="button" onClick={refetchDashboard}>
              Retry dashboard
            </button>
          </div>
        )}
        {loading && <Spinner />}

        {snapshot.staff_id != null && (
          <>
            <div className={styles.kpiGrid}>
              <KpiCard
                icon={School}
                label="My classes"
                value={classes.length}
                hint={`${classTeacherCount} as class teacher`}
                to="/teacher/workspace"
              />
              <KpiCard
                icon={CalendarDays}
                label="Periods today"
                value={periods.length}
                hint={timetable.is_holiday ? `Holiday · ${timetable.holiday_name || "observed"}` : timetable.day_of_week || "—"}
                to="/teacher/timetable"
              />
              <KpiCard
                icon={ClipboardCheck}
                label="Pending attendance"
                value={pendingAttendance.count ?? 0}
                hint="class–subject sheets"
                to="/teacher/academics/attendance"
              />
              <KpiCard
                icon={Trophy}
                label="Pending marks"
                value={pendingMarks.count ?? 0}
                hint={pendingMarksHint}
                to="/teacher/academics/marks"
              />
            </div>

            <div className={styles.mainGrid}>
              <Panel
                title="Today's timetable"
                subtitle={timetable.is_holiday ? `Holiday · ${timetable.holiday_name || "No classes"}` : `Read-only view · ${timetable.day_of_week || "—"}`}
                action={<PanelLink to="/teacher/timetable">Full timetable</PanelLink>}
              >
                {periods.length ? (
                  <div className={styles.tableScroll}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Period</th>
                          <th>Time</th>
                          <th>Subject</th>
                          <th>Class</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {periods.map((period) => {
                          const status = periodStatus(period, clock);
                          return (
                            <tr key={period.entry_id} className={status === "now" ? styles.nowRow : ""}>
                              <td>{period.period_no ?? "—"}</td>
                              <td className={styles.timeCell}>
                                {formatTime(period.start_time)} – {formatTime(period.end_time)}
                              </td>
                              <td className={styles.subjectCell}>{period.subject_name || `Subject #${period.subject_id}`}</td>
                              <td>{period.class_name}</td>
                              <td>
                                {status === "now"
                                  ? <Pill tone="ok">Now</Pill>
                                  : status === "upcoming"
                                    ? <Pill tone="warn">Upcoming</Pill>
                                    : <Pill tone="mute">Done</Pill>}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <Empty
                    title="No periods today"
                    description={timetable.is_holiday ? "Your school has declared a holiday." : "No timetable entries are assigned to you today."}
                  />
                )}
              </Panel>

              <Panel
                title="My classes"
                subtitle="Only classes you coordinate or teach"
                action={<PanelLink to="/teacher/workspace">Workspace</PanelLink>}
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
                          <span className={styles.classIcon}><School size={16} aria-hidden="true" /></span>
                          <span>
                            <b className={styles.className}>{item.class_name}</b>
                            <span className={styles.classRole}>
                              {item.is_class_teacher ? "Class Teacher" : "Subject Teacher"}
                            </span>
                          </span>
                        </div>
                        <div className={styles.classFoot}>
                          <div className={styles.attendanceStat}>
                            <Ring percent={item.attendance?.percent} size={40} />
                            <span>
                              <b className={styles.statValue}>{percentLabel(item.attendance?.percent)}</b>
                              <span className={styles.statLabel}>Attendance today</span>
                            </span>
                          </div>
                          <div>
                            <b className={styles.statValue}>
                              {item.attendance?.present ?? 0}/{item.attendance?.marked ?? 0}
                            </b>
                            <span className={styles.statLabel}>Present / marked</span>
                          </div>
                          <div>
                            <b className={styles.statValue}>{item.student_count}</b>
                            <span className={styles.statLabel}>Students</span>
                          </div>
                        </div>
                        {item.subjects.length > 0 && (
                          <div className={styles.subjectTags}>
                            {item.subjects.map((subject) => (
                              <span key={subject.subject_id} className={styles.tag}>
                                {subject.subject_name || `Subject #${subject.subject_id}`}
                              </span>
                            ))}
                          </div>
                        )}
                      </Link>
                    ))}
                  </div>
                ) : (
                  <Empty title="No classes assigned" description="Class and subject assignments will appear here once added." />
                )}
              </Panel>
            </div>

            <div className={styles.insightsGrid}>
              <Panel
                title="Attendance overview"
                subtitle="Last 14 days in the classes you coordinate"
                action={<PanelLink to="/teacher/academics/attendance">Details</PanelLink>}
              >
                {classInsights.length ? (
                  <div className={styles.list}>
                    {classInsights.map((insight) => {
                      const trend = asArray(insight.trend).slice(-7);
                      const peak = Math.max(1, ...trend.map((point) => (point.present || 0) + (point.absent || 0)));
                      return (
                        <div key={insight.class_id} className={styles.row}>
                          <div className={styles.rowMain}>
                            <div className={styles.rowTitle}>{insight.class_name}</div>
                            <div className={styles.rowMeta}>
                              {insight.present} present · {insight.absent} absent · {insight.leave} on leave today
                            </div>
                            <div className={styles.trend} aria-hidden="true">
                              {trend.map((point) => (
                                <span
                                  key={point.date}
                                  className={styles.trendBar}
                                  style={{ height: `${Math.max(3, ((point.present || 0) / peak) * 100)}%` }}
                                />
                              ))}
                            </div>
                          </div>
                          <div className={styles.rowAside}>
                            <Ring percent={insight.attendance_percent} size={42} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <Empty title="No class to coordinate" description="Attendance trends appear for your class-teacher responsibilities." />
                )}
              </Panel>

              <Panel
                title="Academic performance"
                subtitle="Average scores from marks already on record"
                action={<PanelLink to="/teacher/academics/marks">Marks workspace</PanelLink>}
              >
                {subjectInsights.some((row) => row.performance) ? (
                  <div className={styles.list}>
                    {subjectInsights
                      .filter((row) => row.performance)
                      .map((row) => {
                        const average = row.performance.average;
                        const width = typeof average === "number" ? Math.min(100, Math.max(0, average)) : 0;
                        return (
                          <div key={`${row.class_id}:${row.subject_id}`} className={styles.row}>
                            <div className={styles.rowMain}>
                              <div className={styles.rowTitle}>
                                {row.subject_name || `Subject #${row.subject_id}`} · {row.class_name}
                              </div>
                              <div className={styles.rowMeta}>
                                {row.performance.entered} of {row.performance.total} students scored
                              </div>
                              <div className={styles.barTrack}>
                                <div className={styles.barFill} style={{ width: `${width}%` }} />
                              </div>
                            </div>
                            <div className={styles.rowAside}>{percentLabel(average)}</div>
                          </div>
                        );
                      })}
                  </div>
                ) : (
                  <Empty title="No marks recorded yet" description="Subject averages appear once marks have been entered." />
                )}
              </Panel>
            </div>

            <div className={styles.workGrid}>
              <Panel
                title="Pending attendance"
                subtitle="Today's sheets that still need attention"
                action={<PanelLink to="/teacher/academics/attendance">Open workflow</PanelLink>}
              >
                {asArray(pendingAttendance.items).length ? (
                  <div className={styles.list}>
                    {pendingAttendance.items.map((item) => (
                      <div key={`${item.class_id}:${item.subject_id}`} className={styles.row}>
                        <div className={styles.rowMain}>
                          <div className={styles.rowTitle}>
                            {item.class_name} · {item.subject_name || `Subject #${item.subject_id}`}
                          </div>
                          <div className={styles.rowMeta}>
                            {item.workflow_status === "not_started" ? "Not started" : "Draft saved"} · {formatDate(item.date)}
                          </div>
                        </div>
                        <div className={styles.rowAside}>
                          {item.workflow_status === "not_started"
                            ? <Pill tone="warn">{item.missing} to mark</Pill>
                            : <Pill tone="mute">{item.marked}/{item.total} marked</Pill>}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <Empty title="Nothing pending" description="All of today's attendance sheets are submitted." />
                )}
              </Panel>

              <Panel
                title="Pending marks"
                subtitle={examsFailed
                  ? "School settings could not be loaded"
                  : examsKnown
                    ? (examinationsEnabled ? "Exam sessions with missing scores" : "Examinations are disabled for this school")
                    : "Exam availability is loading"}
                action={<PanelLink to="/teacher/academics/marks">Marks workspace</PanelLink>}
              >
                {examsFailed && (
                  <div style={{ display: "grid", gap: 8 }}>
                    <ErrorBanner message="School settings failed to load, so exam availability is unavailable." />
                    <button className="btn ghost sm" type="button" onClick={retryMe}>
                      Retry school settings
                    </button>
                  </div>
                )}
                {asArray(pendingMarks.items).length ? (
                  <div className={styles.list}>
                    {pendingMarks.items.map((item) => (
                      <div key={item.session_id} className={styles.row}>
                        <div className={styles.rowMain}>
                          <div className={styles.rowTitle}>
                            {item.exam_name} · {item.class_name} · {item.subject_name || `Subject #${item.subject_id}`}
                          </div>
                          <div className={styles.rowMeta}>
                            {formatDate(item.date)} · {item.status}
                          </div>
                        </div>
                        <div className={styles.rowAside}><Pill tone="warn">{item.missing} missing</Pill></div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <Empty
                    title="No pending marks"
                    description={examsFailed
                      ? "Retry school settings to confirm exam availability."
                      : examsKnown
                        ? (examinationsEnabled
                            ? "Every scheduled session has a score for each student."
                            : "Exam features are switched off, so there are no exam sessions to fill.")
                        : "Exam availability will appear once school settings load."}
                  />
                )}
              </Panel>
            </div>

            <div className={styles.classGrid2}>
              <Panel
                title="Class insights"
                subtitle="Patterns worth a follow-up in the classes you coordinate"
                action={<PanelLink to="/teacher/workspace">Class workspace</PanelLink>}
              >
                {classInsights.length ? (
                  <div className={styles.list}>
                    {classInsights.map((insight) => (
                      <div key={insight.class_id} className={styles.row}>
                        <div className={styles.rowMain}>
                          <div className={styles.rowTitle}>{insight.class_name}</div>
                          <div className={styles.rowMeta}>
                            {asArray(insight.repeated_absences).length} repeated absences ·{' '}
                            {asArray(insight.attention_students).length} students needing attention
                          </div>
                          {asArray(insight.attention_students).length > 0 && (
                            <div className={styles.rowMeta}>
                              {asArray(insight.attention_students).slice(0, 3).map((student) => `${student.student_name} (${student.reason})`).join(" · ")}
                            </div>
                          )}
                        </div>
                        <div className={styles.rowAside}>
                          {insight.missing_marks > 0
                            ? <Pill tone="warn">{insight.missing_marks} mark gaps</Pill>
                            : <Pill tone="ok">Up to date</Pill>}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <Empty title="No class insights" description="Insights are available for your class-teacher responsibilities." />
                )}
              </Panel>

              <Panel
                title="Leave visibility"
                subtitle="Approved and pending leaves in your classes"
                action={<PanelLink to="/teacher/workspace">Class workspace</PanelLink>}
              >
                {leaveVisibility.some((group) => asArray(group.items).length) ? (
                  <div className={styles.list}>
                    {leaveVisibility.flatMap((group) => asArray(group.items).map((item) => (
                      <div key={`${group.class_id}:${item.student_id}:${item.from_date}`} className={styles.row}>
                        <div className={styles.rowMain}>
                          <div className={styles.rowTitle}>{item.student_name} · {group.class_name}</div>
                          <div className={styles.rowMeta}>
                            {formatDate(item.from_date)} – {formatDate(item.to_date)}
                            {item.leave_type ? ` · ${item.leave_type}` : ""}
                          </div>
                        </div>
                        <div className={styles.rowAside}>
                          <Pill tone={item.status === "Approved" ? "ok" : "warn"}>{item.status}</Pill>
                        </div>
                      </div>
                    )))}
                  </div>
                ) : (
                  <Empty title="No leave requests" description="Upcoming leave requests from your classes will appear here." />
                )}
              </Panel>
            </div>

            <div className={styles.activityGrid}>
              <Panel
                title="Upcoming activities"
                subtitle="Exams, holidays and academic events that apply to you"
                action={<PanelLink to="/teacher/timetable">Timetable</PanelLink>}
              >
                {activities.length ? (
                  <div className={styles.feed}>
                    {activities.map((activity) => (
                      <div key={activity.activity_id} className={styles.feedItem}>
                        <span className={styles.feedDot} aria-hidden="true" />
                        <div className={styles.feedBody}>
                          <div className={styles.rowTitle}>{activity.title}</div>
                          <div className={styles.feedMeta}>
                            {formatDate(activity.date)}
                            {activity.end_date && activity.end_date !== activity.date ? ` – ${formatDate(activity.end_date)}` : ""}
                            {activity.class_name ? ` · ${activity.class_name}` : ""}
                            {activity.subject_name ? ` · ${activity.subject_name}` : ""}
                          </div>
                        </div>
                        <div className={styles.feedAside}>{activity.activity_type}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <Empty title="Nothing scheduled" description="No upcoming exams, holidays or events apply to your classes." />
                )}
              </Panel>

              <Panel
                title="Recent Broadcasts"
                subtitle="Messages you are allowed to see"
                action={<PanelLink to="/teacher/broadcast">Broadcast</PanelLink>}
              >
                {broadcastsError ? (
                  <div style={{ display: "grid", gap: 8 }}>
                    <ErrorBanner message={`Broadcasts could not be loaded: ${broadcastsError}`} />
                    <button className="btn ghost sm" type="button" onClick={refetchBroadcasts}>
                      Retry broadcasts
                    </button>
                  </div>
                ) : broadcastsLoading ? (
                  <Spinner />
                ) : recentBroadcasts.length ? (
                  <div className={styles.feed}>
                    {recentBroadcasts.map((broadcast) => (
                      <div key={broadcast.broadcast_id} className={styles.feedItem}>
                        <span className={`${styles.feedDot} ${styles.broadcastDot}`} aria-hidden="true" />
                        <div className={styles.feedBody}>
                          <div className={styles.rowTitle}>
                            {broadcast.title || broadcast.category}
                          </div>
                          <div className={styles.feedMeta}>
                            {broadcast.sender_name} · {broadcast.published_at
                              ? new Date(broadcast.published_at).toLocaleDateString("en-IN")
                              : formatDate(String(broadcast.created_at || "").slice(0, 10))}
                          </div>
                          <p className={styles.message}>{broadcast.message}</p>
                        </div>
                        <div className={styles.feedAside}>{broadcast.scope}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <Empty title="No broadcasts yet" description="School and class messages will show up here." />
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
    </TeacherShell>
  );
}
