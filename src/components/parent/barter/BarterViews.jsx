import { useMemo, useState } from "react";
import {
  BadgeCheck,
  Ban,
  BookOpen,
  Camera,
  FileWarning,
  HeartHandshake,
  MessageCircle,
  ShieldCheck,
  Tag,
  UserRound,
} from "lucide-react";
import Button from "../../ui/Button";
import Pagination, { usePagination, useServerPagination } from "../../ui/Pagination";
import { Empty, ErrorBanner, Spinner } from "../../ui/Primitives";
import { useApi } from "../../../hooks/useApi";
import * as barterApi from "../../../api/barter";
import {
  BARTER_LIST_PAGE_SIZE,
  buildTransactionQuery,
  conditionLabel,
  formatDate,
  formatDateTime,
  formatPrice,
  requestTypeLabel,
  statusLabel,
  statusTone,
} from "../../../utils/parentBarter";
import {
  ListRow,
  StatusTag,
  Tag as BarterTag,
  TabStrip,
} from "./BarterShared";
import styles from "./Barter.module.css";

const MY_TABS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "draft", label: "Draft" },
  { value: "pending", label: "Pending" },
  { value: "reserved", label: "Reserved" },
  { value: "completed", label: "Completed" },
  { value: "expired", label: "Expired" },
];

const STATUS_QUERY = {
  all: undefined,
  active: "all_active",
  draft: "draft",
  pending: "reserved",
  reserved: "reserved",
  completed: "completed",
  expired: "expired",
};

function ListShell({ loading, error, items, pager, render, emptyTitle, emptyDescription, onRetry }) {
  return (
    <>
      {loading && <Spinner label="Loading records" />}
      {error && (
        <div className={styles.filterActions}>
          <ErrorBanner message={error} />
          {onRetry && <Button variant="outline" onClick={onRetry}>Retry</Button>}
        </div>
      )}
      {!loading && (
        <>
          {items.length ? (
            <>
              <div className={styles.listPanel}>{pager.pageItems.map(render)}</div>
              <Pagination {...pager} />
            </>
          ) : (
            <div className={styles.emptyWrap}>
              <Empty title={emptyTitle} description={emptyDescription} />
            </div>
          )}
        </>
      )}
    </>
  );
}

export function MyListingsView({ onView, onEdit, onStatus, onDelete, refreshToken = 0 }) {
  const [tab, setTab] = useState("all");
  const [page, setPage] = useState(1);
  const query = useMemo(
    () => ({ page, page_size: BARTER_LIST_PAGE_SIZE, status: STATUS_QUERY[tab] }),
    [tab, page],
  );
  const { data, loading, error, refetch } = useApi(
    () => barterApi.getBarterMyListings(query),
    [query, refreshToken],
    { clearOnChange: true, clearOnError: true },
  );
  const items = data?.items || [];
  const pager = useServerPagination({
    page,
    setPage,
    items,
    total: data?.total,
    resetKey: tab,
    pageSize: BARTER_LIST_PAGE_SIZE,
  });

  function changeTab(next) {
    setTab(next);
    setPage(1);
  }

  function statusActions(listing) {
    const buttons = [];
    if (listing.status === "draft") {
      buttons.push(<Button key="publish" variant="primary" onClick={() => onStatus(listing, "active")}>Publish</Button>);
    }
    if (listing.status === "active") {
      buttons.push(<Button key="reserve" variant="primary" onClick={() => onStatus(listing, "reserved")}>Mark as Reserved</Button>);
    }
    if (listing.status === "reserved") {
      const label = listing.listing_type === "exchange" ? "Mark as Exchanged" : listing.listing_type === "free" ? "Mark as Given Away" : "Mark as Sold";
      buttons.push(<Button key="complete" variant="primary" onClick={() => onStatus(listing, "completed")}>{label}</Button>);
      buttons.push(<Button key="release" variant="outline" onClick={() => onStatus(listing, "active")}>Release</Button>);
    }
    if (listing.status !== "completed") {
      buttons.push(<Button key="edit" variant="outline" onClick={() => onEdit(listing)}>Edit</Button>);
      buttons.push(<Button key="delete" variant="outline" onClick={() => onDelete(listing)}>Delete / Withdraw</Button>);
    }
    buttons.push(<Button key="view" variant="outline" onClick={() => onView(listing)}>View</Button>);
    return buttons;
  }

  return (
    <div className={styles.page}>
      <TabStrip tabs={MY_TABS} active={tab} onChange={changeTab} label="My listings status" />
      <ListShell
        loading={loading}
        error={error}
        items={items}
        pager={pager}
        emptyTitle="No listings here"
        emptyDescription="Listings you create will appear here."
        onRetry={refetch}
        render={(listing) => (
          <ListRow
            key={listing.listing_id}
            title={listing.title}
            subtitle={`${listing.category ? conditionLabel(listing.category) : "Uncategorised"} · ${conditionLabel(listing.condition)}`}
            tags={<><BarterTag tone={statusTone(listing.status)}>{statusLabel(listing.status)}</BarterTag><BarterTag tone={listing.listing_type === "exchange" ? "info" : listing.listing_type === "free" ? "success" : "cyan"}>{formatPrice(listing)}</BarterTag></>}
            meta={
              <>
                <span>Published {formatDate(listing.created_at)}</span>
                <span>{listing.views || 0} views</span>
                <span><UserRound size={12} aria-hidden="true" /> {listing.seller_name || listing.listed_by}</span>
              </>
            }
            actions={statusActions(listing)}
          />
        )}
      />
    </div>
  );
}

