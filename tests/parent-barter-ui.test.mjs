import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  BARTER_LIST_PAGE_SIZE,
  CATEGORIES,
  CONDITIONS,
  EMPTY_FILTERS,
  MARKETPLACE_PAGE_SIZE,
  LISTING_STATUSES,
  LISTING_TYPES,
  REPORT_REASONS,
  REQUEST_STATUSES,
  buildListingQuery,
  buildTransactionQuery,
  conditionLabel,
  emptyListingForm,
  formFromListing,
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
const pagination = source("src/components/ui/Pagination.jsx");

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
    page_size: MARKETPLACE_PAGE_SIZE,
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
    page_size: BARTER_LIST_PAGE_SIZE,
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
  assert.match(page, /useServerPagination\(/);
  assert.match(page, /\.pageItems\.map\(/);
  assert.match(page, /<Pagination \{\.\.\.pager\} \/>/);
  assert.match(page, /<ListingDetailsDrawer/);
  assert.match(drawers, /<RightDrawer/);
  assert.match(shared, /role="tablist"/);
  assert.match(shared, /aria-current=\{active === value\}/);
});

test("ParentBarter uses the guarded parent API for every data operation", () => {
  const endpoints = [
    "listBarterListings", "getBarterListing", "createBarterListing",
    "updateBarterListing", "setBarterListingStatus", "deleteBarterListing",
    "getBarterMyListings", "listAllBarterMyListings", "getBarterSummary", "createBarterRequest",
    "getBarterRequestsSent", "getBarterRequestsReceived", "getBarterRequestSnapshot", "acceptBarterRequest",
    "rejectBarterRequest", "withdrawBarterRequest", "counterBarterRequest",
    "getBarterTransactions", "getBarterTransaction", "confirmBarterTransaction",
    "getBarterFavourites", "addBarterFavourite", "removeBarterFavourite",
    "uploadBarterImages", "fetchBarterImage", "getBarterInquiries",
    "createBarterInquiry", "replyBarterInquiry", "closeBarterInquiry",
    "reportBarterListing",
  ];
  for (const endpoint of endpoints) {
    assert.match(api, new RegExp(`export (?:const|async function) ${endpoint}\\b`));
  }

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
  assert.match(drawers, /ownedPreviews/);
  assert.match(drawers, /URL\.revokeObjectURL\(url\)/);
  assert.match(drawers, /const uploadGeneration = useRef\(0\)/);
  assert.match(drawers, /uploadGeneration\.current \+= 1/);
  assert.match(drawers, /const generation = uploadGeneration\.current/);
  assert.match(drawers, /const isCurrent = \(\) => generation === uploadGeneration\.current/);
  assert.match(drawers, /if \(!isCurrent\(\)\) return;/);
  assert.match(drawers, /Dismiss photo error/);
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

test("listing queries are server-paged and honour an explicit type filter", () => {
  assert.equal(buildListingQuery(EMPTY_FILTERS, 3, 12).page, 3);
  assert.equal(buildListingQuery(EMPTY_FILTERS, 3, 12).page_size, 12);
  assert.equal(
    buildListingQuery({ ...EMPTY_FILTERS, tab: "sale", listingType: "free" }).listing_type,
    "free",
  );
  assert.equal(
    buildListingQuery({ ...EMPTY_FILTERS, tab: "exchange" }).listing_type,
    "exchange",
  );
  assert.equal(
    buildListingQuery({ ...EMPTY_FILTERS, tab: "sale", listingType: "all" }).listing_type,
    undefined,
  );
  assert.equal(buildTransactionQuery({}, 2, 10).page, 2);
  assert.equal(buildTransactionQuery({}, 2, 10).page_size, 10);

  assert.match(pagination, /export function useServerPagination\(/);
  assert.match(pagination, /Math\.ceil\(count \/ pageSize\)/);
  assert.match(views, /import Pagination, \{ usePagination, useServerPagination \}/);
  for (const text of [page, views]) {
    assert.match(text, /total: (?:listings|data|current)\?\.total/);
    assert.match(text, /resetKey:/);
  }
  assert.match(page, /buildListingQuery\(filters, page, MARKETPLACE_PAGE_SIZE\)/);
  assert.doesNotMatch(page, /key=\{`my-listings-\$\{refreshToken\}`\}/);
  assert.doesNotMatch(page, /key=\{`requests-\$\{refreshToken\}`\}/);
  assert.match(page, /refreshToken=\{refreshToken\}/);
});

test("listing edits keep reserved status and wait for pending image uploads", () => {
  assert.match(drawers, /const \[uploading, setUploading\] = useState\(false\)/);
  assert.match(drawers, /setUploading\(true\)/);
  assert.match(drawers, /setUploading\(false\)/);
  assert.match(drawers, /if \(uploading\) \{/);
  assert.match(drawers, /saveDisabled = submitting \|\| uploading \|\| Boolean\(errors\.images\)/);
  assert.match(drawers, /disabled=\{saveDisabled\}/);
  assert.match(drawers, /disabled=\{uploading\} onChange=\{handleFiles\}/);
  assert.match(drawers, /primaryStatus = listing && listing\.status !== "draft" \? listing\.status : "active"/);
  assert.match(drawers, /\{listing && listing\.status !== "draft" \? "Save Changes" : "Publish Listing"\}/);
  assert.match(page, /if \(status && status !== owner\.listing\.status\)/);

  const existing = formFromListing({ images: [{ image_id: 9, file_url: "https://example.test/9.png" }] });
  assert.equal(existing.images[0].image_id, 9);
  assert.equal(existing.images[0].preview, null);
  assert.match(drawers, /image\.preview\?\.startsWith\?\.\("blob:"\)/);
  assert.match(drawers, /<BarterImage imageId=\{image\.image_id\}/);
  assert.match(shared, /type="button"/);
  assert.match(shared, /onClick=\{onClick\}/);
  assert.match(shared, /aria-pressed=\{pressed === undefined \? undefined : Boolean\(pressed\)\}/);
});

test("request responses keep their direction and buyers can accept counteroffers", () => {
  // The failed-tab-switch case is covered behaviorally in
  // tests/parent-barter-browser.spec.mjs, not by source-pattern assertions.
  assert.match(views, /Accept Counteroffer/);
  assert.match(drawers, /canAcceptCounteroffer/);
  assert.match(drawers, /onRespond\?\.\(request, "accept"\)/);
  assert.match(page, /barterApi\.acceptBarterRequest\(request\.request_id, request\.revision\)/);
});

test("mutations only close their own drawer and replies update the open thread", () => {
  assert.match(page, /const drawerRef = useRef\(null\)/);
  assert.match(page, /function setDrawerNow\(next\)/);
  assert.match(page, /drawerRef\.current === owner/);
  assert.match(page, /setDrawerNow\(null\)/);
  assert.match(page, /const closeOwnDrawer = \{ owner, close: true \}/);
  assert.match(page, /onSuccess: \(updated\) =>/);
  assert.match(page, /replyVersion: \(current\.replyVersion \|\| 0\) \+ 1/);
  assert.match(page, /pendingMutations\.current \+= 1/);
  assert.match(page, /pendingMutations\.current === 0/);
  assert.match(page, /statusChangeFailed/);
  assert.match(drawers, /disabled=\{submitting\} onClick=\{\(\) => onCloseInquiry/);
  assert.match(drawers, /useEffect\(\(\) => \{\s*setBody\(""\);/s);
  assert.match(drawers, /disabled=\{submitting\}/);
  assert.match(drawers, /replyVersion = 0/);
});

test("favourite changes refresh the open detail drawer", () => {
  assert.match(page, /const \[favouriteVersion, setFavouriteVersion\] = useState\(0\)/);
  assert.match(page, /setFavouriteVersion\(\(version\) => version \+ 1\)/);
  assert.match(page, /favouriteVersion=\{favouriteVersion\}/);
  assert.match(drawers, /\[listingId, favouriteVersion\]/);
  assert.match(drawers, /disabled=\{favouriteBusy \|\| loading \|\| Boolean\(error\) \|\| !listing\}/);
});

test("exchange inventory failures stay visible and retryable in the detail drawer", () => {
  assert.match(page, /loading: myListingsLoading/);
  assert.match(page, /error: myListingsError/);
  assert.match(page, /refetch: refetchMyListings/);
  assert.match(page, /myListingsLoading=\{myListingsLoading\}/);
  assert.match(page, /myListingsError=\{myListingsError\}/);
  assert.match(page, /onRetryMyListings=\{refetchMyListings\}/);
  assert.match(drawers, /myListingsError && \(/);
  assert.match(drawers, /Inventory unavailable/);
  assert.match(drawers, /onClick=\{onRetryMyListings\}>Retry<\/Button>/);
  assert.match(
    drawers,
    /!exchangeId \|\| myListingsLoading \|\| Boolean\(myListingsError\)/,
  );
  assert.match(barterStyles, /\.exchangePicker \{/);
  assert.match(barterStyles, /\.exchangeError \{/);
});
