import { useMemo, useState } from "react";
import {
  BellRing,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Filter,
  Inbox,
  Megaphone,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
  Users,
  X,
} from "lucide-react";
import AdminShell from "../../components/layout/AdminShell";
import { useAuth } from "../../context/AuthContext";
import { useApi } from "../../hooks/useApi";
import * as communicationApi from "../../api/communication";
import * as academicsApi from "../../api/academics";
import * as transportApi from "../../api/transport";
import { useToast } from "../../context/ToastContext";
import { Spinner, ErrorBanner, Empty, ConfirmDialog } from "../../components/ui/Primitives";
import { usePagination } from "../../components/ui/Pagination";
import PageHeader from "../../components/ui/PageHeader";
import Modal from "../../components/ui/Modal";
import { apiErrorMessage } from "../../api/client";
import RichTextEditor from "../../components/ui/RichTextEditor";
import Select from "../../components/ui/Select";
import { richTextToPlainText, sanitizeRichText } from "../../components/ui/richText";
import { splitBroadcastsByAuthor, isOwnBroadcast } from "../../utils/broadcastAuthor";
import styles from "./AdminBroadcast.module.css";

const EMPTY_FILTERS = {
  search: "",
  audience: "all",
  direction: "all",
  from: "",
  to: "",
  sort: "newest",
};
const EMPTY_BROADCASTS = [];

const ALLOWED_SCOPES = {
  admin: ["school", "class", "route", "pilot"],
  subadmin: ["school", "class", "route", "pilot"],
  staff: ["school", "class", "route", "pilot"],
  teacher: ["school", "class"],
  pilot: ["school", "route"],
};

function createdAtOf(item) {
  return item.created_at || item.createdAt || item.created || item.timestamp || null;
}

function senderNameOf(item) {
  return item.sender_name || item.senderName || item.from_name || "Unknown sender";
}

function roleNameOf(item) {
  return item.role_name || "School";
}

function formatDate(value) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function scopeLabel(item, classNames, routeNames) {
  if (item.scope === "class") return `Class: ${classNames.get(String(item.class_id)) || "Unknown class"}`;
  if (item.scope === "route") return `Route: ${routeNames.get(String(item.route_id)) || `#${item.route_id}`}`;
  if (item.scope === "pilot") return "Pilots";
  return "Entire school";
}

function audienceOptionLabel(scope) {
  return {
    school: "Entire school",
    class: "Specific class",
    route: "Specific route",
    pilot: "Pilots",
  }[scope] || scope;
}

function isWithinDateRange(item, from, to) {
  const created = new Date(createdAtOf(item));
  if (Number.isNaN(created.getTime())) return !from && !to;
  if (from && created < new Date(`${from}T00:00:00`)) return false;
  if (to && created > new Date(`${to}T23:59:59.999`)) return false;
  return true;
}

