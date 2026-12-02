/**
 * Pure helpers for the school-scoped Parent Barter marketplace.
 *
 * Keeping labels, tones and validation here means the marketplace, drawers and
 * My Listings views cannot drift apart, and the rules can be unit-tested
 * without mounting React.
 */

export const CATEGORIES = [
  { value: "books_stationery", label: "Books and Stationery" },
  { value: "uniforms", label: "School Uniforms" },
  { value: "bags", label: "School Bags" },
  { value: "sports", label: "Sports Equipment" },
  { value: "toys_games", label: "Toys and Games" },
  { value: "electronics", label: "Electronics" },
  { value: "educational", label: "Educational Materials" },
  { value: "other", label: "Other" },
];

export const CONDITIONS = [
  { value: "new", label: "New" },
  { value: "like_new", label: "Like New" },
  { value: "good", label: "Good" },
  { value: "fair", label: "Fair" },
  { value: "used", label: "Used" },
];

export const LISTING_TYPES = [
  { value: "sale", label: "For Sale" },
  { value: "exchange", label: "For Exchange" },
  { value: "free", label: "Free" },
];

export const LISTING_STATUSES = [
  { value: "active", label: "Available" },
  { value: "draft", label: "Draft" },
  { value: "reserved", label: "Reserved" },
  { value: "completed", label: "Completed" },
  { value: "withdrawn", label: "Withdrawn" },
  { value: "expired", label: "Expired" },
];

export const REQUEST_STATUSES = [
  { value: "pending", label: "Pending" },
  { value: "accepted", label: "Accepted" },
  { value: "rejected", label: "Rejected" },
  { value: "countered", label: "Countered" },
  { value: "withdrawn", label: "Withdrawn" },
  { value: "completed", label: "Completed" },
];

export const REPORT_REASONS = [
  { value: "inappropriate", label: "Inappropriate content" },
  { value: "counterfeit", label: "Counterfeit goods" },
  { value: "prohibited", label: "Prohibited item" },
  { value: "misleading", label: "Misleading description or price" },
  { value: "unsafe", label: "Unsafe item" },
  { value: "other", label: "Other" },
];

const LABELS = {
  active: "Available",
  available: "Available",
  sale: "For Sale",
  exchange: "For Exchange",
  free: "Free",
  new: "New",
  like_new: "Like New",
  good: "Good",
  fair: "Fair",
  used: "Used",
  draft: "Draft",
  pending: "Pending",
  reserved: "Reserved",
  completed: "Completed",
  withdrawn: "Withdrawn",
  expired: "Expired",
  accepted: "Accepted",
  rejected: "Rejected",
  countered: "Countered",
  open: "Open",
  closed: "Closed",
  purchase: "Request to Buy",
  offer: "Make an Offer",
  request: "Request Item",
  counter: "Counter Offer",
};

// Approved status colours: green available/free/completed, blue exchange,
// cyan sale, amber pending, purple reserved, grey unavailable.
const TONES = {
  available: "success",
  active: "success",
  free: "success",
  completed: "success",
  accepted: "success",
  exchange: "info",
  open: "info",
  sale: "cyan",
  pending: "warning",
  countered: "warning",
  reserved: "purple",
  draft: "muted",
  withdrawn: "muted",
  expired: "muted",
  rejected: "muted",
  closed: "muted",
  unfair: "danger",
};

export const labelFor = (value) =>
  LABELS[value] || String(value || "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) || "—";

export const statusLabel = (status) => labelFor(status);
export const typeLabel = (type) => labelFor(type);
export const conditionLabel = (condition) => labelFor(condition);
export const requestTypeLabel = (type) => labelFor(type);

export const statusTone = (status) => TONES[status] || "muted";
export const typeTone = (type) => TONES[type] || "cyan";

export function formatPrice(listing) {
  if (!listing) return "—";
  const type = listing.listing_type || "sale";
  if (type === "free") return "Free";
  if (type === "exchange") return listing.exchange_item ? `Exchange: ${listing.exchange_item}` : "For Exchange";
  if (listing.price_amount === null || listing.price_amount === undefined) {
    return listing.price || "Price on request";
  }
  const value = Number(listing.price_amount);
  if (!Number.isFinite(value)) return listing.price || "Price on request";
  return `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}${listing.negotiable ? " (negotiable)" : ""}`;
}

export function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" });
}

