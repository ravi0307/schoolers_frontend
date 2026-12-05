import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDownToLine,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Eye,
  Filter,
  FolderOpen,
  Image,
  Images,
  LayoutGrid,
  List,
  LoaderCircle,
  Lock,
  MoreVertical,
  Pencil,
  Plus,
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
import GalleryMedia from "../../components/gallery/GalleryMedia";
import GalleryView from "../../components/gallery/GalleryView";
import TeacherGalleryBatchUpload from "../../components/gallery/TeacherGalleryBatchUpload";
import { Empty, ErrorBanner, Spinner } from "../../components/ui/Primitives";
import { useApi } from "../../hooks/useApi";
import { useAuth } from "../../context/AuthContext";
import { useTeacherContext } from "../../context/TeacherContext";
import * as galleryApi from "../../api/gallery";
import * as academicsApi from "../../api/academics";
import { resolveMediaUrl, apiErrorMessage } from "../../api/client";
import styles from "./TeacherGallery.module.css";

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const SUPPORTED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);
const PAGE_SIZES = [5, 8, 12, 24];

const dateText = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return `${String(date.getDate()).padStart(2, "0")} ${date.toLocaleString("en-US", { month: "short" })} ${date.getFullYear()}`;
};

function albumVisibility(album) {
  if (album?.publication_status === "draft") return { label: "Draft", tone: "slate", Icon: Lock };
  if (album?.visibility === "parents") return { label: "Shared with Parents", tone: "green", Icon: UsersRound };
  if (album?.visibility === "staff") return { label: "Staff Only", tone: "blue", Icon: Lock };
  return { label: "Private", tone: "slate", Icon: Lock };
}

function albumDate(album) {
  return album?.event_date || album?.published_at || album?.created_at;
}

/** Parse a date-only value (YYYY-MM-DD) as a local calendar date.
 *  When the input is a date-only string (no time component), `new Date()`
 *  interprets it as midnight UTC, which shifts in timezones west of UTC.
 *  This helper normalizes date-only values to local midnight for correct
 *  calendar comparisons. */
function parseAsLocalDate(value) {
  const date = new Date(value);
  // If the value is a date-only string (no 'T' in ISO format), treat as local calendar date
  if (typeof value === "string" && !value.includes("T") && !value.includes("Z")) {
    const parts = value.split("-");
    if (parts.length === 3) {
      return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    }
  }
  return date;
}

function withinDate(value, filter) {
  if (!filter || filter === "all") return true;
  const date = parseAsLocalDate(value);
  if (Number.isNaN(date.getTime())) return false;
  const now = new Date();
  if (filter === "today") {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return date >= start;
  }
  if (filter === "week") {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
    return date >= start;
  }
  if (filter === "month") {
    // Calendar month: from the 1st of this month up to (excluding) the next.
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return date >= start && date < end;
  }
  return true;
}

/** Page through every server page so client-side filters and pagination
 * always see the complete result set, not just the first 100 items. */
async function fetchAllPages(fetcher) {
  const first = await fetcher(1);
  const totalPages = first?.total_pages || 1;
  if (totalPages <= 1) return first;
  const rest = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, index) => fetcher(index + 2))
  );
  return {
    ...first,
    items: [...(first?.items || []), ...rest.flatMap((page) => page?.items || [])],
  };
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

function pageNumbers(page, pageCount) {
  if (pageCount <= 5) return Array.from({ length: pageCount }, (_, index) => index + 1);
  const start = Math.max(1, Math.min(page - 2, pageCount - 4));
  return Array.from({ length: 5 }, (_, index) => start + index);
}

