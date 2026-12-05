import { useEffect, useMemo, useState, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowDownToLine,
  BookOpen,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  Eye,
  FileImage,
  FileText,
  FileUp,
  Filter,
  Folder,
  FolderOpen,
  Grid2X2,
  Image,
  Layers,
  List,
  LoaderCircle,
  Lock,
  MoreVertical,
  Pencil,
  Search,
  Share2,
  Trash2,
  UploadCloud,
  UsersRound,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import { Empty, ErrorBanner, Spinner } from "../../components/ui/Primitives";
import { useApi } from "../../hooks/useApi";
import { useAuth } from "../../context/AuthContext";
import { useTeacherContext } from "../../context/TeacherContext";
import { useToast } from "../../context/ToastContext";
import * as resourcesApi from "../../api/resources";
import * as academicsApi from "../../api/academics";
import { apiErrorMessage } from "../../api/client";
import styles from "./TeacherResources.module.css";

const CATEGORIES = ["Study Notes", "Worksheet", "Assignment", "Presentation", "Document", "Reference Material", "Other"];
const ACCEPT = ".pdf,.doc,.docx,.jpg,.jpeg,.png,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png";
const MAX_BYTES = 5 * 1024 * 1024;
const PAGE_SIZES = [8, 12, 16, 24];

const dateText = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return `${String(date.getDate()).padStart(2, "0")} ${date.toLocaleString("en-US", { month: "short" })} ${date.getFullYear()}`;
};

const dateTimeText = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return `${dateText(value)}, ${date.toLocaleString("en-US", { hour: "2-digit", minute: "2-digit" })}`;
};

