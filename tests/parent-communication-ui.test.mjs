import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  formatDateRange,
  formatDay,
  notificationContext,
} from "../src/utils/parentCommunication.js";
import { announcementView } from "../src/utils/parentDashboard.js";

const read = (file) => fs.readFileSync(file, "utf8");
const api = read("src/api/communication.js");
const utils = read("src/utils/parentCommunication.js");
const overview = read("src/pages/parent/ParentCommunicationOverview.jsx");
const announcements = read("src/pages/parent/ParentAnnouncements.jsx");
const notifications = read("src/pages/parent/ParentNotifications.jsx");
const preferences = read("src/pages/parent/ParentNotificationPreferences.jsx");
const sideDrawer = read("src/components/ui/SideDrawer.jsx");
const inputComponent = read("src/components/ui/Input.jsx");
const communicationContext = read("src/context/ParentCommunicationContext.jsx");
const shell = read("src/components/layout/ParentShell.jsx");
const webLayout = read("src/components/layout/WebLayout.jsx");
const webLayoutCss = read("src/components/layout/WebLayout.module.css");
const app = read("src/App.jsx");
const home = read("src/pages/parent/ParentHome.jsx");

test("parent communication API calls stay on the scoped /parent routes", () => {
  const endpoints = [
    "parentCommunicationFeed", "/parent/communication",
    "parentCommunicationSummary", "/parent/communication/summary",
    "parentEvents", "/parent/events",
    "parentAnnouncements", "/parent/announcements",
    "parentAnnouncementDetail", "/parent/announcements/${id}",
    "acknowledgeParentAnnouncement", "/parent/announcements/${id}/acknowledge",
    "parentNotifications", "/parent/notifications",
    "parentNotificationDetail", "/parent/notifications/${id}",
    "markParentNotificationRead", "/parent/notifications/${id}/read",
    "markParentNotificationUnread", "/parent/notifications/${id}/unread",
    "markAllParentNotificationsRead", "/parent/notifications/read-all",
    "parentUnreadCount", "/parent/notifications/unread-count",
    "parentNotificationPreferences", "/parent/notification-preferences",
    "updateParentNotificationPreferences", "/parent/notification-preferences",
  ];
  for (const token of endpoints) {
    assert.ok(api.includes(token), `missing ${token} in communication API`);
  }
  assert.match(api, /client\.put\("\/parent\/notification-preferences", \{ preferences \}\)/);
  assert.match(api, /responseType: "blob"/);
  assert.match(api, /URL\.createObjectURL\(blob\)/);
  // Publishing APIs remain available but are never used to read a parent inbox.
  assert.match(api, /export const listBroadcasts/);
  for (const forbidden of ["/parents/", "school_id:", "parent_id:"]) {
    assert.ok(!api.includes(forbidden), `parent API must not accept ${forbidden} from the client`);
  }
});

test("overview, announcements, notifications and preferences use real server data", () => {
  assert.match(overview, /communicationApi\.parentCommunicationSummary\(childQuery\)/);
  assert.match(overview, /communicationApi\.parentCommunicationFeed\(query\)/);
  assert.match(overview, /communicationApi\.parentEvents\(eventQuery\)/);
  assert.ok(!overview.includes("derivedNotifications"));

  assert.match(announcements, /communicationApi\.parentAnnouncements\(query\)/);
  assert.match(announcements, /communicationApi\.parentAnnouncementDetail\(openId, detailQuery\)/);
  assert.match(announcements, /communicationApi\.acknowledgeParentAnnouncement\(openId\)/);
  assert.match(announcements, /communicationApi\.downloadParentAttachment\(/);
  assert.match(announcements, /pageBounds\(result, pageSize\)/);
  assert.match(announcements, /onPageSizeChange/);
  assert.match(announcements, /EmptyState/);
  assert.match(announcements, /ErrorBanner/);

  assert.match(notifications, /communicationApi\.parentNotifications\(query\)/);
  assert.match(notifications, /communicationApi\.parentNotificationDetail\(openId, childQuery\)/);
  assert.match(notifications, /childScopeKey/);
  assert.match(notifications, /setOpenId\(null\);\s*\}, \[selectedChildId\]/);
  assert.match(notifications, /communicationApi\.markParentNotificationRead\(notificationId\)/);
  assert.match(notifications, /communicationApi\.markParentNotificationUnread\(notificationId\)/);
  assert.match(notifications, /communicationApi\.markAllParentNotificationsRead\(childQuery\)/);
  assert.match(notifications, /communicationApi\.parentUnreadCount\(childQuery\)/);
  assert.match(notifications, /comm\.itemRow/);
  assert.ok(!notifications.includes("derivedNotifications"));

  assert.match(preferences, /communicationApi\.parentNotificationPreferences\(\)/);
  assert.match(preferences, /updateParentNotificationPreferences\(preferences\)/);
  assert.match(preferences, /entry\.mandatory/);
  assert.match(preferences, /entry\.available/);
  assert.match(preferences, /availableChannels\.map\(channelLabel\)/);
  assert.match(preferences, /unavailableChannels\.map\(channelLabel\)/);
  assert.doesNotMatch(preferences, /Two channels are currently available/);
  assert.doesNotMatch(preferences, /In-App and Email are active\./);
});