/** "2 days ago" style label used on marketplace cards. */
export function formatRelativeDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const seconds = Math.round((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return "Just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;
  const weeks = Math.round(days / 7);
  if (weeks < 5) return `${weeks} week${weeks === 1 ? "" : "s"} ago`;
  return formatDate(value);
}

export function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString([], {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function schoolLabel(schoolName) {
  return schoolName ? `Marketplace: ${schoolName}` : "Marketplace: Your School";
}

/** Inline SVG fallback so cards never show a broken-image icon. */
export const FALLBACK_IMAGE =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">' +
      '<rect width="640" height="420" fill="#eaf3f8"/>' +
      '<circle cx="320" cy="168" r="58" fill="#c5dce8"/>' +
      '<path d="M210 300l78-88 52 58 44-48 66 78z" fill="#c5dce8"/>' +
      '<text x="320" y="370" text-anchor="middle" font-family="sans-serif" font-size="22" fill="#5b7786">No image yet</text>' +
      "</svg>"
  );

/** Primary actions depend on the listing type; no action is shown for own listings. */
export function listingActions(listing) {
  if (!listing || listing.is_own || listing.status !== "active") return [];
  const type = listing.listing_type || "sale";
  if (type === "exchange") return [{ key: "propose", label: "Propose Exchange" }];
  if (type === "free") return [{ key: "request", label: "Request Item" }];
  return [
    { key: "offer", label: "Make an Offer" },
    { key: "purchase", label: "Request to Buy" },
  ];
}

export const MARKETPLACE_PAGE_SIZE = 12;
export const BARTER_LIST_PAGE_SIZE = 10;

export const EMPTY_FILTERS = {
  search: "",
  category: "",
  listingType: "",
  condition: "",
  minPrice: "",
  maxPrice: "",
  location: "",
  availability: "",
  sort: "newest",
  tab: "all",
};

export function buildListingQuery(
  filters = EMPTY_FILTERS,
  page = 1,
  pageSize = MARKETPLACE_PAGE_SIZE,
) {
  const query = { page, page_size: pageSize, sort: filters.sort || "newest" };
  if (filters.search?.trim()) query.search = filters.search.trim();
  if (filters.category) query.category = filters.category;
  // `listingType: "all"` is a deliberate override of the quick-tab default.
  if (filters.listingType && filters.listingType !== "all") query.listing_type = filters.listingType;
  if (filters.condition) query.condition = filters.condition;
  if (filters.minPrice !== "" && filters.minPrice !== null && filters.minPrice !== undefined) {
    query.min_price = Number(filters.minPrice);
  }
  if (filters.maxPrice !== "" && filters.maxPrice !== null && filters.maxPrice !== undefined) {
    query.max_price = Number(filters.maxPrice);
  }
  if (filters.location?.trim()) query.location = filters.location.trim();
  if (filters.availability) query.availability = filters.availability;
  if (filters.tab === "requests") query.scope = "requests";
  // An explicit Listing Type choice (including the "all" override) wins over
  // the quick tab. Otherwise the tab narrows the type to match the dropdown.
  else if (!filters.listingType) {
    if (filters.tab === "sale") query.listing_type = "sale";
    else if (filters.tab === "exchange") query.listing_type = "exchange";
    else if (filters.tab === "free") query.listing_type = "free";
  }
  return query;
}

export function buildTransactionQuery(
  { type = "all", from = "", to = "" } = {},
  page = 1,
  pageSize = BARTER_LIST_PAGE_SIZE,
) {
  const query = { page, page_size: pageSize };
  if (type && type !== "all") query.transaction_type = type;
  if (from) query.date_from = from;
  if (to) query.date_to = to;
  return query;
}

export function emptyListingForm() {
  return {
    title: "",
    category: "",
    description: "",
    condition: "",
    listing_type: "sale",
    price_amount: "",
    negotiable: false,
    exchange_item: "",
    exchange_preferences: "",
    pickup_location: "",
    availability_notes: "",
    images: [],
  };
}

export function formFromListing(listing) {
  const base = emptyListingForm();
  if (!listing) return base;
  return {
    ...base,
    title: listing.title || "",
    category: listing.category || "",
    description: listing.description || "",
    condition: listing.condition || "",
    listing_type: listing.listing_type || "sale",
    price_amount: listing.price_amount ?? "",
    negotiable: Boolean(listing.negotiable),
    exchange_item: listing.exchange_item || "",
    exchange_preferences: listing.exchange_preferences || "",
    pickup_location: listing.pickup_location || "",
    availability_notes: listing.availability_notes || "",
    images: (listing.images || []).map((image, index) => ({
      image_id: image.image_id,
      file_url: image.file_url,
      // Existing files are rendered through the authenticated image endpoint;
      // only freshly uploaded blobs use a direct preview.
      preview: null,
      primary: index === 0,
    })),
  };
}

export function validateListingForm(form, published = true) {
  const errors = {};
  if (!form.title?.trim()) errors.title = "Enter an item title";
  if (!form.category) errors.category = "Choose a category";
  if (!form.listing_type || !LISTING_TYPES.some((item) => item.value === form.listing_type)) {
    errors.listing_type = "Choose a listing type";
  }
  if (published && !form.condition) errors.condition = "Choose the item condition";
  if (form.listing_type === "sale" && published) {
    const price = Number(form.price_amount);
    if (form.price_amount === "" || !Number.isFinite(price) || price < 0) {
      errors.price_amount = "Enter a valid non-negative asking price";
    }
  }
  if (form.listing_type === "exchange" && published && !form.exchange_item?.trim() && !form.exchange_preferences?.trim()) {
    errors.exchange_item = "Describe the item you expect or your exchange preferences";
  }
  if (form.images.length > 8) errors.images = "A listing can have at most 8 images";
  return errors;
}

export function toListingPayload(form, status = "active") {
  const amount = form.price_amount === "" || form.price_amount === null || form.price_amount === undefined
    ? null
    : Number(form.price_amount);
  return {
    title: form.title.trim(),
    description: form.description?.trim() || null,
    category: form.category || null,
    listing_type: form.listing_type,
    condition: form.condition || null,
    price_amount: form.listing_type === "sale" ? amount : null,
    negotiable: form.listing_type === "sale" ? Boolean(form.negotiable) : false,
    exchange_item: form.listing_type === "exchange" ? form.exchange_item?.trim() || null : null,
    exchange_preferences: form.listing_type === "exchange" ? form.exchange_preferences?.trim() || null : null,
    pickup_location: form.pickup_location?.trim() || null,
    availability_notes: form.availability_notes?.trim() || null,
    image_ids: form.images.map((image) => image.image_id).filter(Boolean),
    status,
  };
}

export function requestPayload(listing, action, form) {
  const byAction = {
    offer: { request_type: "offer", offered_price: Number(form.price) },
    purchase: { request_type: "purchase", offered_price: Number(form.price) },
    propose: { request_type: "exchange", exchange_listing_id: Number(form.exchange_listing_id) },
    request: { request_type: "request" },
  };
  const payload = byAction[action] || { request_type: "purchase" };
  return {
    listing_id: listing.listing_id,
    ...payload,
    message: form.message?.trim() || null,
  };
}

export function requestActionLabel(action) {
  return LABELS[action] || labelFor(action);
}