const sizeText = (value) => {
  const size = Number(value) || 0;
  if (size >= 1048576) return `${(size / 1048576).toFixed(1)} MB`;
  if (size >= 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${size} B`;
};

function fileMeta(item) {
  const type = String(item?.content_type || "").toLowerCase();
  const name = String(item?.original_filename || item?.title || "");
  const ext = name.includes(".") ? name.split(".").pop().toLowerCase() : "";
  if (type.includes("pdf") || ext === "pdf") return { label: "PDF", tone: "pdf" };
  if (type.includes("presentation") || ["ppt", "pptx"].includes(ext)) return { label: ext === "pptx" ? "PPTX" : "PPT", tone: "ppt" };
  if (type.includes("spreadsheet") || ["xls", "xlsx", "csv"].includes(ext)) return { label: ext === "xlsx" ? "XLSX" : "XLS", tone: "xls" };
  if (type.includes("word") || ["doc", "docx"].includes(ext)) return { label: ext === "docx" ? "DOCX" : "DOC", tone: "doc" };
  if (type.includes("zip") || ["zip", "rar", "7z"].includes(ext)) return { label: "ZIP", tone: "zip" };
  if (type.startsWith("image/")) return { label: (ext || "IMG").toUpperCase(), tone: "image" };
  if (type.startsWith("video/")) return { label: (ext || "VIDEO").toUpperCase(), tone: "video" };
  return { label: (ext || "FILE").toUpperCase().slice(0, 4), tone: "other" };
}

function categoryTone(category) {
  const value = String(category || "").toLowerCase();
  if (value.includes("worksheet")) return "lavender";
  if (value.includes("presentation")) return "peach";
  if (value.includes("document")) return "blue";
  if (value.includes("assignment")) return "green";
  if (value.includes("study")) return "teal";
  if (value.includes("reference")) return "amber";
  return "slate";
}

function visibilityInfo(item) {
  if (item?.visibility === "private") return { label: "Private", tone: "slate", Icon: Lock };
  return { label: "Class", tone: "green", Icon: UsersRound };
}

function sectionOf(className) {
  const match = String(className || "").match(/[-\s]([A-Za-z])$/);
  return match ? match[1].toUpperCase() : "";
}

function pageNumbers(page, pageCount) {
  if (pageCount <= 5) return Array.from({ length: pageCount }, (_, index) => index + 1);
  const start = Math.max(1, Math.min(page - 2, pageCount - 4));
  return Array.from({ length: 5 }, (_, index) => start + index);
}

function FileBadge({ item, large = false }) {
  const meta = fileMeta(item);
  return <span className={`${styles.fileBadge} ${styles[`tone_${meta.tone}`]} ${large ? styles.fileBadgeLarge : ""}`}>{meta.label}</span>;
}

function VisibilityPill({ item }) {
  const info = visibilityInfo(item);
  return <span className={`${styles.visibilityPill} ${styles[`visibility_${info.tone}`]}`}><info.Icon />{info.label}</span>;
}

function CategoryPill({ category }) {
  return <span className={`${styles.categoryPill} ${styles[`category_${categoryTone(category)}`]}`}>{category || "Other"}</span>;
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Modal keyboard lifecycle: move focus in on open, trap Tab, close on
 * Escape, and restore focus to the trigger on close. The lifecycle binds
 * once at mount; parent rerenders (new inline onClose callbacks) must not
 * re-run it and yank focus back to the first control. */
function useOverlayFocus(onClose) {
  const containerRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    const previouslyFocused = document.activeElement;
    const first = container.querySelector(FOCUSABLE);
    if (first) first.focus();
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const focusables = Array.from(container.querySelectorAll(FOCUSABLE));
      if (!focusables.length) return;
      const firstEl = focusables[0];
      const lastEl = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === firstEl) {
        event.preventDefault();
        lastEl.focus();
      } else if (!event.shiftKey && document.activeElement === lastEl) {
        event.preventDefault();
        firstEl.focus();
      }
    }
    container.addEventListener("keydown", handleKeyDown);
    return () => {
      container.removeEventListener("keydown", handleKeyDown);
      if (previouslyFocused && typeof previouslyFocused.focus === "function") previouslyFocused.focus();
    };
  }, []);

  return containerRef;
}

function StatCard({ icon, value, label, tone }) {
  return (
    <div className={`${styles.statCard} ${styles[`stat_${tone}`]}`}>
      <span className={styles.statIcon}>{icon}</span>
      <div><b>{value}</b><small>{label}</small></div>
    </div>
  );
}

function ResourceDrawer({ resource, onClose, onChanged }) {
  const { user } = useAuth();
  const [preview, setPreview] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [expanded, setExpanded] = useState(false);
  const [form, setForm] = useState({ title: resource.title || "", description: resource.description || "", category: resource.category || CATEGORIES[0] });
  const canManage = Number(resource.uploader_user_id) === Number(user && user.userId);
  const meta = fileMeta(resource);
  const isPdf = meta.tone === "pdf";
  const isImage = meta.tone === "image";
  const overlayRef = useOverlayFocus(onClose);

  useEffect(() => {
    let active = true;
    let objectUrl;
    setLoading(true);
    resourcesApi.resourceFile(resource.resource_id).then(({ blob }) => {
      if (!active) return;
      objectUrl = URL.createObjectURL(blob);
      setPreview(objectUrl);
      setLoading(false);
    }).catch((err) => {
      if (active) { setError(apiErrorMessage(err)); setLoading(false); }
    });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [resource.resource_id]);

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const updated = await resourcesApi.updateResource(resource.resource_id, form);
      setEditing(false);
      onChanged(updated);
    } catch (err) { setError(apiErrorMessage(err)); }
    finally { setSaving(false); }
  }

  async function remove() {
    if (!window.confirm(`Delete “${resource.title}”?`)) return;
    setSaving(true);
    try { await resourcesApi.deleteResource(resource.resource_id); onChanged(); onClose(); }
    catch (err) { setError(apiErrorMessage(err)); }
    finally { setSaving(false); }
  }

  const previewSrc = isPdf && preview ? `${preview}#page=${page}&zoom=${zoom}` : preview;

  return (
    <div className={styles.overlay} role="presentation" ref={overlayRef} onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <aside className={`${styles.drawer} ${expanded ? styles.drawerExpanded : ""}`} role="dialog" aria-modal="true" aria-labelledby="resource-details-title" tabIndex={-1}>
        <header className={styles.drawerHead}>
          <h2 id="resource-details-title">Resource &amp; Gallery Details</h2>
          <button className={styles.closeButton} type="button" onClick={onClose} aria-label="Close details"><X /></button>
        </header>
        <div className={styles.drawerBody}>
          <div className={styles.drawerIdentity}>
            <FileBadge item={resource} large />
            <div><b>{resource.title}</b><small>{meta.label} Document · {sizeText(resource.file_size)}</small></div>
            <VisibilityPill item={resource} />
          </div>

          <div className={`${styles.previewFrame} ${expanded ? styles.previewExpanded : ""}`}>
            {loading ? <Spinner label="Loading preview…" /> : error ? <ErrorBanner message={error} /> :
              isPdf ? <iframe title={`${resource.title} preview`} src={previewSrc} /> :
              isImage ? <img style={{ transform: `scale(${zoom / 100})` }} src={preview} alt={resource.title} /> :
              <div className={styles.previewFallback}><FileText /><span>Preview is unavailable for this file type.</span><small>Download the file to open it in its native application.</small></div>}
            <button type="button" className={styles.expandButton} onClick={() => setExpanded((value) => !value)} aria-label={expanded ? "Collapse preview" : "Expand preview"}><Layers /></button>
          </div>
          {(isPdf || isImage) && !loading && !error && (
            <div className={styles.previewToolbar}>
              {isPdf ? <div className={styles.pageControls}>
                <button type="button" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} aria-label="Previous page"><ChevronLeft /></button>
                <span>Page {page}</span>
                <button type="button" onClick={() => setPage((value) => value + 1)} aria-label="Next page"><ChevronRight /></button>
              </div> : <span className={styles.previewHint}>Image preview</span>}
              <div className={styles.zoomControls}>
                <button type="button" disabled={zoom <= 50} onClick={() => setZoom((value) => Math.max(50, value - 25))} aria-label="Zoom out"><ZoomOut /></button>
                <span>{zoom}%</span>
                <button type="button" disabled={zoom >= 200} onClick={() => setZoom((value) => Math.min(200, value + 25))} aria-label="Zoom in"><ZoomIn /></button>
              </div>
            </div>
          )}

          {editing ? <form className={styles.editForm} onSubmit={save}>
            <label>Title<input value={form.title} maxLength={150} onChange={(event) => setForm({ ...form, title: event.target.value })} required /></label>
            <label>Category<select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>{CATEGORIES.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label>Description<textarea value={form.description} maxLength={500} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
            <button className={styles.primaryButton} disabled={saving}>{saving ? "Saving…" : "Save Details"}</button>
          </form> : <>
            <div className={styles.descriptionRow}><span>Description</span><p>{resource.description || "No description provided."}</p></div>
            <dl className={styles.infoRows}>
              <div><dt><FolderOpen />Category</dt><dd><CategoryPill category={resource.category} /></dd></div>
              <div><dt><BookOpen />Subject</dt><dd>{resource.subject_name || resource.subject || "—"}</dd></div>
              <div><dt><UsersRound />Class</dt><dd>{resource.class_name || (resource.class_id ? `Class ${resource.class_id}` : "—")}</dd></div>
              <div><dt><CalendarDays />Academic Year</dt><dd>{resource.academic_year_name || resource.academic_year_id || "—"}</dd></div>
              <div><dt><UploadCloud />Uploaded By</dt><dd>{resource.uploader_name || "—"}</dd></div>
              <div><dt><CalendarDays />Upload Date</dt><dd>{dateTimeText(resource.created_at)}</dd></div>
              <div><dt><FileText />Last Updated</dt><dd>{dateTimeText(resource.updated_at || resource.modified_at || resource.created_at)}</dd></div>
              <div><dt><Share2 />Visibility</dt><dd><VisibilityPill item={resource} /></dd></div>
            </dl>
          </>}
          {error && !loading && <ErrorBanner message={error} />}
        </div>
        <footer className={styles.drawerActions}>
          <button className={styles.primaryButton} type="button" onClick={() => resourcesApi.downloadResource(resource).catch((err) => setError(apiErrorMessage(err)))}><Download /> Download</button>
          {canManage && !editing && <button className={styles.secondaryButton} type="button" onClick={() => setEditing(true)}><Pencil /> Edit Details</button>}
          {canManage && <button className={styles.dangerButton} disabled={saving} type="button" onClick={remove}><Trash2 /> Delete</button>}
        </footer>
      </aside>
    </div>
  );
}

export default function TeacherResources({ view = "dashboard" }) {
  const navigate = useNavigate();
  const { classIds } = useTeacherContext();
  const [refresh, setRefresh] = useState(0);
  const [selected, setSelected] = useState(null);
  const { data: classData } = useApi(() => academicsApi.listClasses(), []);
  const { data: subjectData } = useApi(() => academicsApi.listSubjects(), []);
  const { data: yearData } = useApi(() => academicsApi.listAcademicYears(), []);
  const classes = useMemo(() => (Array.isArray(classData) ? classData : []).filter((item) => classIds.some((id) => String(id) === String(item.class_id || item.id))), [classData, classIds]);
  const subjects = Array.isArray(subjectData) ? subjectData : [];
  const years = Array.isArray(yearData) ? yearData : [];
  const refreshData = () => setRefresh((value) => value + 1);

  if (view === "upload") {
    return <UploadResource classes={classes} subjects={subjects} years={years} onUploaded={() => navigate("/teacher/resources/library")} />;
  }

  const title = view === "dashboard" ? "Resources & Gallery" : view === "library" ? "Resource Library" : "My Uploads";
  const subtitle = view === "dashboard"
    ? "Manage educational resources and school gallery content for your classes."
    : view === "uploads"
      ? "Resources you have uploaded and manage."
      : "Browse, search and manage educational resources for your classes.";

  return (
    <main className={styles.page}>
      <div className={styles.breadcrumb}><Link to="/teacher/resources">Resources &amp; Gallery</Link><ChevronRight size={15} /><span>{title}</span></div>
      <PageHeader
        title={title}
        subtitle={subtitle}
        icon={view === "dashboard" ? <Folder /> : <FolderOpen />}
        action={<div className={styles.headerActions}>
          {view !== "dashboard" && <Link className={styles.secondaryButton} to="/teacher/resources/uploads"><UsersRound /> My Uploads</Link>}
          <Link className={styles.primaryButton} to="/teacher/resources/upload"><UploadCloud /> Upload Resource</Link>
        </div>}
      />
      <nav className={styles.tabs} aria-label="Resources and gallery navigation">
        <Link to="/teacher/resources" className={view === "dashboard" ? styles.activeTab : ""}><Grid2X2 />Resources Dashboard</Link>
        <Link to="/teacher/resources/library" className={view === "library" ? styles.activeTab : ""}><Folder />Resource Library</Link>
        <Link to="/teacher/resources/uploads" className={view === "uploads" ? styles.activeTab : ""}><FileUp />My Uploads</Link>
        <Link to="/teacher/gallery"><Image />School Gallery</Link>
        <Link to="/teacher/gallery/albums"><Layers />Gallery Albums</Link>
      </nav>
      {view === "dashboard"
        ? <Dashboard refresh={refresh} onOpen={setSelected} />
        : <ResourcesLibrary view={view} refresh={refresh} onOpen={setSelected} classes={classes} subjects={subjects} years={years} />}
      {selected && <ResourceDrawer key={selected?.resource_id} resource={selected} onClose={() => setSelected(null)} onChanged={(updated) => { refreshData(); if (updated && selected && String(updated.resource_id) === String(selected.resource_id)) setSelected(updated); }} />}
    </main>
  );
}

function Dashboard({ refresh, onOpen }) {
  const navigate = useNavigate();
  const { data, loading, error } = useApi(() => resourcesApi.listResources({ page_size: 8 }), [refresh]);
  const { data: totals } = useApi(() => resourcesApi.listAllResources(), [refresh]);
  const { data: mine } = useApi(() => resourcesApi.listResources({ page_size: 1, mine: true }), [refresh]);
  const recent = Array.isArray(data && data.items) ? data.items : [];
  const all = Array.isArray(totals && totals.items) ? totals.items : [];
  const documents = all.filter((item) => ["pdf", "doc"].includes(fileMeta(item).tone)).length;
  const presentations = all.filter((item) => fileMeta(item).tone === "ppt" || /presentation/i.test(item.category || "")).length;
  const worksheets = all.filter((item) => /worksheet/i.test(item.category || "")).length;

  return <div className={styles.dashboard}>
    <div className={styles.dashboardTop}>
      <section className={styles.statsPanel}>
        <div className={styles.statGrid}>
          <StatCard icon={<Folder />} value={totals ? totals.total : "—"} label="Total Resources" tone="teal" />
          <StatCard icon={<UploadCloud />} value={mine ? mine.total : "—"} label="My Uploads" tone="green" />
          <StatCard icon={<Share2 />} value={all.filter((item) => item.visibility === "class").length} label="Shared Resources" tone="purple" />
          <StatCard icon={<FileText />} value={documents} label="Documents" tone="blue" />
          <StatCard icon={<FileUp />} value={presentations} label="Presentations" tone="peach" />
          <StatCard icon={<BookOpen />} value={worksheets} label="Worksheets" tone="mint" />
        </div>
      </section>
      <section className={styles.quickPanel}>
        <div className={styles.quickHeading}><span><Layers /></span><h2>Quick Actions</h2></div>
        <div className={styles.quickList}>
          {[
            [<UploadCloud key="upload" />, "Upload Resource", "/teacher/resources/upload", true],
            [<Folder key="library" />, "Browse Resource Library", "/teacher/resources/library", false],
            [<UsersRound key="mine" />, "View My Uploads", "/teacher/resources/uploads", false],
          ].map((item) => <button className={item[3] ? styles.quickPrimary : styles.quickSecondary} key={item[1]} onClick={() => navigate(item[2])}><span>{item[0]}</span><b>{item[1]}</b></button>)}
        </div>
      </section>
    </div>

    <section className={styles.panel}>
      <div className={styles.panelHeading}><div><FileText /><h2>Recent Resources</h2></div><Link to="/teacher/resources/library">View All Resources <ChevronRight /></Link></div>
      {loading ? <Spinner label="Loading recent resources…" /> : error ? <ErrorBanner message={error} /> : recent.length ? (
        <div className={styles.tableWrap}>
          <table className={styles.resourceTable}>
            <thead><tr><th>Resource</th><th>Type</th><th>Class</th><th>Subject</th><th>Uploaded Date</th><th>Visibility</th><th>Actions</th></tr></thead>
            <tbody>{recent.slice(0, 8).map((item) => <tr key={item.resource_id}>
              <td>
                <button className={styles.resourceName} onClick={() => onOpen(item)}>
                  <FileBadge item={item} />
                  <span><b>{item.title}</b><small>{item.original_filename} · {sizeText(item.file_size)}</small></span>
                </button>
              </td>
              <td><CategoryPill category={item.category} /></td>
              <td>{item.class_name || (item.class_id ? `Class ${item.class_id}` : "—")}</td>
              <td>{item.subject_name || item.subject || "—"}</td>
              <td className={styles.dateCell}>{dateTimeText(item.created_at)}</td>
              <td><VisibilityPill item={item} /></td>
              <td><div className={styles.rowActions}>
                <button type="button" aria-label={`View ${item.title}`} onClick={() => onOpen(item)}><Eye /></button>
                <button type="button" aria-label={`More actions for ${item.title}`} onClick={() => onOpen(item)}><MoreVertical /></button>
              </div></td>
            </tr>)}</tbody>
          </table>
        </div>
      ) : <Empty icon={<Folder />} title="No resources yet" description="Upload your first resource for your classes." />}
    </section>
  </div>;
}

function ResourcesLibrary({ view, refresh, onOpen, classes, subjects, years }) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [section, setSection] = useState("");
  const [visibility, setVisibility] = useState("");
  const [yearId, setYearId] = useState("");
  const [sort, setSort] = useState("recent");
  const [layout, setLayout] = useState("grid");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);
  const { data, loading, error } = useApi(
    () => resourcesApi.listAllResources(view === "uploads" ? { mine: true } : {}),
    [refresh, view]
  );
  const all = useMemo(() => (Array.isArray(data && data.items) ? data.items : []), [data]);

  const sections = useMemo(() => {
    const values = new Set();
    classes.forEach((item) => { const value = sectionOf(item.name || item.class_name); if (value) values.add(value); });
    all.forEach((item) => { const value = sectionOf(item.class_name); if (value) values.add(value); });
    return [...values].sort();
  }, [classes, all]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    let list = all.filter((item) => {
      if (term && ![item.title, item.description, item.original_filename, item.subject_name, item.class_name].some((value) => String(value || "").toLowerCase().includes(term))) return false;
      if (category && item.category !== category) return false;
      if (classId && String(item.class_id) !== String(classId)) return false;
      if (subjectId && String(item.subject_id) !== String(subjectId)) return false;
      if (yearId && String(item.academic_year_id) !== String(yearId)) return false;
      if (visibility && item.visibility !== visibility) return false;
      if (section && sectionOf(item.class_name) !== section) return false;
      return true;
    });
    list = [...list].sort((a, b) => {
      if (sort === "oldest") return new Date(a.created_at) - new Date(b.created_at);
      if (sort === "title") return String(a.title).localeCompare(String(b.title));
      if (sort === "size") return Number(b.file_size) - Number(a.file_size);
      return new Date(b.created_at) - new Date(a.created_at);
    });
    return list;
  }, [all, search, category, classId, subjectId, yearId, visibility, section, sort]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  const pageItems = filtered.slice(start, start + pageSize);

  useEffect(() => { setPage(1); }, [search, category, classId, subjectId, yearId, visibility, section, sort, pageSize, view]);
  useEffect(() => { if (page > pageCount) setPage(pageCount); }, [page, pageCount]);

  const stats = useMemo(() => {
    const buckets = { documents: 0, presentations: 0, worksheets: 0, videos: 0, other: 0 };
    all.forEach((item) => {
      const meta = fileMeta(item);
      if (/worksheet/i.test(item.category || "")) buckets.worksheets += 1;
      else if (meta.tone === "ppt" || /presentation/i.test(item.category || "")) buckets.presentations += 1;
      else if (["pdf", "doc"].includes(meta.tone)) buckets.documents += 1;
      else if (meta.tone === "video") buckets.videos += 1;
      else buckets.other += 1;
    });
    return buckets;
  }, [all]);

  const reset = () => { setSearch(""); setCategory(""); setClassId(""); setSubjectId(""); setSection(""); setVisibility(""); setYearId(""); setSort("recent"); };

  return <>
    <section className={styles.libraryStats}>
      <StatCard icon={<Layers />} value={all.length} label="Total Resources" tone="teal" />
      <StatCard icon={<FileText />} value={stats.documents} label="Documents (PDF)" tone="blue" />
      <StatCard icon={<FileUp />} value={stats.presentations} label="Presentations" tone="peach" />
      <StatCard icon={<BookOpen />} value={stats.worksheets} label="Worksheets" tone="mint" />
      <StatCard icon={<Image />} value={stats.videos} label="Videos" tone="purple" />
      <StatCard icon={<FileImage />} value={stats.other} label="Other Materials" tone="violet" />
    </section>

    <section className={styles.panel}>
      <div className={styles.librarySearchRow}>
        <label className={styles.searchBox}><Search /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search resources by title, keyword or description..." /></label>
        <div className={styles.viewSwitch}><button type="button" aria-label="Grid view" aria-pressed={layout === "grid"} onClick={() => setLayout("grid")}><Grid2X2 /></button><button type="button" aria-label="List view" aria-pressed={layout === "list"} onClick={() => setLayout("list")}><List /></button></div>
        <label className={styles.sortControl}><span>Sort by:</span><select value={sort} onChange={(event) => setSort(event.target.value)}><option value="recent">Recently Uploaded</option><option value="oldest">Oldest First</option><option value="title">Title (A–Z)</option><option value="size">Largest File</option></select></label>
      </div>

      <div className={styles.filters}>
        <label className={styles.filter}><small>Resource Category</small><select value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All Categories</option>{CATEGORIES.map((name) => <option key={name}>{name}</option>)}</select></label>
        <label className={styles.filter}><small>Subject</small><select value={subjectId} onChange={(event) => setSubjectId(event.target.value)}><option value="">All Subjects</option>{subjects.map((item) => <option key={item.subject_id} value={item.subject_id}>{item.name}</option>)}</select></label>
        <label className={styles.filter}><small>Class</small><select value={classId} onChange={(event) => setClassId(event.target.value)}><option value="">All Classes</option>{classes.map((item) => <option key={item.class_id || item.id} value={item.class_id || item.id}>{item.name || item.class_name}</option>)}</select></label>
        <label className={styles.filter}><small>Section</small><select value={section} onChange={(event) => setSection(event.target.value)}><option value="">All Sections</option>{sections.map((name) => <option key={name}>{name}</option>)}</select></label>
        <label className={styles.filter}><small>Academic Year</small><select value={yearId} onChange={(event) => setYearId(event.target.value)}><option value="">All Years</option>{years.map((item) => <option key={item.year_id} value={item.year_id}>{item.name}</option>)}</select></label>
        <label className={styles.filter}><small>Visibility</small><select value={visibility} onChange={(event) => setVisibility(event.target.value)}><option value="">All Visibility</option><option value="class">Class</option><option value="private">Private</option></select></label>
        <button className={styles.clearButton} type="button" onClick={reset}><Filter /> Reset</button>
      </div>

      {loading ? <Spinner label="Loading resources…" /> : error ? <ErrorBanner message={error} /> : pageItems.length ? <>
        <div className={`${styles.resourceGrid} ${layout === "list" ? styles.listLayout : ""}`}>
          {pageItems.map((item) => <ResourceCard key={item.resource_id} item={item} onOpen={() => onOpen(item)} />)}
        </div>
        <div className={styles.pagination}>
          <span>Showing {start + 1}–{Math.min(start + pageItems.length, filtered.length)} of {filtered.length} resources</span>
          <div className={styles.pager}>
            <button type="button" disabled={safePage <= 1} onClick={() => setPage(1)} aria-label="First page"><ChevronsLeft /></button>
            <button type="button" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)} aria-label="Previous page"><ChevronLeft /></button>
            {pageNumbers(safePage, pageCount).map((number) => <button key={number} type="button" className={number === safePage ? styles.pageActive : ""} aria-current={number === safePage ? "page" : undefined} onClick={() => setPage(number)}>{number}</button>)}
            <button type="button" disabled={safePage >= pageCount} onClick={() => setPage(safePage + 1)} aria-label="Next page"><ChevronRight /></button>
            <button type="button" disabled={safePage >= pageCount} onClick={() => setPage(pageCount)} aria-label="Last page"><ChevronsRight /></button>
          </div>
          <label className={styles.pageSize}>Items per page: <select value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))}>{PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}</select></label>
        </div>
      </> : <Empty icon={<Folder />} title="No resources found" description="Try changing your search or filters, or upload a learning resource."><Link className={styles.primaryButton} to="/teacher/resources/upload">Upload Resource</Link></Empty>}
    </section>
  </>;
}