export function RequestsView({ onView, onRespond, onCounter, refreshToken = 0 }) {
  const [tab, setTab] = useState("sent");
  const [page, setPage] = useState(1);
  const [fetchDirection, setFetchDirection] = useState(tab);
  const query = useMemo(() => ({ page, page_size: BARTER_LIST_PAGE_SIZE }), [page]);
  const { data, loading, error, refetch } = useApi(
    async () => {
      // Tag the response with the direction that started this request. A
      // failed tab switch must never relabel the previously fetched rows.
      const direction = tab;
      setFetchDirection(direction);
      return direction === "sent"
        ? barterApi.getBarterRequestsSent(query)
        : barterApi.getBarterRequestsReceived(query);
    },
    [tab, query, refreshToken],
    { clearOnChange: true, clearOnError: true },
  );
  const current = fetchDirection === tab ? data : null;
  const items = (current?.items || []).map((item) => ({ ...item, direction: tab }));
  const pager = useServerPagination({
    page,
    setPage,
    items,
    total: current?.total,
    resetKey: tab,
    pageSize: BARTER_LIST_PAGE_SIZE,
  });
  const active = (request) => ["pending", "countered"].includes(request.status);

  function changeTab(next) {
    setTab(next);
    setPage(1);
  }

  return (
    <div className={styles.page}>
      <TabStrip tabs={[{ value: "sent", label: "Requests Sent" }, { value: "received", label: "Requests Received" }]} active={tab} onChange={changeTab} label="Request direction" />
      <ListShell
        loading={loading}
        error={error}
        items={items}
        pager={pager}
        emptyTitle={tab === "sent" ? "No requests sent" : "No requests received"}
        emptyDescription="Offers and exchange proposals on listings will appear here."
        onRetry={refetch}
        render={(request) => (
          <ListRow
            key={request.request_id}
            title={request.item_title}
            subtitle={tab === "sent" ? `Seller: ${request.seller_name}` : `Interested parent: ${request.requester_name}`}
            tags={<StatusTag status={request.status} />}
            meta={
              <>
                <span>{requestTypeLabel(request.request_type)}</span>
                <span>{formatDate(request.created_at)}</span>
                {request.offered_price !== null && request.offered_price !== undefined && <span>Offered ₹{Number(request.offered_price).toLocaleString("en-IN")}</span>}
                {request.counter_price !== null && request.counter_price !== undefined && <span>Counter ₹{Number(request.counter_price).toLocaleString("en-IN")}</span>}
                <span>{request.latest_update}</span>
              </>
            }
            actions={
              <>
                {active(request) && tab === "received" && (
                  <>
                    <Button variant="primary" onClick={() => onRespond(request, "accept")}>Accept</Button>
                    <Button variant="outline" onClick={() => onRespond(request, "reject")}>Reject</Button>
                    <Button variant="outline" onClick={() => onCounter(request)}>Counter Offer</Button>
                  </>
                )}
                {active(request) && tab === "sent" && request.status === "countered" && (
                  <Button variant="primary" onClick={() => onRespond(request, "accept")}>Accept Counteroffer</Button>
                )}
                {active(request) && tab === "sent" && (
                  <Button variant="outline" onClick={() => onRespond(request, "withdraw")}>Withdraw</Button>
                )}
                <Button variant="outline" onClick={() => onView(request)}>View Details</Button>
              </>
            }
          />
        )}
      />
    </div>
  );
}

