import client from "./client";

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
 * <a href> would arrive without the bearer token. The caller turns the Blob
 * into an object URL and downloads it.
 */
export function fetchTicketAttachment(url) {
  const path = String(url || "").replace(/^\/api\/v1/, "");
  return client.get(path, { responseType: "blob" }).then((r) => r.data);
}