function ResourceCard({ item, onOpen }) {
  const { user } = useAuth();
  const toast = useToast();
  const canManage = Number(item.uploader_user_id) === Number(user && user.userId);
  return <article className={styles.resourceCard}>
    <button className={styles.cardOpen} type="button" onClick={onOpen} aria-label={`View ${item.title}`}>
      <div className={styles.cardTop}><FileBadge item={item} /><span className={styles.cardMenu}><MoreVertical /></span></div>
      <h3>{item.title}</h3>
      <div className={styles.cardPills}><CategoryPill category={item.category} /><VisibilityPill item={item} /></div>
      <span className={styles.cardMeta}><BookOpen />{item.subject_name || item.subject || "Learning Resource"}</span>
      <span className={styles.cardMeta}><UsersRound />{item.class_name || (item.class_id ? `Class ${item.class_id}` : "Private")}</span>
      <span className={styles.cardFooter}><span>{sizeText(item.file_size)}</span><span>Uploaded: {dateText(item.created_at)}</span></span>
    </button>
    <div className={styles.cardActions}><button type="button" onClick={onOpen}><Eye /> View</button><button type="button" onClick={() => resourcesApi.downloadResource(item).catch((err) => toast(apiErrorMessage(err)))}><ArrowDownToLine /> Download</button>{canManage && <button type="button" onClick={onOpen} aria-label="Manage resource"><Pencil /></button>}</div>
  </article>;
}

