import { useMemo, useRef, useState } from "react";
import { ArrowLeftRight, Plus, Search, SlidersHorizontal } from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import Button from "../../components/ui/Button";
import { Empty, ErrorBanner, Spinner } from "../../components/ui/Primitives";
import Pagination, { useServerPagination } from "../../components/ui/Pagination";
import { useApi } from "../../hooks/useApi";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import * as barterApi from "../../api/barter";
import { apiErrorMessage } from "../../api/client";
import {
  CATEGORIES,
  CONDITIONS,
  EMPTY_FILTERS,
  MARKETPLACE_PAGE_SIZE,
  buildListingQuery,
} from "../../utils/parentBarter";
import {
  ListingCard,
  SchoolStrip,
  SummaryCards,
  TabStrip,
} from "../../components/parent/barter/BarterShared";
import {
  InquiryDrawer,
  ListingDetailsDrawer,
  ListingFormDrawer,
  ReportDrawer,
  RequestDetailDrawer,
  RequestDrawer,
  TransactionDrawer,
} from "../../components/parent/barter/BarterDrawers";
import {
  GuidelinesView,
  HistoryView,
  InquiriesView,
  MyListingsView,
  RequestsView,
} from "../../components/parent/barter/BarterViews";
import styles from "./ParentBarter.module.css";
import barterStyles from "../../components/parent/barter/Barter.module.css";

const VIEWS = [
  { value: "marketplace", label: "Marketplace" },
  { value: "my-listings", label: "My Listings" },
  { value: "requests", label: "My Requests" },
  { value: "history", label: "Exchange History" },
  { value: "inquiries", label: "Communication" },
  { value: "guidelines", label: "Guidelines" },
];

const HEADERS = {
  marketplace: {
    title: "Barter",
    subtitle: "Buy, sell, exchange or donate items within your school community.",
  },
  "my-listings": {
    title: "My Listings",
    subtitle: "Manage the items you have listed on the school barter.",
  },
  requests: {
    title: "My Requests",
    subtitle: "Track your item requests and offers from other parents.",
  },
  history: {
    title: "Exchange History",
    subtitle: "Your completed sales, exchanges and donations.",
  },
  inquiries: {
    title: "Communication",
    subtitle: "School-only conversations about items you are interested in.",
  },
  guidelines: {
    title: "Barter Guidelines",
    subtitle: "Please follow these guidelines to keep the school marketplace safe and useful.",
  },
};

const MARKET_TABS = [
  { value: "all", label: "All Items" },
  { value: "sale", label: "For Sale" },
  { value: "exchange", label: "For Exchange" },
  { value: "free", label: "Free" },
  { value: "requests", label: "Requests" },
];

