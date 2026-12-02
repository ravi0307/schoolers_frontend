import { useMemo, useState } from "react";
import { Bell, Send, Edit, Trash2, User, Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import TeacherShell from "../../components/layout/TeacherShell";
import PageHeader from "../../components/ui/PageHeader";
import { Spinner, ErrorBanner, Empty, Pill, Modal } from "../../components/ui/Primitives";
import { useApi } from "../../hooks/useApi";
import { useTeacherContext } from "../../context/TeacherContext";
import * as communicationApi from "../../api/communication";
import { asArray } from "../../utils/teacherPortal";
import styles from "./TeacherBroadcasts.module.css";

const PAGE_SIZE = 15;

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

function scopeLabel(scopes) {
  if (!scopes?.length) return "Unknown";
  if (scopes.includes("school")) return "Entire school";
  if (scopes.includes("pilot")) return "Pilots";
  if (scopes.includes("route")) return "Route members";
  if (scopes.includes("class")) return "Specific class";
  return scopes.join(", ");
}

function statusPill(status) {
  const map = {
    published: { label: "Live", tone: "success" },
    draft: { label: "Draft", tone: "warning" },
    expired: { label: "Expired", tone: "mute" },
    archived: { label: "Archived", tone: "secondary" },
  };
  const entry = map[status] || { label: status, tone: "secondary" };
  return <Pill tone={entry.tone}>{entry.label}</Pill>;
}

export default function TeacherBroadcasts() {
  const { hasPermission } = useTeacherContext();
  const canSchoolBroadcast = hasPermission("school_broadcast");

  const [search, setSearch] = useState("");
  const [scopeFilter, setScopeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [detailBroadcast, setDetailBroadcast] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);

  // Fetch all broadcasts
  const {
    data: result,
    loading,
    error,
    refetch,
  } = useApi(() => communicationApi.listBroadcasts(), []);

  const _allBroadcasts = asArray(result);
  const allItems = asArray(result);

  // Filter by search query
  const filteredBySearch = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter((item) => {
      const matches = [
        String(item.title || "").toLowerCase(),
        String(item.sender_name || "").toLowerCase(),
        String(item.message || "").toLowerCase(),
      ];
      return matches.some((s) => s.includes(q));
    });
  }, [allItems, search]);

  // Apply scope filter
  const filteredByScope = useMemo(() => {
    if (scopeFilter === "all") return filteredBySearch;
    return filteredBySearch.filter((item) => item.scope === scopeFilter);
  }, [filteredBySearch, scopeFilter]);

  // Apply status filter - default to published (sent broadcasts only)
  const filteredByStatus = useMemo(() => {
    if (statusFilter === "all") {
      // Default: only show published broadcasts (sent messages)
      return filteredByScope.filter((item) => item.publication_status === "published");
    }
    return filteredByScope.filter((item) => item.publication_status === statusFilter);
  }, [filteredByScope, statusFilter]);

  // Sort results
  const sortedBroadcasts = useMemo(() => {
    return [...filteredByStatus].sort((left, right) => {
      const leftTime = new Date(left.created_at || left.createdAt || 0).getTime();
      const rightTime = new Date(right.created_at || right.createdAt || 0).getTime();
      return sortBy === "oldest" ? leftTime - rightTime : rightTime - leftTime;
    });
  }, [filteredByStatus, sortBy]);

  // Pagination
  const totalItems = sortedBroadcasts.length;
  const pageCount = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return sortedBroadcasts.slice(start, start + PAGE_SIZE);
  }, [sortedBroadcasts, currentPage]);

  async function handleDelete(broadcast) {
    try {
      await communicationApi.deleteBroadcast(broadcast.broadcast_id);
      refetch();
      setCurrentPage(1);
    } catch {
      // error handled by error display
    }
  }

  const clearFilters = () => {
    setSearch("");
    setScopeFilter("all");
    setStatusFilter("all");
    setCurrentPage(1);
  };

  return (
    <TeacherShell>
      <PageHeader
        title="Broadcasts"
        subtitle="Messages you've sent to the school community"
        action={
          <button className="btn primary" type="button" onClick={() => window.location.href = "/teacher/broadcast"}>
            <Send size={16} aria-hidden="true" />
            <span>New Broadcast</span>
          </button>
        }
      />

      {error && <ErrorBanner message={error} />}

      {/* Summary Stats */}
      <section className="card white" style={{ marginBottom: 16, padding: "1rem" }}>
        <div className="grid3" style={{ gap: "1rem", marginBottom: "0.5rem" }}>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: "1.5rem", fontWeight: 600 }}>{allItems.length}</div>
            <div style={{ fontSize: "0.875rem", color: "var(--color-text-secondary)" }}>All Broadcasts</div>
          </div>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: "1.5rem", fontWeight: 600 }}>{allItems.filter(b => b.publication_status === "published").length}</div>
            <div style={{ fontSize: "0.875rem", color: "var(--color-text-secondary)" }}>Published</div>
          </div>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: "1.5rem", fontWeight: 600 }}>{allItems.filter(b => b.publication_status === "draft").length}</div>
            <div style={{ fontSize: "0.875rem", color: "var(--color-text-secondary)" }}>Drafts</div>
          </div>
        </div>
      </section>

      {/* Filters */}
      <section className="card white" style={{ marginBottom: 16 }}>
        <div className="grid3">
          <div className="field">
            <label htmlFor="broadcast-search">Search broadcasts</label>
            <input
              id="broadcast-search"
              type="search"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
              placeholder="Search by title, sender, or message"
              className="input"
            />
          </div>
          <div className="field">
            <label htmlFor="scope-filter">Audience</label>
            <select
              id="scope-filter"
              value={scopeFilter}
              onChange={(e) => { setScopeFilter(e.target.value); setCurrentPage(1); }}
              className="select"
            >
              <option value="all">All audiences</option>
              {canSchoolBroadcast && <option value="school">School-wide</option>}
              <option value="class">Specific classes</option>
              <option value="route">Routes</option>
              <option value="pilot">Pilots</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="status-filter">Status</label>
            <select
              id="status-filter"
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
              className="select"
            >
              <option value="all">Published only</option>
              <option value="draft">Drafts</option>
              <option value="published">Published</option>
              <option value="expired">Expired</option>
              <option value="archived">Archived</option>
            </select>
          </div>
        </div>
        <div className="cta-row" style={{ marginTop: 12 }}>
          <button className="btn ghost sm" type="button" onClick={clearFilters}>
            Reset filters
          </button>
          <button className="btn ghost sm" type="button" onClick={() => setSortBy(sortBy === "newest" ? "oldest" : "newest")}>
            Sort {sortBy === "newest" ? "↓" : "↑"}
          </button>
        </div>
      </section>

      {/* Broadcasts List */}
      <section className="card white">
        <div className={styles.sectionLabel}>Sent Broadcasts</div>

        {loading ? (
          <div style={{ padding: "2rem", textAlign: "center" }}>
            <Spinner />
            <p style={{ marginTop: "0.5rem", color: "var(--color-text-secondary)" }}>
              Loading broadcasts…
            </p>
          </div>
        ) : paginatedItems.length > 0 ? (
          <div className={styles.broadcastGrid}>
            {paginatedItems.map((item) => (
              <div
                key={item.broadcast_id}
                className={styles.broadcastCard}
                onClick={() => setDetailBroadcast(item)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setDetailBroadcast(item)}
              >
                <div className={styles.broadcastHeader}>
                  <Pill tone="info">{statusPill(item.publication_status)}</Pill>
                  <div className={styles.broadcastActions} onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={() => window.location.href = `/teacher/broadcast?edit=${item.broadcast_id}`}
                      aria-label="Edit broadcast"
                    >
                      <Edit size={14} /> Edit
                    </button>
                  </div>
                </div>
                <h3 className={styles.broadcastTitle}>{item.title || "Untitled"}</h3>
                <p className={styles.broadcastSummary}>
                  {item.message ? item.message.substring(0, 120) + (item.message.length > 120 ? "…" : "") : "No message"}
                </p>
                <div className={styles.broadcastMeta}>
                  <User size={14} style={{ marginRight: "0.25rem" }} />
                  <span>{item.sender_name || "Unknown sender"}</span>
                  <Calendar size={14} style={{ marginLeft: "1rem", marginRight: "0.25rem" }} />
                  <span>{formatDate(item.created_at)}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ padding: "2rem", textAlign: "center" }}>
            <Empty
              icon={<Bell size={24} />}
              title="No broadcasts yet"
              description="Create your first broadcast using the button above."
            />
          </div>
        )}

        {/* Pagination */}
        {pageCount > 1 && (
          <div style={{ display: "flex", justifyContent: "center", gap: "0.5rem", marginTop: "1rem" }}>
            <button
              className="btn ghost"
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              aria-label="Previous page"
            >
              <ChevronLeft size={16} />
            </button>
            <span style={{ alignSelf: "center", color: "var(--color-text-secondary)" }}>
              Page {currentPage} of {pageCount}
            </span>
            <button
              className="btn ghost"
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(pageCount, p + 1))}
              disabled={currentPage === pageCount}
              aria-label="Next page"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </section>

      {/* Broadcast Detail Modal (right drawer) */}
      {detailBroadcast && (
        <Modal
          onOpenChange={(open) => {
            if (!open) setDetailBroadcast(null);
          }}
          overlayClassName={styles.modalOverlay}
          panelClassName={styles.modalContent}
          title={detailBroadcast.title || "Broadcast Details"}
          description="View and manage this broadcast"
          footer={
            <>
              <button className="btn secondary" type="button" onClick={() => setDetailBroadcast(null)}>
                Close
              </button>
              <button
                className="btn primary"
                type="button"
                onClick={() => {
                  setDetailBroadcast(null);
                  window.location.href = `/teacher/broadcast?edit=${detailBroadcast.broadcast_id}`;
                }}
              >
                <Edit size={14} /> Edit
              </button>
              {detailBroadcast.publication_status === "published" && (
                <button
                  className="btn danger"
                  type="button"
                  onClick={() => {
                    setDeleteConfirm(detailBroadcast);
                    setDetailBroadcast(null);
                  }}
                >
                  <Trash2 size={14} /> Delete
                </button>
              )}
            </>
          }
        >
          <div style={{ padding: "1rem" }}>
            <div className="field">
              <label>Sender</label>
              <p>{detailBroadcast.sender_name || "Unknown"}</p>
            </div>
            <div className="field">
              <label>Audience</label>
              <p>{scopeLabel([detailBroadcast.scope])}</p>
            </div>
            <div className="field">
              <label>Status</label>
              <div>{statusPill(detailBroadcast.publication_status)}</div>
            </div>
            <div className="field">
              <label>Created</label>
              <p>{formatDate(detailBroadcast.created_at)}</p>
            </div>
            <div className="field">
              <label>Message</label>
              <div
                className={styles.broadcastMessage}
                dangerouslySetInnerHTML={{ __html: detailBroadcast.message || "" }}
              />
            </div>
          </div>
        </Modal>
      )}

      {/* Delete Confirm Modal (right drawer) */}
      {deleteConfirm && (
        <Modal
          onOpenChange={(open) => !open && setDeleteConfirm(null)}
          overlayClassName={styles.modalOverlay}
          panelClassName={styles.modalContent}
          title="Delete broadcast"
          description="This cannot be undone."
          footer={
            <>
              <button className="btn secondary" type="button" onClick={() => setDeleteConfirm(null)}>
                Cancel
              </button>
              <button
                className="btn danger"
                type="button"
                onClick={() => {
                  handleDelete(deleteConfirm);
                  setDeleteConfirm(null);
                }}
              >
                Delete Broadcast
              </button>
            </>
          }
        >
          <p>Are you sure you want to delete the broadcast "{deleteConfirm.title || "Untitled"}"?</p>
          <p>This will remove it from all inboxes and it cannot be recovered.</p>
        </Modal>
      )}
    </TeacherShell>
  );
}