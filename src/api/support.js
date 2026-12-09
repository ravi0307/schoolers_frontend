import client, { BASE_URL } from "./client";

/**
 * Contact Support (issue tickets).
 *
 * An admin raises a ticket for their own school; master-like accounts work the
 * whole queue. The endpoints mirror the support_service routes behind the
 * gateway.
 */

/** The caller's queue: an admin's own school, master's every school. */
export function listTickets(params = {}) {
  return client.get("/support/tickets", { params }).then((r) => r.data);
}

/** One ticket with its full message trail. */
export function getTicket(ticketId) {
  return client.get(`/support/tickets/${ticketId}`).then((r) => r.data);
}

/** The ticket's chronological activity trail. */
export function listTicketEvents(ticketId) {
  return client.get(`/support/tickets/${ticketId}/events`).then((r) => r.data);
}

/** Raise a ticket. The description becomes the first message. */
export function createTicket(data) {
  return client.post("/support/tickets", data).then((r) => r.data);
}

/** Add a reply from either side of the conversation. */
export function addTicketMessage(ticketId, data) {
  return client.post(`/support/tickets/${ticketId}/messages`, data).then((r) => r.data);
}

/** Master-only: move a ticket between statuses, with an optional note. */
export function setTicketStatus(ticketId, status, note) {
  const payload = note ? { status, note } : { status };
  return client.patch(`/support/tickets/${ticketId}/status`, payload).then((r) => r.data);
}

/**
 * Fetch one ticket attachment as a Blob.
 *
 * Attachment links are handed out as authenticated support routes, so a plain
 * <a href> would arrive without the bearer token. Only a same-origin URL on a
 * support attachment route is fetched with the authenticated client. Every
 * other HTTP(S) link is fetched without credentials and returned as a Blob, so
 * the operator's token never reaches another host and the response is never
 * navigated to as a document (a same-origin SVG could otherwise run script on
 * this app's origin).
 */
export function isSupportAttachmentUrl(url) {
  const raw = String(url || "");
  if (!raw) return false;
  try {
    const parsed = new URL(raw, window.location.origin);
    const apiOrigin = new URL(BASE_URL, window.location.origin).origin;
    // Relative URLs are served on the page origin (Vite proxy in dev, same
    // domain in production); absolute URLs must match the API origin.
    const trustedOrigin =
      parsed.origin === window.location.origin || parsed.origin === apiOrigin;
    return (
      trustedOrigin &&
      /^\/api\/v1\/support\/tickets\/\d+\/attachments\/[^/?#]+$/.test(parsed.pathname)
    );
  } catch {
    return false;
  }
}

function unsupportedAttachmentError() {
  const err = new Error("This attachment link cannot be downloaded");
  err.response = { status: 400 };
  return err;
}

/**
 * A cross-origin file host that does not send CORS headers cannot be read into
 * a Blob. Say so plainly instead of surfacing the browser's "Failed to fetch".
 */
function externalAttachmentError() {
  const err = new Error(
    "This file is hosted on an external site that doesn't allow in-app downloads. Open the link directly in your browser instead.",
  );
  err.response = { status: 0 };
  return err;
}

export function fetchTicketAttachment(url) {
  const raw = String(url || "");
  if (isSupportAttachmentUrl(raw)) {
    const parsed = new URL(raw, window.location.origin);
    const path = parsed.pathname.replace(/^\/api\/v1/, "") + parsed.search;
    return client.get(path, { responseType: "blob" }).then((r) => r.data);
  }
  let href;
  try {
    const parsed = new URL(raw, window.location.origin);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error("Unsupported attachment link");
    }
    href = parsed.href;
  } catch {
    return Promise.reject(unsupportedAttachmentError());
  }
  // External or legacy link: fetch without the API client (no bearer token).
  return fetch(href, { credentials: "omit" }).then(
    async (response) => {
      if (!response.ok) {
        const err = new Error(`Request failed with status ${response.status}`);
        err.response = { status: response.status };
        throw err;
      }
      return response.blob();
    },
    () => {
      // A network error here means the host refused a cross-origin read, not
      // that the file is gone: it may still open by direct navigation.
      throw externalAttachmentError();
    },
  );
}
