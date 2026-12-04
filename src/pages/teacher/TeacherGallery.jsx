import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDownToLine, CalendarDays, Camera, ChevronRight, Eye, Image, Images, LoaderCircle, Plus, Search, Trash2, UploadCloud, X } from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import GalleryMedia from "../../components/gallery/GalleryMedia";
import GalleryView from "../../components/gallery/GalleryView";
import TeacherGalleryBatchUpload from "../../components/gallery/TeacherGalleryBatchUpload";
import { Empty, ErrorBanner, Spinner } from "../../components/ui/Primitives";
import { useApi } from "../../hooks/useApi";
import { useAuth } from "../../context/AuthContext";
import * as galleryApi from "../../api/gallery";
import { resolveMediaUrl, apiErrorMessage } from "../../api/client";
import styles from "./TeacherGallery.module.css";

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const SUPPORTED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);
const dateText = (value) => value ? new Date(value).toLocaleDateString() : "—";

function GalleryDetails({ item, onClose, onChanged }) {
  const album = item.kind === "album";
  const media = item.media;
  const { user } = useAuth();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(media && media.title || "");
  const [description, setDescription] = useState(media && media.description || "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const canManage = media && Number(media.uploader_user_id) === Number(user && (user.id || user.user_id));
  async function save(event) {
    event.preventDefault();
    setSaving(true);
    try { await galleryApi.updateGalleryMedia(media.media_id, { title, description }); onChanged(); onClose(); }
    catch (err) { setError(apiErrorMessage(err)); }
    finally { setSaving(false); }
  }
  async function remove() {
    if (!window.confirm("Delete “" + media.title + "”?")) return;
    setSaving(true);
    try { await galleryApi.deleteGalleryMedia(media.media_id); onChanged(); onClose(); }
    catch (err) { setError(apiErrorMessage(err)); }
    finally { setSaving(false); }
  }
  return <div className={styles.overlay} role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
    <aside className={styles.drawer} role="dialog" aria-modal="true" aria-label={album ? "Album details" : "Image details"}>
      <header className={styles.drawerHeader}><div><Images /><h2>{album ? "Album Details" : "Gallery Details"}</h2></div><button type="button" aria-label="Close" onClick={onClose}><X /></button></header>
      <div className={styles.drawerContent}>
        <div className={styles.drawerPreview}>{album ? <div className={styles.albumCount}><Images /><b>{item.album.media_count || 0}</b><span>published photos</span></div> : <GalleryMedia src={resolveMediaUrl(media.preview_url || media.file_url)} alt={media.title} kind={media.media_kind} />}</div>
        {editing ? <form className={styles.editForm} onSubmit={save}><label>Image Title<input value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} required /></label><label>Description<textarea rows="3" maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} /></label>{error && <ErrorBanner message={error} />}<button className={styles.primaryButton} disabled={saving}>{saving ? "Saving…" : "Save Details"}</button></form> : <><h3>{album ? item.album.title : media.title}</h3><p>{album ? item.album.description || "No description provided." : media.description || "No description provided."}</p>
        <dl><div><dt>Category</dt><dd>{album ? item.album.category_name || "—" : media.media_kind === "video" ? "Video" : "Photo"}</dd></div><div><dt>Event date</dt><dd>{dateText(album ? item.album.event_date : media.event_date)}</dd></div><div><dt>Visibility</dt><dd>{album ? "School gallery" : media.visibility || "Published"}</dd></div><div><dt>Uploaded</dt><dd>{dateText(album ? item.album.published_at : media.created_at)}</dd></div></dl></>}
        {error && !editing && <ErrorBanner message={error} />}
      </div>
      <footer className={styles.drawerActions}>{!album && <button className={styles.primaryButton} type="button" onClick={async () => { const blob = await galleryApi.teacherGalleryFile(media.media_id); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = media.title || "gallery-image"; a.click(); URL.revokeObjectURL(url); }}><ArrowDownToLine /> Download</button>}{canManage && !editing && <button className={styles.secondaryButton} type="button" onClick={() => setEditing(true)}>Edit Details</button>}{canManage && <button className={styles.dangerButton} type="button" disabled={saving} onClick={remove}><Trash2 /> Delete</button>}<button className={styles.secondaryButton} type="button" onClick={onClose}>Close</button></footer>
    </aside>
  </div>;
}

