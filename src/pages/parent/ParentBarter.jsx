import { useMemo, useState } from "react";
import { BookOpen, Plus, Search, SlidersHorizontal } from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import Button from "../../components/ui/Button";
import { Empty, ErrorBanner, Spinner } from "../../components/ui/Primitives";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import { useApi } from "../../hooks/useApi";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import * as barterApi from "../../api/barter";
import { apiErrorMessage } from "../../api/client";
import {
  CATEGORIES,
  CONDITIONS,
  EMPTY_FILTERS,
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
  const [busy, setBusy] = useState(false);
  const [favouriteBusy, setFavouriteBusy] = useState(null);
  const [refreshToken, setRefreshToken] = useState(0);

  const query = useMemo(() => buildListingQuery(filters), [filters]);
  const myListingsQuery = useMemo(() => ACTIVE_MY_STATUS, []);

  const {
    data: summary,
    error: summaryError,
  } = useApi(() => barterApi.getBarterSummary(), [refreshToken]);
  const {
    data: listings,
    loading: listingsLoading,
    error: listingsError,
  } = useApi(() => barterApi.listBarterListings(query), [query, refreshToken]);
  const { data: favourites } = useApi(() => barterApi.getBarterFavourites(), [refreshToken]);
  const { data: myListings } = useApi(
    () => barterApi.getBarterMyListings(myListingsQuery),
    [myListingsQuery, refreshToken],
  );

  const favouriteIds = new Set((favourites || []).map((item) => item.listing_id));
  const items = (listings?.items || []).map((listing) => ({
    ...listing,
    is_favourite: favouriteIds.has(listing.listing_id),
  }));
  const pager = usePagination(items, 12);
  const schoolName = summary?.school_name || listings?.items?.[0]?.school_name;
  const exchangeListings = (myListings?.items || []).filter(
    (item) => ["active", "reserved"].includes(item.status) && item.listing_type === "exchange",
  );

  function refresh() {
    setRefreshToken((token) => token + 1);
  }

  function setFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function clearFilters() {
    setFilters({ ...EMPTY_FILTERS, tab: filters.tab });
  }

  async function mutate(action, message, closeDrawer = true) {
    setBusy(true);
    try {
      await action();
      if (closeDrawer) setDrawer(null);
      toast(message);
      refresh();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function openDetails(listing) {
    setDrawer({ type: "details", listingId: listing.listing_id, listing });
  }

  function openAction(listing, action, extra = {}) {
    setDrawer({ type: "request", listing, action, initialExchangeId: extra.exchange_listing_id });
  }

  async function toggleFavourite(listing) {
    if (!listing) return;
    setFavouriteBusy(listing.listing_id);
    try {
      if (listing.is_favourite) await barterApi.removeBarterFavourite(listing.listing_id);
      else await barterApi.addBarterFavourite(listing.listing_id);
      refresh();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setFavouriteBusy(null);
    }
  }

  function handleDrawerSubmit(payload, status) {
    if (!drawer) return;
    if (drawer.type === "create") {
      mutate(() => barterApi.createBarterListing(payload), "Listing published successfully");
    } else if (drawer.type === "edit") {
      const { status: _ignoredStatus, ...update } = payload;
      mutate(async () => {
        await barterApi.updateBarterListing(drawer.listing.listing_id, update);
        if (status && status !== drawer.listing.status) {
          await barterApi.setBarterListingStatus(drawer.listing.listing_id, status);
        }
      }, "Listing updated");
    } else if (drawer.type === "request") {
      mutate(() => barterApi.createBarterRequest(payload), "Request sent to the seller");
    } else if (drawer.type === "inquiryNew") {
      mutate(
        () => barterApi.createBarterInquiry({ listing_id: drawer.listing.listing_id, body: payload }),
        "Inquiry sent securely",
      );
    } else if (drawer.type === "inquiryThread") {
      mutate(() => barterApi.replyBarterInquiry(drawer.inquiry.inquiry_id, payload), "Reply sent", false);
    } else if (drawer.type === "report") {
      mutate(() => barterApi.reportBarterListing(payload), "Report submitted to your school");
    }
  }

  function respondRequest(request, action) {
    if (action === "accept") {
      // Bind acceptance to the counteroffer revision the parent actually saw.
      mutate(
        () => barterApi.acceptBarterRequest(request.request_id, request.revision),
        "Request accepted",
      );
      return;
    }
    const api = {
      reject: barterApi.rejectBarterRequest,
      withdraw: barterApi.withdrawBarterRequest,
    }[action];
    if (!api) return;
    mutate(() => api(request.request_id), `Request ${action === "withdraw" ? "withdrawn" : action + "ed"}`);
  }

  return (
    <div className={styles.page}>
      <PageHeader
        title="Barter"
        subtitle="Buy, sell, exchange or donate items within your school community."
        icon={<BookOpen size={22} aria-hidden="true" />}
        action={
          <Button variant="primary" onClick={() => setDrawer({ type: "create" })}>
            <Plus size={16} aria-hidden="true" /> Create Listing
          </Button>
        }
      />

      <TabStrip tabs={VIEWS} active={view} onChange={setView} label="Barter pages" />

      {view === "marketplace" && (
        <>
          <SchoolStrip schoolName={schoolName} />
          <SummaryCards summary={summary} onNavigate={setView} />
          <ErrorBanner message={summaryError} />

          <TabStrip tabs={MARKET_TABS} active={filters.tab} onChange={(tab) => setFilter("tab", tab)} label="Marketplace categories" />

          <div className={barterStyles.filterBar}>
            <div className={barterStyles.filterField}>
              <label htmlFor="barter-search"><Search size={13} aria-hidden="true" /> Search by item name</label>
              <input id="barter-search" className={barterStyles.formInput} value={filters.search} onChange={(e) => setFilter("search", e.target.value)} placeholder="Search listings" />
            </div>
            <div className={barterStyles.filterField}>
              <label htmlFor="barter-filter-category">Category</label>
              <select id="barter-filter-category" className={barterStyles.formSelect} value={filters.category} onChange={(e) => setFilter("category", e.target.value)}>
                <option value="">All categories</option>
                {CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </div>
            <div className={barterStyles.filterField}>
              <label htmlFor="barter-filter-type">Listing Type</label>
              <select id="barter-filter-type" className={barterStyles.formSelect} value={filters.listingType} onChange={(e) => setFilter("listingType", e.target.value)}>
                <option value="">All types</option>
                <option value="sale">For Sale</option>
                <option value="exchange">For Exchange</option>
                <option value="free">Free</option>
              </select>
            </div>
            <div className={barterStyles.filterField}>
              <label htmlFor="barter-filter-condition">Item Condition</label>
              <select id="barter-filter-condition" className={barterStyles.formSelect} value={filters.condition} onChange={(e) => setFilter("condition", e.target.value)}>
                <option value="">Any condition</option>
                {CONDITIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </div>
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
            <div className={barterStyles.filterField}>
              <label htmlFor="barter-sort">Sort by</label>
              <select id="barter-sort" className={barterStyles.formSelect} value={filters.sort} onChange={(e) => setFilter("sort", e.target.value)}>
                {SORTS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </div>
            <div className={barterStyles.filterActions}>
              <Button variant="outline" onClick={clearFilters}><SlidersHorizontal size={14} aria-hidden="true" /> Clear Filters</Button>
            </div>
          </div>

          {listingsLoading && <Spinner label="Loading marketplace" />}
          <ErrorBanner message={listingsError} />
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
                      onInquiry={(item) => setDrawer({ type: "inquiryNew", listing: item })}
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

      {view === "my-listings" && (
        <MyListingsView
          key={`my-listings-${refreshToken}`}
          onView={openDetails}
          onEdit={(listing) => setDrawer({ type: "edit", listing })}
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
          key={`requests-${refreshToken}`}
          onView={(request) => setDrawer({ type: "requestDetail", request })}
          onRespond={respondRequest}
          onCounter={(request) => setDrawer({ type: "requestDetail", request })}
        />
      )}

      {view === "history" && (
        <HistoryView
          key={`history-${refreshToken}`}
          onView={(transaction) => setDrawer({ type: "transaction", transactionId: transaction.transaction_id, transaction })}
          onConfirm={(transaction, party) => mutate(
            () => barterApi.confirmBarterTransaction(transaction.transaction_id, party),
            "Completion confirmed",
          )}
        />
      )}

      {view === "inquiries" && (
        <InquiriesView
          key={`inquiries-${refreshToken}`}
          onOpen={(inquiry) => setDrawer({ type: "inquiryThread", inquiry })}
        />
      )}

      {view === "guidelines" && <GuidelinesView schoolName={schoolName} />}

      {drawer?.type === "details" && (
        <ListingDetailsDrawer
          listingId={drawer.listingId}
          initial={drawer.listing}
          myListings={exchangeListings}
          onClose={() => setDrawer(null)}
          onAction={openAction}
          onFavourite={toggleFavourite}
          onReport={(listing) => setDrawer({ type: "report", listing })}
          onInquiry={(listing) => setDrawer({ type: "inquiryNew", listing })}
          favouriteBusy={Boolean(favouriteBusy)}
        />
      )}
      {(drawer?.type === "create" || drawer?.type === "edit") && (
        <ListingFormDrawer
          listing={drawer.type === "edit" ? drawer.listing : null}
          onClose={() => setDrawer(null)}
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
          onClose={() => setDrawer(null)}
          onSubmit={(payload) => handleDrawerSubmit(payload)}
          submitting={busy}
        />
      )}
      {drawer?.type === "inquiryNew" && (
        <InquiryDrawer
          listing={drawer.listing}
          currentUserId={user?.userId}
          onClose={() => setDrawer(null)}
          onSubmit={(listing, body) => handleDrawerSubmit(body)}
          submitting={busy}
        />
      )}
      {drawer?.type === "inquiryThread" && (
        <InquiryDrawer
          inquiry={drawer.inquiry}
          currentUserId={user?.userId}
          onClose={() => setDrawer(null)}
          onReply={(inquiry, body) => handleDrawerSubmit(body)}
          onCloseInquiry={(inquiry) => mutate(
            () => barterApi.closeBarterInquiry(inquiry.inquiry_id),
            "Inquiry closed",
          )}
          submitting={busy}
        />
      )}
      {drawer?.type === "report" && (
        <ReportDrawer
          listing={drawer.listing}
          onClose={() => setDrawer(null)}
          onSubmit={(listing, payload) => handleDrawerSubmit(payload)}
          submitting={busy}
        />
      )}
      {drawer?.type === "transaction" && (
        <TransactionDrawer
          transactionId={drawer.transactionId}
          initial={drawer.transaction}
          onClose={() => setDrawer(null)}
          onConfirm={(transaction, party) => mutate(
            () => barterApi.confirmBarterTransaction(transaction.transaction_id, party),
            "Completion confirmed",
          )}
          submitting={busy}
        />
      )}
      {drawer?.type === "requestDetail" && (
        <RequestDetailDrawer
          request={drawer.request}
          onClose={() => setDrawer(null)}
          onRespond={(request, action, extra) => {
            if (action === "counter" && extra?.counter_price > 0) {
              mutate(() => barterApi.counterBarterRequest(request.request_id, extra), "Counter offer sent");
            } else {
              respondRequest(request, action);
            }
          }}
          submitting={busy}
        />
      )}
    </div>
  );
}
