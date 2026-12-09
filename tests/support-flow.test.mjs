import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  MAX_REPLY_ATTACHMENTS,
  SUPPORT_STATUSES,
  formatTicketTime,
  isResolved,
  nextStatuses,
  remainingAttachmentSlots,
  statusTone,
  ticketCounts,
  validateTicketDraft,
} from "../src/utils/support.js";

// Contact Support lets a school admin raise an issue and the master admin work
// the queue. Two honesty rules matter on the frontend: only the master may move
// a ticket's status, and the raise form refuses an empty ticket before it wastes
// a round trip. The helpers are pure so those rules are testable here, and the
// source checks pin the role split onto the actual screens.

function source(file) {
  return fs.readFileSync(path.resolve(file), "utf8");
}

test("the five ticket statuses match the backend enum", () => {
  assert.deepEqual(SUPPORT_STATUSES, [
    "Open",
    "In progress",
    "Assigned",
    "Completed",
    "Cancelled",
  ]);
});

test("every status maps to a pill tone, with a neutral fallback", () => {
  assert.equal(statusTone("Open"), "warn");
  assert.equal(statusTone("In progress"), "info");
  assert.equal(statusTone("Completed"), "ok");
  assert.equal(statusTone("Assigned"), "mute");
  assert.equal(statusTone("Cancelled"), "mute");
  assert.equal(statusTone("Something else"), "mute");
});

test("completed and cancelled are both resolved", () => {
  assert.equal(isResolved("Completed"), true);
  assert.equal(isResolved("Cancelled"), true);
  assert.equal(isResolved("Open"), false);
  assert.equal(isResolved("In progress"), false);
});

test("the raise form refuses a blank ticket", () => {
  assert.equal(validateTicketDraft({ subject: "P", body: "It fails" }), null);
  assert.match(validateTicketDraft({ subject: "  ", body: "It fails" }), /subject/i);
  assert.match(validateTicketDraft({ subject: "P", body: "   " }), /describe/i);
  assert.match(validateTicketDraft({ subject: "x".repeat(121), body: "b" }), /120/);
});

test("status transitions and KPI buckets mirror the backend", () => {
  assert.deepEqual(
    [...nextStatuses("Open")].sort(),
    ["In progress", "Assigned", "Completed", "Cancelled"].sort(),
  );
  // Completed/Cancelled reopen, but never jump straight to each other.
  assert.deepEqual([...nextStatuses("Completed")].sort(), ["Open", "In progress"].sort());
  assert.deepEqual([...nextStatuses("Cancelled")].sort(), ["Open", "In progress"].sort());

  const counts = ticketCounts([
    { status: "Open" },
    { status: "Open" },
    { status: "In progress" },
    { status: "Assigned" },
    { status: "Completed" },
    { status: "Cancelled" },
  ]);
  assert.equal(counts.total, 6);
  assert.equal(counts.open, 2);
  assert.equal(counts.in_progress, 2);
  assert.equal(counts.resolved, 1);
  assert.equal(counts.closed, 1);
});

test("timestamps format and never throw on junk", () => {
  assert.equal(formatTicketTime(""), "");
  assert.equal(formatTicketTime("not-a-date"), "");
  assert.match(formatTicketTime("2026-10-03T10:30:00"), /2026/);
});

test("the API module exposes the full support surface", () => {
  const api = source("src/api/support.js");
  for (const fn of [
    "listTickets",
    "getTicket",
    "createTicket",
    "addTicketMessage",
    "setTicketStatus",
  ]) {
    assert.match(api, new RegExp(`export function ${fn}`), `missing ${fn}`);
  }
});

test("only the master screen can change a ticket's status", () => {
  const admin = source("src/pages/admin/AdminSupport.jsx");
  const master = source("src/pages/master/MasterSupport.jsx");
  const panel = source("src/components/support/SupportTicketPanel.jsx");
  const thread = source("src/components/support/SupportTicketThread.jsx");

  // The admin raises tickets and replies; the master also moves the status.
  assert.match(admin, /createTicket/);
  assert.match(admin, /SupportTicketPanel/);
  assert.doesNotMatch(admin, /canManageStatus/);
  assert.match(master, /SupportTicketDrawer/);
  assert.match(master, /SupportStatusDrawer/);
  // Master-like accounts do not raise tickets; creation stays with admin.
  assert.doesNotMatch(master, /createTicket/);

  // The status control only appears when the panel says the caller may manage it.
  assert.match(panel, /canManageStatus/);
  assert.match(thread, /canManageStatus/);
  assert.match(thread, /SUPPORT_STATUSES/);
});

