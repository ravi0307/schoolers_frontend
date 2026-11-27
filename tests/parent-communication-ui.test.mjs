import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { formatDateRange, formatDay } from "../src/utils/parentCommunication.js";

const read = (file) => fs.readFileSync(file, "utf8");
const api = read("src/api/communication.js");
const utils = read("src/utils/parentCommunication.js");
const overview = read("src/pages/parent/ParentCommunicationOverview.jsx");
const announcements = read("src/pages/parent/ParentAnnouncements.jsx");
const notifications = read("src/pages/parent/ParentNotifications.jsx");
const preferences = read("src/pages/parent/ParentNotificationPreferences.jsx");
const drawer = read("src/components/parent/ParentDrawer.jsx");
const shell = read("src/components/layout/ParentShell.jsx");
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
  assert.match(overview, /communicationApi\.parentCommunicationSummary\(query\)/);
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
  assert.match(notifications, /communicationApi\.parentNotificationDetail\(openId\)/);
  assert.match(notifications, /communicationApi\.markParentNotificationRead\(notificationId\)/);
  assert.match(notifications, /communicationApi\.markParentNotificationUnread\(notificationId\)/);
  assert.match(notifications, /communicationApi\.markAllParentNotificationsRead\(\)/);
  assert.match(notifications, /communicationApi\.parentUnreadCount\(\)/);
  assert.match(notifications, /comm\.itemRow/);
  assert.ok(!notifications.includes("derivedNotifications"));

  assert.match(preferences, /communicationApi\.parentNotificationPreferences\(\)/);
  assert.match(preferences, /updateParentNotificationPreferences\(preferences\)/);
  assert.match(preferences, /entry\.mandatory/);
  assert.match(preferences, /entry\.available/);
  assert.match(preferences, /In-App and Email are active\./);
  assert.match(preferences, /SMS and Push are not connected yet/);
});

test("notification actions do not nest a button inside a row button", () => {
  const row = notifications.slice(
    notifications.indexOf("<div className={comm.itemRow}>"),
    notifications.indexOf("</div>\n            </Card>"),
  );
  assert.match(row, /<button\s+type="button"\s+className=\{comm\.itemButton\}/);
  assert.match(row, /<Button\s+variant="outline"/);
  // The inline action is a sibling of the row button, not its descendant.
  assert.ok(row.indexOf("</button>") < row.indexOf("<Button"), "action button must follow the row button");
});

test("shared parent drawer handles dismissal, focus and accessibility", () => {
  for (const token of [
    'role="dialog"',
    'aria-modal="true"',
    'aria-labelledby={titleId}',
    'aria-label="Close details"',
    'event.key === "Escape"',
    'event.key !== "Tab"',
    "previouslyFocused.focus()",
    "styles.backdrop",
  ]) {
    assert.ok(drawer.includes(token), `drawer is missing ${token}`);
  }
  assert.equal((drawer.match(/function ParentDrawer\b/g) || []).length, 1);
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
  assert.match(shell, /section: "Communication"/);
  assert.match(shell, /communicationApi\.parentNotifications\(notificationQuery\)/);
  assert.match(shell, /communicationApi\.parentUnreadCount\(\)/);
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
