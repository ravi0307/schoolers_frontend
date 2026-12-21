import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ArrowRight,
  Bell,
  BookOpen,
  Bus,
  CalendarDays,
  ChartNoAxesColumnIncreasing,
  CheckCircle2,
  Clock3,
  GraduationCap,
  LayoutDashboard,
  Megaphone,
  RefreshCw,
  Users,
  UserRoundPlus,
  UserRound,
  BriefcaseBusiness,
} from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import { useAuth } from "../../context/AuthContext";
import { useFeatures } from "../../context/FeatureContext";
import { useApi } from "../../hooks/useApi";
import * as reportsApi from "../../api/reports";
import * as peopleApi from "../../api/people";
import * as academicsApi from "../../api/academics";
import * as leaveApi from "../../api/leave";
import * as transportApi from "../../api/transport";
import * as tripsApi from "../../api/trips";
import * as communicationApi from "../../api/communication";
import { isFeatureEnabled } from "../../features/registry";
import { richTextToPlainText } from "../../components/ui/richText";
import { Empty, ErrorBanner, Spinner } from "../../components/ui/Primitives";
import {
  localDateKey,
  mergeRouteStatuses,
  studentsByClass,
  summarizeTransport,
  upcomingSchoolEvents,
} from "../../utils/adminDashboard";
import styles from "./AdminDashboard.module.css";

const QUICK_LINKS = [
  { label: "Add Student", to: "/admin/students", icon: UserRoundPlus },
  { label: "Add Teacher", to: "/admin/staff", icon: GraduationCap },
  { label: "Add Staff", to: "/admin/staff", icon: BriefcaseBusiness },
  { label: "Manage Classes", to: "/admin/classes", icon: BookOpen },
  { label: "Manage Timetable", to: "/admin/timetable", icon: CalendarDays },
  { label: "Manage Transport", to: "/admin/vehicle-monitoring", icon: Bus, feature: "route_enabled" },
  { label: "Review Leave", to: "/admin/leave", icon: Clock3 },
  { label: "View Reports", to: "/admin/reports", icon: ChartNoAxesColumnIncreasing },
];

function asRows(value) {
  return Array.isArray(value) ? value : [];
}

function localDateLabel(value, options = { dateStyle: "medium" }) {
  if (!value) return "—";
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString(undefined, options);
}