export default function AdminBroadcast() {
  const { user } = useAuth();
  const { data, loading, error, refetch } = useApi(() => communicationApi.listBroadcasts(), []);
  const { data: classes } = useApi(() => academicsApi.listClasses(), []);
  const { data: routes } = useApi(() => transportApi.listRoutes(), []);
  const toast = useToast();
  const [formOpen, setFormOpen] = useState(false);
  const [editingBroadcastId, setEditingBroadcastId] = useState(null);
  const [scope, setScope] = useState("school");
  const [classId, setClassId] = useState("");
  const [routeId, setRouteId] = useState("");
  const [message, setMessage] = useState("");
  const [initialForm, setInitialForm] = useState({ scope: "school", classId: "", routeId: "", message: "" });
  const [saving, setSaving] = useState(false);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(EMPTY_FILTERS);
  const [filterError, setFilterError] = useState("");
  const [activeTab, setActiveTab] = useState("posted");
  const [selectedBroadcast, setSelectedBroadcast] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const classNames = useMemo(
    () => new Map((classes || []).map((item) => [String(item.class_id ?? item.id), item.name])),
    [classes]
  );
  const routeNames = useMemo(
    () => new Map((routes || []).map((item) => [String(item.route_id), item.name])),
    [routes]
  );
  const scopeOptions = ALLOWED_SCOPES[user?.role] || ["school"];

  const allBroadcasts = Array.isArray(data) ? data : EMPTY_BROADCASTS;
  const { posted: allPosted, received: allReceived } = useMemo(
    () => splitBroadcastsByAuthor(allBroadcasts, user),
    [allBroadcasts, user]
  );
  const recentCount = useMemo(() => {
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return allBroadcasts.filter((item) => {
      const timestamp = new Date(createdAtOf(item)).getTime();
      return Number.isFinite(timestamp) && timestamp >= cutoff;
    }).length;
  }, [allBroadcasts]);

  const filteredBroadcasts = useMemo(() => {
    const query = appliedFilters.search.trim().toLowerCase();
    return [...allBroadcasts]
      .filter((item) => appliedFilters.audience === "all" || item.scope === appliedFilters.audience)
      .filter((item) => isWithinDateRange(item, appliedFilters.from, appliedFilters.to))
      .filter((item) => {
        if (!query) return true;
        const className = classNames.get(String(item.class_id)) || "";
        return `${senderNameOf(item)} ${roleNameOf(item)} ${richTextToPlainText(item.message)} ${className}`
          .toLowerCase()
          .includes(query);
      })
      .sort((left, right) => {
        const leftTime = new Date(createdAtOf(left) || 0).getTime();
        const rightTime = new Date(createdAtOf(right) || 0).getTime();
        return appliedFilters.sort === "newest" ? rightTime - leftTime : leftTime - rightTime;
      });
  }, [allBroadcasts, appliedFilters, classNames]);

  const { posted: filteredPosted, received: filteredReceived } = useMemo(
    () => splitBroadcastsByAuthor(filteredBroadcasts, user),
    [filteredBroadcasts, user]
  );
  const activeItems = activeTab === "posted" ? filteredPosted : filteredReceived;
  const visibleItems = appliedFilters.direction === "all" || appliedFilters.direction === activeTab
    ? activeItems
    : [];
  const pager = usePagination(visibleItems, 10);

  function setFilter(name, value) {
    setFilters((current) => ({ ...current, [name]: value }));
  }

  function applyFilters(event) {
    event.preventDefault();
    if (filters.from && filters.to && filters.from > filters.to) {
      setFilterError("From date must be on or before To date.");
      return;
    }
    setFilterError("");
    setAppliedFilters({ ...filters });
    setActiveTab(filters.direction === "received" ? "received" : "posted");
    pager.setPage(1);
  }

  function clearFilters() {
    setFilters({ ...EMPTY_FILTERS });
    setAppliedFilters({ ...EMPTY_FILTERS });
    setFilterError("");
    setActiveTab("posted");
    pager.setPage(1);
  }

  function changeTab(tab) {
    setActiveTab(tab);
    pager.setPage(1);
  }

  function resetForm() {
    setFormOpen(false);
    setEditingBroadcastId(null);
    setScope("school");
    setClassId("");
    setRouteId("");
    setMessage("");
    setInitialForm({ scope: "school", classId: "", routeId: "", message: "" });
  }

  function requestCloseForm() {
    const dirty = scope !== initialForm.scope
      || classId !== initialForm.classId
      || routeId !== initialForm.routeId
      || message !== initialForm.message;
    if (dirty) setConfirmDiscard(true);
    else resetForm();
  }

  function startEdit(item) {
    const next = {
      scope: item.scope || "school",
      classId: item.class_id ? String(item.class_id) : "",
      routeId: item.route_id ? String(item.route_id) : "",
      message: item.message || "",
    };
    setEditingBroadcastId(item.broadcast_id);
    setScope(next.scope);
    setClassId(next.classId);
    setRouteId(next.routeId);
    setMessage(next.message);
    setInitialForm(next);
    setFormOpen(true);
    setSelectedBroadcast(null);
  }

  async function submit(event) {
    event.preventDefault();
    if (!richTextToPlainText(message).trim()) {
      toast("Enter a message");
      return;
    }
    if (scope === "class" && !classId) {
      toast("Select a class");
      return;
    }
    if (scope === "route" && !routeId) {
      toast("Select a route");
      return;
    }

    setSaving(true);
    try {
      const sanitizedMessage = sanitizeRichText(message);
      if (editingBroadcastId) {
        await communicationApi.updateBroadcast(editingBroadcastId, { message: sanitizedMessage });
        toast("Broadcast updated");
      } else {
        await communicationApi.createBroadcast({
          scope,
          class_id: scope === "class" ? Number(classId) : null,
          route_id: scope === "route" ? Number(routeId) : null,
          message: sanitizedMessage,
        });
        toast("Broadcast sent");
      }
      resetForm();
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    try {
      await communicationApi.deleteBroadcast(pendingDelete.broadcast_id);
      toast("Broadcast deleted");
      setPendingDelete(null);
      if (selectedBroadcast?.broadcast_id === pendingDelete.broadcast_id) setSelectedBroadcast(null);
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  function renderBroadcastCard(item) {
    const ownBroadcast = isOwnBroadcast(item, user);
    const editable = user?.role === "staff" && ownBroadcast;
    const canManage = ["admin", "subadmin"].includes(user?.role) || editable;
    const className = classNames.get(String(item.class_id));
    const createdAt = createdAtOf(item);
    const preview = richTextToPlainText(item.message);
    return (
      <article key={item.broadcast_id} className={styles.broadcastCard}>
        <div className={styles.cardIcon} aria-hidden="true"><Megaphone size={22} /></div>
        <div className={styles.cardContent}>
          <div className={styles.senderLine}>
            <strong>{senderNameOf(item)}</strong>
            <span className={styles.roleBadge}>{roleNameOf(item)}</span>
          </div>
          <h2 className={styles.cardTitle}>{preview.split(/\n/)[0] || "Announcement"}</h2>
          <p className={styles.cardPreview}>{preview}</p>
          <div className={styles.cardMeta}>
            <span><Users size={14} />{scopeLabel(item, classNames, routeNames)}</span>
            {item.scope === "class" && className && <span>Class/section: {className}</span>}
            <time dateTime={createdAt || undefined}><CalendarDays size={14} />{formatDate(createdAt)}</time>
          </div>
        </div>
        <div className={styles.cardActions}>
          {canManage && (
            <>
              <button className={styles.actionButton} type="button" onClick={() => startEdit(item)}>
                <Pencil size={15} /> Edit
              </button>
              <button className={`${styles.actionButton} ${styles.deleteButton}`} type="button" onClick={() => setPendingDelete(item)}>
                <Trash2 size={15} /> Delete
              </button>
            </>
          )}
          <button className={styles.actionButton} type="button" onClick={() => setSelectedBroadcast(item)}>
            View Details
          </button>
        </div>
      </article>
    );
  }

  const hasActiveFilters = Object.entries(appliedFilters).some(([key, value]) => value !== EMPTY_FILTERS[key]);

  return (
    <AdminShell>
      <main className={styles.page}>
        <PageHeader
          title="Broadcast"
          subtitle="Communicate important updates and announcements across your school community."
          className={styles.pageHeader}
          action={!formOpen && (
            <button className={`${styles.primaryButton} ${styles.newBroadcastButton}`} type="button" onClick={() => setFormOpen(true)}>
              <Plus size={18} /> New Broadcast
            </button>
          )}
        />

        {formOpen && (
          <form className={styles.formCard} onSubmit={submit}>
            <div className={styles.formHeading}>
              <div><h2>{editingBroadcastId ? "Edit Broadcast" : "New Broadcast"}</h2><p>Share an update with the right school community.</p></div>
              <button className={styles.iconButton} type="button" onClick={requestCloseForm} aria-label="Close form"><X size={19} /></button>
            </div>
            {!editingBroadcastId && (
              <section className={styles.formSection}>
                <h3>Audience Selection</h3>
                <div className={styles.formFields}>
                  <label className={styles.field}>
                    <span>Audience</span>
                    <Select value={scope} onChange={(event) => {
                      setScope(event.target.value);
                      setClassId("");
                      setRouteId("");
                    }} aria-label="Audience">
                      {scopeOptions.map((option) => <option key={option} value={option}>{audienceOptionLabel(option)}</option>)}
                    </Select>
                  </label>
                  {scope === "class" && (
                    <label className={styles.field}>
                      <span>Class / Section</span>
                      <Select required value={classId} onChange={(event) => setClassId(event.target.value)} aria-label="Class">
                        <option value="">Select class</option>
                        {(classes || []).map((item) => <option key={item.class_id ?? item.id} value={item.class_id ?? item.id}>{item.name}</option>)}
                      </Select>
                    </label>
                  )}
                  {scope === "route" && (
                    <label className={styles.field}>
                      <span>Route</span>
                      <Select required value={routeId} onChange={(event) => setRouteId(event.target.value)} aria-label="Route">
                        <option value="">Select route</option>
                        {(routes || []).map((item) => <option key={item.route_id} value={item.route_id}>{item.name}</option>)}
                      </Select>
                    </label>
                  )}
                </div>
              </section>
            )}
            <section className={styles.formSection}>
              <h3>Message Details</h3>
              <label className={styles.field}>
                <span>Message</span>
                <RichTextEditor value={message} onChange={setMessage} />
              </label>
            </section>
            <div className={styles.formActions}>
              <button className={styles.primaryButton} type="submit" disabled={saving}>
                <Send size={16} />{saving ? "Saving..." : editingBroadcastId ? "Update Broadcast" : "Send Broadcast"}
              </button>
              <button className={styles.secondaryButton} type="button" onClick={requestCloseForm} disabled={saving}>Cancel</button>
            </div>
          </form>
        )}

        <section className={styles.summaryGrid} aria-label="Broadcast summary">
          <div className={styles.summaryCard}><span className={styles.summaryIcon}><Megaphone /></span><div><span>Total Broadcasts</span><strong>{allBroadcasts.length}</strong><small>All announcements</small></div></div>
          <div className={styles.summaryCard}><span className={`${styles.summaryIcon} ${styles.successIcon}`}><Send /></span><div><span>Sent</span><strong>{allPosted.length}</strong><small>Posted by you</small></div></div>
          <div className={styles.summaryCard}><span className={styles.summaryIcon}><Inbox /></span><div><span>Received</span><strong>{allReceived.length}</strong><small>From other users</small></div></div>
          <div className={styles.summaryCard}><span className={styles.summaryIcon}><BellRing /></span><div><span>Recent</span><strong>{recentCount}</strong><small>In the last 7 days</small></div></div>
        </section>

        <form className={styles.filterCard} onSubmit={applyFilters}>
          <label className={`${styles.field} ${styles.searchField}`}>
            <span>Search broadcasts</span>
            <div className={styles.searchControl}><Search size={17} /><input value={filters.search} onChange={(event) => setFilter("search", event.target.value)} placeholder="Search sender or message content..." /></div>
          </label>
          <label className={styles.field}>
            <span>Audience</span>
            <Select value={filters.audience} onChange={(event) => setFilter("audience", event.target.value)} aria-label="Filter by audience">
              <option value="all">All audiences</option>
              <option value="school">Entire school</option>
              <option value="class">Specific class</option>
              <option value="pilot">Pilots</option>
              <option value="route">Specific route</option>
            </Select>
          </label>
          <label className={styles.field}>
            <span>Direction</span>
            <Select value={filters.direction} onChange={(event) => setFilter("direction", event.target.value)} aria-label="Direction">
              <option value="all">All broadcasts</option>
              <option value="posted">Posted</option>
              <option value="received">Received</option>
            </Select>
          </label>
          <label className={styles.field}><span>From Date</span><input type="date" value={filters.from} onChange={(event) => setFilter("from", event.target.value)} /></label>
          <label className={styles.field}><span>To Date</span><input type="date" value={filters.to} onChange={(event) => setFilter("to", event.target.value)} /></label>
          <label className={styles.field}>
            <span>Sort By</span>
            <Select value={filters.sort} onChange={(event) => setFilter("sort", event.target.value)} aria-label="Sort broadcasts">
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </Select>
          </label>
          <div className={styles.filterActions}>
            <button className={styles.primaryButton} type="submit"><Filter size={16} /> Apply Filters</button>
            <button className={styles.secondaryButton} type="button" onClick={clearFilters}>Clear</button>
          </div>
          {filterError && <p className={styles.filterError} role="alert">{filterError}</p>}
        </form>

        {loading && <div className={styles.statePanel}><Spinner /></div>}
        <ErrorBanner message={error} />

        {!loading && !error && (
          <section className={styles.feedPanel}>
            <div className={styles.tabs} role="tablist" aria-label="Broadcast direction">
              <button className={activeTab === "posted" ? styles.activeTab : styles.tab} type="button" role="tab" aria-selected={activeTab === "posted"} onClick={() => changeTab("posted")} disabled={appliedFilters.direction === "received"}>
                <Send size={17} /> Posted by Me / School <span>{filteredPosted.length}</span>
              </button>
              <button className={activeTab === "received" ? styles.activeTab : styles.tab} type="button" role="tab" aria-selected={activeTab === "received"} onClick={() => changeTab("received")} disabled={appliedFilters.direction === "posted"}>
                <Inbox size={17} /> Received Broadcasts <span>{filteredReceived.length}</span>
              </button>
              {hasActiveFilters && <span className={styles.activeFilterLabel}>Filters applied</span>}
            </div>
            <div className={styles.broadcastList} role="tabpanel">
              {visibleItems.length
                ? pager.pageItems.map(renderBroadcastCard)
                : <Empty>{allBroadcasts.length ? "No broadcasts match the selected filters." : "No broadcasts to display yet."}</Empty>}
            </div>
            {visibleItems.length > 0 && (
              <footer className={styles.pagination} aria-label="Broadcast pagination">
                <span className={styles.paginationSummary}>
                  Showing {pager.start + 1}–{pager.end} of {pager.total} broadcasts
                </span>
                {pager.pageCount > 1 && (
                  <div className={styles.paginationControls}>
                    <button
                      className={styles.pageButton}
                      type="button"
                      aria-label="Previous page"
                      disabled={pager.page <= 1}
                      onClick={() => pager.setPage(pager.page - 1)}
                    >
                      <ChevronLeft size={16} /> Previous
                    </button>
                    <span className={styles.pageIndicator}>Page {pager.page} of {pager.pageCount}</span>
                    <button
                      className={styles.pageButton}
                      type="button"
                      aria-label="Next page"
                      disabled={pager.page >= pager.pageCount}
                      onClick={() => pager.setPage(pager.page + 1)}
                    >
                      Next <ChevronRight size={16} />
                    </button>
                  </div>
                )}
              </footer>
            )}
          </section>
        )}

        {selectedBroadcast && (
          <Modal onClose={() => setSelectedBroadcast(null)} titleId="broadcast-details-title" panelClassName={styles.detailsModal}>
            <div className={styles.modalHeader}>
              <div><span className={styles.modalIcon}><Megaphone size={19} /></span><div><h2 id="broadcast-details-title">Broadcast Details</h2><p>{formatDate(createdAtOf(selectedBroadcast))}</p></div></div>
              <button className={styles.iconButton} type="button" onClick={() => setSelectedBroadcast(null)} aria-label="Close details"><X size={19} /></button>
            </div>
            <div className={styles.detailsSender}><strong>{senderNameOf(selectedBroadcast)}</strong><span className={styles.roleBadge}>{roleNameOf(selectedBroadcast)}</span></div>
            <div className={styles.detailsAudience}><Users size={16} />{scopeLabel(selectedBroadcast, classNames, routeNames)}</div>
            <div className={styles.detailsMessage} dangerouslySetInnerHTML={{ __html: sanitizeRichText(selectedBroadcast.message) }} />
            <div className={styles.modalActions}><button className={styles.secondaryButton} type="button" onClick={() => setSelectedBroadcast(null)}>Close</button></div>
          </Modal>
        )}

        <ConfirmDialog
          open={!!pendingDelete}
          title="Delete this broadcast?"
          message="This will remove the broadcast from the school feed."
          confirmLabel={deleting ? "Deleting…" : "Delete"}
          onConfirm={confirmDelete}
          onCancel={() => !deleting && setPendingDelete(null)}
        />
        <ConfirmDialog
          open={confirmDiscard}
          title="Discard unsaved changes?"
          message="Your changes to this broadcast will be lost."
          confirmLabel="Discard"
          destructive={false}
          onConfirm={() => { setConfirmDiscard(false); resetForm(); }}
          onCancel={() => setConfirmDiscard(false)}
        />
      </main>
    </AdminShell>
  );
}
