import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Bell,
  Bus,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileText,
  House,
  Image as ImageIcon,
  Megaphone,
  Trophy,
} from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import EmptyState from "../../components/ui/EmptyState";
import { ErrorBanner, Pill, Spinner, initials } from "../../components/ui/Primitives";
import { useParentContext } from "../../context/ParentContext";
import { useApi } from "../../hooks/useApi";
import * as communicationApi from "../../api/communication";
import * as academicsApi from "../../api/academics";
import * as timetableApi from "../../api/timetable";
import * as attendanceApi from "../../api/attendance";
import * as marksApi from "../../api/marks";
import * as leaveApi from "../../api/leave";
import * as transportApi from "../../api/transport";
import { resolveMediaUrl } from "../../api/client";
import {
  academicPerformance,
  announcementView,
  attendanceOverview,
  formatDashboardDate,
  formatRelativeTime,
  greetingFor,
  leaveOverview,
  localDateKey,
  nextClass,
  pickdropStopText,
  todaySchedule,
  transportStatus,
} from "../../utils/parentDashboard";
import styles from "./ParentHome.module.css";

const LOADING = "Loading…";

const TONE_CLASS = {
  ok: styles.toneOk,
  warn: styles.toneWarn,
  mute: styles.toneMute,
  info: styles.toneInfo,
};

const ICON_TONE_CLASS = {
  ok: styles.iconOk,
  warn: styles.iconWarn,
  mute: styles.iconMute,
  info: styles.iconInfo,
};

const BAR_TONE_CLASS = [styles.barTone0, styles.barTone1, styles.barTone2];

const PERIOD_TONE_CLASS = [styles.periodTone0, styles.periodTone1, styles.periodTone2];

const ANNOUNCEMENT_ICON = [Megaphone, CalendarDays, Trophy];

const ANNOUNCEMENT_TONE_CLASS = [
  styles.announcementTone0,
  styles.announcementTone1,
  styles.announcementTone2,
];

const NOTIFICATION_ICON = {
  check: CheckCircle2,
  alert: AlertCircle,
  image: ImageIcon,
};

const NOTIFICATION_TONE_CLASS = {
  ok: styles.notifOk,
  danger: styles.notifDanger,
  info: styles.notifInfo,
};

