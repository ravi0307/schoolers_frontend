import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Bell,
  CalendarDays,
  CheckCircle2,
  Mail,
  Megaphone,
  Smartphone,
} from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import EmptyState from "../../components/ui/EmptyState";
import { ErrorBanner, Pill, Spinner } from "../../components/ui/Primitives";
import { useParentContext } from "../../context/ParentContext";
import { useApi } from "../../hooks/useApi";
import * as communicationApi from "../../api/communication";
import {
  buildParentQuery,
  categoryLabel,
  formatDateRange,
  formatDateTime,
  itemTone,
  plainText,
} from "../../utils/parentCommunication";
import comm from "../../components/parent/Communication.module.css";

const CHANNEL_CARDS = [
  {
    key: "in_app",
    icon: Bell,
    title: "In-App",
    available: true,
    detail: "Delivered to this notification inbox.",
  },
  {
    key: "email",
    icon: Mail,
    title: "Email",
    available: true,
    detail: "Sent to the address on your parent account.",
  },
  {
    key: "sms",
    icon: Smartphone,
    title: "SMS",
    available: false,
    detail: "Not connected: the school has not configured an SMS provider.",
  },
  {
    key: "push",
    icon: Bell,
    title: "Push",
    available: false,
    detail: "Not connected: the parent app has no push provider enabled.",
  },
];

function StatCard({ icon: Icon, label, value, to }) {
  const content = (
    <>
      <span className={comm.statIcon} aria-hidden="true"><Icon /></span>
      <span className={comm.statCopy}>
        <b className={comm.statValue}>{value}</b>
        <span className={comm.statLabel}>{label}</span>
      </span>
      <ArrowRight className={comm.statArrow} aria-hidden="true" />
    </>
  );
  return to ? (
    <Link to={to} className={comm.statCard}>{content}</Link>
  ) : (
    <div className={comm.statCard}>{content}</div>
  );
}

export default function ParentCommunicationOverview() {
  const navigate = useNavigate();
  const { selectedChildId } = useParentContext();
  const query = useMemo(
    () => buildParentQuery({ page: 1, page_size: 6 }, selectedChildId),
    [selectedChildId],
  );
  const eventQuery = useMemo(
    () => buildParentQuery({ limit: 6 }, selectedChildId),
    [selectedChildId],
  );

  const {
    data: summary,
    loading: summaryLoading,
    error: summaryError,
  } = useApi(() => communicationApi.parentCommunicationSummary(query), [query]);
  const {
    data: feed,
    loading: feedLoading,
    error: feedError,
  } = useApi(() => communicationApi.parentCommunicationFeed(query), [query]);
  const {
    data: events,
    loading: eventsLoading,
    error: eventsError,
  } = useApi(() => communicationApi.parentEvents(eventQuery), [eventQuery]);

  const feedItems = feed?.items || [];
  const eventItems = events?.items || [];

  return (
    <main className={comm.page}>
      <PageHeader
        title="Communication"
        subtitle="Everything your school has shared with you, in one place."
        action={
          <div className={comm.headerActions}>
            <Button variant="outline" onClick={() => navigate("/parent/notification-preferences")}>
              Preferences
            </Button>
            <Link to="/parent/notifications" className={comm.headerLink}>
              Open notifications
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        }
      />

      {summaryError && <ErrorBanner message={summaryError} />}
      {summaryLoading ? (
        <Spinner label="Loading communication summary" />
      ) : (
        <section className={comm.statGrid} aria-label="Communication summary">
          <StatCard icon={Megaphone} label="Announcements" value={summary?.total_announcements ?? 0} to="/parent/announcements" />
          <StatCard icon={Bell} label="Unread notifications" value={summary?.unread_notifications ?? 0} to="/parent/notifications" />
          <StatCard icon={CheckCircle2} label="Important updates" value={summary?.important_updates ?? 0} to="/parent/announcements" />
          <StatCard icon={CalendarDays} label="Upcoming events" value={summary?.upcoming_events ?? 0} />
        </section>
      )}

      <div className={comm.overviewGrid}>
        <section className={comm.overviewColumn}>
          <Card>
            <div className={comm.sectionHead}>
              <h2 className={comm.sectionTitle}>Recent activity</h2>
              <Link to="/parent/announcements" className={comm.sectionLink}>
                All announcements <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
            {feedError ? (
              <ErrorBanner message={feedError} />
            ) : feedLoading ? (
              <Spinner label="Loading recent activity" />
            ) : feedItems.length === 0 ? (
              <EmptyState>Nothing has been shared with you yet.</EmptyState>
            ) : (
              <ul className={comm.activityList}>
                {feedItems.map((item) => (
                  <li key={`${item.type}-${item.id}`} className={comm.activityItem}>
                    <Link
                      to={item.type === "notification" ? "/parent/notifications" : "/parent/announcements"}
                      className={comm.activityLink}
                    >
                      <span className={comm.itemIcon} aria-hidden="true">
                        {item.type === "notification" ? <Bell /> : <Megaphone />}
                      </span>
                      <span className={comm.itemBody}>
                        <span className={comm.itemTitleRow}>
                          <b className={comm.itemTitle}>{item.title}</b>
                          <Pill tone={itemTone(item)}>{categoryLabel(item.category)}</Pill>
                        </span>
                        <span className={comm.itemDescription}>{plainText(item.description)}</span>
                        <span className={comm.itemMeta}>
                          {item.sender || "School"} · {formatDateTime(item.created_at)}
                          {item.child_name ? ` · ${item.child_name}` : ""}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>

        <section className={comm.overviewColumn}>
          <Card>
            <div className={comm.sectionHead}>
              <h2 className={comm.sectionTitle}>Upcoming events</h2>
            </div>
            {eventsError ? (
              <ErrorBanner message={eventsError} />
            ) : eventsLoading ? (
              <Spinner label="Loading upcoming events" />
            ) : eventItems.length === 0 ? (
              <EmptyState>No upcoming events have been published.</EmptyState>
            ) : (
              <ul className={comm.eventList}>
                {eventItems.map((event) => (
                  <li key={`${event.source}-${event.id}`} className={comm.eventItem}>
                    <span className={comm.eventDate} aria-hidden="true">
                      <CalendarDays />
                    </span>
                    <span className={comm.itemBody}>
                      <b className={comm.eventTitle}>{event.title}</b>
                      <span className={comm.itemMeta}>{formatDateRange(event.start_date, event.end_date)}</span>
                      {event.description && (
                        <span className={comm.itemDescription}>{plainText(event.description)}</span>
                      )}
                    </span>
                    <Pill tone="info">{event.event_type}</Pill>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className={comm.channelsCard}>
            <div className={comm.sectionHead}>
              <h2 className={comm.sectionTitle}>Delivery channels</h2>
              <Link to="/parent/notification-preferences" className={comm.sectionLink}>
                Manage <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
            <ul className={comm.channelList}>
              {CHANNEL_CARDS.map((channel) => (
                <li key={channel.key} className={comm.channelRow}>
                  <channel.icon className={comm.channelIcon} aria-hidden="true" />
                  <span className={comm.itemBody}>
                    <b>{channel.title}</b>
                    <small>{channel.detail}</small>
                  </span>
                  <Pill tone={channel.available ? "ok" : "mute"}>
                    {channel.available ? "Available" : "Unavailable"}
                  </Pill>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      </div>
    </main>
  );
}
