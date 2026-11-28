import { useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Bell,
  CalendarDays,
  Mail,
  Megaphone,
  Search,
} from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Input from "../../components/ui/Input";
import EmptyState from "../../components/ui/EmptyState";
import { ErrorBanner, Pill, Spinner } from "../../components/ui/Primitives";
import { useParentContext } from "../../context/ParentContext";
import { useParentCommunication } from "../../context/ParentCommunicationContext";
import { useToast } from "../../context/ToastContext";
import { useApi } from "../../hooks/useApi";
import * as communicationApi from "../../api/communication";
import { apiErrorMessage } from "../../api/client";
import {
  buildParentQuery,
  categoryLabel,
  formatDateRange,
  formatDateTime,
  itemTone,
  plainText,
} from "../../utils/parentCommunication";
import comm from "../../components/parent/Communication.module.css";

const TABS = [
  { key: "all", label: "All" },
  { key: "announcements", label: "Announcements" },
  { key: "notifications", label: "Notifications" },
  { key: "important", label: "Important" },
];

// Availability comes from the preferences API; this list only supplies the
// icon, name and a neutral description for channels the school has enabled.
const CHANNEL_CARDS = [
  {
    key: "in_app",
    icon: Bell,
    title: "In-App",
    detail: "Delivered to this notification inbox.",
  },
  {
    key: "email",
    icon: Mail,
    title: "Email",
    detail: "Sent to the address on your parent account.",
  },
  {
    key: "sms",
    icon: Bell,
    title: "SMS",
    detail: "Text messages to the number on your parent account.",
  },
  {
    key: "push",
    icon: Bell,
    title: "Push",
    detail: "Alerts on the school mobile app.",
  },
];

function StatCard({ icon: Icon, label, value, to, tone }) {
  const content = (
    <>
      <span
        className={`${comm.statIcon} ${tone ? comm[`icon-${tone}`] : ""}`.trim()}
        aria-hidden="true"
      >
        <Icon />
      </span>
      <span className={comm.statCopy}>
        <b className={comm.statValue}>{value}</b>
        <span className={comm.statLabel}>{label}</span>
      </span>
      <ArrowRight className={comm.statArrow} aria-hidden="true" />
    </>
  );
  return to ? (
    <Link to={to} className={comm.statCard}>
      {content}
    </Link>
  ) : (
    <div className={comm.statCard}>{content}</div>
  );
}