function PanelHead({ icon: Icon, title, to, linkLabel = "View All", onToggle, expanded, count = 0 }) {
  return (
    <div className={styles.panelHead}>
      <h2 className={styles.panelTitle}>
        <Icon aria-hidden="true" className={styles.panelIcon} />
        {title}
      </h2>
      {to ? (
        <Link to={to} className={styles.panelLink}>
          {linkLabel}
          <ArrowRight aria-hidden="true" />
        </Link>
      ) : count > 3 ? (
        <button
          type="button"
          className={styles.panelLink}
          onClick={onToggle}
          aria-expanded={expanded}
        >
          {expanded ? "Show less" : "View All"}
          <ArrowRight aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

function StatusCard({ to, icon: Icon, title, value, detail, tone = "mute", iconTone }) {
  return (
    <Link to={to} className={styles.statusCard}>
      <span className={`${styles.statusIcon} ${ICON_TONE_CLASS[iconTone || tone] || ""}`.trim()}>
        <Icon aria-hidden="true" />
      </span>
      <span className={styles.statusBody}>
        <span className={styles.statusLabel}>{title}</span>
        <span className={styles.statusValueRow}>
          <span className={styles.statusValue}>{value}</span>
          <span className={`${styles.statusDot} ${TONE_CLASS[tone] || ""}`.trim()} aria-hidden="true" />
        </span>
        {detail && <span className={styles.statusDetail}>{detail}</span>}
      </span>
    </Link>
  );
}

function PanelError({ message, onRetry, retryLabel }) {
  return (
    <>
      <ErrorBanner message={message} />
      <Button variant="outline" onClick={onRetry}>{retryLabel}</Button>
    </>
  );
}

export default function ParentHome() {
  const { selectedChild } = useParentContext();
  const [now, setNow] = useState(() => new Date());
  const todayKey = localDateKey(now);
  const [showAllAnnouncements, setShowAllAnnouncements] = useState(false);
  const [showAllNotifications, setShowAllNotifications] = useState(false);

  useEffect(() => {
    let timeout;
    function tick() {
      const current = new Date();
      setNow(current);
      timeout = window.setTimeout(tick, 60_000 - (current.getTime() % 60_000));
    }
    tick();
    return () => window.clearTimeout(timeout);
  }, []);

  const {
    data: announcementFeed,
    loading: announcementsLoading,
    error: announcementsError,
  } = useApi(
    () =>
      communicationApi.parentAnnouncements({
        page: 1,
        page_size: 12,
        ...(selectedChild?.student_id
          ? { student_id: selectedChild.student_id }
          : {}),
      }),
    [selectedChild?.student_id]
  );
  const {
    data: notificationFeed,
    loading: notificationFeedLoading,
    error: notificationFeedError,
  } = useApi(
    () =>
      communicationApi.parentNotifications({
        page: 1,
        page_size: 12,
        ...(selectedChild?.student_id
          ? { student_id: selectedChild.student_id }
          : {}),
      }),
    [selectedChild?.student_id]
  );

  const {
    data: timetableResult,
    loading: timetableFetching,
    error: timetableError,
  } = useApi(
    async () =>
      selectedChild
        ? {
            classId: selectedChild.class_id,
            date: todayKey,
            day: await timetableApi.classTimetableDay(selectedChild.class_id, todayKey),
          }
        : null,
    [selectedChild?.class_id, todayKey]
  );
  const currentTimetable =
    timetableResult?.classId === selectedChild?.class_id && timetableResult?.date === todayKey;
  const day = currentTimetable ? timetableResult.day : null;
  const timetableLoading = timetableFetching || (!currentTimetable && !timetableError);

  const { data: subjects } = useApi(() => academicsApi.listSubjects(), []);
  const { data: periods } = useApi(() => academicsApi.listPeriods(), []);

  const {
    data: attendance,
    loading: attendanceLoading,
  } = useApi(
    () =>
      selectedChild ? attendanceApi.getAttendance(selectedChild.student_id) : Promise.resolve([]),
    [selectedChild?.student_id]
  );

  const {
    data: marksResult,
    loading: marksLoading,
    error: marksError,
    refetch: refetchMarks,
  } = useApi(
    async () =>
      selectedChild
        ? {
            studentId: selectedChild.student_id,
            rows: await marksApi.studentMarks(selectedChild.student_id),
          }
        : null,
    [selectedChild?.student_id]
  );
  const currentMarks = marksResult != null && marksResult.studentId === selectedChild?.student_id;
  const marks = currentMarks ? marksResult.rows : null;

  const {
    data: leaves,
    loading: leaveLoading,
    error: leaveError,
    refetch: refetchLeave,
  } = useApi(() => leaveApi.listMine(), []);
  const {
    data: pickdrop,
    loading: pickdropLoading,
    error: pickdropError,
    refetch: refetchPickdrop,
  } = useApi(() => transportApi.getMyPickdropStatus(), []);

  const subjectNames = useMemo(
    () => new Map((subjects || []).map((item) => [String(item.subject_id), item.name])),
    [subjects]
  );
  const periodById = useMemo(
    () => new Map((periods || []).map((item) => [String(item.period_id), item])),
    [periods]
  );
  const schedule = useMemo(
    () => todaySchedule(day, subjectNames, periodById),
    [day, subjectNames, periodById]
  );
  const upcoming = useMemo(() => nextClass(schedule, now), [schedule, now]);
  const attendanceSummary = useMemo(
    () => attendanceOverview(attendance, selectedChild, now),
    [attendance, selectedChild, now]
  );
  const performance = useMemo(
    () => academicPerformance(marks, subjectNames),
    [marks, subjectNames]
  );
  const leaveSummary = useMemo(
    () => leaveOverview(leaves, selectedChild?.name),
    [leaves, selectedChild?.name]
  );
  const announcements = useMemo(
    () =>
      (announcementFeed?.items || []).map((item) =>
        announcementView({
          broadcast_id: item.broadcast_id,
          title: item.title,
          description: item.description,
          message: item.description || item.title,
          scope: item.scope,
          created_at: item.published_at,
          sender_name: item.publisher,
        }),
      ),
    [announcementFeed]
  );
  const notifications = useMemo(
    () =>
      (notificationFeed?.items || []).map((item) => ({
        id: `notification-${item.notification_id}`,
        title: item.title,
        detail: item.message,
        at: item.created_at,
        tone: item.priority === "urgent" ? "danger" : "info",
        icon: item.category === "gallery" ? "image" : "alert",
        to: item.deep_link || "/parent/notifications",
        timeLabel: formatRelativeTime(item.created_at, now),
      })),
    [notificationFeed, now]
  );

  if (!selectedChild) return <Spinner label="Loading your dashboard" />;

  const firstName = selectedChild.name?.split(" ")[0] || selectedChild.name;
  const photo = selectedChild.photo_url ? resolveMediaUrl(selectedChild.photo_url) : "";

  const attendanceTone =
    attendanceSummary.today === "Present"
      ? "ok"
      : attendanceSummary.today === "Absent"
        ? "warn"
        : "mute";
  const attendanceValue = attendanceLoading
    ? LOADING
    : attendanceSummary.today || "Not marked";

  const pickdropRow = pickdrop
    ? pickdrop.find((row) => row.student_id === selectedChild.student_id)
    : null;
  const transport = transportStatus(pickdropRow);
  const transportValue = pickdropLoading ? LOADING : pickdropError ? "Unavailable" : transport.label;
  const transportDetail =
    !pickdropLoading && !pickdropError && pickdropRow ? pickdropStopText(pickdropRow, now) : "";
  const transportCard = (
    <StatusCard
      to="/parent/vehicle-status"
      icon={Bus}
      title="Transport Status"
      value={transportValue}
      detail={transportDetail}
      tone={pickdropError ? "mute" : transport.tone}
      iconTone="warn"
    />
  );

  const nextValue = timetableLoading
    ? LOADING
    : upcoming
      ? upcoming.subject
      : day?.is_holiday
        ? day.holiday_name || "Holiday"
        : schedule.length
          ? "No more classes"
          : "No classes today";
  const nextDetail = !timetableLoading && upcoming ? upcoming.startLabel : "";
  const nextTone = upcoming ? "info" : "mute";

  const pendingCount = leaveSummary.pendingCount;
  const leaveButtonLabel = pendingCount > 0 ? "Track Request" : "Request Leave";

  const visibleAnnouncements = showAllAnnouncements
    ? announcements
    : announcements.slice(0, 3);
  const visibleNotifications = showAllNotifications
    ? notifications
    : notifications.slice(0, 3);

  return (
    <div className={styles.page}>
      <PageHeader
        className={styles.pageHeader}
        title="Home"
        subtitle="Welcome back! Here's what's happening at school."
        icon={<House aria-hidden="true" />}
        action={
          <span className={styles.dateChip}>
            <CalendarDays aria-hidden="true" />
            {formatDashboardDate(now)}
          </span>
        }
      />

      <div className={styles.heroRow}>
        <section className={styles.welcome}>
          <div className={styles.welcomeMedia}>
            {photo ? (
              <img src={photo} alt="" className={styles.welcomePhoto} loading="lazy" />
            ) : (
              <span className={styles.welcomeMonogram} aria-hidden="true">
                {initials(selectedChild.name)}
              </span>
            )}
          </div>
          <div className={styles.welcomeCopy}>
            <p className={styles.welcomeGreeting}>{greetingFor(now)},</p>
            <h2 className={styles.welcomeName}>{firstName}!</h2>
            <p className={styles.welcomeNote}>Have a great day at school.</p>
          </div>
        </section>

        <div className={styles.statusRow}>
          <StatusCard
            to="/parent/attendance"
            icon={CheckCircle2}
            title="Today's Attendance"
            value={attendanceValue}
            detail={attendanceSummary.total ? `${attendanceSummary.percent}% this year` : ""}
            tone={attendanceTone}
            iconTone="info"
          />
          {pickdropError ? (
            <div>
              {transportCard}
              <PanelError message={pickdropError} onRetry={refetchPickdrop} retryLabel="Retry transport" />
            </div>
          ) : transportCard}
          <StatusCard
            to="/parent/timetable"
            icon={Clock3}
            title="Next Class"
            value={nextValue}
            detail={nextDetail}
            tone={nextTone}
            iconTone="info"
          />
        </div>
      </div>

      <div className={styles.midRow}>
        <Card className={styles.panel}>
          <PanelHead icon={CalendarDays} title="Today's Timetable" to="/parent/timetable" />
          {timetableLoading ? (
            <Spinner label="Loading timetable" />
          ) : timetableError ? (
            <ErrorBanner message={timetableError} />
          ) : schedule.length === 0 ? (
            <EmptyState>
              {day?.is_holiday
                ? day.holiday_name || "No classes today."
                : "No timetable has been published for this class yet."}
            </EmptyState>
          ) : (
            <ol className={styles.periodList}>
              {schedule.slice(0, 3).map((row, index) => (
                <li key={row.id} className={styles.periodRow}>
                  <span
                    className={`${styles.periodNumber} ${PERIOD_TONE_CLASS[index % 3]}`.trim()}
                  >
                    {row.number}
                  </span>
                  <span className={styles.periodSubject}>{row.subject}</span>
                  <span className={styles.periodTime}>{row.timeLabel || "Time not set"}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>

        <Card className={styles.panel}>
          <PanelHead
            icon={Trophy}
            title="Latest Academic Performance"
            to="/parent/report"
            linkLabel="View Report"
          />
          {marksLoading || (!currentMarks && !marksError) ? (
            <Spinner label="Loading performance" />
          ) : marksError ? (
            <PanelError message={marksError} onRetry={refetchMarks} retryLabel="Retry marks" />
          ) : !performance.scored ? (
            <EmptyState>No marks have been published yet.</EmptyState>
          ) : (
            <div className={styles.performanceBody}>
              <div className={styles.donutWrap}>
                <svg
                  viewBox="0 0 36 36"
                  className={styles.donut}
                  role="img"
                  aria-label={`Overall ${performance.overall}%`}
                >
                  <circle
                    className={styles.donutTrack}
                    cx="18"
                    cy="18"
                    r="15.9155"
                    fill="none"
                  />
                  <circle
                    className={styles.donutValue}
                    cx="18"
                    cy="18"
                    r="15.9155"
                    fill="none"
                    pathLength="100"
                    strokeDasharray={`${performance.overall} ${100 - performance.overall}`}
                    strokeDashoffset="25"
                  />
                </svg>
                <span className={styles.donutLabel}>
                  <b>{performance.overall}%</b>
                  <small>Overall</small>
                </span>
              </div>
              <ul className={styles.subjectList}>
                {performance.subjects.slice(0, 3).map((subject, index) => (
                  <li key={subject.name} className={styles.subjectRow}>
                    <div className={styles.subjectHead}>
                      <span>{subject.name}</span>
                      <b>{subject.percent}%</b>
                    </div>
                    <progress
                      className={`${styles.subjectBar} ${BAR_TONE_CLASS[index % 3]}`.trim()}
                      value={subject.percent}
                      max="100"
                      aria-label={`${subject.name} ${subject.percent}%`}
                    >
                      {subject.percent}%
                    </progress>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!marksLoading && !marksError && performance.term && (
            <p className={styles.panelNote}>{performance.term}</p>
          )}
        </Card>

        <Card className={styles.panel}>
          <PanelHead icon={FileText} title="Pending Leave Requests" to="/parent/leave" />
          {leaveLoading ? (
            <Spinner label="Loading leave requests" />
          ) : leaveError ? (
            <PanelError message={leaveError} onRetry={refetchLeave} retryLabel="Retry leave requests" />
          ) : (
            <div className={styles.leaveBody}>
              <span className={styles.leaveArt} aria-hidden="true">
                <CalendarClock />
              </span>
              <div className={styles.leaveCount}>
                <b>{pendingCount}</b>
              </div>
              <span className={styles.leaveLabel}>
                {pendingCount === 1 ? "Request Pending" : "Requests Pending"}
              </span>
              <Link to="/parent/leave" className={styles.trackButton}>
                {leaveButtonLabel}
              </Link>
              {leaveSummary.total > 0 && (
                <p className={styles.panelNote}>
                  {leaveSummary.total} request{leaveSummary.total === 1 ? "" : "s"} submitted
                </p>
              )}
            </div>
          )}
        </Card>
      </div>

      <div className={styles.bottomRow}>
        <Card className={styles.panel}>
          <PanelHead
            icon={Megaphone}
            title="School Announcements"
            count={announcements.length}
            expanded={showAllAnnouncements}
            onToggle={() => setShowAllAnnouncements((value) => !value)}
          />
          {announcementsLoading ? (
            <Spinner label="Loading announcements" />
          ) : announcementsError ? (
            <ErrorBanner message={announcementsError} />
          ) : announcements.length === 0 ? (
            <EmptyState>No announcements have been published yet.</EmptyState>
          ) : (
            <ul className={styles.announcementList}>
              {visibleAnnouncements.map((item, index) => {
                const Icon = ANNOUNCEMENT_ICON[index % ANNOUNCEMENT_ICON.length];
                return (
                  <li key={item.id} className={styles.announcementRow}>
                    <span
                      className={`${styles.announcementIcon} ${ANNOUNCEMENT_TONE_CLASS[index % 3]}`.trim()}
                      aria-hidden="true"
                    >
                      <Icon />
                    </span>
                    <span className={styles.announcementCopy}>
                      <b>{item.title}</b>
                      {item.body && <small>{item.body}</small>}
                    </span>
                    <span className={styles.announcementMeta}>
                      <Pill tone={item.tone}>{item.category}</Pill>
                      <time className={styles.announcementDate} dateTime={item.date || undefined}>
                        {item.dateLabel}
                      </time>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card className={styles.panel} id="recent-notifications">
          <PanelHead
            icon={Bell}
            title="Recent Notifications"
            count={notifications.length}
            expanded={showAllNotifications}
            onToggle={() => setShowAllNotifications((value) => !value)}
          />
          {notificationFeedLoading ? (
            <Spinner label="Loading notifications" />
          ) : notificationFeedError ? (
            <ErrorBanner message={notificationFeedError} />
          ) : notifications.length === 0 ? (
            <EmptyState>No new notifications.</EmptyState>
          ) : (
            <ul className={styles.notificationList}>
              {visibleNotifications.map((event) => {
                const Icon = NOTIFICATION_ICON[event.icon] || AlertCircle;
                return (
                  <li key={event.id} className={styles.notificationRow}>
                    <Link to={event.to} className={styles.notificationLink}>
                      <span
                        className={`${styles.notificationIcon} ${NOTIFICATION_TONE_CLASS[event.tone] || ""}`.trim()}
                        aria-hidden="true"
                      >
                        <Icon />
                      </span>
                      <span className={styles.notificationCopy}>
                        <b>{event.title}</b>
                        {event.detail && <small>{event.detail}</small>}
                      </span>
                      <time className={styles.notificationTime} dateTime={event.at || undefined}>
                        {event.timeLabel}
                      </time>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