test("the master inbox keeps the listing mounted behind every drawer", () => {
  const master = source("src/pages/master/MasterSupport.jsx");
  const drawer = source("src/components/support/SupportTicketDrawer.jsx");

  // One page owns the table; drawers are conditional siblings, so opening one
  // never unmounts or resizes the listing.
  assert.match(master, /usePagination/);
  assert.match(master, /<table/);
  assert.match(master, /drawer === "ticket"/);
  assert.match(master, /drawer === "status"/);
  // The ticket drawer holds Conversation/Details/Activity in one shell.
  assert.match(drawer, /SupportConversation/);
  assert.match(drawer, /SupportDetails/);
  assert.match(drawer, /SupportActivity/);
  assert.match(drawer, /SideDrawer/);
  // The drawer owns its tablist and renders one panel per tab in the same
  // shell, so the listing behind it never remounts.
  assert.match(drawer, /role="tablist"/);
  assert.match(drawer, /role="tabpanel"/);
});

test("the activity and status surfaces use the real endpoints", () => {
  const api = source("src/api/support.js");
  assert.match(api, /export function listTicketEvents/);
  assert.match(api, /export function fetchTicketAttachment/);
  assert.match(api, /\/support\/tickets\/\$\{ticketId\}\/events/);
  // Status updates can carry an optional note.
  assert.match(api, /note/);
});

test("the support routes and navigation are registered", () => {
  const app = source("src/App.jsx");
  assert.ok(app.includes('path="support"'), "support route is not registered");
  assert.match(source("src/components/layout/AdminShell.jsx"), /\/admin\/support/);
  assert.match(source("src/components/layout/MasterShell.jsx"), /\/master\/support/);
});

test("opening a ticket loads its detail from the shared client", () => {
  const api = source("src/api/support.js");
  // The thread is fetched on demand from the single-ticket endpoint, and it
  // must stay on the shared axios client so it inherits the gateway base URL
  // and the auth header — the path that broke when the gateway mislabelled a
  // decoded body as gzip and the browser reported a Network Error.
  assert.ok(
    api.includes('from "./client"') && api.includes("import client"),
    "support API must use the shared client"
  );
  assert.ok(
    api.includes("client.get(`/support/tickets/${ticketId}`)"),
    "ticket detail must hit the single-ticket endpoint"
  );
});

test("a failed detail load is surfaced, not swallowed", () => {
  const panel = source("src/components/support/SupportTicketPanel.jsx");
  assert.match(panel, /useApi/);
  assert.match(panel, /ErrorBanner/);
  assert.match(panel, /message=\{error\}/);
});

test("attachment downloads never navigate to the link", () => {
  const api = source("src/api/support.js");
  const attachment = source("src/components/support/SupportAttachment.jsx");

  // A same-origin SVG opened as a document could run script with the operator's
  // session. Every attachment is fetched (credential-free outside our own
  // support route) and saved as a Blob instead.
  assert.doesNotMatch(attachment, /window\.open/);
  assert.match(api, /credentials: "omit"/);
  assert.match(api, /protocol !== "http:" && parsed\.protocol !== "https:"/);
  assert.match(api, /unsupportedAttachmentError/);
});

test("Escape honours the drawer's busy lock", () => {
  const drawer = source("src/components/ui/SideDrawer.jsx");
  // The keydown listener is installed once, so it must read the latest
  // closeDisabled through a ref rather than a captured prop.
  assert.match(drawer, /closeDisabledRef/);
  assert.match(drawer, /if \(!closeDisabledRef\.current\) onCloseRef\.current\(\)/);
});

test("a stale status save cannot close a replacement drawer", () => {
  const drawer = source("src/components/support/SupportStatusDrawer.jsx");
  assert.match(drawer, /alive = useRef\(true\)/);
  assert.match(drawer, /currentTicketId/);
  assert.match(drawer, /currentTicketId\.current !== submittedFor/);
  // Strict Mode replays the mount cleanup, so setup must mark it alive again
  // or every completion (success and failure) is discarded.
  assert.match(drawer, /alive\.current = true;/);
  assert.match(drawer, /alive\.current = false;/);
});

