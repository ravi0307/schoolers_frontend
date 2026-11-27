import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  CATEGORIES,
  CONDITIONS,
  EMPTY_FILTERS,
  LISTING_STATUSES,
  LISTING_TYPES,
  REPORT_REASONS,
  REQUEST_STATUSES,
  buildListingQuery,
  buildTransactionQuery,
  conditionLabel,
  emptyListingForm,
  formatDate,
  formatPrice,
  labelFor,
  listingActions,
  requestPayload,
  requestTypeLabel,
  schoolLabel,
  statusLabel,
  statusTone,
  toListingPayload,
  typeTone,
  validateListingForm,
} from "../src/utils/parentBarter.js";

const source = (file) => fs.readFileSync(path.resolve(file), "utf8");

const page = source("src/pages/parent/ParentBarter.jsx");
const pageStyles = source("src/pages/parent/ParentBarter.module.css");
const api = source("src/api/barter.js");
const utils = source("src/utils/parentBarter.js");
const shared = source("src/components/parent/barter/BarterShared.jsx");
const drawers = source("src/components/parent/barter/BarterDrawers.jsx");
const views = source("src/components/parent/barter/BarterViews.jsx");
const barterStyles = source("src/components/parent/barter/Barter.module.css");
const shell = source("src/components/layout/ParentShell.jsx");

test("barter vocabulary covers every required category, condition and status", () => {
  assert.deepEqual(CATEGORIES.map((item) => item.value), [
    "books_stationery", "uniforms", "bags", "sports",
    "toys_games", "electronics", "educational", "other",
  ]);
  assert.deepEqual(CONDITIONS.map((item) => item.value), [
    "new", "like_new", "good", "fair", "used",
  ]);
  assert.deepEqual(LISTING_TYPES.map((item) => item.value), ["sale", "exchange", "free"]);
  assert.deepEqual(LISTING_STATUSES.map((item) => item.value), [
    "active", "draft", "reserved", "completed", "withdrawn", "expired",
  ]);
  assert.deepEqual(REQUEST_STATUSES.map((item) => item.value), [
    "pending", "accepted", "rejected", "countered", "withdrawn", "completed",
  ]);
  assert.ok(REPORT_REASONS.some((item) => item.value === "prohibited"));

  assert.equal(conditionLabel("like_new"), "Like New");
  assert.equal(statusLabel("active"), "Available");
  assert.equal(requestTypeLabel("purchase"), "Request to Buy");
  assert.equal(labelFor("custom_value"), "Custom Value");
});

test("approved status and listing-type colours are used consistently", () => {
  assert.equal(statusTone("active"), "success");
  assert.equal(statusTone("free"), "success");
  assert.equal(statusTone("completed"), "success");
  assert.equal(statusTone("exchange"), "info");
  assert.equal(statusTone("sale"), "cyan");
  assert.equal(statusTone("pending"), "warning");
  assert.equal(statusTone("reserved"), "purple");
  assert.equal(statusTone("withdrawn"), "muted");
  assert.equal(typeTone("exchange"), "info");
  assert.equal(typeTone("sale"), "cyan");

  for (const tone of ["Success", "Info", "Cyan", "Warning", "Purple", "Muted", "Danger"]) {
    assert.match(barterStyles, new RegExp(`\\.tone${tone}\\s*\\{`));
  }
});

test("price formatting and primary actions match the listing type", () => {
  assert.equal(formatPrice({ listing_type: "free" }), "Free");
  assert.equal(formatPrice({ listing_type: "exchange", exchange_item: "Class IV maths book" }), "Exchange: Class IV maths book");
  assert.equal(formatPrice({ listing_type: "exchange" }), "For Exchange");
  assert.match(formatPrice({ listing_type: "sale", price_amount: 1250 }), /₹1,250/);
  assert.match(formatPrice({ listing_type: "sale", price_amount: 100, negotiable: true }), /negotiable/);
  assert.equal(formatDate(null), "—");

  assert.deepEqual(listingActions({ listing_type: "sale", status: "active" }), [
    { key: "offer", label: "Make an Offer" },
    { key: "purchase", label: "Request to Buy" },
  ]);
  assert.deepEqual(listingActions({ listing_type: "exchange", status: "active" }), [
    { key: "propose", label: "Propose Exchange" },
  ]);
  assert.deepEqual(listingActions({ listing_type: "free", status: "active" }), [
    { key: "request", label: "Request Item" },
  ]);
  assert.deepEqual(listingActions({ listing_type: "sale", status: "active", is_own: true }), []);
  assert.deepEqual(listingActions({ listing_type: "sale", status: "reserved" }), []);
  assert.equal(schoolLabel("Springfield School"), "Marketplace: Springfield School");
  assert.equal(schoolLabel(null), "Marketplace: Your School");
});