const SORTS = [
  { value: "newest", label: "Newest" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
];

const ACTIVE_MY_STATUS = { page: 1, page_size: 100, status: "all_active" };

export default function ParentBarter() {
  const toast = useToast();
  const { user } = useAuth();
  const [view, setView] = useState("marketplace");
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [drawer, setDrawer] = useState(null);
  const drawerRef = useRef(null);
  const pendingMutations = useRef(0);
  const [busy, setBusy] = useState(false);
  const [favouriteBusy, setFavouriteBusy] = useState(null);
  const [favouriteVersion, setFavouriteVersion] = useState(0);
  const [refreshToken, setRefreshToken] = useState(0);
  const [page, setPage] = useState(1);
  const [moreFilters, setMoreFilters] = useState(false);

  // Count active filters (non-default values for advanced filters)
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.minPrice !== "" && filters.minPrice !== null && filters.minPrice !== undefined) count++;
    if (filters.maxPrice !== "" && filters.maxPrice !== null && filters.maxPrice !== undefined) count++;
    if (filters.location !== "" && filters.location !== null && filters.location !== undefined) count++;
    if (filters.availability !== "" && filters.availability !== null && filters.availability !== undefined) count++;
    return count;
  }, [filters.minPrice, filters.maxPrice, filters.location, filters.availability]);

  const query = useMemo(
    () => buildListingQuery(filters, page, MARKETPLACE_PAGE_SIZE),
    [filters, page],
  );
  const myListingsQuery = useMemo(() => ACTIVE_MY_STATUS, []);

  const {
    data: summary,
    error: summaryError,
  } = useApi(() => barterApi.getBarterSummary(), [refreshToken]);
  const {
    data: listings,
    loading: listingsLoading,
    error: listingsError,
    refetch: refetchListings,
  } = useApi(
    () => barterApi.listBarterListings(query),
    [query, refreshToken],
    { clearOnChange: true, clearOnError: true },
  );
  const { data: favourites } = useApi(() => barterApi.getBarterFavourites(), [refreshToken]);
  const {
    data: myListings,
    loading: myListingsLoading,
    error: myListingsError,
    refetch: refetchMyListings,
  } = useApi(
    () => barterApi.listAllBarterMyListings(myListingsQuery),
    [myListingsQuery, refreshToken],
    { clearOnChange: true, clearOnError: true },
  );

  const favouriteIds = new Set((favourites || []).map((item) => item.listing_id));
  const items = (listings?.items || []).map((listing) => ({
    ...listing,
    is_favourite: favouriteIds.has(listing.listing_id),
  }));
  const pager = useServerPagination({
    page,
    setPage,
    items,
    total: listings?.total,
    resetKey: filters,
    pageSize: MARKETPLACE_PAGE_SIZE,
  });
  const schoolName = summary?.school_name || listings?.items?.[0]?.school_name;
  const exchangeListings = (myListings?.items || []).filter(
    (item) => ["active", "reserved"].includes(item.status) && item.listing_type === "exchange",
  );

  function refresh() {
    setRefreshToken((token) => token + 1);
  }

  function setFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  }

  function clearFilters() {
    setFilters({ ...EMPTY_FILTERS, tab: filters.tab });
    setPage(1);
  }

  function changeMarketTab(tab) {
    // "all" is an explicit override: on a type quick-tab it removes the type
    // restriction instead of silently keeping the tab's type in the query.
    setFilters((current) => ({
      ...current,
      tab,
      listingType: ["sale", "exchange", "free"].includes(tab) ? tab : "",
    }));
    setPage(1);
  }

  // Keep a synchronous ref so a save that resolves after the parent switched
  // drawers cannot clear the newer drawer.
  function setDrawerNow(next) {
    const resolved = typeof next === "function" ? next(drawerRef.current) : next;
    drawerRef.current = resolved;
    setDrawer(resolved);
    return resolved;
  }

  async function mutate(action, message, options = {}) {
    const { owner = null, close = false, onSuccess, onError, refreshOnError = false } = options;
    // A ref counter keeps submission controls locked until every overlapping
    // mutation finishes; an older `finally` cannot unlock a newer operation.
    pendingMutations.current += 1;
    setBusy(true);
    try {
      const result = await action();
      const shouldClose = typeof close === "function" ? close(result) : close;
      if (shouldClose && owner && drawerRef.current === owner) setDrawerNow(null);
      toast(typeof message === "function" ? message(result) : message);
      refresh();
      if (onSuccess) await onSuccess(result);
    } catch (err) {
      toast(apiErrorMessage(err));
      if (refreshOnError) refresh();
      if (onError) {
        try {
          await onError(err);
        } catch (recoveryErr) {
          toast(apiErrorMessage(recoveryErr));
        }
      }
    } finally {
      pendingMutations.current -= 1;
      if (pendingMutations.current === 0) setBusy(false);
    }
  }

  function openDetails(listing) {
    setDrawerNow({ type: "details", listingId: listing.listing_id, listing });
  }

  function openAction(listing, action, extra = {}) {
    setDrawerNow({ type: "request", listing, action, initialExchangeId: extra.exchange_listing_id });
  }

  async function toggleFavourite(listing) {
    if (!listing) return;
    setFavouriteBusy(listing.listing_id);
    try {
      if (listing.is_favourite) await barterApi.removeBarterFavourite(listing.listing_id);
      else await barterApi.addBarterFavourite(listing.listing_id);
      refresh();
      setFavouriteVersion((version) => version + 1);
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setFavouriteBusy(null);
    }
  }

  function handleDrawerSubmit(payload, status) {
    if (!drawer) return;
    const owner = drawer;
    const closeOwnDrawer = { owner, close: true };
    if (owner.type === "create") {
      mutate(() => barterApi.createBarterListing(payload), "Listing published successfully", closeOwnDrawer);
    } else if (owner.type === "edit") {
      const { status: _ignoredStatus, ...update } = payload;
      mutate(
        async () => {
          await barterApi.updateBarterListing(owner.listing.listing_id, update);
          if (status && status !== owner.listing.status) {
            try {
              await barterApi.setBarterListingStatus(owner.listing.listing_id, status);
            } catch (statusError) {
              // The field edits are already saved. Report partial success and
              // keep the drawer open so only the status change is retried.
              return { statusChangeFailed: true, statusError };
            }
          }
          return {};
        },
        (result) => result?.statusChangeFailed
          ? "Listing edits saved. The item is still active; retry the status change."
          : "Listing updated",
        { ...closeOwnDrawer, close: (result) => !result?.statusChangeFailed },
      );
    } else if (owner.type === "request") {
      mutate(() => barterApi.createBarterRequest(payload), "Request sent to the seller", closeOwnDrawer);
    } else if (owner.type === "inquiryNew") {
      mutate(
        () => barterApi.createBarterInquiry({ listing_id: owner.listing.listing_id, body: payload }),
        "Inquiry sent securely",
        closeOwnDrawer,
      );
    } else if (owner.type === "inquiryThread") {
      mutate(
        () => barterApi.replyBarterInquiry(owner.inquiry.inquiry_id, payload),
        "Reply sent",
        {
          owner,
          close: false,
          onSuccess: (updated) => {
            if (drawerRef.current !== owner) return;
            setDrawerNow((current) => ({
              ...current,
              inquiry: updated || owner.inquiry,
              replyVersion: (current.replyVersion || 0) + 1,
            }));
          },
        },
      );
    } else if (owner.type === "report") {
      mutate(() => barterApi.reportBarterListing(payload), "Report submitted to your school", closeOwnDrawer);
    }
  }

  function respondRequest(request, action, options = {}) {
    if (action === "accept") {
      // Bind acceptance to the counteroffer revision the parent actually saw.
      // If it is stale, reload both the drawer snapshot and the list so a retry
      // uses the current revision instead of replaying the rejected one.
      mutate(
        () => barterApi.acceptBarterRequest(request.request_id, request.revision),
        "Request accepted",
        {
          ...options,
          refreshOnError: true,
          onError: async (err) => {
            const current = await barterApi.getBarterRequestSnapshot(request);
            if (
              current &&
              drawerRef.current?.type === "requestDetail" &&
              drawerRef.current.request.request_id === request.request_id
            ) {
              setDrawerNow((drawerNow) => ({ ...drawerNow, request: current }));
            }
            await options.onError?.(err);
          },
        },
      );
      return;
    }
    const api = {
      reject: barterApi.rejectBarterRequest,
      withdraw: barterApi.withdrawBarterRequest,
    }[action];
    if (!api) return;
    mutate(
      () => api(request.request_id),
      `Request ${action === "withdraw" ? "withdrawn" : action + "ed"}`,
      options,
    );
  }

  return (
    <div className={styles.page}>
      <PageHeader
        title={HEADERS[view].title}
        subtitle={HEADERS[view].subtitle}
        icon={<ArrowLeftRight size={22} aria-hidden="true" />}
        action={
          view === "marketplace" ? (
            <SchoolStrip schoolName={schoolName} />
          ) : view === "my-listings" ? (
            <Button variant="primary" disabled={busy} onClick={() => setDrawerNow({ type: "create" })}>
              <Plus size={16} aria-hidden="true" /> Create Listing
            </Button>
          ) : undefined
        }
      />

      {view === "marketplace" && (
        <>
          <SummaryCards summary={summary} onNavigate={setView} />
          <ErrorBanner message={summaryError} />

          <TabStrip tabs={VIEWS} active={view} onChange={setView} label="Barter pages" variant="plain" />
          <TabStrip tabs={MARKET_TABS} active={filters.tab} onChange={changeMarketTab} label="Marketplace categories" />

          <div className={barterStyles.filterBar}>
            <div className={barterStyles.searchBox}>
              <Search size={15} aria-hidden="true" />
              <input
                id="barter-search"
                value={filters.search}
                onChange={(e) => setFilter("search", e.target.value)}
                placeholder="Search items..."
                aria-label="Search by item name"
              />
            </div>
            <select
              id="barter-filter-category"
              className={barterStyles.formSelect}
              aria-label="Category"
              value={filters.category}
              onChange={(e) => setFilter("category", e.target.value)}
            >
              <option value="">All categories</option>
              {CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
            <select
              id="barter-filter-condition"
              className={barterStyles.formSelect}
              aria-label="Item Condition"
              value={filters.condition}
              onChange={(e) => setFilter("condition", e.target.value)}
            >
              <option value="">Any condition</option>
              {CONDITIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
            <select
              id="barter-filter-type"
              className={barterStyles.formSelect}
              aria-label="Listing Type"
              value={filters.listingType}
              onChange={(e) => setFilter("listingType", e.target.value)}
            >
              <option value="all">All types</option>
              <option value="sale">For Sale</option>
              <option value="exchange">For Exchange</option>
              <option value="free">Free</option>
            </select>
            <select
              id="barter-sort"
              className={barterStyles.formSelect}
              aria-label="Sort by"
              value={filters.sort}
              onChange={(e) => setFilter("sort", e.target.value)}
            >
              {SORTS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
            <Button variant="primary" disabled={busy} onClick={() => setDrawerNow({ type: "create" })}>
              <Plus size={16} aria-hidden="true" /> Create Listing
            </Button>
            <div className={barterStyles.filterExtra}>
              <button
                type="button"
                className={barterStyles.moreToggle}
                aria-expanded={moreFilters}
                onClick={() => setMoreFilters((open) => !open)}
              >
                <SlidersHorizontal size={14} aria-hidden="true" />
                {moreFilters ? "Hide" : "More"} filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
              </button>
              <Button variant="subtle" onClick={clearFilters}>Clear Filters</Button>
            </div>
            {moreFilters && (
              <div className={barterStyles.advancedGrid}>
                <div className={barterStyles.filterField}>
                  <label htmlFor="barter-min-price">Min Price</label>
                  <input id="barter-min-price" type="number" min="0" className={barterStyles.formInput} value={filters.minPrice} onChange={(e) => setFilter("minPrice", e.target.value)} placeholder="₹" />
                </div>
                <div className={barterStyles.filterField}>
                  <label htmlFor="barter-max-price">Max Price</label>
                  <input id="barter-max-price" type="number" min="0" className={barterStyles.formInput} value={filters.maxPrice} onChange={(e) => setFilter("maxPrice", e.target.value)} placeholder="₹" />
                </div>
                <div className={barterStyles.filterField}>
                  <label htmlFor="barter-location">Pickup Location</label>
                  <input id="barter-location" className={barterStyles.formInput} value={filters.location} onChange={(e) => setFilter("location", e.target.value)} placeholder="e.g. School gate" />
                </div>
                <div className={barterStyles.filterField}>
                  <label htmlFor="barter-availability">Availability Status</label>
                  <select id="barter-availability" className={barterStyles.formSelect} value={filters.availability} onChange={(e) => setFilter("availability", e.target.value)}>
                    <option value="">Any status</option>
                    <option value="active">Available</option>
                    <option value="reserved">Reserved</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {listingsLoading && <Spinner label="Loading marketplace" />}
          {listingsError && (
            <div className={barterStyles.filterActions}>
              <ErrorBanner message={listingsError} />
              <Button variant="outline" onClick={refetchListings}>Retry</Button>
            </div>
          )}
          {!listingsLoading && (
            <>
              {pager.pageItems.length ? (
                <div className={barterStyles.cardGrid}>
                  {pager.pageItems.map((listing) => (
                    <ListingCard
                      key={listing.listing_id}
                      listing={listing}
                      onView={openDetails}
                      onAction={openAction}
                      onFavourite={toggleFavourite}
                      onInquiry={(item) => setDrawerNow({ type: "inquiryNew", listing: item })}
                      favouriteBusy={favouriteBusy === listing.listing_id}
                    />
                  ))}
                </div>
              ) : (
                <div className={barterStyles.emptyWrap}>
                  <Empty title="No listings found" description="Try changing or clearing your filters." />
                </div>
              )}
              <Pagination {...pager} />
            </>
          )}
        </>
      )}

      {view !== "marketplace" && (
        <TabStrip tabs={VIEWS} active={view} onChange={setView} label="Barter pages" variant="plain" />
      )}

      {view === "my-listings" && (
        <MyListingsView
          refreshToken={refreshToken}
          onView={openDetails}
          onEdit={(listing) => setDrawerNow({ type: "edit", listing })}
          onStatus={(listing, status) => mutate(
            () => status === "withdrawn"
              ? barterApi.deleteBarterListing(listing.listing_id)
              : barterApi.setBarterListingStatus(listing.listing_id, status),
            "Listing status updated",
          )}
          onDelete={(listing) => mutate(() => barterApi.deleteBarterListing(listing.listing_id), "Listing withdrawn")}
        />
      )}

      {view === "requests" && (
        <RequestsView
          refreshToken={refreshToken}
          onView={(request) => setDrawerNow({ type: "requestDetail", request })}
          onRespond={respondRequest}
          onCounter={(request) => setDrawerNow({ type: "requestDetail", request })}
        />
      )}

      {view === "history" && (
        <HistoryView
          refreshToken={refreshToken}
          onView={(transaction) => setDrawerNow({ type: "transaction", transactionId: transaction.transaction_id, transaction })}
          onConfirm={(transaction, party) => mutate(
            () => barterApi.confirmBarterTransaction(transaction.transaction_id, party),
            "Completion confirmed",
          )}
        />
      )}

      {view === "inquiries" && (
        <InquiriesView
          refreshToken={refreshToken}
          onOpen={(inquiry) => setDrawerNow({ type: "inquiryThread", inquiry, replyVersion: 0 })}
        />
      )}

      {view === "guidelines" && <GuidelinesView schoolName={schoolName} />}

      {drawer?.type === "details" && (
        <ListingDetailsDrawer
          listingId={drawer.listingId}
          initial={drawer.listing}
          myListings={exchangeListings}
          myListingsLoading={myListingsLoading}
          myListingsError={myListingsError}
          onRetryMyListings={refetchMyListings}
          onClose={() => setDrawerNow(null)}
          onAction={openAction}
          onFavourite={toggleFavourite}
          onReport={(listing) => setDrawerNow({ type: "report", listing })}
          onInquiry={(listing) => setDrawerNow({ type: "inquiryNew", listing })}
          favouriteBusy={Boolean(favouriteBusy)}
          favouriteVersion={favouriteVersion}
        />
      )}
      {(drawer?.type === "create" || drawer?.type === "edit") && (
        <ListingFormDrawer
          listing={drawer.type === "edit" ? drawer.listing : null}
          onClose={() => setDrawerNow(null)}
          onSave={handleDrawerSubmit}
          submitting={busy}
        />
      )}
      {drawer?.type === "request" && (
        <RequestDrawer
          listing={drawer.listing}
          action={drawer.action}
          myListings={myListings?.items || []}
          initialExchangeId={drawer.initialExchangeId}
          onClose={() => setDrawerNow(null)}
          onSubmit={(payload) => handleDrawerSubmit(payload)}
          submitting={busy}
        />
      )}
      {drawer?.type === "inquiryNew" && (
        <InquiryDrawer
          listing={drawer.listing}
          currentUserId={user?.userId}
          onClose={() => setDrawerNow(null)}
          onSubmit={(listing, body) => handleDrawerSubmit(body)}
          submitting={busy}
        />
      )}
      {drawer?.type === "inquiryThread" && (
        <InquiryDrawer
          inquiry={drawer.inquiry}
          currentUserId={user?.userId}
          onClose={() => setDrawerNow(null)}
          onReply={(inquiry, body) => handleDrawerSubmit(body)}
          onCloseInquiry={(inquiry) => mutate(
            () => barterApi.closeBarterInquiry(inquiry.inquiry_id),
            "Inquiry closed",
            { owner: drawer, close: true },
          )}
          replyVersion={drawer.replyVersion || 0}
          submitting={busy}
        />
      )}
      {drawer?.type === "report" && (
        <ReportDrawer
          listing={drawer.listing}
          onClose={() => setDrawerNow(null)}
          onSubmit={(listing, payload) => handleDrawerSubmit(payload)}
          submitting={busy}
        />
      )}
      {drawer?.type === "transaction" && (
        <TransactionDrawer
          transactionId={drawer.transactionId}
          initial={drawer.transaction}
          onClose={() => setDrawerNow(null)}
          onConfirm={(transaction, party) => mutate(
            () => barterApi.confirmBarterTransaction(transaction.transaction_id, party),
            "Completion confirmed",
            { owner: drawer, close: true },
          )}
          submitting={busy}
        />
      )}
      {drawer?.type === "requestDetail" && (
        <RequestDetailDrawer
          request={drawer.request}
          onClose={() => setDrawerNow(null)}
          onRespond={(request, action, extra) => {
            const owner = drawer;
            if (action === "counter" && extra?.counter_price > 0) {
              mutate(
                () => barterApi.counterBarterRequest(request.request_id, extra),
                "Counter offer sent",
                { owner, close: true },
              );
            } else {
              respondRequest(request, action, { owner, close: true });
            }
          }}
          submitting={busy}
        />
      )}
    </div>
  );
}