export function HistoryView({ onView, onConfirm, refreshToken = 0 }) {
  const [filters, setFilters] = useState({ type: "all", from: "", to: "" });
  const [page, setPage] = useState(1);
  const query = useMemo(
    () => buildTransactionQuery(filters, page, BARTER_LIST_PAGE_SIZE),
    [filters, page],
  );
  const { data, loading, error, refetch } = useApi(
    () => barterApi.getBarterTransactions(query),
    [query, refreshToken],
    { clearOnChange: true, clearOnError: true },
  );
  const items = data?.items || [];
  const pager = useServerPagination({
    page,
    setPage,
    items,
    total: data?.total,
    resetKey: filters,
    pageSize: BARTER_LIST_PAGE_SIZE,
  });

  function confirmationParty(transaction) {
    if (transaction.my_role === "seller" && !transaction.seller_confirmed_at) return "seller";
    if (transaction.my_role === "buyer" && !transaction.buyer_confirmed_at) return "buyer";
    return null;
  }

  return (
    <div className={styles.page}>
      <div className={styles.filterBar}>
        <div className={styles.filterField}>
          <label htmlFor="history-type">Type</label>
          <select id="history-type" className={styles.formSelect} value={filters.type} onChange={(e) => setFilters((f) => ({ ...f, type: e.target.value }))}>
            <option value="all">All</option>
            <option value="sale">Sale</option>
            <option value="exchange">Exchange</option>
            <option value="free">Free</option>
          </select>
        </div>
        <div className={styles.filterField}>
          <label htmlFor="history-from">From</label>
          <input id="history-from" type="date" className={styles.formInput} value={filters.from} onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))} />
        </div>
        <div className={styles.filterField}>
          <label htmlFor="history-to">To</label>
          <input id="history-to" type="date" className={styles.formInput} value={filters.to} onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))} />
        </div>
        <div className={styles.filterActions}>
          <Button variant="outline" onClick={() => { setFilters({ type: "all", from: "", to: "" }); setPage(1); }}>Clear Filters</Button>
        </div>
      </div>
      <ListShell
        loading={loading}
        error={error}
        items={items}
        pager={pager}
        emptyTitle="No transactions yet"
        emptyDescription="Completed and confirmed exchanges are kept here as history."
        onRetry={refetch}
        render={(transaction) => {
          const party = confirmationParty(transaction);
          return (
            <ListRow
              key={transaction.transaction_id}
              title={transaction.item_title}
              subtitle={`${requestTypeLabel(transaction.transaction_type)} with ${transaction.other_parent_name}`}
              tags={<StatusTag status={transaction.status} />}
              meta={
                <>
                  <span>{formatDate(transaction.created_at)}</span>
                  {transaction.final_price !== null && transaction.final_price !== undefined && <span>Final ₹{Number(transaction.final_price).toLocaleString("en-IN")}</span>}
                  <span>{transaction.my_role === "seller" ? "Seller" : "Buyer / Recipient"}</span>
                </>
              }
              actions={
                <>
                  {party && <Button variant="primary" onClick={() => onConfirm(transaction, party)}>{party === "seller" ? "Confirm Handover" : "Confirm Receipt"}</Button>}
                  <Button variant="outline" onClick={() => onView(transaction)}>View Details</Button>
                </>
              }
            />
          );
        }}
      />
    </div>
  );
}