function UploadResource({ classes, subjects, years, onUploaded }) {
  const [file, setFile] = useState(null);
  const [form, setForm] = useState({ title: "", description: "", category: CATEGORIES[0], subject_id: "", class_id: "", academic_year_id: "", visibility: "class" });
  const [section, setSection] = useState("");
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));
  const sections = useMemo(() => {
    const values = new Set();
    classes.forEach((item) => { const value = sectionOf(item.name || item.class_name); if (value) values.add(value); });
    return [...values].sort();
  }, [classes]);
  const classOptions = section ? classes.filter((item) => sectionOf(item.name || item.class_name) === section) : classes;

  // Track active state to prevent navigation after unmount
  const activeRef = useRef(true);
  const timeoutRef = useRef(null);
  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, []);

  const isSubmitting = saving || done;

  function choose(next) {
    if (!next) return;
    if (isSubmitting) return; // Prevent draft replacement during upload
    if (next.size > MAX_BYTES) { setError("The file exceeds the 5 MB limit."); return; }
    if (!/\.(pdf|docx?|jpe?g|png)$/i.test(next.name)) { setError("Choose a PDF, DOC, DOCX, JPG or PNG file."); return; }
    setFile(next);
    setError("");
    if (!form.title) set("title", next.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "));
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    if (!file) { setError("Choose a resource file to upload."); return; }
    if (form.visibility === "class" && !form.class_id) { setError("Choose a class for class visibility."); return; }
    setSaving(true);
    setProgress(0);
    try {
      await resourcesApi.uploadResource({ ...form, file }, { onProgress: (loaded, total) => setProgress(total ? Math.round((loaded * 100) / total) : 0) });
      setDone(true);
      timeoutRef.current = window.setTimeout(() => {
        if (activeRef.current) onUploaded();
      }, 650);
    } catch (err) { setError(apiErrorMessage(err)); }
    finally { setSaving(false); }
  }

  return <main className={styles.page}>
    <div className={styles.breadcrumb}><Link to="/teacher/resources">Resources &amp; Gallery</Link><ChevronRight size={15} /><span>Upload &amp; Share Resources</span></div>
    <PageHeader title="Upload & Share Resources" subtitle="Upload learning materials and share them with your classes, sections or a wider audience." icon={<UploadCloud />} />
    <div className={styles.uploadColumns}>
      <form className={styles.uploadForm} onSubmit={submit}>
        <h2>Resource Details</h2>
        <label className={styles.formField}>Resource Title <em>*</em><input value={form.title} maxLength={150} onChange={(event) => set("title", event.target.value)} required disabled={isSubmitting} /></label>
        <label className={styles.formField}>Description<textarea rows="3" maxLength={500} value={form.description} onChange={(event) => set("description", event.target.value)} placeholder="Add a short description to help teachers find this resource." disabled={isSubmitting} /><small className={styles.charCount}>{form.description.length} / 500</small></label>
        <div className={styles.formGrid}>
          <label className={styles.formField}>Resource Category <em>*</em><select value={form.category} onChange={(event) => set("category", event.target.value)} disabled={isSubmitting}>{CATEGORIES.map((value) => <option key={value}>{value}</option>)}</select></label>
          <label className={styles.formField}>Subject <em>*</em><select value={form.subject_id} onChange={(event) => set("subject_id", event.target.value)} disabled={isSubmitting}><option value="">Select subject</option>{subjects.map((item) => <option key={item.subject_id} value={item.subject_id}>{item.name}</option>)}</select></label>
          <label className={styles.formField}>Class <em>{form.visibility === "class" ? "*" : ""}</em><select value={form.class_id} onChange={(event) => set("class_id", event.target.value)} disabled={isSubmitting}><option value="">Select class</option>{classOptions.map((item) => <option key={item.class_id || item.id} value={item.class_id || item.id}>{item.name || item.class_name}</option>)}</select></label>
          <label className={styles.formField}>Section<select value={section} onChange={(event) => { setSection(event.target.value); set("class_id", ""); }} disabled={isSubmitting}><option value="">All Sections</option>{sections.map((name) => <option key={name}>{name}</option>)}</select></label>
          <label className={styles.formField}>Academic Year <em>*</em><select value={form.academic_year_id} onChange={(event) => set("academic_year_id", event.target.value)} disabled={isSubmitting}><option value="">Select academic year</option>{years.map((item) => <option key={item.year_id} value={item.year_id}>{item.name}</option>)}</select></label>
        </div>

        <span className={styles.fieldLabel}>File Upload <em>*</em></span>
        <label className={`${styles.dropzone} ${dragging ? styles.dragging : ""} ${isSubmitting ? styles.disabled : ""}`} onDragOver={(event) => { if (isSubmitting) return; event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { if (isSubmitting) return; event.preventDefault(); setDragging(false); choose(event.dataTransfer.files && event.dataTransfer.files[0]); }}>
          <input type="file" accept={ACCEPT} onChange={(event) => choose(event.target.files && event.target.files[0])} disabled={isSubmitting} />
          <UploadCloud /><b>Drag and drop files here, or <u>click to browse</u></b><small>Supported: PDF, DOC, DOCX, JPG, PNG · Max size: 5 MB per file</small>
        </label>
        {file && <div className={styles.selectedFile}>
          <FileBadge item={{ original_filename: file.name, content_type: file.type }} />
          <span><b>{file.name}</b><small>{sizeText(file.size)}</small></span>
          {saving ? <div className={styles.inlineProgress}><small>Uploading... {progress}%</small><div><i style={{ width: `${progress}%` }} /></div></div> : <button type="button" aria-label="Remove selected file" onClick={() => setFile(null)}><X /></button>}
        </div>}

        <fieldset className={styles.visibilityField}>
          <legend><Share2 /> Sharing / Visibility Settings</legend>
          <div className={styles.visibilityOptions}>
            <label className={form.visibility === "class" ? styles.visibilityActive : ""}><input type="radio" name="resource-visibility" checked={form.visibility === "class"} onChange={() => set("visibility", "class")} disabled={isSubmitting} /><span><b><UsersRound /> Assigned Class / Section</b><small>Available to teachers assigned to the selected class</small></span></label>
            <label className={form.visibility === "private" ? styles.visibilityActive : ""}><input type="radio" name="resource-visibility" checked={form.visibility === "private"} onChange={() => set("visibility", "private")} disabled={isSubmitting} /><span><b><Lock /> Private</b><small>Only you and school administrators can access this resource</small></span></label>
          </div>
          <div className={styles.assignRow}><span>Assign To <em>*</em></span><div className={styles.assignTo}>
            {form.class_id ? <span className={styles.chip}>{classes.find((item) => String(item.class_id || item.id) === String(form.class_id))?.name || `Class ${form.class_id}`}<button type="button" aria-label="Remove class" onClick={() => set("class_id", "")} disabled={isSubmitting}><X /></button></span> : <span className={styles.chipMuted}>No class selected</span>}
            <select value={form.class_id} onChange={(event) => set("class_id", event.target.value)} disabled={isSubmitting}><option value="">Select a class</option>{classOptions.map((item) => <option key={item.class_id || item.id} value={item.class_id || item.id}>{item.name || item.class_name}</option>)}</select>
          </div></div>
        </fieldset>

        {error && <ErrorBanner message={error} />}{done && <p className={styles.success}><Check /> Resource uploaded successfully.</p>}
        <div className={styles.formActions}><Link className={styles.secondaryButton} to="/teacher/resources/library">Cancel</Link><button className={styles.primaryButton} disabled={saving || done}>{saving ? <><LoaderCircle className={styles.spin} /> Uploading…</> : <><UploadCloud /> Upload Resource</>}</button></div>
      </form>

      <aside className={styles.guidelines}>
        <section className={styles.guideHero}>
          <div className={styles.guideIllustration}><FileText /><span><Image /><FileUp /></span></div>
          <h2>Upload Learning Resources</h2>
          <ul>
            <li><Check /> Share notes, worksheets, presentations and more.</li>
            <li><Check /> Assign to specific classes or sections.</li>
            <li><Check /> Control visibility for students and/or parents.</li>
          </ul>
        </section>
        <section className={styles.guideInfo}>
          <h3><span><FileText /></span>Upload Guidelines</h3>
          <ul>
            <li>Supported file types: PDF, DOC, DOCX, JPG and PNG.</li>
            <li>Maximum file size: 5 MB per file.</li>
            <li>Use a clear and concise title.</li>
            <li>Add a short description for better discovery.</li>
            <li>Ensure you select the correct class and visibility.</li>
          </ul>
        </section>
      </aside>
    </div>
  </main>;
}
