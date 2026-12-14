import React from "react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeftRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  HeartHandshake,
  MessageCircle,
  MoreHorizontal,
  ShieldCheck,
  Tag as TagIcon,
  TriangleAlert,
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
  formatDate,
  formatDateTime,
  formatRelativeDate,
  requestTypeLabel,
  statusLabel,
} from "../../../utils/parentBarter";
import { csvCell } from "../../../utils/csv";
import {
  BarterImage,
  StatusTag,
  Tag as BarterTag,
  TabStrip,
  TypeTag,
} from "./BarterShared";
import styles from "./Barter.module.css";

const MY_TABS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "draft", label: "Draft" },
  { value: "pending", label: "Pending" },
  { value: "completed", label: "Completed" },
];

const STATUS_QUERY = {
  all: undefined,
  active: "all_active",
  draft: "draft",
  pending: "reserved",
  completed: "completed",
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

function ListingThumb({ listing, className }) {
  return (
    <BarterImage
      imageId={listing?.images?.[0]?.image_id}
      src={listing?.images?.[0]?.file_url}
      alt={listing?.title || "Listing"}
      className={className || styles.listThumb}
    />
  );
}

function ThumbFallback({ icon: Icon = TagIcon }) {
  return (
    <span className={styles.listIconTile} aria-hidden="true">
      <Icon size={22} />
    </span>
  );
}

/**
 * MyListingsView - My Listings page with portal-based menu system.
 *
 * Menu Panel Clipping Fix:
 * The previous implementation used a <details>/<summary> pattern which was clipped by
 * the parent .content container's overflow: auto. The fix uses createPortal() to render
 * the menu in document.body, escaping the clipping container entirely.
 *
 * Key changes:
 * - Replaced <details>/<summary> with button-based trigger and portal-rendered menu
 * - Menu positions via useLayoutEffect based on trigger element's getBoundingClientRect()
 * - close-callback pattern: when menu is open, ref is set to trigger element for anchoring
 * - Clicking outside closes the menu via document event listener
 *
 * This pattern mirrors the implementation in AdminExaminations.jsx for consistency.
 */
export function MyListingsView({ onView, onEdit, onStatus, onDelete, refreshToken = 0 }) {
  const [tab, setTab] = useState("all");
  const [page, setPage] = useState(1);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [menuAnchor, setMenuAnchor] = useState(null); // DOM node of trigger element
  const menuRef = useRef(null);
  const menuTriggerWrapperRef = useRef(null);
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
      buttons.push(<Button key="delete" variant="danger" onClick={() => onDelete(listing)}>Delete / Withdraw</Button>);
    }
    return buttons;
  }

  // Position menu in portal using useLayoutEffect (similar to AdminExaminations)
  useLayoutEffect(() => {
    if (!menuAnchor || !menuRef.current) return;
    const menu = menuRef.current;
    if (!menuAnchor.isConnected) {
      setOpenMenuId(null);
      return;
    }
    const rect = menuAnchor.getBoundingClientRect();
    const { width, height } = menu.getBoundingClientRect();
    const margin = 8;
    const gap = 6;
    const below = window.innerHeight - rect.bottom - gap - margin;
    const above = rect.top - gap - margin;
    const openUp = height > below && above > below;
    const available = Math.max(0, openUp ? above : below);
    const visibleHeight = Math.min(height, available);
    Object.assign(menu.style, {
      left: `${Math.max(margin, Math.min(rect.right - width, window.innerWidth - width - margin))}px`,
      top: `${openUp ? rect.top - gap - visibleHeight : rect.bottom + gap}px`,
      maxHeight: `${available}px`,
      visibility: "visible",
    });
    menu.querySelector('[role="menuitem"]')?.focus({ preventScroll: true });
  }, [menuAnchor]);

  // Close menu when clicking outside
  useEffect(() => {
    if (!openMenuId) return;
    const onDown = (e) => {
      if (menuRef.current?.contains(e.target)) return;
      setOpenMenuId(null);
      setMenuAnchor(null);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [openMenuId]);

  const activeListing = useMemo(() => {
    if (!openMenuId) return null;
    return items.find((item) => String(item.listing_id) === String(openMenuId)) || null;
  }, [openMenuId, items]);

  // Render menu panel in portal to avoid clipping by parent overflow
  const menuPortal = openMenuId && activeListing ? createPortal(
    <div
      ref={menuRef}
      className={styles.menuPanel}
      style={{ position: "fixed", top: 0, left: 0, width: 180, minWidth: 0, maxWidth: "calc(100vw - 16px)", overflowY: "auto", zIndex: 100, visibility: "hidden" }}
      role="menu"
    >
      <div className={styles.menuItemWrapper}>
        <Button variant="subtle" role="menuitem" onClick={() => { setOpenMenuId(null); setMenuAnchor(null); onView(activeListing); }}>
          View Details
        </Button>
        {statusActions(activeListing).map((btn) => (
          React.cloneElement(btn, { key: btn.key })
        ))}
      </div>
    </div>,
    document.body
  ) : null;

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
        render={(listing) => {
          const editable = listing.status !== "completed";
          const isMenuOpen = String(listing.listing_id) === String(openMenuId);
          return (
            <div key={listing.listing_id} className={styles.listRow}>
              <div className={styles.listLeading}>
                <ListingThumb listing={listing} />
              </div>
              <div className={styles.listMain}>
                <strong>{listing.title}</strong>
                <div className={styles.listSubRow}>
                  <StatusTag status={listing.status} />
                  <span className={styles.listMeta}>
                    <Clock size={12} aria-hidden="true" /> Posted: {formatRelativeDate(listing.created_at)}
                  </span>
                </div>
              </div>
              <div className={styles.tagRow}>
                <TypeTag type={listing.listing_type} />
              </div>
              <div className={styles.listStats}>
                <div className={styles.listStat}>
                  <strong>{listing.views || 0}</strong>
                  <span>Views</span>
                </div>
                <div className={styles.listStat}>
                  <strong>{listing.request_count ?? "—"}</strong>
                  <span>{listing.request_count === 1 ? "Request" : "Requests"}</span>
                </div>
              </div>
              <div className={styles.listActions}>
                <Button
                  variant="outline"
                  onClick={() => (editable ? onEdit(listing) : onView(listing))}
                >
                  {editable ? "Edit" : "View"}
                </Button>
                {/* Menu trigger button - renders menu in portal to avoid clipping */}
                <button
                  type="button"
                  className={styles.rowMenuSummary}
                  aria-label={`More actions for ${listing.title}`}
                  aria-haspopup="menu"
                  aria-expanded={isMenuOpen}
                  ref={isMenuOpen ? menuTriggerWrapperRef : null}
                  onClick={(e) => {
                    e.preventDefault();
                    setOpenMenuId(isMenuOpen ? null : listing.listing_id);
                    if (!isMenuOpen) setMenuAnchor(e.currentTarget);
                  }}
                >
                  <MoreHorizontal size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        }}
      />
      {menuPortal}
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
        render={(request) => {
          const price = request.offered_price ?? request.counter_price;
          return (
            <div key={request.request_id} className={styles.listRow}>
              <div className={styles.listLeading}>
                <ThumbFallback icon={ArrowLeftRight} />
              </div>
              <div className={styles.listMain}>
                <strong>{request.item_title}</strong>
                <div className={styles.listMeta}>
                  <span>Request Type: {requestTypeLabel(request.request_type)}</span>
                  <span>Requested on: {formatDate(request.created_at)}</span>
                  <span>{tab === "sent" ? `Seller: ${request.seller_name}` : `From: ${request.requester_name}`}</span>
                </div>
              </div>
              <div className={styles.listActions}>
                {price !== null && price !== undefined && (
                  <strong className={styles.requestPrice}>₹{Number(price).toLocaleString("en-IN")}</strong>
                )}
                <StatusTag status={request.status} />
                {active(request) && tab === "received" && (
                  <>
                    <Button variant="outline" onClick={() => onRespond(request, "reject")}>Reject</Button>
                    <Button variant="outline" onClick={() => onCounter(request)}>Counter Offer</Button>
                    <Button variant="primary" onClick={() => onRespond(request, "accept")}>Accept</Button>
                  </>
                )}
                {active(request) && tab === "sent" && request.status === "countered" && (
                  <Button variant="primary" onClick={() => onRespond(request, "accept")}>Accept Counteroffer</Button>
                )}
                {active(request) && tab === "sent" && (
                  <Button variant="outline" onClick={() => onRespond(request, "withdraw")}>Withdraw Request</Button>
                )}
                <Button variant="outline" onClick={() => onView(request)}>View</Button>
              </div>
            </div>
          );
        }}
      />
    </div>
  );
}

const RANGE_OPTIONS = [
  { value: "all", label: "All time" },
  { value: "6m", label: "Last 6 Months" },
  { value: "12m", label: "Last 12 Months" },
];

function rangeStart(range) {
  // FIX: Date range clamping issue - Clamp day BEFORE subtracting months to prevent overflow
  // Previously, calling setMonth() on a date like Aug 31 then subtracting 12 months
  // would result in invalid date (Sep 31 rolls to Oct 1), causing incorrect ranges.
  // Solution: First set to day 1, then subtract months, then clamp to last day of target month.
  if (range === "all") return "";
  const date = new Date();
  date.setDate(1); // Reset to first day BEFORE month subtraction
  date.setMonth(date.getMonth() - (range === "6m" ? 6 : 12));
  date.setMonth(date.getMonth() + 1, 0); // Clamp to last day of target month (handles Feb)
  return date.toISOString().slice(0, 10);
}

function exportRows(items) {
  // FIX: CSV formula injection security issue - Use csvCell() utility to escape
  // potentially dangerous characters (like =, +, -, @, tab, newline) that could
  // be interpreted as formulas in spreadsheet applications. This neutralizes
  // injection attacks where malicious data could execute arbitrary code in CSV.
  const header = ["Item", "Transaction Type", "With", "Date", "Status"];
  const rows = items.map((transaction) => [
    transaction.item_title,
    requestTypeLabel(transaction.transaction_type),
    transaction.other_parent_name,
    formatDate(transaction.created_at),
    statusLabel(transaction.status),
  ]);
  const csv = [header, ...rows]
    .map((row) => row.map((value) => csvCell(value)).join(","))
    .join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "barter-history.csv";
  anchor.click();
  URL.revokeObjectURL(url);
}

export function HistoryView({ onView, onConfirm, refreshToken = 0 }) {
  const [filters, setFilters] = useState({ type: "all", range: "all" });
  const [page, setPage] = useState(1);
  const query = useMemo(
    () => buildTransactionQuery(
      { type: filters.type, from: rangeStart(filters.range), to: "" },
      page,
      BARTER_LIST_PAGE_SIZE,
    ),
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
      <div className={styles.historyToolbar}>
        <div className={styles.filterField}>
          <label htmlFor="history-type">Type</label>
          <select id="history-type" className={styles.formSelect} value={filters.type} onChange={(e) => { setFilters((f) => ({ ...f, type: e.target.value })); setPage(1); }}>
            <option value="all">All</option>
            <option value="sale">Sale</option>
            <option value="exchange">Exchange</option>
            <option value="free">Free</option>
          </select>
        </div>
        <div className={styles.filterField}>
          <label htmlFor="history-range">Date Range</label>
          <select id="history-range" className={styles.formSelect} value={filters.range} onChange={(e) => { setFilters((f) => ({ ...f, range: e.target.value })); setPage(1); }}>
            {RANGE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </div>
        <div className={styles.filterActions}>
          <Button variant="outline" onClick={() => exportRows(items)} disabled={!items.length}>
            <Download size={14} aria-hidden="true" />
            Export current page
          </Button>
        </div>
      </div>
      {loading && <Spinner label="Loading history" />}
      {error && (
        <div className={styles.filterActions}>
          <ErrorBanner message={error} />
          <Button variant="outline" onClick={refetch}>Retry</Button>
        </div>
      )}
      {!loading && (
        items.length ? (
          <>
            <div className={styles.historyCard}>
              <table className={styles.historyTable}>
                <thead>
                  <tr>
                    <th scope="col">Item</th>
                    <th scope="col">Transaction Type</th>
                    <th scope="col">With</th>
                    <th scope="col">Date</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {pager.pageItems.map((transaction) => {
                    const party = confirmationParty(transaction);
                    return (
                      <tr key={transaction.transaction_id}>
                        <td data-label="Item">
                          <button type="button" className={styles.historyItem} onClick={() => onView(transaction)}>
                            <span className={styles.listIconTile} aria-hidden="true"><TagIcon size={20} /></span>
                            <span>{transaction.item_title}</span>
                            <ChevronRight size={14} aria-hidden="true" />
                          </button>
                        </td>
                        <td data-label="Transaction Type">
                          <TypeTag type={transaction.transaction_type} />
                        </td>
                        <td data-label="With">
                          <span className={styles.historyWith}><UserRound size={13} aria-hidden="true" /> {transaction.other_parent_name}</span>
                        </td>
                        <td data-label="Date">{formatDate(transaction.created_at)}</td>
                        <td data-label="Status">
                          <div className={styles.historyStatus}>
                            <StatusTag status={transaction.status} />
                            {party && (
                              <Button variant="outline" onClick={() => onConfirm(transaction, party)}>
                                {party === "seller" ? "Confirm Handover" : "Confirm Receipt"}
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination {...pager} />
          </>
        ) : (
          <div className={styles.emptyWrap}>
            <Empty title="No transactions yet" description="Completed and confirmed exchanges are kept here as history." />
          </div>
        )
      )}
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
          <div key={inquiry.inquiry_id} className={styles.listRow}>
            <div className={styles.listLeading}>
              <ThumbFallback icon={MessageCircle} />
            </div>
            <div className={styles.listMain}>
              <strong>{inquiry.item_title}</strong>
              <div className={styles.listMeta}>
                <span>With {inquiry.other_parent_name}</span>
                <span>{formatDateTime(inquiry.updated_at)}</span>
                <span>{inquiry.messages?.length || 0} messages</span>
              </div>
            </div>
            <div className={styles.listActions}>
              <BarterTag tone={inquiry.status === "open" ? "info" : "muted"}>{statusLabel(inquiry.status)}</BarterTag>
              <Button variant="outline" onClick={() => onOpen(inquiry)}>
                <MessageCircle size={14} aria-hidden="true" /> Open Conversation
              </Button>
            </div>
          </div>
        )}
      />
    </div>
  );
}

const GUIDELINE_RULES = [
  "List only permitted items (books, uniforms, bags, toys, etc.).",
  "Provide a clear and accurate description and photos.",
  "Mention the item condition honestly.",
  "Keep communication polite and respectful.",
  "Do not share personal phone numbers or home address.",
  "Report any inappropriate listing or behaviour.",
  "Transactions are between parents and subject to school policy.",
  "Listings and conversations are visible only to authenticated parents linked to the same school.",
  "Personal phone numbers and email addresses are never shown publicly.",
];

export function GuidelinesView() {
  const navigate = useNavigate();
  return (
    <div className={styles.page}>
      <div className={styles.guidelinesCard}>
        <div className={styles.guidelinesArt} aria-hidden="true">
          <div className={styles.artStack}>
            <span className={styles.artBadge}><BookOpen size={40} /></span>
            <span className={styles.artBadge}><HeartHandshake size={42} /></span>
            <span className={styles.artBadge}><ShieldCheck size={38} /></span>
          </div>
        </div>
        <ul className={styles.guidelinesList}>
          {GUIDELINE_RULES.map((text) => (
            <li key={text}>
              <CheckCircle2 size={18} aria-hidden="true" />
              <span>{text}</span>
            </li>
          ))}
        </ul>
        <div className={styles.guidelinesFooter}>
          <Button variant="outline" onClick={() => navigate("/parent/communication")}>
            <TriangleAlert size={15} aria-hidden="true" /> Report an Issue
          </Button>
        </div>
      </div>
    </div>
  );
}
