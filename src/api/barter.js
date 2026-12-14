import client from "./client";

/**
 * Parent Barter API. School scope is always derived server-side from the
 * signed token; no client function accepts or sends a school id.
 */
const params = (value) => (value ? { params: value } : undefined);

// Legacy names kept for existing callers and seed scripts.
export const listBarter = (query) => client.get("/barter", params(query)).then((r) => r.data);
export const createBarter = (data) => client.post("/barter", data).then((r) => r.data);
export const updateBarter = (id, data) => client.patch(`/barter/${id}`, data).then((r) => r.data);
export const deleteBarter = (id) => client.delete(`/barter/${id}`).then((r) => r.data);

// Marketplace
export const listBarterListings = (query = {}) =>
  client.get("/barter/listings", params(query)).then((r) => r.data);
export const getBarterListing = (id) =>
  client.get(`/barter/listings/${id}`).then((r) => r.data);
export const createBarterListing = (data) =>
  client.post("/barter/listings", data).then((r) => r.data);
export const updateBarterListing = (id, data) =>
  client.patch(`/barter/listings/${id}`, data).then((r) => r.data);
export const setBarterListingStatus = (id, status) =>
  client.patch(`/barter/listings/${id}/status`, { status }).then((r) => r.data);
export const deleteBarterListing = (id) =>
  client.delete(`/barter/listings/${id}`).then((r) => r.data);
export const getBarterMyListings = (query = {}) =>
  client.get("/barter/my-listings", params(query)).then((r) => r.data);
/** Collect every page of the parent's listings for the exchange selectors. */
export async function listAllBarterMyListings(query = {}) {
  const pageSize = query.page_size || 100;
  const items = [];
  let page = query.page || 1;
  let total = Infinity;
  while (items.length < total) {
    const result = await getBarterMyListings({ ...query, page, page_size: pageSize });
    const batch = result?.items || [];
    items.push(...batch);
    total = Number(result?.total);
    if (!batch.length || batch.length < pageSize || !Number.isFinite(total)) break;
    page += 1;
  }
  return { items, total: Number.isFinite(total) ? total : items.length };
}
export const getBarterSummary = () => client.get("/barter/summary").then((r) => r.data);

export const getBarterCategories = () => client.get("/barter/categories").then((r) => r.data);
export const getBarterConditions = () => client.get("/barter/conditions").then((r) => r.data);

// Requests, offers and exchange proposals
export const createBarterRequest = (data) =>
  client.post("/barter/requests", data).then((r) => r.data);
export const getBarterRequestsSent = (query = {}) =>
  client.get("/barter/requests/sent", params(query)).then((r) => r.data);
export const getBarterRequestsReceived = (query = {}) =>
  client.get("/barter/requests/received", params(query)).then((r) => r.data);
/** Reload a request after a revision conflict so a retry uses current terms. */
export async function getBarterRequestSnapshot(request) {
  if (!request?.request_id) return null;
  const directions = request.direction === "sent" || request.direction === "received"
    ? [request.direction]
    : ["sent", "received"];
  for (const direction of directions) {
    const list = direction === "sent" ? getBarterRequestsSent : getBarterRequestsReceived;
    let page = 1;
    for (;;) {
      const result = await list({ page, page_size: 100 });
      const batch = result?.items || [];
      const found = batch.find((item) => String(item.request_id) === String(request.request_id));
      if (found) return { ...found, direction };
      const total = Number(result?.total);
      if (!batch.length || batch.length < 100 || !Number.isFinite(total) || page * 100 >= total) break;
      page += 1;
    }
  }
  return null;
}
export const acceptBarterRequest = (id, expectedRevision) =>
  client.patch(
    `/barter/requests/${id}/accept`,
    null,
    expectedRevision === undefined ? undefined : { params: { expected_revision: expectedRevision } },
  ).then((r) => r.data);
export const rejectBarterRequest = (id) =>
  client.patch(`/barter/requests/${id}/reject`).then((r) => r.data);
export const withdrawBarterRequest = (id) =>
  client.patch(`/barter/requests/${id}/withdraw`).then((r) => r.data);
export const counterBarterRequest = (id, data) =>
  client.patch(`/barter/requests/${id}/counter`, data).then((r) => r.data);

// Transactions
export const getBarterTransactions = (query = {}) =>
  client.get("/barter/transactions", params(query)).then((r) => r.data);
export const getBarterTransaction = (id) =>
  client.get(`/barter/transactions/${id}`).then((r) => r.data);
export const confirmBarterTransaction = (id, party) =>
  client.patch(`/barter/transactions/${id}/confirm`, null, { params: { party } }).then((r) => r.data);

// Favourites
export const getBarterFavourites = () => client.get("/barter/favourites").then((r) => r.data);
export const addBarterFavourite = (listingId) =>
  client.post(`/barter/favourites/${listingId}`).then((r) => r.data);
export const removeBarterFavourite = (listingId) =>
  client.delete(`/barter/favourites/${listingId}`).then((r) => r.data);

// Images (bytes stay in the shared storage; metadata is school-scoped)
export const uploadBarterImages = (files) => {
  const form = new FormData();
  for (const file of files) form.append("files", file);
  return client
    .post("/barter/images", form, { headers: { "Content-Type": "multipart/form-data" } })
    .then((r) => r.data);
};
export const fetchBarterImage = (imageId) =>
  client.get(`/barter/images/${imageId}`, { responseType: "blob" }).then((r) => r.data);

// Parent-to-parent inquiries and moderation
export const getBarterInquiries = () => client.get("/barter/inquiries").then((r) => r.data);
export const createBarterInquiry = (data) =>
  client.post("/barter/inquiries", data).then((r) => r.data);
export const replyBarterInquiry = (id, body) =>
  client.post(`/barter/inquiries/${id}/reply`, { body }).then((r) => r.data);
export const closeBarterInquiry = (id) =>
  client.patch(`/barter/inquiries/${id}/close`).then((r) => r.data);
export const reportBarterListing = (data) =>
  client.post("/barter/reports", data).then((r) => r.data);