test("notification actions do not nest a button inside a row button", () => {
  const row = notifications.slice(
    notifications.indexOf("<div className={comm.itemRow}>"),
    notifications.indexOf("</div>\n            </Card>"),
  );
  assert.match(
    row,
    /<button\s+type="button"\s+data-drawer-return-focus\s+className=\{comm\.itemButton\}/,
  );
  assert.match(row, /<Button\s+variant="outline"/);
  // The inline action is a sibling of the row button, not its descendant.
  assert.ok(row.indexOf("</button>") < row.indexOf("<Button"), "action button must follow the row button");
});

test("shared parent drawer handles dismissal, focus and accessibility", () => {
  for (const token of [
    'role="dialog"',
    'aria-modal="true"',
    'aria-labelledby={titleId}',
    "closeLabel = \"Close drawer\"",
    'event.key === "Escape"',
    'event.key !== "Tab"',
    "previouslyFocused",
    "styles.backdrop",
  ]) {
    assert.ok(sideDrawer.includes(token), `drawer is missing ${token}`);
  }
  // The Parent Portal rides the shared shell; a portal-local clone must not
  // come back and drift from the rest of the app.
  assert.ok(!fs.existsSync("src/components/parent/ParentDrawer.jsx"));
});

test("communication routes and navigation keep the parent shell intact", () => {
  for (const route of ["communication", "announcements", "notifications", "notification-preferences"]) {
    assert.ok(app.includes(`path="${route}" element={<`), `missing route ${route}`);
  }
  for (const route of [
    "/parent/communication",
    "/parent/announcements",
    "/parent/notifications",
    "/parent/notification-preferences",
  ]) {
    assert.ok(shell.includes(`to: "${route}"`), `missing nav ${route}`);
  }
  assert.match(shell, /label: "Communication",\s*icon: Megaphone,\s*items: \[/s);
  assert.match(shell, /communicationApi\.parentNotifications\(notificationQuery\)/);
  assert.match(shell, /communicationApi\.parentUnreadCount\(scope\)/);
  assert.match(shell, /communicationApi\.markAllParentNotificationsRead\(scope\)/);
  assert.ok(shell.includes('state={{ openId: item.notification_id }}'));
  assert.match(shell, /to="\/parent\/notifications"/);
  assert.doesNotMatch(shell, /leaveApi\.listMine/);
  assert.doesNotMatch(shell, /pendingLeaves/);
});

test("parent dashboard no longer derives notifications from unrelated records", () => {
  assert.match(home, /communicationApi\.parentAnnouncements\(\{/);
  assert.match(home, /communicationApi\.parentNotifications\(\{/);
  // Both dashboard feeds are scoped to the selected child, not all siblings.
  assert.match(
    home,
    /page_size: 12,\s*\.\.\.\(selectedChild\?\.student_id\s*\?\s*\{ student_id: selectedChild\.student_id \}\s*:\s*\{\}\)/s
  );
  assert.equal((home.match(/\{ student_id: selectedChild\.student_id \}/g) || []).length, 2);
  assert.doesNotMatch(home, /derivedNotifications/);
  assert.doesNotMatch(home, /galleryApi/);
  assert.doesNotMatch(home, /communicationApi\.listBroadcasts\(\)/);
});

test("presentation helpers format server data without inventing records", () => {
  assert.match(utils, /export function buildParentQuery/);
  assert.match(utils, /export function pageBounds/);
  assert.match(utils, /export function formatDateTime/);
  assert.match(utils, /export function attachmentSize/);
  assert.match(utils, /if \(value == null \|\| value === ""\) continue;/);
  assert.match(utils, /query\.student_id = studentId/);
  for (const channel of ["in_app", "email", "sms", "push"]) {
    assert.ok(utils.includes(`"${channel}"`), `missing channel ${channel}`);
  }
  assert.doesNotMatch(utils, /new Date\(\)\.toISOString\(\)/);
});

test("calendar-only event days stay on the day the school recorded", () => {
  // Date-only values are local calendar days, not UTC instants.
  assert.match(
    utils,
    /calendarDay\s*\?\s*new Date\(Number\(calendarDay\[1\]\), Number\(calendarDay\[2\]\) - 1, Number\(calendarDay\[3\]\)\)/
  );
  const localDay = (date) =>
    new Intl.DateTimeFormat(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(date);
  const first = localDay(new Date(2026, 8, 25));
  const last = localDay(new Date(2026, 8, 27));
  assert.equal(formatDay("2026-09-25"), first);
  assert.equal(formatDay("2026-09-25"), formatDay("2026-09-25T00:00:00"));
  assert.equal(formatDateRange("2026-09-25", "2026-09-27"), `${first} – ${last}`);
  assert.equal(formatDay("not a date"), "not a date");
  assert.equal(formatDay(null), "");
});

test("shared Input puts label targets on the native input", () => {
  assert.match(inputComponent, /export default function Input\(\{/);
  assert.match(inputComponent, /<input\b[\s\S]*?\bid=\{id\}/);
  assert.ok(overview.includes('htmlFor="communication-search"'));
  assert.ok(overview.includes('id="communication-search"'));
  assert.ok(announcements.includes('htmlFor="announcement-search"'));
  assert.ok(announcements.includes('id="announcement-search"'));
  assert.ok(notifications.includes('htmlFor="notification-search"'));
  assert.ok(notifications.includes('id="notification-search"'));
});

test("side drawer restores focus to a connected trigger or logical fallback", () => {
  assert.ok(sideDrawer.includes("previouslyFocused.isConnected"));
  assert.ok(sideDrawer.includes("data-drawer-return-focus"));
  assert.ok(sideDrawer.includes("target.focus()"));
  assert.ok(announcements.includes("data-drawer-return-focus"));
  assert.ok(notifications.includes("data-drawer-return-focus"));
});

test("child switches and out-of-range pages cannot trap the user", () => {
  for (const source of [announcements, notifications]) {
    assert.match(source, /useEffect\(\(\) => \{\s*setPage\(1\);[\s\S]*?\}, \[selectedChildId\]\)/s);
    assert.ok(source.includes("Number.isFinite(reportedPages)"));
    assert.ok(source.includes("bounds.page > 1 && pager"));
  }
  // Notifications also close an open detail so another child's actions cannot
  // be offered while the scoped refetch is pending or fails.
  assert.match(notifications, /setPage\(1\);\s*setOpenId\(null\);\s*\}, \[selectedChildId\]\)/s);
});

test("feed tabs expose roving focus and a labelled panel", () => {
  assert.ok(overview.includes("tabIndex={activeTab === tab.key ? 0 : -1}"));
  assert.ok(overview.includes("onKeyDown={(event) => handleTabKeyDown(event, index)}"));
  assert.ok(overview.includes('aria-controls="communication-feed-panel"'));
  assert.ok(overview.includes('role="tabpanel"'));
  assert.ok(overview.includes("aria-labelledby={`communication-tab-${activeTab}`}"));
});

test("overview detail links carry the selected record into the drawer", () => {
  assert.equal((overview.match(/state=\{\{ openId: item\.id \}\}/g) || []).length, 2);
  for (const source of [announcements, notifications]) {
    assert.ok(source.includes("location.state?.openId"));
    assert.ok(source.includes("useState(() => location.state?.openId ?? null)"));
  }
});

test("communication group shows the unread count in the shared responsive shell", () => {
  assert.ok(webLayout.includes("function renderBadge(item)"));
  assert.equal((webLayout.match(/\{renderBadge\(item\)\}/g) || []).length, 2);
  assert.match(webLayoutCss, /\.navBadge \{/);
  assert.match(webLayoutCss, /\.navLink\.navLinkActive \.navBadge \{/);
  assert.match(webLayout, /function navAriaLabel\(item\)/);
  assert.match(webLayout, /aria-label=\{navAriaLabel\(item\)\}/);
  assert.match(webLayout, /`\$\{item\.label\}, \$\{item\.badge\} unread`/);
});

test("notification source identifiers are formatted without inventing details", () => {
  assert.deepEqual(
    notificationContext({
      source_type: "attendance",
      source_event_key: "attendance:7:2026-11-20:Absent",
    }),
    [
      { label: "Attendance date", value: formatDay("2026-11-20") },
      { label: "Status", value: "Absent" },
    ],
  );
  const trip = notificationContext({
    source_type: "trip_drop",
    source_event_key: "trip:12:7:drop:Dropped",
  });
  assert.ok(trip.some((row) => row.label === "Trip" && row.value === "#12"));
  assert.ok(trip.some((row) => row.label === "Outcome" && row.value === "Dropped"));
  assert.deepEqual(notificationContext({ source_type: "general" }), [
    { label: "Event", value: "General" },
  ]);
  assert.deepEqual(notificationContext({}), []);
});

test("overview availability comes from the preferences API", () => {
  assert.match(overview, /communicationApi\.parentNotificationPreferences\(\)/);
  assert.match(overview, /preferences\?\.channels\?\.\[channel\.key\]/);
  assert.doesNotMatch(overview, /available: false,\s*detail:/);
});

test("communication mutations refresh the shell unread badge", () => {
  assert.ok(communicationContext.includes("refreshUnreadCount"));
  assert.ok(shell.includes("ParentCommunicationContext.Provider"));
  assert.ok(shell.includes("refreshUnreadCount: refetchUnreadCount"));
  assert.ok(overview.includes("useParentCommunication()"));
  assert.ok(overview.includes("refreshUnreadCount()"));
  assert.ok(notifications.includes("useParentCommunication()"));
  assert.ok(notifications.includes("refreshUnreadCount()"));
});

test("mark-all-read refreshes mounted communication views via a shared signal", () => {
  assert.match(communicationContext, /communicationVersion: 0/);
  assert.match(shell, /setCommunicationVersion\(\(version\) => version \+ 1\)/);
  assert.match(shell, /communicationVersion \}\)/);
  for (const source of [overview, notifications]) {
    assert.match(source, /communicationVersion \}\s*=\s*useParentCommunication\(\)/);
    assert.match(source, /communicationVersion\]/);
  }
});

test("saved preferences update the hook response before any refetch", () => {
  assert.ok(preferences.includes("setData,"));
  assert.equal((preferences.match(/storeSavedPreferences\(updated\);/g) || []).length, 2);
  assert.ok(preferences.includes("setData((current) => ({ ...(current || {}), ...updated }))"));
});

test("dashboard announcements keep the API title separate from the description", () => {
  const view = announcementView({
    broadcast_id: 7,
    title: "School closed Friday",
    description: "Please arrange childcare.",
    message: "Please arrange childcare.",
  });
  assert.equal(view.title, "School closed Friday");
  assert.equal(view.body, "Please arrange childcare.");
  // Legacy message-only broadcasts still derive a title.
  assert.equal(announcementView({ message: "Field trip tomorrow. Bring lunch." }).title, "Field trip tomorrow.");
  assert.ok(home.includes("title: item.title"));
  assert.ok(home.includes("description: item.description"));
});