function AlbumCreate({ categories, onClose, onCreated }) {
  const [form, setForm] = useState({ title: "", description: "", category_id: "", event_date: "", visibility: "parents" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (key, value) => setForm((current) => Object.assign({}, current, { [key]: value }));
  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await galleryApi.createTeacherGalleryAlbum(Object.assign({}, form, { category_id: form.category_id ? Number(form.category_id) : null, event_date: form.event_date || null, publication_status: "published" }));
      onCreated();
      onClose();
    } catch (err) { setError(apiErrorMessage(err)); }
    finally { setSaving(false); }
  }
  return <div className={styles.overlay} role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><form className={styles.modal} onSubmit={submit}><header><h2>Create Gallery Album</h2><button type="button" aria-label="Close" onClick={onClose}><X /></button></header>
    <label>Album Name <b>*</b><input required maxLength={150} value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="Annual Sports Day 2026" /></label>
    <label>Description<textarea maxLength={500} rows="3" value={form.description} onChange={(e) => set("description", e.target.value)} /></label>
    <div className={styles.modalGrid}><label>Category<select value={form.category_id} onChange={(e) => set("category_id", e.target.value)}><option value="">Select category</option>{categories.map((item) => <option key={item.category_id} value={item.category_id}>{item.name}</option>)}</select></label><label>Event Date<input type="date" value={form.event_date} onChange={(e) => set("event_date", e.target.value)} /></label></div>
    <label>Visibility<select value={form.visibility} onChange={(e) => set("visibility", e.target.value)}><option value="parents">Parents & School</option><option value="staff">Staff Only</option><option value="private">Private</option></select></label>
    {error && <ErrorBanner message={error} />}<footer><button className={styles.secondaryButton} type="button" onClick={onClose}>Cancel</button><button className={styles.primaryButton} disabled={saving}>{saving ? "Creating…" : <><Plus /> Create Album</>}</button></footer>
  </form></div>;
}

