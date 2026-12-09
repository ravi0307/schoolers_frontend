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
 * support attachment route is fetched with the authenticated client; anything
 * else is fetched without credentials so the operator's token never reaches an
 * external host.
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

export function fetchTicketAttachment(url) {
  const raw = String(url || "");
  if (isSupportAttachmentUrl(raw)) {
    const parsed = new URL(raw, window.location.origin);
    const path = parsed.pathname.replace(/^\/api\/v1/, "") + parsed.search;
    return client.get(path, { responseType: "blob" }).then((r) => r.data);
  }
  // External or legacy link: fetch without the API client (no bearer token).
  return fetch(raw, { credentials: "omit" }).then(async (response) => {
    if (!response.ok) {
      const err = new Error(`Request failed with status ${response.status}`);
      err.response = { status: response.status };
      throw err;
    }
    return response.blob();
  });
}
