import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowDownUp, Bell, CalendarDays, Download, FileText, Megaphone, Plus, Search, Trash2 } from "lucide-react";
import TeacherShell from "../../components/layout/TeacherShell";
import { useAuth } from "../../context/AuthContext";
import PageHeader from "../../components/ui/PageHeader";
import Pagination from "../../components/ui/Pagination";
import SideDrawer from "../../components/ui/SideDrawer";
import { ConfirmDialog, Empty, ErrorBanner, Pill, Spinner } from "../../components/ui/Primitives";
import { useApi } from "../../hooks/useApi";
import { useToast } from "../../context/ToastContext";
import * as communicationApi from "../../api/communication";
import { apiErrorMessage } from "../../api/client";
import { asArray, formatDateTime } from "../../utils/teacherPortal";
import { isOwnBroadcast } from "../../utils/broadcastAuthor";
import styles from "./TeacherBroadcasts.module.css";

const PAGE_SIZE = 10;
const CATEGORIES = ["general", "academic", "events", "holidays", "transport", "administration"];

function plainMessage(value) {
  if (typeof document === "undefined") return String(value || "").replace(/<[^>]*>/g, " ");
  const element = document.createElement("div");
  element.innerHTML = value || "";
  return element.textContent || "";
}

function labelForStatus(status) {
  return ({ published: "Published", draft: "Draft", expired: "Expired", archived: "Archived" })[status] || status || "Unknown";
}

function toneForStatus(status) {
  return ({ published: "ok", draft: "warn", expired: "mute", archived: "mute" })[status] || "mute";
}

