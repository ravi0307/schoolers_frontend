import { useState, useMemo, useEffect } from "react";
import AdminShell from "../../components/layout/AdminShell";
import { useAuth } from "../../context/AuthContext";
import { useApi } from "../../hooks/useApi";
import * as supportApi from "../../api/support";
import { useToast } from "../../context/ToastContext";
import { Spinner, ErrorBanner, Empty } from "../../components/ui/Primitives";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import PageHeader from "../../components/ui/PageHeader";
import Select from "../../components/ui/Select";
import FormField from "../../components/ui/FormField";
import DocumentUpload from "../../components/ui/DocumentUpload";
import SupportTicketPanel from "../../components/support/SupportTicketPanel";
import { apiErrorMessage } from "../../api/client";
import {
  SUPPORT_STATUSES,
  statusTone,
  formatTicketTimeParts,
  validateTicketDraft,
} from "../../utils/support";
import {
  RefreshCw,
  Search as SearchIcon,
  Filter,
  Ticket as TicketIcon,
  MessageCircle,
  ChevronRight,
  Eye,
  X as XIcon,
} from "lucide-react";
import styles from "./AdminSupport.module.css";

const EMPTY_DRAFT = { subject: "", body: "" };
const PAGE_SIZE_OPTIONS = [5, 10, 20];
const CATEGORIES = [
  "General",
  "Dues",
  "Activation",
  "Fees",
  "Attendance",
  "Login & Access",
  "Academics",
  "Technical Issue",
];

/**
 * Contact Support, admin side — redesigned to match the reference layout.
 *
 * Two-column grid on desktop:
 *   Left:  Raise a Ticket card + Your Tickets table
 *   Right: Ticket Details panel (shows the selected ticket's thread)
 *
 * On mobile the columns stack vertically.
 */