function GalleryDetails({ item, onClose, onChanged, onViewAlbum }) {
  const album = item.kind === "album";
  const media = item.media;
  const record = album ? item.album : media;
  const { user } = useAuth();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(record?.title || "");
  const [description, setDescription] = useState(record?.description || "");
  const [eventDate, setEventDate] = useState(album && record?.event_date ? String(record.event_date).slice(0, 10) : "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [zoom, setZoom] = useState(100);
  const userId = Number(user && user.userId);
  const canManage = album
    ? record && (Number(record.created_by) === userId || user?.role === "admin")
    : media && Number(media.uploader_user_id) === userId;
  const overlayRef = useOverlayFocus(onClose);
  const firstEditFieldRef = useRef(null);
  useEffect(() => {
    if (editing) firstEditFieldRef.current?.focus();
  }, [editing]);

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    try {
      if (album) {
        await galleryApi.updateTeacherGalleryAlbum(record.album_id, { title, description, event_date: eventDate || null });
      } else {
        await galleryApi.updateGalleryMedia(media.media_id, { title, description });
      }
      onChanged();
      onClose();
    } catch (err) { setError(apiErrorMessage(err)); }
    finally { setSaving(false); }
  }

  async function remove() {
    const label = album ? record.title : media.title;
    if (!window.confirm(`Delete “${label}”?`)) return;
    setSaving(true);
    try {
      if (album) await galleryApi.deleteTeacherGalleryAlbum(record.album_id);
      else await galleryApi.deleteGalleryMedia(media.media_id);
      onChanged();
      onClose();
    } catch (err) { setError(apiErrorMessage(err)); }
    finally { setSaving(false); }
  }

  async function download() {
    try {
      const blob = await galleryApi.teacherGalleryFile(media.media_id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = media.title || "gallery-image";
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (err) { setError(apiErrorMessage(err)); }
  }

  return <div className={styles.overlay} role="presentation" ref={overlayRef} onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <aside className={styles.drawer} role="dialog" aria-modal="true" aria-label={album ? "Album details" : "Gallery details"} tabIndex={-1}>
      <header className={styles.drawerHeader}><h2>{album ? "Album Details" : "Gallery Details"}</h2><button type="button" aria-label="Close" onClick={onClose}><X /></button></header>
      <div className={styles.drawerContent}>
        <div className={styles.drawerPreview}>
          {album
            ? <div className={styles.albumCount}><Images /><b>{item.albumCount ?? record.media_count ?? 0}</b><span>photos in this album</span></div>
            : <div className={styles.drawerImage} style={{ transform: `scale(${zoom / 100})` }}><GalleryMedia src={resolveMediaUrl(media.preview_url || media.file_url)} alt={media.title} kind={media.media_kind} /></div>}
        </div>
        {!album && <div className={styles.drawerZoom}><button type="button" disabled={zoom <= 50} onClick={() => setZoom((value) => Math.max(50, value - 25))} aria-label="Zoom out"><ZoomOut /></button><span>{zoom}%</span><button type="button" disabled={zoom >= 200} onClick={() => setZoom((value) => Math.min(200, value + 25))} aria-label="Zoom in"><ZoomIn /></button></div>}
        {editing ? <form className={styles.editForm} onSubmit={save}>
          <label>{album ? "Album Title" : "Image Title"}<input ref={firstEditFieldRef} value={title} maxLength={150} onChange={(event) => setTitle(event.target.value)} required /></label>
          <label>Description<textarea rows="3" maxLength={500} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
          {album && <label>Event Date<input type="date" value={eventDate} onChange={(event) => setEventDate(event.target.value)} /></label>}
          {error && <ErrorBanner message={error} />}
          <button className={styles.primaryButton} disabled={saving}>{saving ? "Saving…" : "Save Details"}</button>
        </form> : <>
          <h3>{record?.title}</h3>
          <p>{record?.description || "No description provided."}</p>
          <dl className={styles.drawerDetails}>
            <div><dt><FolderOpen />Album</dt><dd>{album ? record.title : item.albumTitle || "—"}</dd></div>
            <div><dt><Images />Category</dt><dd>{album ? record.category_name || "—" : media.media_kind === "video" ? "Video" : "Photo"}</dd></div>
            <div><dt><CalendarDays />Event Date</dt><dd>{dateText(album ? record.event_date : media.event_date || media.created_at)}</dd></div>
            <div><dt><UploadCloud />Uploaded By</dt><dd>{album ? "—" : media.posted_by || "—"}</dd></div>
            <div><dt><CalendarDays />Uploaded</dt><dd>{dateText(album ? albumDate(record) : media.created_at)}</dd></div>
            <div><dt><Share2 />Visibility</dt><dd>{album ? albumVisibility(record).label : media.visibility || "Published"}</dd></div>
          </dl>
        </>}
        {error && !editing && <ErrorBanner message={error} />}
      </div>
      <footer className={styles.drawerActions}>
        {!album && <button className={styles.primaryButton} type="button" onClick={download}><ArrowDownToLine /> Download</button>}
        {canManage && !editing && <button className={styles.secondaryButton} type="button" onClick={() => setEditing(true)}><Pencil /> {album ? "Edit Album" : "Edit Details"}</button>}
        {canManage && <button className={styles.dangerButton} type="button" disabled={saving} onClick={remove}><Trash2 /> Delete</button>}
        {!album && media.album_id && <button className={styles.secondaryButton} type="button" onClick={() => { onClose(); onViewAlbum(media.album_id); }}><Images /> View Album</button>}
      </footer>
    </aside>
  </div>;
}

function AlbumCreate({ categories, onClose, onCreated }) {
  const [form, setForm] = useState({ title: "", description: "", category_id: "", event_date: "", visibility: "parents" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const overlayRef = useOverlayFocus(onClose);
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await galleryApi.createTeacherGalleryAlbum({ ...form, category_id: form.category_id ? Number(form.category_id) : null, event_date: form.event_date || null, publication_status: "published" });
      onCreated();
      onClose();
    } catch (err) { setError(apiErrorMessage(err)); }
    finally { setSaving(false); }
  }
  return <div className={styles.overlay} role="presentation" ref={overlayRef} onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <form className={styles.modal} role="dialog" aria-modal="true" aria-label="Create gallery album" onSubmit={submit}>
      <header><h2>Create Gallery Album</h2><button type="button" aria-label="Close" onClick={onClose}><X /></button></header>
      <label>Album Name <b>*</b><input required maxLength={150} value={form.title} onChange={(event) => set("title", event.target.value)} placeholder="Annual Sports Day 2026" /></label>
      <label>Description<textarea maxLength={500} rows="3" value={form.description} onChange={(event) => set("description", event.target.value)} /></label>
      <div className={styles.modalGrid}><label>Category<select value={form.category_id} onChange={(event) => set("category_id", event.target.value)}><option value="">Select category</option>{categories.map((item) => <option key={item.category_id} value={item.category_id}>{item.name}</option>)}</select></label><label>Event Date<input type="date" value={form.event_date} onChange={(event) => set("event_date", event.target.value)} /></label></div>
      <label>Visibility<select value={form.visibility} onChange={(event) => set("visibility", event.target.value)}><option value="parents">Parents &amp; School</option><option value="staff">Staff Only</option><option value="private">Private</option></select></label>
      {error && <ErrorBanner message={error} />}
      <footer><button className={styles.secondaryButton} type="button" onClick={onClose}>Cancel</button><button className={styles.primaryButton} disabled={saving}>{saving ? "Creating…" : <><Plus /> Create Album</>}</button></footer>
    </form>
  </div>;
}

export default function TeacherGallery({ view = "gallery" }) {
  const { user } = useAuth();
  const { classIds } = useTeacherContext();
  const albumsMode = view === "albums";
  const [tab, setTab] = useState("albums");
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [albumFilter, setAlbumFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("all");
  const [mineOnly, setMineOnly] = useState(false);
  const [sort, setSort] = useState("newest");
  const [layout, setLayout] = useState("grid");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(albumsMode ? 5 : 8);
  const [refresh, setRefresh] = useState(0);
  const [selected, setSelected] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [galleryVersion, setGalleryVersion] = useState(0);
  const [uploadAlbumId, setUploadAlbumId] = useState("");
  const [uploadCategoryId, setUploadCategoryId] = useState("");
  const [uploadEventDate, setUploadEventDate] = useState("");
  const [uploadClassId, setUploadClassId] = useState("");
  const [files, setFiles] = useState([]);
  const [filePreviews, setFilePreviews] = useState([]);
  const [imageTitle, setImageTitle] = useState("");
  const [imageDescription, setImageDescription] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState("");

  const albumsRequest = useApi(() => fetchAllPages((page) => galleryApi.teacherGalleryAlbums({ page, page_size: 100, q: search || undefined })), [refresh, search]);
  const mediaRequest = useApi(() => fetchAllPages((page) => galleryApi.teacherGallery({ page, page_size: 100, q: search || undefined, mine: tab === "mine" || mineOnly, album_id: albumFilter || undefined })), [refresh, search, tab, mineOnly, albumFilter]);
  const mineRequest = useApi(() => galleryApi.teacherGallery({ page: 1, page_size: 1, mine: true }), [refresh]);
  const categoriesRequest = useApi(() => galleryApi.teacherGalleryCategories(), []);
  const classesRequest = useApi(() => academicsApi.listClasses(), []);

  const albums = useMemo(() => (Array.isArray(albumsRequest.data && albumsRequest.data.items) ? albumsRequest.data.items : []), [albumsRequest.data]);
  const images = useMemo(() => (Array.isArray(mediaRequest.data && mediaRequest.data.items) ? mediaRequest.data.items : []), [mediaRequest.data]);
  const categories = useMemo(() => (Array.isArray(categoriesRequest.data) ? categoriesRequest.data : []), [categoriesRequest.data]);
  const classes = useMemo(() => (Array.isArray(classesRequest.data) ? classesRequest.data : []).filter((item) => classIds.some((id) => String(id) === String(item.class_id || item.id))), [classesRequest.data, classIds]);
  const userId = Number(user && user.userId);
  const ownedAlbums = useMemo(() => albums.filter((album) => Number(album.created_by) === userId || user?.role === "admin"), [albums, userId, user]);
  const albumById = useMemo(() => new Map(albums.map((album) => [Number(album.album_id), album])), [albums]);
  const imageByAlbum = useMemo(() => {
    const map = new Map();
    images.forEach((item) => { if (item.album_id && !map.has(Number(item.album_id))) map.set(Number(item.album_id), item); });
    return map;
  }, [images]);
  const imageCountByAlbum = useMemo(() => {
    const map = new Map();
    images.forEach((item) => {
      if (!item.album_id) return;
      const key = Number(item.album_id);
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [images]);
  const albumCount = (album) => album?.media_count ?? imageCountByAlbum.get(Number(album?.album_id)) ?? 0;
  const summary = (mediaRequest.data && mediaRequest.data.summary) || {};
  const isAlbums = tab === "albums";

  const filteredAlbums = useMemo(() => {
    const term = search.trim().toLowerCase();
    let list = albums.filter((album) => {
      if (mineOnly && Number(album.created_by) !== userId && user?.role !== "admin") return false;
      if (categoryId && String(album.category_id) !== categoryId) return false;
      if (albumFilter && String(album.album_id) !== albumFilter) return false;
      if (term && ![album.title, album.description, album.category_name].some((value) => String(value || "").toLowerCase().includes(term))) return false;
      if (!withinDate(albumDate(album), dateFilter)) return false;
      return true;
    });
    list = [...list].sort((a, b) => sort === "oldest"
      ? new Date(albumDate(a) || 0) - new Date(albumDate(b) || 0)
      : new Date(albumDate(b) || 0) - new Date(albumDate(a) || 0));
    return list;
  }, [albums, search, categoryId, albumFilter, dateFilter, sort, mineOnly, userId, user]);

  const albumPageCount = Math.max(1, Math.ceil(filteredAlbums.length / pageSize));
  const safeAlbumPage = Math.min(page, albumPageCount);
  const albumStart = (safeAlbumPage - 1) * pageSize;
  const albumPage = filteredAlbums.slice(albumStart, albumStart + pageSize);
  const recentImages = images.filter((item) => item.media_kind === "image").slice(0, 8);
  const visibleImages = useMemo(() => {
    let list = images.filter((item) => (!albumFilter || String(item.album_id) === albumFilter)
      && withinDate(item.created_at, dateFilter));
    list = [...list].sort((a, b) => sort === "oldest"
      ? new Date(a.created_at || 0) - new Date(b.created_at || 0)
      : new Date(b.created_at || 0) - new Date(a.created_at || 0));
    return list;
  }, [images, albumFilter, dateFilter, sort]);

  useEffect(() => { setPage(1); }, [search, categoryId, albumFilter, dateFilter, sort, pageSize, tab]);
  useEffect(() => { if (page > albumPageCount) setPage(albumPageCount); }, [page, albumPageCount]);
  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file));
    setFilePreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);
  // Only re-sync the category/date fields when the selected album changes.
  // Refetches that merely replace `albums` (search, refresh) must not clobber
  // values the teacher has already edited.
  const albumsRef = useRef(albums);
  albumsRef.current = albums;
  useEffect(() => {
    const album = albumsRef.current.find((item) => String(item.album_id) === String(uploadAlbumId));
    setUploadCategoryId(album && album.category_id ? String(album.category_id) : "");
    setUploadEventDate(album && album.event_date ? String(album.event_date).slice(0, 10) : "");
  }, [uploadAlbumId]);

  const reload = () => {
    setRefresh((value) => value + 1);
    setGalleryVersion((value) => value + 1);
    albumsRequest.refetch().catch(() => {});
    mediaRequest.refetch().catch(() => {});
  };

  function chooseFiles(list) {
    if (uploading) return;
    const chosen = Array.from(list || []);
    const valid = chosen.filter((file) => SUPPORTED_IMAGE_TYPES.has(file.type) && file.size <= MAX_FILE_BYTES);
    setFiles(valid);
    setUploadError(chosen.length > valid.length ? "Some files were skipped. Choose supported images up to 5 MB each." : "");
  }

  function resetUpload() {
    setFiles([]);
    setImageTitle("");
    setImageDescription("");
    setUploadError("");
    setUploadProgress(0);
  }

  async function uploadImages(event) {
    event.preventDefault();
    if (!files.length) { setUploadError("Select at least one image."); return; }
    if (!uploadAlbumId) { setUploadError("Choose an album."); return; }
    if (!imageTitle.trim()) { setUploadError("Add a title for these images."); return; }
    const album = albums.find((item) => String(item.album_id) === String(uploadAlbumId));
    setUploading(true);
    setUploadProgress(0);
    setUploadError("");
    let albumDetailsSaved = false;
    try {
      if (album && (String(album.category_id || "") !== String(uploadCategoryId) || String(album.event_date || "").slice(0, 10) !== uploadEventDate)) {
        await galleryApi.updateTeacherGalleryAlbum(album.album_id, { category_id: uploadCategoryId ? Number(uploadCategoryId) : null, event_date: uploadEventDate || null });
        albumDetailsSaved = true;
      }
      await galleryApi.uploadGalleryBatch({
        files,
        title: imageTitle.trim(),
        albumId: Number(uploadAlbumId),
        classId: uploadClassId ? Number(uploadClassId) : null,
        description: imageDescription.trim(),
        onProgress: (loaded, total) => setUploadProgress(total ? Math.round((loaded * 100) / total) : 0),
      });
      resetUpload();
      reload();
    } catch (err) {
      if (albumDetailsSaved) {
        // The album metadata PATCH already succeeded; refresh so the table and
        // selection reflect it even though the upload itself failed.
        reload();
        setUploadError(`${apiErrorMessage(err)} The album details were saved; your selected images are kept so you can retry.`);
      } else {
        setUploadError(apiErrorMessage(err));
      }
    }
    finally { setUploading(false); }
  }

  function openAlbum(albumId) {
    setAlbumFilter(String(albumId));
    setTab("albums");
  }

  const headerActions = <div className={styles.headerActions}>
    <button className={styles.secondaryButton} type="button" onClick={() => setCreateOpen(true)}><Plus /> Create Album</button>
    <button className={styles.primaryButton} type="button" aria-label="Add to Gallery" onClick={() => { setFormOpen(true); if (albumsMode) setTab("upload"); else if (tab !== "recent") setTab("recent"); }}><UploadCloud /> Upload Images</button>
  </div>;

  const mediaCard = (media) => (
    <button key={media.media_id} type="button" className={styles.imageCard} onClick={() => setSelected({ kind: "media", media })}>
      <span className={styles.imageThumb}><GalleryMedia src={resolveMediaUrl(media.preview_url || media.file_url)} alt={media.title} kind={media.media_kind} /></span>
      <span><b>{media.title}</b><small>{albumById.get(Number(media.album_id))?.title || "School Gallery"} · {dateText(media.created_at)}</small></span>
    </button>
  );

  if (albumsMode) {
    return <main className={styles.page}>
      <div className={styles.breadcrumb}><Link to="/teacher/resources">Resources &amp; Gallery</Link><ChevronRight size={15} /><span>Gallery Albums</span></div>
      <PageHeader title="Gallery – Albums & Uploads" subtitle="Manage gallery albums and upload photographs for school events and activities." icon={<Images />} action={headerActions} />
      <nav className={styles.tabs} aria-label="Gallery sections">
        <button type="button" className={tab === "albums" ? styles.active : ""} onClick={() => setTab("albums")}><Images /> Albums</button>
        <button type="button" className={tab === "upload" ? styles.active : ""} onClick={() => setTab("upload")}><UploadCloud /> Upload Images</button>
        <button type="button" className={tab === "mine" ? styles.active : ""} onClick={() => { setTab("mine"); setMineOnly(true); setAlbumFilter(""); }}><UsersRound /> My Uploads</button>
      </nav>
      <div className={styles.albumWorkspace}>
        {tab === "mine" ? <section className={styles.galleryPanel}>
          <div className={styles.albumTableHead}>
            <h2>My Gallery Uploads ({visibleImages.length})</h2>
            <label className={styles.searchBox}><Search /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search uploads..." /></label>
            <button className={styles.primaryButton} type="button" onClick={() => setCreateOpen(true)}><Plus /> Create Album</button>
          </div>
          {(albumsRequest.loading || mediaRequest.loading) ? <Spinner label="Loading uploads…" /> : mediaRequest.error ? <ErrorBanner message={mediaRequest.error} /> : visibleImages.length ? <div className={styles.imageGrid}>{visibleImages.map(mediaCard)}</div> : <Empty icon={<Image />} title="No uploads found" description={search ? `No uploads match “${search}”.` : "Photos and videos you upload to the gallery will appear here."} />}
        </section> : <section className={styles.galleryPanel}>
          <div className={styles.albumTableHead}><h2>Gallery Albums ({filteredAlbums.length})</h2><button className={styles.primaryButton} type="button" onClick={() => setCreateOpen(true)}><Plus /> Create Album</button></div>
          <div className={styles.albumTableControls}>
            <label className={styles.searchBox}><Search /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search albums..." /></label>
            <button className={styles.filterButton} type="button" aria-label="Toggle filters" onClick={() => setCategoryId(categoryId ? "" : categories[0]?.category_id ? String(categories[0].category_id) : "")}><Filter /></button>
            <select aria-label="Category filter" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}><option value="">All Categories</option>{categories.map((item) => <option key={item.category_id} value={item.category_id}>{item.name}</option>)}</select>
            <select aria-label="Sort albums" value={sort} onChange={(event) => setSort(event.target.value)}><option value="newest">Newest First</option><option value="oldest">Oldest First</option></select>
          </div>
          {(albumsRequest.loading || mediaRequest.loading) ? <Spinner label="Loading albums…" /> : albumsRequest.error || mediaRequest.error ? <ErrorBanner message={albumsRequest.error || mediaRequest.error} /> : filteredAlbums.length ? <>
            <div className={styles.albumTableWrap}>
              <table className={styles.albumTable}>
                <thead><tr><th>Album</th><th>Images</th><th>Event Date</th><th>Visibility</th><th>Actions</th></tr></thead>
                <tbody>{albumPage.map((album) => {
                  const cover = imageByAlbum.get(Number(album.album_id));
                  const visibility = albumVisibility(album);
                  return <tr key={album.album_id}>
                    <td><button type="button" className={styles.albumName} onClick={() => setSelected({ kind: "album", album })}>
                      <span className={styles.albumThumb}>
                        {album.cover_url || cover
                          ? <GalleryMedia src={resolveMediaUrl(album.cover_url || cover.preview_url || cover.file_url)} alt={album.title} compact />
                          : <Images />}
                      </span>
                      <span><b>{album.title}</b><small>{album.description || "School event photos and memories."}</small></span>
                    </button></td>
                    <td>{albumCount(album)}</td>
                    <td>{dateText(album.event_date)}</td>
                    <td><span className={`${styles.visibilityPill} ${styles[`visibility_${visibility.tone}`]}`}><visibility.Icon />{visibility.label === "Shared with Parents" ? "Parents" : visibility.label}</span></td>
                    <td><div className={styles.rowActions}>
                      <button type="button" aria-label={`View ${album.title}`} onClick={() => setSelected({ kind: "album", album })}><Eye /></button>
                      {(Number(album.created_by) === userId || user?.role === "admin") && <button type="button" aria-label={`More actions for ${album.title}`} onClick={() => setSelected({ kind: "album", album })}><MoreVertical /></button>}
                    </div></td>
                  </tr>;
                })}</tbody>
              </table>
            </div>
            <div className={styles.pagination}>
              <span>Showing {albumStart + 1}–{Math.min(albumStart + albumPage.length, filteredAlbums.length)} of {filteredAlbums.length} albums</span>
              <div className={styles.pager}>
                <button type="button" disabled={safeAlbumPage <= 1} onClick={() => setPage(1)} aria-label="First page"><ChevronsLeft /></button>
                <button type="button" disabled={safeAlbumPage <= 1} onClick={() => setPage(safeAlbumPage - 1)} aria-label="Previous page"><ChevronLeft /></button>
                {pageNumbers(safeAlbumPage, albumPageCount).map((number) => <button key={number} type="button" className={number === safeAlbumPage ? styles.pageActive : ""} aria-current={number === safeAlbumPage ? "page" : undefined} onClick={() => setPage(number)}>{number}</button>)}
                <button type="button" disabled={safeAlbumPage >= albumPageCount} onClick={() => setPage(safeAlbumPage + 1)} aria-label="Next page"><ChevronRight /></button>
                <button type="button" disabled={safeAlbumPage >= albumPageCount} onClick={() => setPage(albumPageCount)} aria-label="Last page"><ChevronsRight /></button>
              </div>
              <label className={styles.pageSize}>Items per page: <select value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))}>{PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}</select></label>
            </div>
          </> : <Empty icon={<Images />} title="No albums found" description="Create an album to organize school event photos." />}
        </section>}
        {tab !== "mine" && <form className={styles.uploadPanel} onSubmit={uploadImages}>
          <div className={styles.uploadTitle}><UploadCloud /><span><b>Upload Images to Gallery</b><small>Add images to an existing album with details and visibility settings.</small></span></div>
          <div className={styles.uploadGrid}>
            <label>Album <em>*</em><select required value={uploadAlbumId} onChange={(event) => setUploadAlbumId(event.target.value)}><option value="">Select album</option>{ownedAlbums.map((album) => <option key={album.album_id} value={album.album_id}>{album.title}</option>)}</select></label>
            <label>Category<select value={uploadCategoryId} onChange={(event) => setUploadCategoryId(event.target.value)}><option value="">Select category</option>{categories.map((item) => <option key={item.category_id} value={item.category_id}>{item.name}</option>)}</select></label>
          </div>
          <label>Image Title <em>*</em><input value={imageTitle} maxLength={150} disabled={uploading} onChange={(event) => setImageTitle(event.target.value)} placeholder="Finals – 100m Race" required /></label>
          <label>Description<textarea value={imageDescription} maxLength={500} rows="3" disabled={uploading} onChange={(event) => setImageDescription(event.target.value)} placeholder="Students competing in the 100m finals during the Annual Sports Day." /></label>
          <div className={styles.uploadGrid}>
            <label>Event Date<input type="date" value={uploadEventDate} onChange={(event) => setUploadEventDate(event.target.value)} /></label>
            <label>Class / Section<select value={uploadClassId} onChange={(event) => setUploadClassId(event.target.value)}><option value="">All Classes</option>{classes.map((item) => <option key={item.class_id || item.id} value={item.class_id || item.id}>{item.name || item.class_name}</option>)}</select></label>
          </div>
          <fieldset className={styles.uploadVisibility}>
            <legend>Visibility Settings <em>*</em></legend>
            {[
              ["parents", <UsersRound key="parents" />, "Parents", "Visible to parents of selected classes"],
              ["private", <Lock key="private" />, "Class Only", "Visible to students and teachers of selected classes"],
              ["staff", <UsersRound key="staff" />, "Staff Only", "Visible to school staff (not to parents or students)"],
            ].map(([value, icon, label, hint]) => {
              const album = albums.find((item) => String(item.album_id) === String(uploadAlbumId));
              const checked = (album?.visibility || "parents") === value;
              return <label key={value} className={checked ? styles.uploadVisibilityActive : ""}><input type="radio" name="album-visibility" checked={checked} disabled readOnly /><span><b>{icon}{label}</b><small>{hint}</small></span></label>;
            })}
            <small className={styles.visibilityNote}>Visibility is managed by the selected album. New uploads remain drafts until an admin approves them.</small>
          </fieldset>
          <label className={styles.imageDrop} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); chooseFiles(event.dataTransfer.files); }}>
            <input type="file" accept="image/jpeg,image/png,image/gif,image/webp" multiple disabled={uploading} onChange={(event) => chooseFiles(event.target.files)} />
            <UploadCloud /><b>Drag and drop images here<br />or <u>click to browse</u></b><small>Supported: JPG, JPEG, PNG · Max size: 5 MB per image</small>
          </label>
          {filePreviews.length > 0 && <div className={styles.uploadThumbs}>{filePreviews.map((url, index) => <span key={`${url}-${index}`}><img src={url} alt="" /><button type="button" disabled={uploading} aria-label={`Remove ${files[index]?.name || "image"}`} onClick={() => setFiles(files.filter((entry) => entry !== files[index]))}><X /></button></span>)}</div>}
          {uploadError && <ErrorBanner message={uploadError} />}
          {uploading && <div className={styles.uploadProgress}><span>Uploading {files.length} image{files.length === 1 ? "" : "s"}... <b>{uploadProgress}%</b></span><div><i style={{ width: `${uploadProgress}%` }} /></div></div>}
          <footer><button className={styles.secondaryButton} type="button" onClick={resetUpload} disabled={uploading}>Cancel</button><button className={styles.primaryButton} disabled={uploading}>{uploading ? <><LoaderCircle className={styles.spin} /> Uploading…</> : <><UploadCloud /> Upload Images</>}</button></footer>
        </form>}
      </div>
      {selected && <GalleryDetails item={{ ...selected, albumTitle: selected.kind === "media" ? albumById.get(Number(selected.media.album_id))?.title : "", albumCount: selected.kind === "album" ? albumCount(selected.album) : undefined }} onClose={() => setSelected(null)} onChanged={reload} onViewAlbum={openAlbum} />}
      {createOpen && <AlbumCreate categories={categories} onClose={() => setCreateOpen(false)} onCreated={reload} />}
    </main>;
  }

  return <main className={styles.page}>
    <div className={styles.breadcrumb}><Link to="/teacher/resources">Resources &amp; Gallery</Link><ChevronRight size={15} /><span>School Gallery</span></div>
    <PageHeader title="School Gallery & Albums" subtitle="Browse school albums, view recent photos and manage your gallery uploads." icon={<Image />} action={headerActions} />
    <section className={styles.stats}>
      <div><span><Images /></span><b>{albumsRequest.data ? albumsRequest.data.total : "—"}</b><small>Albums</small></div>
      <div><span><Image /></span><b>{summary.photos ?? "—"}</b><small>Photos</small></div>
      <div><span><UploadCloud /></span><b>{mineRequest.data ? mineRequest.data.total : "—"}</b><small>My Uploads</small></div>
      <div><span><UsersRound /></span><b>{albums.filter((album) => album.visibility === "parents" && album.publication_status === "published").length}</b><small>Shared with Parents</small></div>
    </section>
    <nav className={styles.tabs} aria-label="Gallery sections">
      <button type="button" className={tab === "albums" ? styles.active : ""} onClick={() => setTab("albums")}><Images /> Albums</button>
      <button type="button" className={tab === "recent" ? styles.active : ""} onClick={() => setTab("recent")}><Image /> Recent Images</button>
      <button type="button" className={tab === "mine" ? styles.active : ""} onClick={() => { setTab("mine"); setMineOnly(true); }}><UploadCloud /> My Uploads</button>
    </nav>

    {tab === "recent" ? <section className={styles.galleryPanel}>
      <GalleryView canUpload canManage formOpen={formOpen} onFormOpenChange={setFormOpen} refreshSignal={galleryVersion} />
      <TeacherGalleryBatchUpload open={formOpen} onClose={() => setFormOpen(false)} onUploaded={reload} />
    </section> : <>
      <div className={styles.controls}>
        <label><Search /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search albums or images..." /></label>
        <select aria-label="Album filter" value={albumFilter} onChange={(event) => setAlbumFilter(event.target.value)}><option value="">All Albums</option>{albums.map((album) => <option key={album.album_id} value={album.album_id}>{album.title}</option>)}</select>
        {isAlbums && <select aria-label="Category filter" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}><option value="">All Categories</option>{categories.map((item) => <option key={item.category_id} value={item.category_id}>{item.name}</option>)}</select>}
        <label className={styles.dateFilter}><CalendarDays /><select aria-label="Date filter" value={dateFilter} onChange={(event) => setDateFilter(event.target.value)}><option value="all">All Dates</option><option value="today">Today</option><option value="week">This Week</option><option value="month">This Month</option></select></label>
        <label className={styles.checkFilter}><input type="checkbox" checked={mineOnly} onChange={(event) => setMineOnly(event.target.checked)} /> My Uploads Only</label>
        <button type="button" onClick={() => { setSearch(""); setCategoryId(""); setAlbumFilter(""); setDateFilter("all"); setMineOnly(false); }}><Filter /> Reset</button>
      </div>

      <div className={styles.sectionTitle}>
        <h2>{isAlbums ? `Albums (${filteredAlbums.length})` : tab === "mine" ? "My Gallery Uploads" : "Recent Images"}</h2>
        <div className={styles.sectionTools}>
          <span>Sort by:</span>
          <select value={sort} onChange={(event) => setSort(event.target.value)}><option value="newest">Created Date (Newest)</option><option value="oldest">Created Date (Oldest)</option></select>
          <div className={styles.viewSwitch}><button type="button" aria-label="Grid view" aria-pressed={layout === "grid"} onClick={() => setLayout("grid")}><LayoutGrid /></button><button type="button" aria-label="List view" aria-pressed={layout === "list"} onClick={() => setLayout("list")}><List /></button></div>
        </div>
      </div>

      {albumsRequest.loading || mediaRequest.loading ? <Spinner label="Loading gallery…" /> : albumsRequest.error || mediaRequest.error ? <ErrorBanner message={albumsRequest.error || mediaRequest.error} /> : isAlbums ? (
        filteredAlbums.length ? <>
          <div className={`${styles.albumGrid} ${layout === "list" ? styles.albumList : ""}`}>{albumPage.map((album) => {
            const cover = imageByAlbum.get(Number(album.album_id));
            const visibility = albumVisibility(album);
            return <article className={styles.albumCard} key={album.album_id}>
              <button type="button" className={styles.albumCover} onClick={() => setSelected({ kind: "album", album })}>
                {album.cover_url || cover
                  ? <GalleryMedia src={resolveMediaUrl(album.cover_url || cover.preview_url || cover.file_url)} alt={album.title} />
                  : <span><Images /><small>{albumCount(album)} images</small></span>}
                <em className={`${styles.coverBadge} ${styles[`visibility_${visibility.tone}`]}`}><visibility.Icon />{visibility.label}</em>
              </button>
              <div className={styles.albumInfo}>
                <h3>{album.title}</h3>
                <p>{album.description || "School event photos and memories."}</p>
                <footer>
                  <span><Images /> {albumCount(album)} images</span>
                  <span><CalendarDays /> {dateText(albumDate(album))}</span>
                  <button type="button" aria-label={`More actions for ${album.title}`} onClick={() => setSelected({ kind: "album", album })}><MoreVertical /></button>
                </footer>
              </div>
            </article>;
          })}</div>
          <div className={styles.pagination}>
            <span>Showing {albumStart + 1}–{Math.min(albumStart + albumPage.length, filteredAlbums.length)} of {filteredAlbums.length} albums</span>
            <div className={styles.pager}>
              <button type="button" disabled={safeAlbumPage <= 1} onClick={() => setPage(1)} aria-label="First page"><ChevronsLeft /></button>
              <button type="button" disabled={safeAlbumPage <= 1} onClick={() => setPage(safeAlbumPage - 1)} aria-label="Previous page"><ChevronLeft /></button>
              {pageNumbers(safeAlbumPage, albumPageCount).map((number) => <button key={number} type="button" className={number === safeAlbumPage ? styles.pageActive : ""} aria-current={number === safeAlbumPage ? "page" : undefined} onClick={() => setPage(number)}>{number}</button>)}
              <button type="button" disabled={safeAlbumPage >= albumPageCount} onClick={() => setPage(safeAlbumPage + 1)} aria-label="Next page"><ChevronRight /></button>
              <button type="button" disabled={safeAlbumPage >= albumPageCount} onClick={() => setPage(albumPageCount)} aria-label="Last page"><ChevronsRight /></button>
            </div>
          </div>
        </> : <Empty icon={<Images />} title="No albums found" description="Try changing your search or filters, or create a new album." />
      ) : (
        visibleImages.length ? <div className={styles.imageGrid}>{visibleImages.map(mediaCard)}</div> : <Empty icon={<Image />} title="No images found" description="Images you can access will appear here." />
      )}

      {isAlbums && recentImages.length > 0 && <section className={styles.recentSection}>
        <div className={styles.recentHeading}><h2>Recent Images</h2><button type="button" onClick={() => setTab("recent")}>View All Images <ChevronRight /></button></div>
        <div className={styles.recentGrid}>{recentImages.map((media) => <button key={media.media_id} type="button" onClick={() => setSelected({ kind: "media", media })}><GalleryMedia src={resolveMediaUrl(media.preview_url || media.file_url)} alt={media.title} /><span>{media.title}</span></button>)}</div>
      </section>}
    </>}
    {selected && <GalleryDetails item={{ ...selected, albumTitle: selected.kind === "media" ? albumById.get(Number(selected.media.album_id))?.title : "", albumCount: selected.kind === "album" ? albumCount(selected.album) : undefined }} onClose={() => setSelected(null)} onChanged={reload} onViewAlbum={openAlbum} />}
    {createOpen && <AlbumCreate categories={categories} onClose={() => setCreateOpen(false)} onCreated={reload} />}
  </main>;
}