function titleCase(value) {
  return String(value || "general").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function TeacherBroadcasts() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const toast = useToast();
  const [filters, setFilters] = useState({ search: "", status: "all", category: "all", audience: "all", dateFrom: "", dateTo: "" });
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const { data, loading, error, refetch } = useApi(() => communicationApi.listBroadcasts(), []);
  const allItems = asArray(data);
  const ownItems = useMemo(() => allItems.filter((item) => isOwnBroadcast(item, user)), [allItems, user]);
  const receivedItems = useMemo(() => allItems.filter((item) => !isOwnBroadcast(item, user)), [allItems, user]);
  const activeTab = ["sent", "drafts", "received"].includes(params.get("tab")) ? params.get("tab") : "sent";

  useEffect(() => {
    const broadcastId = params.get("broadcast");
    if (!broadcastId || !allItems.length) return;
    const item = allItems.find((broadcast) => String(broadcast.broadcast_id) === broadcastId);
    if (item) setSelected(item);
  }, [allItems, params]);

  const tabItems = activeTab === "received"
    ? receivedItems
    : activeTab === "drafts"
      ? ownItems.filter((item) => item.publication_status === "draft")
      : ownItems.filter((item) => item.publication_status !== "draft");

  const filtered = useMemo(() => {
    const needle = filters.search.trim().toLowerCase();
    return tabItems.filter((item) => {
      if (filters.status !== "all" && item.publication_status !== filters.status) return false;
      if (filters.category !== "all" && item.category !== filters.category) return false;
      if (filters.audience !== "all" && item.scope !== filters.audience) return false;
      const created = item.created_at ? new Date(item.created_at) : null;
      if (filters.dateFrom && (!created || created < new Date(`${filters.dateFrom}T00:00:00`))) return false;
      if (filters.dateTo && (!created || created > new Date(`${filters.dateTo}T23:59:59`))) return false;
      if (needle && !`${item.title || ""} ${plainMessage(item.message)} ${item.sender_name || ""}`.toLowerCase().includes(needle)) return false;
      return true;
    }).sort((left, right) => {
      const leftDate = new Date(left.created_at || 0).getTime();
      const rightDate = new Date(right.created_at || 0).getTime();
      return sort === "newest" ? rightDate - leftDate : leftDate - rightDate;
    });
  }, [filters, sort, tabItems]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function updateFilter(key, value) {
    setPage(1);
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function selectTab(tab) {
    setPage(1);
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set("tab", tab);
      next.delete("broadcast");
      return next;
    });
  }

  function closeDrawer() {
    setSelected(null);
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("broadcast");
      return next;
    });
  }

  async function removeDraft() {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await communicationApi.deleteBroadcast(deleteTarget.broadcast_id);
      setDeleteTarget(null);
      closeDrawer();
      refetch();
      toast("Draft deleted");
    } catch (requestError) {
      toast(apiErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  async function downloadAttachment(broadcast, file) {
    try {
      await communicationApi.downloadBroadcastAttachment(broadcast.broadcast_id, file.attachment_id, file.original_name);
    } catch (requestError) {
      toast(apiErrorMessage(requestError));
    }
  }

  const statusCount = ownItems.filter((item) => item.publication_status === activeTab || (activeTab === "sent" && item.publication_status === "published")).length;

  return (
    <TeacherShell>
      <div className={styles.page}>
        <PageHeader
          title="Broadcasts"
          subtitle="Review announcements you authored and broadcasts visible to your classes."
          icon={<Megaphone size={24} aria-hidden="true" />}
          action={<button className="btn primary" type="button" onClick={() => navigate("/teacher/broadcast")}><Plus size={17} /> Create Broadcast</button>}
        />
        <ErrorBanner message={error} />

        <section className={styles.summary} aria-label="Broadcast summary">
          <div><span>My broadcasts</span><strong>{ownItems.length}</strong></div>
          <div><span>Published</span><strong>{ownItems.filter((item) => item.publication_status === "published").length}</strong></div>
          <div><span>Drafts</span><strong>{ownItems.filter((item) => item.publication_status === "draft").length}</strong></div>
          <small>Counts include broadcasts currently visible to your teacher account.</small>
        </section>

        <nav className={styles.tabs} aria-label="Broadcast folders">
          {[
            ["sent", `Sent (${ownItems.filter((item) => item.publication_status !== "draft").length})`],
            ["drafts", `Drafts (${ownItems.filter((item) => item.publication_status === "draft").length})`],
            ["received", `Received (${receivedItems.length})`],
          ].map(([key, label]) => (
            <button key={key} type="button" className={activeTab === key ? styles.activeTab : ""} onClick={() => selectTab(key)}>{label}</button>
          ))}
        </nav>

        <section className={styles.filters} aria-label="Broadcast filters">
          <label className={styles.searchField}><Search size={17} /><input type="search" value={filters.search} onChange={(event) => updateFilter("search", event.target.value)} placeholder="Search title or message" aria-label="Search broadcasts" /></label>
          <label><span>Status</span><select value={filters.status} onChange={(event) => updateFilter("status", event.target.value)}><option value="all">All statuses</option><option value="draft">Draft</option><option value="published">Published</option><option value="expired">Expired</option><option value="archived">Archived</option></select></label>
          <label><span>Category</span><select value={filters.category} onChange={(event) => updateFilter("category", event.target.value)}><option value="all">All categories</option>{CATEGORIES.map((category) => <option key={category} value={category}>{titleCase(category)}</option>)}</select></label>
          <label><span>Audience</span><select value={filters.audience} onChange={(event) => updateFilter("audience", event.target.value)}><option value="all">All audiences</option><option value="school">School-wide</option><option value="class">Class</option></select></label>
          <label><span>From</span><input type="date" value={filters.dateFrom} onChange={(event) => updateFilter("dateFrom", event.target.value)} /></label>
          <label><span>To</span><input type="date" value={filters.dateTo} onChange={(event) => updateFilter("dateTo", event.target.value)} /></label>
          <button className="btn ghost sm" type="button" onClick={() => setSort((value) => value === "newest" ? "oldest" : "newest")}><ArrowDownUp size={15} /> {sort === "newest" ? "Newest" : "Oldest"}</button>
          <button className="btn ghost sm" type="button" onClick={() => { setFilters({ search: "", status: "all", category: "all", audience: "all", dateFrom: "", dateTo: "" }); setPage(1); }}>Reset</button>
        </section>

        <section className={styles.results}>
          <div className={styles.resultsHeading}>
            <div><h2>{activeTab === "sent" ? "Sent broadcasts" : activeTab === "drafts" ? "Draft broadcasts" : "Received broadcasts"}</h2><span>{filtered.length} matching · {statusCount} in this folder</span></div>
          </div>
          {loading ? <div className={styles.loading}><Spinner /></div> : pageItems.length ? (
            <>
              <div className={styles.broadcastList}>
                {pageItems.map((item) => {
                  const isOwn = isOwnBroadcast(item, user);
                  const audience = item.scope === "class" ? `Class #${item.class_id}` : "Entire school";
                  return (
                    <article className={styles.broadcastCard} key={item.broadcast_id}>
                      <button className={styles.cardMain} type="button" onClick={() => { setSelected(item); setParams((current) => { const next = new URLSearchParams(current); next.set("broadcast", item.broadcast_id); return next; }); }}>
                        <span className={styles.cardIcon}><Megaphone size={20} aria-hidden="true" /></span>
                        <span className={styles.cardCopy}>
                          <span className={styles.cardTitle}>{item.title || "Untitled broadcast"}</span>
                          <span className={styles.cardExcerpt}>{plainMessage(item.message).slice(0, 180) || "No message"}</span>
                          <span className={styles.cardMeta}><span>{audience}</span><span>{titleCase(item.category)}</span><span><CalendarDays size={13} /> {formatDateTime(item.created_at)}</span></span>
                        </span>
                        <Pill tone={toneForStatus(item.publication_status)}>{labelForStatus(item.publication_status)}</Pill>
                      </button>
                      {activeTab === "drafts" && isOwn && (
                        <div className={styles.cardActions}>
                          <button className="btn secondary sm" type="button" onClick={() => navigate(`/teacher/broadcast?edit=${item.broadcast_id}`)}>Continue editing</button>
                          <button className="btn ghost sm" type="button" onClick={() => setDeleteTarget(item)}><Trash2 size={14} /> Delete</button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
              <Pagination page={page} setPage={setPage} pageCount={pageCount} total={filtered.length} start={(page - 1) * PAGE_SIZE + 1} end={Math.min(page * PAGE_SIZE, filtered.length)} pageSize={PAGE_SIZE} label="broadcasts" />
            </>
          ) : (
            <div className={styles.empty}>
              <Empty icon={<Bell size={24} />} title={activeTab === "drafts" ? "No drafts" : activeTab === "received" ? "No received broadcasts" : "No published broadcasts"} description={activeTab === "drafts" ? "Save an announcement as a draft to continue it later." : "Broadcasts that match your permissions and filters will appear here."}>
                {activeTab === "sent" && <button className="btn primary" type="button" onClick={() => navigate("/teacher/broadcast")}>Create a broadcast</button>}
              </Empty>
            </div>
          )}
        </section>
      </div>

      {selected && (
        <SideDrawer
          title="Broadcast details"
          subtitle={selected.title || "Untitled broadcast"}
          icon={<FileText size={19} />}
          onClose={closeDrawer}
          footer={selected.publication_status === "draft" && isOwnBroadcast(selected, user) ? (
            <>
              <button className="btn secondary" type="button" onClick={closeDrawer}>Close</button>
              <button className="btn danger" type="button" onClick={() => setDeleteTarget(selected)}><Trash2 size={15} /> Delete draft</button>
              <button className="btn primary" type="button" onClick={() => navigate(`/teacher/broadcast?edit=${selected.broadcast_id}`)}>Continue editing</button>
            </>
          ) : <button className="btn secondary" type="button" onClick={closeDrawer}>Close</button>}
        >
          <div className={styles.detailHeader}>
            <div><h3>{selected.title || "Untitled broadcast"}</h3><div className={styles.detailTags}><Pill tone={toneForStatus(selected.publication_status)}>{labelForStatus(selected.publication_status)}</Pill><Pill tone="info">{titleCase(selected.category)}</Pill><Pill tone={selected.priority === "urgent" ? "warn" : "mute"}>{titleCase(selected.priority)}</Pill></div></div>
          </div>
          <section className={styles.detailSection}><h4>Message</h4><p className={styles.detailMessage}>{plainMessage(selected.message)}</p></section>
          <section className={styles.detailSection}>
            <h4>Broadcast information</h4>
            <dl className={styles.detailGrid}>
              <div><dt>Sender</dt><dd>{selected.sender_name || "Unknown sender"} · {selected.role_name || ""}</dd></div>
              <div><dt>Audience</dt><dd>{selected.scope === "class" ? `Class #${selected.class_id}` : "Entire school"}</dd></div>
              <div><dt>Created</dt><dd>{formatDateTime(selected.created_at)}</dd></div>
              <div><dt>Published</dt><dd>{selected.published_at ? formatDateTime(selected.published_at) : "Not published"}</dd></div>
            </dl>
          </section>
          {asArray(selected.attachments).length > 0 && (
            <section className={styles.detailSection}>
              <h4>Attachments ({selected.attachments.length})</h4>
              <div className={styles.attachmentList}>
                {selected.attachments.map((file) => (
                  <div className={styles.attachmentItem} key={file.attachment_id}>
                    <FileText size={17} /><span>{file.original_name}</span><small>{formatBytes(file.size_bytes)}</small>
                    <button type="button" aria-label={`Download ${file.original_name}`} onClick={() => downloadAttachment(selected, file)}><Download size={16} /></button>
                  </div>
                ))}
              </div>
            </section>
          )}
          <p className={styles.deliveryNote}>Recipient-level delivery and read receipts are not available for broadcasts.</p>
        </SideDrawer>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this draft?"
        message="This draft will be removed from your broadcast list. Published broadcasts cannot be deleted by teachers."
        confirmLabel={busy ? "Deleting…" : "Delete draft"}
        onCancel={() => !busy && setDeleteTarget(null)}
        onConfirm={removeDraft}
      />
    </TeacherShell>
  );
}

function formatBytes(size) {
  return Number(size) < 1024 * 1024 ? `${Math.max(1, Math.round(Number(size) / 1024))} KB` : `${(Number(size) / (1024 * 1024)).toFixed(1)} MB`;
}