test("the ticket listing stays mounted while it refreshes", () => {
  const master = source("src/pages/master/MasterSupport.jsx");
  assert.match(master, /const hasLoaded = Array\.isArray\(data\)/);
  assert.match(master, /\{hasLoaded && \(/);
  assert.match(master, /loading && !hasLoaded/);
  // A failed refresh is recorded by useApi; the caller must consume the
  // rejection rather than leave it unhandled.
  assert.match(master, /refreshQueue/);
  assert.match(master, /refetch\(\)\.catch\(\(\) => \{\}\)/);
  // Light surface so the ghost View/Clear controls stay readable on the card.
  assert.match(master, /data-ui-surface="light"/);
  // KPI buttons announce their counts, not just the bucket name.
  assert.match(master, /Filter by \$\{bucket\.label\} \(\$\{counts\[bucket\.key\] \?\? 0\} tickets\)/);
});

test("a sent reply refreshes independently of its detail reload", () => {
  const drawer = source("src/components/support/SupportTicketDrawer.jsx");
  // The POST clears the draft and notifies the inbox before the detail GET.
  assert.match(drawer, /onChanged\?\.\(\);/);
  assert.match(drawer, /refetch\(\)\.catch\(\(err\) =>/);
  // Uploads hold the reply back, including when the uploader is unmounted by a
  // tab switch.
  assert.match(drawer, /onUploadStateChange=\{handleUploadStateChange\}/);
  assert.match(drawer, /submitBlocked/);
  // A pending upload also counts as unsaved work, so closing the drawer asks
  // before abandoning a file whose upload is still in flight.
  assert.match(drawer, /attachments\.length > 0 \|\| uploading/);
  const upload = source("src/components/ui/DocumentUpload.jsx");
  assert.match(upload, /onUploadStateChange\?\.\(true, list\.length\)/);
  assert.match(upload, /onUploadStateChange\?\.\(false, list\.length\)/);
  assert.match(upload, /docsRef\.current/);
  // An oversized draft scrolls inside the composer instead of hiding Send.
  const css = source("src/components/support/SupportTicketDrawer.module.css");
  assert.match(css, /\.composer \{[\s\S]*max-height: min\(48vh, 22rem\)[\s\S]*overflow-y: auto/);
});

test("uploads completing out of order keep every batch", () => {
  const upload = source("src/components/ui/DocumentUpload.jsx");
  // Completion reports only the new URLs; other consumers keep the legacy
  // onChange contract.
  assert.match(upload, /onUploadComplete\(urls\)/);
  assert.match(upload, /onChange\(\[\.\.\.docsRef\.current, \.\.\.urls\]\)/);
  const drawer = source("src/components/support/SupportTicketDrawer.jsx");
  // The drawer appends functionally against the live draft, so a slow uploader
  // that unmounted during a tab switch cannot overwrite a newer list.
  assert.match(drawer, /setAttachments\(\(current\) => \[\.\.\.current, \.\.\.urls\]\)/);
  assert.match(drawer, /onUploadComplete=\{handleUploadComplete\}/);
  // In-flight batches reserve their slots, and an oversized selection is
  // rejected before uploading rather than silently dropped later.
  assert.match(upload, /list\.length > maxFiles/);
  assert.match(drawer, /maxFiles=\{remainingSlots\}/);
  assert.match(drawer, /attachments\.length > MAX_REPLY_ATTACHMENTS/);
});

test("attachment slots account for files still in flight", () => {
  // Pure behaviour: the backend caps a reply at ten attachments, and a batch
  // that is still uploading must hold its slots even before any URL exists.
  assert.equal(remainingAttachmentSlots([], 0), 10);
  assert.equal(remainingAttachmentSlots(new Array(7).fill("u"), 0), 3);
  // A six-file batch is in flight: a second batch may take only four.
  assert.equal(remainingAttachmentSlots(new Array(2).fill("u"), 6), 2);
  assert.equal(remainingAttachmentSlots(new Array(10).fill("u"), 0), 0);
  // Never negative, whatever the caller passes.
  assert.equal(remainingAttachmentSlots(new Array(9).fill("u"), 4), 0);
});

test("an external host that blocks cross-origin reads gets explicit copy", () => {
  const api = source("src/api/support.js");
  // The Blob path is kept (no bearer token, no navigation), but a CORS refusal
  // is reported as a download limitation rather than "Failed to fetch".
  assert.match(api, /externalAttachmentError/);
  assert.match(api, /doesn't allow in-app downloads/);
  assert.match(api, /credentials: "omit"/);
});