export default function TeacherGallery({ view = "gallery" }) {
  const [tab, setTab] = useState(view === "albums" ? "albums" : "albums");
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [selected, setSelected] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [galleryVersion, setGalleryVersion] = useState(0);
  const [files, setFiles] = useState([]);
  const [albumId, setAlbumId] = useState("");
  const [imageTitle, setImageTitle] = useState("");
  const [imageDescription, setImageDescription] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState("");
  const albumsRequest = useApi(() => galleryApi.teacherGalleryAlbums({ page: 1, page_size: 100, q: search || undefined }), [refresh, search]);
  const mediaRequest = useApi(() => galleryApi.teacherGallery({ page: 1, page_size: 100, q: search || undefined, mine: tab === "mine" }), [refresh, search, tab]);
  const mineRequest = useApi(() => galleryApi.teacherGallery({ page: 1, page_size: 1, mine: true }), [refresh]);
  const categoriesRequest = useApi(() => galleryApi.teacherGalleryCategories(), []);
  const albums = Array.isArray(albumsRequest.data && albumsRequest.data.items) ? albumsRequest.data.items : [];
  const visibleAlbums = categoryId ? albums.filter((album) => String(album.category_id) === categoryId) : albums;
  const images = useMemo(() => Array.isArray(mediaRequest.data && mediaRequest.data.items) ? mediaRequest.data.items : [], [mediaRequest.data]);
  const categories = Array.isArray(categoriesRequest.data) ? categoriesRequest.data : [];
  const imageByAlbum = useMemo(() => {
    const map = new Map();
    images.forEach((item) => { if (item.album_id && !map.has(item.album_id)) map.set(item.album_id, item); });
    return map;
  }, [images]);
  const reload = () => { setRefresh((n) => n + 1); setGalleryVersion((n) => n + 1); albumsRequest.refetch().catch(() => {}); mediaRequest.refetch().catch(() => {}); };
  const summary = mediaRequest.data && mediaRequest.data.summary || {};
  const isAlbums = tab === "albums";
  const accepting = "image/jpeg,image/png,image/gif,image/webp";
  function chooseFiles(list) {
    const chosen = Array.from(list || []);
    const valid = chosen.filter((file) => SUPPORTED_IMAGE_TYPES.has(file.type) && file.size <= MAX_FILE_BYTES);
    setFiles(valid);
    setUploadError(chosen.length > valid.length ? "Some files were skipped. Choose supported images up to 5 MB each." : "");
  }
  async function uploadImages(event) {
    event.preventDefault();
    if (!files.length) { setUploadError("Select at least one image."); return; }
    if (!albumId) { setUploadError("Choose an album."); return; }
    if (!imageTitle.trim()) { setUploadError("Add a title for these images."); return; }
    setUploading(true);
    setUploadProgress(0);
    try {
      await galleryApi.uploadGalleryBatch({ files, title: imageTitle.trim(), albumId: Number(albumId), description: imageDescription.trim(), onProgress: (loaded, total) => setUploadProgress(total ? Math.round(loaded * 100 / total) : 0) });
      setFiles([]); setImageTitle(""); setImageDescription(""); setUploadError(""); reload();
    } catch (err) { setUploadError(apiErrorMessage(err)); }
    finally { setUploading(false); }
  }

  return <main className={styles.page}>
    <div className={styles.breadcrumb}><Link to="/teacher/resources">Resources & Gallery</Link><ChevronRight size={15} /><span>{view === "albums" ? "Gallery Albums" : "School Gallery"}</span></div>
    <PageHeader title={view === "albums" ? "Gallery – Albums & Uploads" : "School Gallery & Albums"} subtitle={view === "albums" ? "Manage gallery albums and upload photographs for school events." : "Browse school albums, recent photos and your gallery uploads."} icon={<Image />} action={<div className={styles.headerActions}><button className={styles.secondaryButton} type="button" onClick={() => setCreateOpen(true)}><Plus /> Create Album</button><button className={styles.primaryButton} type="button" onClick={() => setFormOpen(true)}><UploadCloud /> Add to Gallery</button></div>} />
    <nav className={styles.tabs} aria-label="Gallery sections"><button className={tab === "albums" ? styles.active : ""} onClick={() => setTab("albums")}><Images /> Albums</button><button className={tab === "recent" ? styles.active : ""} onClick={() => setTab("recent")}><Image /> Recent Images</button><button className={tab === "mine" ? styles.active : ""} onClick={() => setTab("mine")}><UploadCloud /> My Uploads</button></nav>
    <section className={styles.stats}><div><span><Images /></span><b>{albumsRequest.data ? albumsRequest.data.total : "—"}</b><small>Albums</small></div><div><span><Image /></span><b>{summary.photos ?? "—"}</b><small>Photos</small></div><div><span><UploadCloud /></span><b>{mineRequest.data ? mineRequest.data.total : "—"}</b><small>My Uploads</small></div><div><span><Camera /></span><b>{summary.videos ?? "—"}</b><small>Videos</small></div></section>
    <div className={view === "albums" ? styles.albumWorkspace : ""}>
      <section className={styles.galleryPanel}>
        {tab === "recent" && <>
        <GalleryView canUpload canManage formOpen={formOpen} onFormOpenChange={setFormOpen} refreshSignal={galleryVersion} />
        <TeacherGalleryBatchUpload open={formOpen} onClose={() => setFormOpen(false)} onUploaded={reload} />
        </>}
        <div className={styles.controls}><label><Search /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={isAlbums ? "Search albums…" : "Search images…"} /></label><select aria-label="Category filter" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}><option value="">All Categories</option>{categories.map((item) => <option key={item.category_id} value={item.category_id}>{item.name}</option>)}</select><button type="button" onClick={() => { setSearch(""); setCategoryId(""); }}>Reset</button></div>
        <div className={styles.sectionTitle}><h2>{isAlbums ? "Albums (" + visibleAlbums.length + ")" : tab === "mine" ? "My Gallery Uploads" : "Recent Images"}</h2><span><CalendarDays /> Newest</span></div>
        {(albumsRequest.loading || mediaRequest.loading) ? <Spinner label="Loading gallery…" /> : albumsRequest.error || mediaRequest.error ? <ErrorBanner message={albumsRequest.error || mediaRequest.error} /> : isAlbums ? (
          visibleAlbums.length ? <div className={styles.albumGrid}>{visibleAlbums.map((album) => {
            const cover = imageByAlbum.get(album.album_id);
            return <article className={styles.albumCard} key={album.album_id}>
              <button type="button" className={styles.albumCover} onClick={() => setSelected({ kind: "album", album })}>{cover ? <GalleryMedia src={resolveMediaUrl(cover.preview_url || cover.file_url)} alt={album.title} kind={cover.media_kind} /> : <span><Images /><small>{album.media_count || 0} images</small></span>}<em>{album.visibility === "parents" ? "Shared with Parents" : labelVisibility(album.visibility)}</em></button>
              <div className={styles.albumInfo}><h3>{album.title}</h3><p>{album.description || "School event photos and memories."}</p><footer><span><Images /> {album.media_count || 0} images</span><span><CalendarDays /> {dateText(album.event_date || album.published_at)}</span><button type="button" aria-label={"View " + album.title} onClick={() => setSelected({ kind: "album", album })}><Eye /></button></footer></div>
            </article>;
          })}</div> : <Empty icon={<Images />} title="No albums yet" description="Create an album to organize school event photos." />) : (
          images.length ? <div className={styles.imageGrid}>{images.filter((item) => item.media_kind === "image").map((media) => <button key={media.media_id} type="button" className={styles.imageCard} onClick={() => setSelected({ kind: "media", media })}><GalleryMedia src={resolveMediaUrl(media.preview_url || media.file_url)} alt={media.title} /><span><b>{media.title}</b><small>{dateText(media.created_at)}</small></span></button>)}</div> : <Empty icon={<Image />} title="No images found" description="Images you can access will appear here." />
        )}
      </section>
      {view === "albums" && <form className={styles.uploadPanel} onSubmit={uploadImages}><div className={styles.uploadTitle}><UploadCloud /><span><b>Upload Images to Gallery</b><small>Add images to an existing album with visibility settings.</small></span></div>
        <label>Album <em>*</em><select required value={albumId} onChange={(e) => setAlbumId(e.target.value)}><option value="">Select album</option>{albums.map((album) => <option key={album.album_id} value={album.album_id}>{album.title}</option>)}</select></label>
        <label>Image Title <em>*</em><input value={imageTitle} maxLength={150} onChange={(e) => setImageTitle(e.target.value)} placeholder="Finals – 100m Race" required /></label>
        <label>Description<textarea value={imageDescription} maxLength={500} rows="3" onChange={(e) => setImageDescription(e.target.value)} /></label>
        <label className={styles.imageDrop} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); chooseFiles(e.dataTransfer.files); }}><input type="file" accept={accepting} multiple onChange={(e) => chooseFiles(e.target.files)} /><UploadCloud /><b>Drag and drop images here or click to browse</b><small>JPG, PNG, GIF, WebP · Max 5 MB per image</small></label>
        {files.length > 0 && <div className={styles.filePreview}>{files.map((file) => <span key={file.name}>{file.name}<button type="button" aria-label={"Remove " + file.name} onClick={() => setFiles(files.filter((entry) => entry !== file))}><X /></button></span>)}</div>}
        {uploadError && <ErrorBanner message={uploadError} />}{uploading && <div className={styles.uploadProgress}><span>Uploading images <b>{uploadProgress}%</b></span><div><i style={{ width: uploadProgress + "%" }} /></div></div>}<footer><span>{files.length ? files.length + " image(s) selected" : "Images are submitted as drafts for approval."}</span><button className={styles.primaryButton} disabled={uploading}>{uploading ? <><LoaderCircle className={styles.spin} /> Uploading…</> : <><UploadCloud /> Upload Images</>}</button></footer>
      </form>}
    </div>
    {selected && <GalleryDetails item={selected} onClose={() => setSelected(null)} onChanged={reload} />}
    {createOpen && <AlbumCreate categories={categories} onClose={() => setCreateOpen(false)} onCreated={reload} />}
  </main>;
}

function labelVisibility(value) { return value === "staff" ? "Staff Only" : value === "private" ? "Private" : "Published"; }