test("filters and transactions never encode a client-supplied school identity", () => {
  const query = buildListingQuery({
    ...EMPTY_FILTERS,
    search: "  maths book  ",
    category: "books_stationery",
    listingType: "sale",
    condition: "good",
    minPrice: "50",
    maxPrice: "500",
    location: "School gate",
    availability: "active",
    sort: "price_asc",
  });
  assert.deepEqual(query, {
    page: 1,
    page_size: 100,
    sort: "price_asc",
    search: "maths book",
    category: "books_stationery",
    listing_type: "sale",
    condition: "good",
    min_price: 50,
    max_price: 500,
    location: "School gate",
    availability: "active",
  });
  assert.deepEqual(buildListingQuery({ ...EMPTY_FILTERS, tab: "requests" }).scope, "requests");
  assert.deepEqual(buildListingQuery({ ...EMPTY_FILTERS, tab: "free" }).listing_type, "free");
  assert.deepEqual(buildTransactionQuery({ type: "exchange", from: "2026-01-01", to: "2026-01-31" }), {
    page: 1,
    page_size: 100,
    transaction_type: "exchange",
    date_from: "2026-01-01",
    date_to: "2026-01-31",
  });

  for (const text of [api, utils, page, shared, drawers, views]) {
    assert.doesNotMatch(text, /school_id/);
  }
});

test("listing validation and payloads enforce type-specific rules", () => {
  const invalid = emptyListingForm();
  assert.equal(validateListingForm(invalid).title, "Enter an item title");
  assert.equal(validateListingForm(invalid).category, "Choose a category");
  assert.equal(validateListingForm(invalid).price_amount, "Enter a valid non-negative asking price");
  assert.deepEqual(validateListingForm(invalid, false).price_amount, undefined);

  const sale = {
    ...emptyListingForm(),
    title: "  Maths textbook  ",
    category: "books_stationery",
    condition: "good",
    listing_type: "sale",
    price_amount: "250.50",
    negotiable: true,
    pickup_location: "School gate",
    images: [{ image_id: 7 }, { image_id: 9 }],
  };
  assert.deepEqual(validateListingForm(sale), {});
  assert.deepEqual(toListingPayload(sale), {
    title: "Maths textbook",
    description: null,
    category: "books_stationery",
    listing_type: "sale",
    condition: "good",
    price_amount: 250.5,
    negotiable: true,
    exchange_item: null,
    exchange_preferences: null,
    pickup_location: "School gate",
    availability_notes: null,
    image_ids: [7, 9],
    status: "active",
  });

  const exchange = { ...sale, listing_type: "exchange", price_amount: "", negotiable: true };
  assert.ok(validateListingForm(exchange).exchange_item);
  const payload = toListingPayload({ ...exchange, exchange_preferences: "Science book" }, "draft");
  assert.equal(payload.price_amount, null);
  assert.equal(payload.negotiable, false);
  assert.equal(payload.exchange_preferences, "Science book");
  assert.equal(payload.status, "draft");
});

test("requests map to guarded backend payloads", () => {
  const listing = { listing_id: 42 };
  assert.deepEqual(requestPayload(listing, "offer", { price: "120", message: "  hello  " }), {
    listing_id: 42,
    request_type: "offer",
    offered_price: 120,
    message: "hello",
  });
  assert.equal(requestPayload(listing, "purchase", { price: "200" }).request_type, "purchase");
  assert.equal(requestPayload(listing, "propose", { exchange_listing_id: "8" }).exchange_listing_id, 8);
  assert.equal(requestPayload(listing, "request", {}).request_type, "request");
});