export default function ParentCommunicationOverview() {
  const navigate = useNavigate();
  const toast = useToast();
  const { selectedChildId } = useParentContext();
  const [activeTab, setActiveTab] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [marking, setMarking] = useState(false);
  const tabRefs = useRef({});
  const { refreshUnreadCount, communicationVersion } = useParentCommunication();

  // Summary counts describe the selected child, not the active feed tab or
  // search term, so they must not reuse the feed query.
  const childQuery = useMemo(
    () => buildParentQuery({}, selectedChildId),
    [selectedChildId],
  );

  function handleTabKeyDown(event, index) {
    let nextIndex;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % TABS.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = TABS.length - 1;
    else return;
    event.preventDefault();
    const nextTab = TABS[nextIndex];
    setActiveTab(nextTab.key);
    tabRefs.current[nextTab.key]?.focus();
  }

  // Feed filters are sent to the server. No records are fabricated or filtered
  // in the browser: each tab is a scoped query against the parent feed API.
  const query = useMemo(() => {
    const filters = { page: 1, page_size: 6 };
    if (search) filters.search = search;
    if (activeTab === "announcements") filters.type = "announcement";
    if (activeTab === "notifications") filters.type = "notification";
    if (activeTab === "important") filters.important_only = true;
    return buildParentQuery(filters, selectedChildId);
  }, [activeTab, search, selectedChildId]);
  const eventQuery = useMemo(
    () => buildParentQuery({ limit: 6 }, selectedChildId),
    [selectedChildId],
  );
  const importantQuery = useMemo(
    () => buildParentQuery({ page: 1, page_size: 3, important_only: true }, selectedChildId),
    [selectedChildId],
  );

  const {
    data: summary,
    loading: summaryLoading,
    error: summaryError,
    refetch: refetchSummary,
  } = useApi(() => communicationApi.parentCommunicationSummary(childQuery), [childQuery, communicationVersion]);
  const {
    data: feed,
    loading: feedLoading,
    error: feedError,
    refetch: refetchFeed,
  } = useApi(() => communicationApi.parentCommunicationFeed(query), [query, communicationVersion]);
  const {
    data: events,
    loading: eventsLoading,
    error: eventsError,
  } = useApi(() => communicationApi.parentEvents(eventQuery), [eventQuery]);
  const {
    data: important,
    loading: importantLoading,
    error: importantError,
    refetch: refetchImportant,
  } = useApi(() => communicationApi.parentCommunicationFeed(importantQuery), [importantQuery, communicationVersion]);
  const {
    data: preferences,
    error: preferencesError,
  } = useApi(() => communicationApi.parentNotificationPreferences(), []);

  const feedItems = feed?.items || [];
  const eventItems = events?.items || [];
  const importantItems = important?.items || [];

  async function markAllRead() {
    setMarking(true);
    try {
      const outcome = await communicationApi.markAllParentNotificationsRead(childQuery);
      toast(
        `Marked ${outcome?.updated ?? 0} notification${outcome?.updated === 1 ? "" : "s"} as read`,
      );
      refetchSummary();
      refetchFeed();
      refetchImportant();
      refreshUnreadCount();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setMarking(false);
    }
  }

  return (
    <main className={comm.page}>
      <PageHeader
        title="Communication"
        subtitle="Stay connected with your child's school and never miss an important update."
        action={
          <div className={comm.headerActions}>
            <Button
              variant="outline"
              onClick={() => navigate("/parent/notification-preferences")}
            >
              Preferences
            </Button>
            <Button variant="outline" loading={marking} onClick={markAllRead}>
              Mark all as read
            </Button>
          </div>
        }
      />

      {summaryError && <ErrorBanner message={summaryError} />}
      {summaryLoading ? (
        <Spinner label="Loading communication summary" />
      ) : (
        <section className={comm.statGrid} aria-label="Communication summary">
          <StatCard
            icon={Megaphone}
            label="Total Announcements"
            value={summary?.total_announcements ?? 0}
            to="/parent/announcements"
            tone="blue"
          />
          <StatCard
            icon={Bell}
            label="Unread Notifications"
            value={summary?.unread_notifications ?? 0}
            to="/parent/notifications"
            tone="green"
          />
          <StatCard
            icon={AlertCircle}
            label="Important Updates"
            value={summary?.important_updates ?? 0}
            to="/parent/announcements"
            tone="amber"
          />
          <StatCard
            icon={CalendarDays}
            label="Upcoming Events"
            value={summary?.upcoming_events ?? 0}
            tone="purple"
          />
        </section>
      )}

      <div className={comm.overviewGrid}>
        <section className={comm.overviewColumn}>
          <Card>
            <div className={comm.sectionHead}>
              <h2 className={comm.sectionTitle}>Communication feed</h2>
              <Link to="/parent/announcements" className={comm.sectionLink}>
                All announcements <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
            <div className={comm.tabs} role="tablist" aria-label="Communication feed">
              {TABS.map((tab, index) => (
                <button
                  key={tab.key}
                  ref={(node) => {
                    tabRefs.current[tab.key] = node;
                  }}
                  id={`communication-tab-${tab.key}`}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.key}
                  aria-controls="communication-feed-panel"
                  tabIndex={activeTab === tab.key ? 0 : -1}
                  className={activeTab === tab.key ? comm.activeTab : comm.tab}
                  onClick={() => setActiveTab(tab.key)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div
              id="communication-feed-panel"
              role="tabpanel"
              aria-labelledby={`communication-tab-${activeTab}`}
            >
            <form
              className={comm.feedSearch}
              onSubmit={(event) => {
                event.preventDefault();
                setSearch(searchInput.trim());
              }}
            >
              <label className={comm.srOnly} htmlFor="communication-search">
                Search communication
              </label>
              <Input
                id="communication-search"
                value={searchInput}
                placeholder="Search announcements and notifications"
                onChange={(event) => setSearchInput(event.target.value)}
              />
              <Button type="submit" variant="outline" aria-label="Apply search">
                <Search size={16} aria-hidden="true" />
              </Button>
            </form>
            {feedError ? (
              <ErrorBanner message={feedError} />
            ) : feedLoading ? (
              <Spinner label="Loading communication feed" />
            ) : feedItems.length === 0 ? (
              <EmptyState>Nothing has been shared with you yet.</EmptyState>
            ) : (
              <ul className={comm.activityList}>
                {feedItems.map((item) => (
                  <li key={`${item.type}-${item.id}`} className={comm.activityItem}>
                    <Link
                      to={
                        item.type === "notification"
                          ? "/parent/notifications"
                          : "/parent/announcements"
                      }
                      state={{ openId: item.id }}
                      className={comm.activityLink}
                    >
                      <span className={comm.itemIcon} aria-hidden="true">
                        {item.type === "notification" ? <Bell /> : <Megaphone />}
                      </span>
                      <span className={comm.itemBody}>
                        <span className={comm.itemTitleRow}>
                          <b className={comm.itemTitle}>{item.title}</b>
                          <Pill tone={itemTone(item)}>{categoryLabel(item.category)}</Pill>
                          {!item.read && <Pill tone="info">Unread</Pill>}
                        </span>
                        <span className={comm.itemDescription}>
                          {plainText(item.description)}
                        </span>
                        <span className={comm.itemMeta}>
                          {item.sender || "School"} · {formatDateTime(item.created_at)}
                          {item.child_name ? ` · ${item.child_name}` : ""}
                          {item.attachment_indicator ? " · Attachment" : ""}
                        </span>
                        <span className={comm.sectionLink}>
                          View details <ArrowRight size={14} aria-hidden="true" />
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            </div>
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
                      <span className={comm.itemMeta}>
                        {formatDateRange(event.start_date, event.end_date)}
                      </span>
                      {event.description && (
                        <span className={comm.itemDescription}>
                          {plainText(event.description)}
                        </span>
                      )}
                    </span>
                    <Pill tone="info">{event.event_type}</Pill>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <div className={comm.sectionHead}>
              <h2 className={comm.sectionTitle}>Important notices</h2>
            </div>
            {importantError ? (
              <ErrorBanner message={importantError} />
            ) : importantLoading ? (
              <Spinner label="Loading important notices" />
            ) : importantItems.length === 0 ? (
              <EmptyState>No important notices right now.</EmptyState>
            ) : (
              <ul className={comm.activityList}>
                {importantItems.map((item) => (
                  <li key={`${item.type}-${item.id}`} className={comm.activityItem}>
                    <Link
                      to={
                        item.type === "notification"
                          ? "/parent/notifications"
                          : "/parent/announcements"
                      }
                      state={{ openId: item.id }}
                      className={comm.activityLink}
                    >
                      <span className={`${comm.itemIcon} ${comm["icon-amber"]}`} aria-hidden="true">
                        <AlertCircle />
                      </span>
                      <span className={comm.itemBody}>
                        <b className={comm.itemTitle}>{item.title}</b>
                        <span className={comm.itemDescription}>
                          {plainText(item.description)}
                        </span>
                        <span className={comm.itemMeta}>
                          {formatDateTime(item.created_at)}
                        </span>
                      </span>
                    </Link>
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
            {preferencesError ? (
              <ErrorBanner message={preferencesError} />
            ) : (
              <ul className={comm.channelList}>
                {CHANNEL_CARDS.map((channel) => {
                  const info = preferences?.channels?.[channel.key];
                  const available = info?.available === true;
                  return (
                    <li key={channel.key} className={comm.channelRow}>
                      <channel.icon className={comm.channelIcon} aria-hidden="true" />
                      <span className={comm.itemBody}>
                        <b>{channel.title}</b>
                        <small>{info?.reason || channel.detail}</small>
                      </span>
                      <Pill tone={info ? (available ? "ok" : "mute") : "mute"}>
                        {info ? (available ? "Available" : "Unavailable") : "Checking"}
                      </Pill>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </section>
      </div>
    </main>
  );
}