function dateTimeLabel(value) {
  if (!value) return "Not updated";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not updated"
    : date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function displayStatus(status) {
  if (!status) return "Scheduled";
  return String(status).replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function statusStyle(status) {
  const normalized = String(status || "").toLowerCase().replace(/_/g, " ");
  if (["running", "at stop", "completed"].includes(normalized)) return styles.statusSuccess;
  if (normalized === "delayed") return styles.statusWarning;
  if (normalized === "cancelled") return styles.statusDanger;
  return styles.statusNeutral;
}

function WidgetHeading({ icon: Icon, title, to, action = "View all" }) {
  const headingId = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-heading`;
  return (
    <div className={styles.widgetHeading}>
      <h2 id={headingId}><Icon size={19} aria-hidden="true" />{title}</h2>
      {to && <Link to={to} className={styles.widgetLink}>{action}<ArrowRight size={15} aria-hidden="true" /></Link>}
    </div>
  );
}

function WidgetMessage({ loading, error, empty, children }) {
  if (loading) return <div className={styles.widgetLoading}><Spinner /></div>;
  if (error) return <ErrorBanner message={error} />;
  if (empty) return <Empty>{empty}</Empty>;
  return children;
}

function KpiCard({ label, value, note, icon: Icon, to, warning = false, loading }) {
  const content = (
    <>
      <span className={`${styles.kpiIcon} ${warning ? styles.kpiWarning : ""}`}><Icon size={21} aria-hidden="true" /></span>
      <span className={styles.kpiText}>
        <span className={styles.kpiLabel}>{label}</span>
        <strong>{loading ? "—" : value ?? "—"}</strong>
        <span className={styles.kpiNote}>{note}</span>
      </span>
      {to && <ArrowRight className={styles.kpiArrow} size={16} aria-hidden="true" />}
    </>
  );
  return to
    ? <Link to={to} className={`${styles.kpiCard} ${warning ? styles.kpiCardWarning : ""}`}>{content}</Link>
    : <div className={`${styles.kpiCard} ${warning ? styles.kpiCardWarning : ""}`}>{content}</div>;
}

function QuickLink({ label, to, icon: Icon }) {
  return (
    <Link to={to} className={styles.quickLink}>
      <Icon size={23} aria-hidden="true" />
      <span>{label}</span>
      <ArrowRight size={14} className={styles.quickArrow} aria-hidden="true" />
    </Link>
  );
}

export default function AdminDashboard() {
  const { user } = useAuth();
  const { features } = useFeatures();
  const location = useLocation();
  const [refreshKey, setRefreshKey] = useState(0);
  const routeEnabled = isFeatureEnabled(features, "route_enabled");
  const calendarEnabled = isFeatureEnabled(features, "examinations_enabled");

  const overview = useApi(
    () => reportsApi.schoolOverview(user?.schoolId),
    [user?.schoolId, refreshKey]
  );
  const students = useApi(() => peopleApi.listStudents(), [refreshKey]);
  const teachers = useApi(() => peopleApi.listTeachers(), [refreshKey]);
  const staff = useApi(() => peopleApi.listStaff(), [refreshKey]);
  const parents = useApi(() => peopleApi.listParents(), [refreshKey]);
  const classes = useApi(() => academicsApi.listClasses(), [refreshKey]);
  const leaves = useApi(() => leaveApi.listLeave(), [refreshKey]);
  const routes = useApi(
    () => routeEnabled ? transportApi.listRoutes() : Promise.resolve([]),
    [routeEnabled, refreshKey]
  );
  const vehicles = useApi(
    () => routeEnabled ? transportApi.listVehicles() : Promise.resolve([]),
    [routeEnabled, refreshKey]
  );
  const monitoring = useApi(
    () => {
      const date = localDateKey(new Date());
      return routeEnabled
        ? tripsApi.getVehicleMonitoring(date).then((rows) => ({ date, rows }))
        : Promise.resolve({ date, rows: [] });
    },
    [routeEnabled, refreshKey]
  );
  const { refetch: refetchMonitoring } = monitoring;
  useEffect(() => {
    if (!routeEnabled || monitoring.loading) return undefined;
    // Wait for the current request to settle before scheduling the next poll,
    // so a slow monitoring request is never superseded by a timer tick.
    const timer = window.setTimeout(() => {
      refetchMonitoring().catch(() => {});
    }, 30_000);
    return () => window.clearTimeout(timer);
  }, [routeEnabled, monitoring.loading, refetchMonitoring]);
  const holidays = useApi(() => academicsApi.listHolidays(), [refreshKey]);
  const academicEvents = useApi(
    () => calendarEnabled ? academicsApi.listAcademicEvents() : Promise.resolve([]),
    [calendarEnabled, refreshKey]
  );
  const broadcasts = useApi(() => communicationApi.listBroadcasts(), [refreshKey]);

  const studentRows = asRows(students.data);
  const teacherRows = asRows(teachers.data);
  const staffRows = asRows(staff.data);
  const parentRows = asRows(parents.data);
  const classRows = asRows(classes.data);
  const leaveRows = asRows(leaves.data);
  const rawRouteRows = asRows(routes.data);
  const todayKey = localDateKey(new Date());
  // Bind the live overlay to the date it was fetched for and drop it when the
  // monitoring request fails, so saved route statuses remain the fallback.
  const monitoringRows = !monitoring.error && monitoring.data?.date === todayKey
    ? asRows(monitoring.data?.rows)
    : [];
  // Overlay today's live trip runs onto the persisted route rows so a route
  // whose trip is in progress is reported as Running even if its stored
  // journey status has not been updated yet.
  const routeRows = mergeRouteStatuses(rawRouteRows, monitoringRows);
  const vehicleRows = asRows(vehicles.data);
  const pendingLeaves = leaveRows.filter((item) => item.status?.toLowerCase() === "pending");
  const transport = summarizeTransport(routeRows, vehicleRows);
  const enrollmentByClass = studentsByClass(studentRows, classRows);
  const maxEnrollment = Math.max(1, ...enrollmentByClass.map((item) => item.count));
  const events = upcomingSchoolEvents(
    asRows(holidays.data),
    asRows(academicEvents.data),
    new Date()
  );
  const announcementRows = [...asRows(broadcasts.data)]
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
    .slice(0, 3);

  const count = (reported, rows, activeOnly = false) => {
    if (reported != null) return reported;
    return activeOnly ? rows.filter((item) => item.is_active !== false).length : rows.length;
  };
  const kpis = [
    { label: "Students", value: count(overview.data?.students, studentRows), note: "Enrolled", icon: Users, to: "/admin/students", loading: overview.loading && students.loading },
    { label: "Teachers", value: count(overview.data?.teachers, teacherRows, true), note: "Active", icon: GraduationCap, to: "/admin/staff", loading: overview.loading && teachers.loading },
    { label: "Staff", value: count(overview.data?.staff, staffRows, true), note: "Active", icon: BriefcaseBusiness, to: "/admin/staff", loading: overview.loading && staff.loading },
    { label: "Parents", value: count(overview.data?.parents, parentRows), note: "Registered", icon: UserRound, to: "/admin/students", loading: overview.loading && parents.loading },
    { label: "Classes", value: count(overview.data?.classes, classRows, true), note: "Active", icon: BookOpen, to: "/admin/classes", loading: overview.loading && classes.loading },
    ...(routeEnabled ? [{
      label: "Active Routes",
      value: overview.data?.active_routes ?? (routes.loading ? null : transport.routes),
      note: "Routes",
      icon: Bus,
      to: "/admin/vehicle-monitoring",
      loading: overview.loading && routes.loading,
    }] : []),
    { label: "Pending Leave", value: overview.data?.pending_leave_requests ?? (leaves.loading ? null : pendingLeaves.length), note: "Awaiting review", icon: Clock3, to: "/admin/leave", warning: true, loading: overview.loading && leaves.loading },
  ];

  const activeTeachers = teacherRows.filter((person) => person.is_active !== false);
  const activeStaff = staffRows.filter((person) => person.is_active !== false);
  const studentsLoading = students.loading || classes.loading;
  const transportLoading = routeEnabled && (routes.loading || vehicles.loading);
  const monitoringPending = monitoring.loading && !monitoring.data;
  const pendingError = leaves.error;

  return (
    <AdminShell>
      <div className={styles.dashboard}>
        <header className={styles.header}>
          <div>
            <p className={styles.eyebrow}>School operations</p>
            <h1>School Dashboard</h1>
            <p className={styles.subtitle}>Overview of your school’s activities and operations.</p>
          </div>
          <div className={styles.headerActions}>
            <span className={styles.headerSchool}>{user?.schoolName || "School"}</span>
            <span className={styles.headerDate}><CalendarDays size={16} aria-hidden="true" />{new Date().toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</span>
            <button type="button" className={styles.refreshButton} onClick={() => setRefreshKey((key) => key + 1)}>
              <RefreshCw size={16} aria-hidden="true" />
              Refresh
            </button>
          </div>
        </header>

        {location.state?.accessDeniedFeature && (
          <ErrorBanner message="That feature is not enabled for this school. Ask your Master Admin to enable it from Feature Access." />
        )}

        {overview.error && <ErrorBanner message={`School totals could not be loaded: ${overview.error}`} />}

        <section className={styles.kpiGrid} aria-label="School summary">
          {kpis.map((item) => <KpiCard key={item.label} {...item} />)}
        </section>

        <section className={styles.quickPanel} aria-labelledby="quick-access-heading">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>Get things done</p>
              <h2 id="quick-access-heading">Quick Access</h2>
            </div>
            <LayoutDashboard size={20} aria-hidden="true" />
          </div>
          <div className={styles.quickGrid}>
            {QUICK_LINKS
              .filter((item) => !item.feature || isFeatureEnabled(features, item.feature))
              .map((item) => <QuickLink key={item.label} {...item} />)}
          </div>
        </section>

        <div className={styles.primaryGrid}>
          <section className={`${styles.panel} ${styles.analyticsPanel}`} aria-label="Enrollment by class">
            <WidgetHeading icon={ChartNoAxesColumnIncreasing} title="Enrollment by Class" />
            <p className={styles.panelDescription}>Current student roster grouped by active class.</p>
            <WidgetMessage loading={studentsLoading} error={students.error || classes.error} empty={!enrollmentByClass.length && "No class enrollment data is available."}>
              <div className={styles.enrollmentList}>
                {enrollmentByClass.map((item) => (
                  <div className={styles.enrollmentRow} key={item.id}>
                    <span className={styles.enrollmentName}>{item.name}</span>
                    <span className={styles.enrollmentTrack}><span style={{ width: `${(item.count / maxEnrollment) * 100}%` }} /></span>
                    <b>{item.count}</b>
                  </div>
                ))}
              </div>
            </WidgetMessage>
            <div className={styles.panelFooter}>
              <span><b>{students.loading ? "—" : studentRows.length}</b> students in roster</span>
              <Link to="/admin/students">Student directory <ArrowRight size={14} aria-hidden="true" /></Link>
            </div>
          </section>

          <section className={`${styles.panel} ${styles.transportPanel}`} aria-label="Transport overview">
            <WidgetHeading icon={Bus} title="Transport Overview" to={routeEnabled ? "/admin/vehicle-monitoring" : undefined} />
            {!routeEnabled ? (
              <div className={styles.featureNote}>Transport is not enabled for this school.</div>
            ) : (
              <>
                <WidgetMessage loading={transportLoading} error={routes.error || vehicles.error} empty={!routeRows.length && "No active routes are configured."}>
                  <>
                    {(monitoring.error || monitoringPending) && (
                      <p className={styles.transportNote} role="status">
                        {monitoring.error
                          ? "Live trip status is unavailable; showing saved route statuses."
                          : "Refreshing live trip statuses… Showing saved route statuses until live data arrives."}
                      </p>
                    )}
                    <div className={styles.transportMetrics}>
                      <TransportMetric icon={Bus} label="Vehicles" value={transport.vehicles} />
                      <TransportMetric icon={Users} label="Active routes" value={transport.routes} />
                      <TransportMetric icon={CheckCircle2} label="Running" value={transport.running} tone="success" />
                      <TransportMetric icon={CalendarDays} label="Scheduled" value={transport.scheduled} tone="info" />
                      <TransportMetric icon={Clock3} label="Delayed" value={transport.delayed} tone="warning" />
                    </div>
                    <div className={styles.tableHeading}>Route status</div>
                    <div className={styles.tableScroll}>
                      <table className={styles.routeTable}>
                        <thead><tr><th>Route</th><th>Vehicle</th><th>Pilot</th><th>Status</th></tr></thead>
                        <tbody>
                          {transport.recentRoutes.length ? transport.recentRoutes.map((route) => (
                            <tr key={route.route_id}>
                              <td>
                                <b>{route.name}</b>
                                {route.current_stop && <small>At {route.current_stop}</small>}
                              </td>
                              <td>{route.vehicle || "—"}</td>
                              <td>{route.driver_name || "Not assigned"}</td>
                              <td><span className={`${styles.statusBadge} ${statusStyle(route.status)}`}>{displayStatus(route.status)}</span></td>
                            </tr>
                          )) : <tr><td colSpan="4">No route activity is available.</td></tr>}
                        </tbody>
                      </table>
                    </div>
                  </>
                </WidgetMessage>
                <div className={styles.panelFooter}>
                  <span>{routeRows.length} active routes</span>
                  <Link to="/admin/vehicle-monitoring">View monitoring <ArrowRight size={14} aria-hidden="true" /></Link>
                </div>
              </>
            )}
          </section>
        </div>

        <div className={styles.activityGrid}>
          <section className={styles.panel} aria-label="Student activity">
            <WidgetHeading icon={Users} title="Student Activity" to="/admin/students" />
            <p className={styles.panelDescription}>Current roster and today’s attendance markers.</p>
            <WidgetMessage loading={students.loading} error={students.error} empty={!studentRows.length && "No students are enrolled yet."}>
              {classes.error && <ErrorBanner message={`Class names could not be loaded: ${classes.error}`} />}
              <div className={styles.listTable}>
                <div className={styles.listHeader}><span>Student</span><span>Class</span><span>Attendance</span></div>
                {studentRows.slice(0, 4).map((student) => (
                  <div className={styles.studentRow} key={student.student_id}>
                    <span className={styles.personCell}><span className={styles.avatar}><UserRound size={15} /></span><b>{student.name}</b></span>
                    <span>{student.class_name || classRows.find((schoolClass) => schoolClass.class_id === student.class_id)?.name || "Unassigned"}</span>
                    <span className={`${styles.attendanceTag} ${student.present_today ? styles.present : ""}`}>{student.present_today ? "Present" : "No mark"}</span>
                  </div>
                ))}
              </div>
            </WidgetMessage>
          </section>

          <section className={styles.panel} aria-label="Teacher and staff overview">
            <WidgetHeading icon={BriefcaseBusiness} title="Teacher & Staff Overview" to="/admin/staff" />
            <div className={styles.teamCounts}>
              <span><GraduationCap size={17} aria-hidden="true" /><b>{overview.data?.teachers ?? (teachers.loading ? "—" : activeTeachers.length)}</b> teachers</span>
              <span><BriefcaseBusiness size={17} aria-hidden="true" /><b>{overview.data?.staff ?? (staff.loading ? "—" : activeStaff.length)}</b> staff</span>
            </div>
            <WidgetMessage loading={teachers.loading || staff.loading} error={teachers.error && staff.error ? `${teachers.error}; ${staff.error}` : null} empty={!activeTeachers.length && !activeStaff.length && "No active team members found."}>
              {teachers.error && <ErrorBanner message={`Teachers could not be loaded: ${teachers.error}`} />}
              {staff.error && <ErrorBanner message={`Staff could not be loaded: ${staff.error}`} />}
              <div className={styles.teamList}>
                {activeTeachers.slice(0, 2).map((person) => <TeamPerson key={`teacher-${person.staff_id || person.teacher_id}`} person={person} kind="Teacher" />)}
                {activeStaff.filter((person) => person.person_type !== "teacher").slice(0, 2).map((person) => (
                  <TeamPerson key={`staff-${person.staff_id}`} person={person} kind={person.role_title || person.role || "Staff"} />
                ))}
              </div>
            </WidgetMessage>
          </section>

          <section className={styles.panel} aria-label="Pending leave requests">
            <WidgetHeading icon={Clock3} title="Pending Leave Requests" to="/admin/leave" />
            <WidgetMessage loading={leaves.loading} error={pendingError} empty={!pendingLeaves.length && "No requests are awaiting review."}>
              <div className={styles.compactList}>
                {pendingLeaves.slice(0, 4).map((leave) => (
                  <div className={styles.compactRow} key={leave.leave_id}>
                    <span className={styles.compactIcon}><Clock3 size={16} aria-hidden="true" /></span>
                    <span className={styles.compactMain}><b>{leave.requester_name}</b><small>{leave.requester_type} · {leave.from_date} – {leave.to_date}</small></span>
                    <span className={`${styles.statusBadge} ${styles.statusWarning}`}>Pending</span>
                  </div>
                ))}
              </div>
            </WidgetMessage>
          </section>

          <section className={styles.panel} aria-label="Recent announcements">
            <WidgetHeading icon={Megaphone} title="Recent Announcements" to="/admin/broadcast" />
            <WidgetMessage loading={broadcasts.loading} error={broadcasts.error} empty={!announcementRows.length && "No announcements have been posted."}>
              <div className={styles.compactList}>
                {announcementRows.map((item) => (
                  <div className={styles.announcementRow} key={item.broadcast_id}>
                    <span className={styles.announcementIcon}><Bell size={16} aria-hidden="true" /></span>
                    <span className={styles.compactMain}>
                      <b>{richTextToPlainText(item.message) || "Announcement"}</b>
                      <small>{item.scope === "school" ? "School-wide" : item.scope === "class" ? "Class announcement" : "Transport announcement"} · {dateTimeLabel(item.created_at)}</small>
                    </span>
                  </div>
                ))}
              </div>
            </WidgetMessage>
          </section>

          <section className={styles.panel} aria-label="Upcoming events">
            <WidgetHeading icon={CalendarDays} title="Upcoming Events" to="/admin/holidays" />
            <WidgetMessage loading={holidays.loading || (calendarEnabled && academicEvents.loading)} error={holidays.error || academicEvents.error} empty={!events.length && "No upcoming holidays or academic events."}>
              <div className={styles.eventList}>
                {events.map((event) => (
                  <div className={styles.eventRow} key={event.id}>
                    <span className={styles.eventDate}><b>{localDateLabel(event.date, { day: "numeric" })}</b><small>{localDateLabel(event.date, { month: "short" })}</small></span>
                    <span className={styles.compactMain}><b>{event.title}</b><small>{event.type}{event.endDate && event.endDate !== event.date ? ` · Through ${localDateLabel(event.endDate)}` : ""}</small></span>
                  </div>
                ))}
              </div>
            </WidgetMessage>
          </section>
        </div>

        <p className={styles.updatedAt}>
          <RefreshCw size={13} aria-hidden="true" />
          Numbers reflect saved school records. Select Refresh to reload dashboard data.
        </p>
      </div>
    </AdminShell>
  );
}

function TransportMetric({ icon: Icon, label, value, tone = "default" }) {
  const toneClass = styles[`metric_${tone}`] || "";
  return (
    <div className={`${styles.transportMetric} ${toneClass}`}>
      <Icon size={17} aria-hidden="true" />
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

function TeamPerson({ person, kind }) {
  return (
    <div className={styles.teamPerson}>
      <span className={styles.personAvatar}><UserRound size={16} aria-hidden="true" /></span>
      <span><b>{person.name}</b><small>{person.role_title || person.role || kind}</small></span>
    </div>
  );
}