test("ParentBarter exposes all nine screens, filters and marketplace actions", () => {
  const ui = page + shared + drawers + views + utils;
  const screens = [
    "Marketplace", "Item Details", "Create a Listing", "Edit Listing",
    "My Listings", "My Requests", "Exchange History", "Communication",
    "Guidelines",
  ];
  for (const screen of screens) assert.ok(ui.includes(screen), `${screen} screen is required`);

  for (const label of [
    "Search by item name", "All categories", "Listing Type", "Item Condition",
    "Min Price", "Max Price", "Pickup Location", "Availability Status",
    "Sort by", "Clear Filters", "All Items", "For Sale", "For Exchange",
    "Free", "Requests",
  ]) {
    assert.ok(page.includes(label), `${label} filter is required`);
  }

  for (const action of [
    "Make an Offer", "Request to Buy", "Propose Exchange", "Request Item",
    "View Details", "Contact Seller", "Save Listing", "Report Listing",
    "Confirm Handover", "Confirm Receipt", "Accept", "Reject",
    "Counter Offer", "Withdraw Request", "Mark as Reserved", "Mark as Sold",
    "Mark as Exchanged", "Mark as Given Away", "Publish", "Delete / Withdraw",
  ]) {
    assert.ok(ui.includes(action), `${action} action is required`);
  }

  assert.match(page, /const VIEWS = \[/);
  assert.match(page, /usePagination\(/);
  assert.match(page, /\.pageItems\.map\(/);
  assert.match(page, /<Pagination \{\.\.\.pager\} \/>/);
  assert.match(page, /<ListingDetailsDrawer/);
  assert.match(drawers, /<SideDrawer/);
  assert.match(shared, /role="tablist"/);
  assert.match(shared, /aria-current=\{active === value\}/);
});

test("ParentBarter uses the guarded parent API for every data operation", () => {
  const endpoints = [
    "listBarterListings", "getBarterListing", "createBarterListing",
    "updateBarterListing", "setBarterListingStatus", "deleteBarterListing",
    "getBarterMyListings", "getBarterSummary", "createBarterRequest",
    "getBarterRequestsSent", "getBarterRequestsReceived", "acceptBarterRequest",
    "rejectBarterRequest", "withdrawBarterRequest", "counterBarterRequest",
    "getBarterTransactions", "getBarterTransaction", "confirmBarterTransaction",
    "getBarterFavourites", "addBarterFavourite", "removeBarterFavourite",
    "uploadBarterImages", "fetchBarterImage", "getBarterInquiries",
    "createBarterInquiry", "replyBarterInquiry", "closeBarterInquiry",
    "reportBarterListing",
  ];
  for (const endpoint of endpoints) assert.match(api, new RegExp(`export const ${endpoint}\\b`));

  assert.match(api, /export const acceptBarterRequest = \(id, expectedRevision\)/);
  assert.match(api, /expected_revision: expectedRevision/);
  assert.match(page, /acceptBarterRequest\(request\.request_id, request\.revision\)/);

  assert.match(api, /client\.get\("\/barter\/listings", params\(query\)\)/);
  assert.match(api, /client\.get\("\/barter\/summary"\)/);
  assert.match(api, /client\.post\("\/barter\/listings", data\)/);
  assert.match(api, /client\.post\("\/barter\/requests", data\)/);
  assert.match(api, /client\.get\("\/barter\/favourites"\)/);
  assert.match(api, /\.post\("\/barter\/images", form/);
  assert.match(api, /responseType: "blob"/);
  assert.match(api, /client\.post\("\/barter\/reports", data\)/);

  assert.match(page, /barterApi\.listBarterListings\(query\)/);
  assert.match(page, /barterApi\.getBarterSummary\(\)/);
  assert.match(page, /barterApi\.getBarterFavourites\(\)/);
  assert.match(page, /barterApi\.createBarterListing\(payload\)/);
  assert.match(page, /barterApi\.createBarterRequest\(payload\)/);
  assert.match(page, /barterApi\.confirmBarterTransaction\(/);
  assert.match(page, /barterApi\.reportBarterListing\(payload\)/);
});

test("image upload supports previews, up to eight files and a primary selection", () => {
  assert.match(drawers, /accept="image\/\*" multiple/);
  assert.match(drawers, /uploadBarterImages\(files\)/);
  assert.match(drawers, /A listing can have at most 8 images/);
  assert.match(drawers, /URL\.createObjectURL\(files\[index\]\)/);
  assert.match(drawers, /Make primary/);
  assert.match(drawers, /Remove image/);
  assert.match(drawers, /Up to 8 genuine photos/);
  assert.match(shared, /fetchBarterImage\(imageId\)/);
  assert.match(shared, /URL\.createObjectURL\(blob\)/);
  assert.match(shared, /URL\.revokeObjectURL\(objectUrl\)/);
  assert.match(utils, /FALLBACK_IMAGE/);
});

test("school isolation and private contact details are protected in the UI", () => {
  const ui = shared + drawers + views + page;
  assert.match(shared, /Only parents linked to this school can see these listings/);
  assert.match(shared, /Verified school community/);
  assert.match(drawers, /Only display names are shared\. Contact details are never shown publicly/);
  assert.match(drawers, /Phone numbers and email addresses are never sent automatically/);
  assert.match(views, /visible only to authenticated parents linked to the same school/);
  assert.match(views, /Personal phone numbers and email addresses are never shown publicly/);
  assert.doesNotMatch(ui, /seller_phone|seller_email|phone_number|email_address/);
  assert.match(utils, /Marketplace: \$\{schoolName\}/);
  assert.match(page, /<SchoolStrip schoolName=\{schoolName\} \/>/);
  assert.doesNotMatch(api, /school_id/);
});

test("parent sidebar keeps the Barter route under the Community section", () => {
  assert.match(shell, /section: "Student Services"/);
  assert.match(shell, /section: "Community"/);
  assert.match(shell, /\{\s*to: "\/parent\/barter", icon: Backpack, label: "Barter"\s*\}/);
  assert.match(shell, /to: "\/parent\/trips", icon: History, label: "Trip History"/);
  assert.match(shell, /entry\.label === "Communication"/);
  assert.doesNotMatch(shell, /section: "Activities"/);
  assert.doesNotMatch(shell, /section: "Schedule & Attendance"/);
});

test("barter layout is responsive and the page shell stays intact", () => {
  assert.match(barterStyles, /grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(barterStyles, /@media \(max-width: 75rem\)/);
  assert.match(barterStyles, /@media \(max-width: 48rem\)/);
  assert.match(barterStyles, /\.summaryGrid,\s*\.cardGrid,\s*\.filterBar,\s*\.detailGrid,\s*\.formGrid \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  assert.match(barterStyles, /\.listRow \{[^}]*flex-direction: column/s);
  assert.match(pageStyles, /\.page \{[^}]*flex-direction: column/s);
  assert.match(pageStyles, /@media \(max-width: 48rem\)/);
});