export function InquiriesView({ onOpen, refreshToken = 0 }) {
  const { data, loading, error } = useApi(() => barterApi.getBarterInquiries(), [refreshToken]);
  const items = data || [];
  const pager = usePagination(items, 10);

  return (
    <div className={styles.page}>
      <ListShell
        loading={loading}
        error={error}
        items={items}
        pager={pager}
        emptyTitle="No conversations yet"
        emptyDescription="Contact a seller from a listing to start a school-only conversation."
        render={(inquiry) => (
          <ListRow
            key={inquiry.inquiry_id}
            title={inquiry.item_title}
            subtitle={`With ${inquiry.other_parent_name}`}
            tags={<BarterTag tone={inquiry.status === "open" ? "info" : "muted"}>{statusLabel(inquiry.status)}</BarterTag>}
            meta={
              <>
                <span>{formatDateTime(inquiry.updated_at)}</span>
                <span>{inquiry.messages?.length || 0} messages</span>
              </>
            }
            actions={<Button variant="outline" onClick={() => onOpen(inquiry)}><MessageCircle size={14} aria-hidden="true" /> Open Conversation</Button>}
          />
        )}
      />
    </div>
  );
}

const GUIDELINES = [
  { icon: BookOpen, title: "Keep it school-related", text: "Only school-related or otherwise permitted personal items may be listed." },
  { icon: BadgeCheck, title: "Describe items accurately", text: "State the condition honestly and mention any defects. Misleading descriptions are not allowed." },
  { icon: Camera, title: "Use genuine photographs", text: "Upload real photos of the actual item. Do not use images taken from other listings or websites." },
  { icon: ShieldCheck, title: "No prohibited goods", text: "No illegal products, counterfeit goods, inappropriate material or unsafe items." },
  { icon: Tag, title: "Fair pricing", text: "Do not mislead other parents with unrealistic or misleading pricing." },
  { icon: HeartHandshake, title: "Respectful communication", text: "No harassment or abusive language. Keep all conversations within your school community." },
];

export function GuidelinesView({ schoolName }) {
  return (
    <div className={styles.page}>
      <div className={styles.notice}>
        Transactions are between parents and are subject to school policies. Schoolers provides the platform and does not guarantee, insure or mediate private transactions.
      </div>
      <div className={styles.cardGrid}>
        {GUIDELINES.map(({ icon: Icon, title, text }) => (
          <div key={title} className={styles.guidelineCard}>
            <span className={styles.guidelineIcon}><Icon size={18} aria-hidden="true" /></span>
            <div>
              <h4>{title}</h4>
              <p>{text}</p>
            </div>
          </div>
        ))}
      </div>
      <div className={styles.guidelineCard}>
        <span className={styles.guidelineIcon}><FileWarning size={18} aria-hidden="true" /></span>
        <div>
          <h4>Reporting and disputes</h4>
          <p>
            Use <b>Report Listing</b> on any item that breaks these rules, or reply to a conversation and choose <b>Close Inquiry</b> if communication becomes abusive.
            For a dispute, contact your school administrator through the Communication portal or the school office.
            {schoolName ? ` School administrator contact for ${schoolName} is available from the school office.` : ""}
          </p>
        </div>
      </div>
      <div className={styles.guidelineCard}>
        <span className={styles.guidelineIcon}><Ban size={18} aria-hidden="true" /></span>
        <div>
          <h4>School-only marketplace</h4>
          <p>
            Listings, requests, conversations, images and transaction history are visible only to authenticated parents linked to the same school.
            Personal phone numbers and email addresses are never shown publicly.
          </p>
        </div>
      </div>
    </div>
  );
}