function RaiseTicketForm({ schoolId, onCreated }) {
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [category, setCategory] = useState("");
  const [attachments, setAttachments] = useState([]);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const problem = validateTicketDraft(draft);

  async function submit(event) {
    event.preventDefault();
    if (busy || problem) return;
    setBusy(true);
    try {
      const ticket = await supportApi.createTicket({
        subject: draft.subject.trim(),
        category: category || undefined,
        body: draft.body.trim(),
        attachments,
      });
      toast("Ticket raised. We will get back to you here.");
      setDraft(EMPTY_DRAFT);
      setCategory("");
      setAttachments([]);
      onCreated(ticket.ticket_id);
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={styles.raiseCard} onSubmit={submit}>
      <div className={styles.cardHead}>
        <div className={styles.cardHeadIcon}>
          <TicketIcon size={20} strokeWidth={2} />
        </div>
        <div>
          <div className={styles.cardTitle}>Raise a Ticket</div>
          <div className={styles.cardSub}>
            Describe your issue in detail and attach any relevant files or screenshots.
          </div>
        </div>
      </div>

      <div className={styles.fieldRow}>
        <div className={styles.fieldCol}>
          <FormField label="Subject" required>
            <input
              id="support-subject"
              value={draft.subject}
              onChange={(e) => setDraft((d) => ({ ...d, subject: e.target.value }))}
              placeholder="e.g. Fee receipt is not downloading"
              maxLength={200}
            />
          </FormField>
        </div>
        <div className={styles.fieldCol}>
          <FormField label="Category" required>
            <Select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Category"
            >
              <option value="">Select category</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>
          </FormField>
        </div>
        <div className={styles.fieldCol}>
          <FormField label="Priority">
            <Select value="Normal" disabled aria-label="Priority">
              <option value="Normal">Normal</option>
            </Select>
          </FormField>
        </div>
      </div>

      <div className={styles.fieldColFull}>
        <FormField label="What happened?" required>
          <textarea
            id="support-body"
            value={draft.body}
            onChange={(e) => setDraft((d) => ({ ...d, body: e.target.value }))}
            rows={4}
            placeholder="Steps to reproduce, the class/student involved, and any error you saw."
          />
        </FormField>
      </div>

      <DocumentUpload
        label="Attach screenshots or documents (optional)"
        value={attachments}
        onChange={setAttachments}
        schoolId={schoolId}
        variant="dropzone"
        buttonLabel="Choose Files"
        hint="Supported formats: JPG, PNG, PDF, DOCX (Max 5 MB each)"
      />

      <div className={styles.formActions}>
        {problem && (draft.subject || draft.body || category || attachments.length > 0) ? (
          <span className={styles.validationNote}>{problem}</span>
        ) : null}
        <button
          className={`btn primary ${styles.submitBtn}`}
          type="submit"
          disabled={busy || Boolean(problem)}
        >
          {busy ? "Submitting…" : <><RefreshCw size={15} aria-hidden="true" /> Submit Ticket</>}
        </button>
      </div>
    </form>
  );
}

export default function AdminSupport() {
  const { user } = useAuth();
  const schoolId = user.schoolId;
  const toast = useToast();

  const { data, loading, error, refetch } = useApi(
    () => supportApi.listTickets(),
    []
  );
  const allData = data || [];

  const [selectedId, setSelectedId] = useState(null);

  // Filter state
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [sort, setSort] = useState("Newest first");
  const [pageSize, setPageSize] = useState(10);

  // Derived data
  const totalCount = allData.length;
  const categories = useMemo(() => {
    const catSet = new Set(allData.map((t) => t.category).filter(Boolean));
    return [...catSet].sort();
  }, [allData]);

  const filtered = useMemo(() => {
    const list = allData.filter((t) => {
      const q = search.trim().toLowerCase();
      if (q) {
        const subject = (t.subject || "").toLowerCase();
        const id = String(t.ticket_id || "");
        if (!subject.includes(q) && !id.includes(q)) return false;
      }
      if (statusFilter && t.status !== statusFilter) return false;
      if (categoryFilter && t.category !== categoryFilter) return false;
      return true;
    });
    list.sort((a, b) => {
      const at = new Date(a.created_at || 0).getTime();
      const bt = new Date(b.created_at || 0).getTime();
      return sort === "Oldest first" ? at - bt : bt - at;
    });
    return list;
  }, [allData, search, statusFilter, categoryFilter, sort]);

  const pager = usePagination(filtered, pageSize);

  // Reset page when filters change
  useEffect(() => {
    pager.setPage(1);
  }, [search, statusFilter, categoryFilter, sort, pageSize, pager.setPage]);

  const activeFilters = search.trim() || statusFilter || categoryFilter;

  function handleClearFilters() {
    setSearch("");
    setStatusFilter("");
    setCategoryFilter("");
    setSort("Newest first");
  }

  function handleOpenTicket(ticketId) {
    setSelectedId(ticketId);
  }

  // --- Render ---
  if (loading) {
    return (
      <AdminShell>
        <PageHeader
          title="Contact Support"
          subtitle="Raise an issue, communicate with the Master Admin, and track your support requests until resolution."
        />
        <Spinner label="Loading tickets…" />
      </AdminShell>
    );
  }

  if (error) {
    return (
      <AdminShell>
        <PageHeader
          title="Contact Support"
          subtitle="Raise an issue, communicate with the Master Admin, and track your support requests until resolution."
        />
        <ErrorBanner message={error} />
      </AdminShell>
    );
  }

  return (
    <AdminShell>
      <PageHeader
        title="Contact Support"
        subtitle="Raise an issue, communicate with the Master Admin, and track your support requests until resolution."
        action={
          <button
            className="btn primary sm"
            type="button"
            onClick={refetch}
            disabled={loading}
            aria-label="Refresh tickets"
            title="Refresh"
          >
            <RefreshCw size={15} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        }
      />

      <div className={styles.supportLayout}>
        {/* ===== Left column: Raise a Ticket + Your Tickets ===== */}
        <div className={styles.leftColumn}>
          <RaiseTicketForm
            schoolId={schoolId}
            onCreated={(ticketId) => {
              // Open the new ticket and refresh the list so its row and the
              // counts appear immediately instead of waiting for a manual
              // Refresh.
              handleOpenTicket(ticketId);
              refetch();
            }}
          />

          <div className={styles.ticketsSection}>
            <div className={styles.sectionHead}>
              <div className={styles.sectionTitle}>
                <div className={styles.sectionIcon}>
                  <MessageCircle size={17} strokeWidth={2} />
                </div>
                <div>
                  <div className={styles.titleRow}>
                    <span className={styles.sectionTitleText}>Your Tickets</span>
                    <span className={styles.sectionCountBadge}>
                      {totalCount} {totalCount === 1 ? "Ticket" : "Tickets"}
                    </span>
                  </div>
                  <div className={styles.sectionSub}>
                    {totalCount} ticket{totalCount === 1 ? "" : "s"} in the portal
                  </div>
                </div>
              </div>
            </div>

            {/* Filter toolbar */}
            <div className={`${styles.filterCard} card`}>
              <div className={styles.filterRow}>
                <div className={styles.filterCol}>
                  <FormField label="Search">
                    <span className={styles.searchWrap}>
                      <SearchIcon size={16} aria-hidden="true" />
                      <input
                        className={`${styles.filterInput} ${styles.searchInput}`}
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search by ticket ID or subject..."
                        aria-label="Search tickets"
                      />
                    </span>
                  </FormField>
                </div>
                <div className={styles.filterCol}>
                  <FormField label="Status">
                    <Select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      aria-label="Status"
                    >
                      <option value="">All</option>
                      {SUPPORT_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                </div>
                <div className={styles.filterCol}>
                  <FormField label="Category">
                    <Select
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      aria-label="Category"
                    >
                      <option value="">All</option>
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                </div>
                <div className={styles.filterCol}>
                  <FormField label="Sort By">
                    <Select
                      value={sort}
                      onChange={(e) => setSort(e.target.value)}
                      aria-label="Sort by"
                    >
                      <option value="Newest first">Newest</option>
                      <option value="Oldest first">Oldest</option>
                    </Select>
                  </FormField>
                </div>
                <div className={styles.filterActions}>
                  <button className="btn primary sm" type="button" onClick={() => { pager.setPage(1); toast(activeFilters > 0 ? "Filters applied" : "Showing all tickets"); }}>
                    <Filter size={15} aria-hidden="true" />
                    <span>Apply Filters</span>
                  </button>
                  <button className="btn ghost sm" type="button" onClick={handleClearFilters}>
                    <XIcon size={15} aria-hidden="true" />
                    <span>Clear Filters</span>
                  </button>
                </div>
              </div>
              {activeFilters > 0 && (
                <span className={styles.activeFilters}>
                  <SearchIcon size={14} aria-hidden="true" />
                  {activeFilters > 1 ? `${activeFilters} active filters` : "1 active filter"}
                </span>
              )}
            </div>

            {/* Ticket table */}
            <div className={styles.tableCard}>
              <table className={`${styles.ticketTable} data-table`}>
                <thead>
                  <tr>
                    <th className={styles.colTicketId}>ID</th>
                    <th className={styles.colSubject}>SUBJECT</th>
                    <th className={styles.colCategory}>CATEGORY</th>
                    <th className={styles.colCreated}>CREATED</th>
                    <th className={styles.colMessages}>MESSAGES</th>
                    <th className={styles.colStatus}>STATUS</th>
                    <th className={styles.colAction}>ACTION</th>
                  </tr>
                </thead>
                <tbody>
                  {pager.pageItems.length ? (
                    pager.pageItems.map((ticket) => {
                      const isSelected = selectedId === ticket.ticket_id;
                      return (
                        <tr
                          key={ticket.ticket_id}
                          className={`${styles.ticketRow} ${isSelected ? styles.selectedRow : ""}`}
                          onClick={() => handleOpenTicket(ticket.ticket_id)}
                          role="button"
                          tabIndex={-1}
                          aria-label={`View ticket ${ticket.ticket_id}: ${ticket.subject}`}
                        >
                          <td className={styles.colTicketId}>
                            <span className={styles.ticketIdBadge}>#{ticket.ticket_id}</span>
                          </td>
                          <td className={styles.colSubject}>
                            <span className={styles.ticketSubject}>{ticket.subject}</span>
                          </td>
                          <td className={styles.colCategory}>
                            <span
                              className={`${styles.categoryPill} ${styles[`catPill${(ticket.category || "General").replace(/[^a-zA-Z0-9]/g, "")}`]}`}
                            >
                              {ticket.category || "General"}
                            </span>
                          </td>
                          <td className={styles.colCreated}>
                            {(() => {
                              const created = formatTicketTimeParts(ticket.created_at);
                              return created ? (
                                <span className={styles.ticketDate}>
                                  <span>{created.date}</span>
                                  <span className={styles.ticketDateTime}>{created.time}</span>
                                </span>
                              ) : (
                                "—"
                              );
                            })()}
                          </td>
                          <td className={styles.colMessages}>
                            <span className={styles.messageCount}>
                              <MessageCircle size={12} strokeWidth={1.8} aria-hidden="true" />
                              {ticket.message_count}
                            </span>
                          </td>
                          <td className={styles.colStatus}>
                            <span
                              className={`${styles.statusPill} ${statusTone(ticket.status) === "ok" ? styles.statusOk : statusTone(ticket.status) === "warn" ? styles.statusWarn : styles.statusInfo}`}
                            >
                              {ticket.status}
                            </span>
                          </td>
                          <td className={styles.colAction}>
                            <button
                              className={`btn ghost sm ${styles.viewBtn}`}
                              type="button"
                              onClick={(event) => { event.stopPropagation(); handleOpenTicket(ticket.ticket_id); }}
                              aria-label={`View details for ticket ${ticket.ticket_id}`}
                            >
                              <Eye size={14} aria-hidden="true" />
                              <span>View Details</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={7}>
                        <Empty>No tickets match your search or filters.</Empty>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              {pager.total > 0 && (
                <div className={styles.paginationFooter}>
                  <Pagination
                    {...pager}
                    alwaysShow
                    pageSizeOptions={PAGE_SIZE_OPTIONS}
                    onPageSizeChange={setPageSize}
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ===== Right column: Ticket Details ===== */}
        <div className={styles.rightColumn}>
          <div className={styles.detailsCard}>
            <div className={styles.detailsHead}>
              <div className={styles.sectionIcon}>
                <TicketIcon size={17} strokeWidth={2} />
              </div>
              <div>
                <div className={styles.sectionTitleText}>Ticket Details</div>
                <div className={styles.sectionSub}>
                  {selectedId
                    ? `Ticket #${selectedId} · conversation and replies`
                    : "Select a ticket to view the conversation"}
                </div>
              </div>
            </div>
            <div className={styles.detailsBody}>
              {selectedId ? (
                <SupportTicketPanel
                  ticketId={selectedId}
                  schoolId={schoolId}
                  onChanged={refetch}
                />
              ) : (
                <div className={styles.emptyDetails}>
                  <div className={styles.emptyIcon}>
                    <TicketIcon size={30} strokeWidth={1.8} />
                  </div>
                  <div className={styles.emptyTitle}>No ticket selected</div>
                  <p className={styles.emptyText}>
                    Choose a ticket from the list to read its conversation, check attachments and reply.
                  </p>
                  <span className={styles.emptyHint}>
                    <ChevronRight size={14} aria-hidden="true" />
                    Select a row or click View Details
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
