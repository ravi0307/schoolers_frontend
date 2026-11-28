import { useRef, useState, useMemo, useEffect, useCallback } from "react";
import {
  Camera,
  Eye,
  LayoutGrid,
  List,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  User,
  Calendar,
  Images,
  Video,
  X,
  ArrowLeft,
} from "lucide-react";
import { useApi } from "../../hooks/useApi";
import * as galleryApi from "../../api/gallery";
import { resolveMediaUrl } from "../../api/client";
import {
  albumBadgeLabel,
  albumTitlesFromCards,
  buildGalleryCards,
  canManageCard,
  canManageMedia,
  filterGalleryCards,
  mediaIdsOf,
  setAlbumCoverId,
} from "../../utils/galleryAlbums";
import MediaLightbox from "./MediaLightbox";
import GalleryMedia from "./GalleryMedia";
import GalleryCard from "../ui/GalleryCard";
import { Spinner, ErrorBanner, Empty, ConfirmDialog } from "../ui/Primitives";
import Pagination, { usePagination } from "../ui/Pagination";
import { useToast } from "../../context/ToastContext";
import { useAuth } from "../../context/AuthContext";
import styles from "./GalleryView.module.css";

const ACCEPT = "image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm,video/quicktime";
const MAX_BYTES = 5 * 1024 * 1024;
const PAGE_SIZE_OPTIONS = [8, 12, 16, 24];

function formatDateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString();
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "";
  const total = Math.round(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function SkeletonCards({ count = 8 }) {
  return (
    <div className={`gallery-grid ${styles.grid}`}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={styles.skeletonCard} aria-hidden="true">
          <div className={styles.skeletonMedia} />
          <div className={styles.skeletonLine} />
          <div className={`${styles.skeletonLine} ${styles.skeletonShort}`} />
        </div>
      ))}
    </div>
  );
}

function MediaTypeBadge({ kind, albumCount, albumLabel }) {
  if (kind === "album") {
    return (
      <span className={`${styles.badge} ${styles.badgeAlbum}`}>
        <Images size={13} aria-hidden="true" />
        {albumLabel || `Album · ${albumCount} photos`}
      </span>
    );
  }
  if (kind === "video") {
    return (
      <span className={`${styles.badge} ${styles.badgeVideo}`}>
        <Play size={12} aria-hidden="true" />
        Video
      </span>
    );
  }
  return (
    <span className={`${styles.badge} ${styles.badgePhoto}`}>
      <Camera size={12} aria-hidden="true" />
      Photo
    </span>
  );
}

function ActionIcon({ label, onClick, children, danger = false }) {
  return (
    <button
      type="button"
      className={`${styles.actionBtn}${danger ? ` ${styles.actionDanger}` : ""}`}
      title={label}
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation();
        onClick?.(event);
      }}
    >
      {children}
    </button>
  );
}

export default function GalleryView({ canUpload = false, canManage = false, empty = "No gallery media yet.", formOpen: formOpenProp, onFormOpenChange, onStatsChange, refreshSignal = 0 }) {
  const toast = useToast();
  const { user } = useAuth();
  // `refreshSignal` revalidates gallery data without remounting this component,
  // so an unfinished upload form survives approvals and batch completion.
  const { data, loading, error, refetch } = useApi(() => galleryApi.listGallery(), [refreshSignal]);
  const [internalFormOpen, setInternalFormOpen] = useState(false);
  // Controlled mode lets a page render the Add toggle inside its own page
  // header (aligned with the title) instead of inside the content flow.
  // Uncontrolled pages keep the previous in-content toggle button.
  const formOpen = formOpenProp ?? internalFormOpen;
  const setFormOpen = (update) => {
    const next = typeof update === "function" ? update(formOpen) : update;
    if (formOpenProp === undefined) setInternalFormOpen(next);
    onFormOpenChange?.(next);
  };
  const [title, setTitle] = useState("");
  const [files, setFiles] = useState([]);
  const [filePreviews, setFilePreviews] = useState([]);
  const [coverIndex, setCoverIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(0);
  const [formError, setFormError] = useState(null);
  const fileInputRef = useRef(null);
  const addMoreInputRef = useRef(null);
  const [openAlbumKey, setOpenAlbumKey] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [editing, setEditing] = useState(null);
  const [albumEditing, setAlbumEditing] = useState(null);
  const [search, setSearch] = useState("");
  const [mediaType, setMediaType] = useState("all");
  const [albumFilter, setAlbumFilter] = useState("all");
  const [sort, setSort] = useState("newest");
  const [viewMode, setViewMode] = useState("grid");
  const [pageSize, setPageSize] = useState(8);
  const [durations, setDurations] = useState({});
  const albumDialogRef = useRef(null);
  const albumTriggerRef = useRef(null);
  // Gating is per item, not per page: staff only see controls on media they
  // uploaded, and admins on everything in their school. The page-level
  // `canManage` flag only says the signed-in role may manage things at all.
  const mayManage = canManage && !!user;
  const canManageItem = (item) => mayManage && canManageMedia(item, user);
  // Which set of media the full-size viewer is paging through, and which one it
  // is showing. Held together so opening a different album resets to its first
  // photo instead of carrying an index across.
  const [viewer, setViewer] = useState(null);
  const closeViewer = useCallback(() => setViewer(null), []);
  const navigateViewer = useCallback(
    (index) => setViewer((current) => (current ? { ...current, index } : current)),
    []
  );

  const cards = useMemo(() => buildGalleryCards(data), [data]);
  const albumTitles = useMemo(() => albumTitlesFromCards(cards), [cards]);
  const filteredCards = useMemo(() => {
    let list = filterGalleryCards(cards, { search, mediaType, sort });
    if (albumFilter !== "all") {
      list = list.filter((card) => card.kind === "album" && card.title === albumFilter);
    }
    return list;
  }, [cards, search, mediaType, sort, albumFilter]);
  const pager = usePagination(filteredCards, pageSize);
  const openAlbum = cards.find((card) => card.kind === "album" && card.key === openAlbumKey);

  useEffect(() => {
    onStatsChange?.({
      itemCount: cards.length,
      mediaCount: (data || []).filter((it) => it?.file_url).length,
    });
  }, [cards.length, data, onStatsChange]);

  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file));
    setFilePreviews(urls);
    setCoverIndex(0);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);

  useEffect(() => {
    if (!openAlbum || viewer) return undefined;
    const dialog = albumDialogRef.current;
    const trigger = albumTriggerRef.current;
    const focusable = () =>
      Array.from(dialog?.querySelectorAll(
        'a[href], button:not(:disabled), [tabindex]:not([tabindex="-1"])'
      ) || []);
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        setOpenAlbumKey(null);
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) {
        event.preventDefault();
        return;
      }
      if (event.shiftKey && document.activeElement === items[0]) {
        event.preventDefault();
        items.at(-1).focus();
      } else if (!event.shiftKey && document.activeElement === items.at(-1)) {
        event.preventDefault();
        items[0].focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog?.querySelector(".album-dialog-close")?.focus();
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (!document.querySelector(".media-viewer-overlay") && trigger?.isConnected) {
        trigger.focus();
      }
    };
  }, [openAlbum, viewer]);

  function openViewer(items, index) {
    setViewer({ items, index });
  }

  function pickFiles(event) {
    const chosen = Array.from(event.target.files || []);
    const valid = chosen.filter(
      (f) => ACCEPT.split(",").includes(f.type) && f.size <= MAX_BYTES
    );
    if (valid.length === 0) {
      setFormError("Choose JPEG/PNG/GIF/WebP images or MP4/WebM/MOV videos up to 5 MB each.");
      return;
    }
    const skipped = chosen.length - valid.length;
    setFormError(
      skipped ? `${skipped} file${skipped === 1 ? "" : "s"} skipped (type or size not allowed).` : null
    );
    setFiles(valid);
  }

  const fileListLabel = files.length <= 3
    ? files.map((f) => f.name).join(", ")
    : `${files.slice(0, 2).map((f) => f.name).join(", ")}, +${files.length - 2} more`;

  async function submit(event) {
    event.preventDefault();
    if (!title.trim()) {
      setFormError("Give the media a title.");
      return;
    }
    if (files.length === 0) {
      setFormError("Choose photos or videos to upload.");
      return;
    }
    setSaving(true);
    setDone(0);
    setFormError(null);
    let ok = 0;
    let firstError = null;
    const uploaded = [];
    for (let i = 0; i < files.length; i++) {
      try {
        const created = await galleryApi.uploadGalleryMedia(files[i], title.trim());
        uploaded.push(created);
        ok++;
      } catch (err) {
        firstError = firstError || err?.response?.data?.detail || err?.message || "Upload failed";
      }
      setDone(i + 1);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
    setFiles([]);
    if (ok > 0) {
      // Cover is a client preference keyed by album title; first uploaded remains
      // the default when the admin does not pick one.
      const cover = uploaded[coverIndex] || uploaded[0];
      if (ok >= 2 && cover?.media_id) {
        setAlbumCoverId(title.trim(), cover.media_id);
      }
      refetch();
    }
    setSaving(false);
    if (ok === files.length) {
      setTitle("");
      setFormOpen(false);
      toast(ok === 1 ? "Added to the gallery" : `Uploaded ${ok} photos/videos to the gallery`);
    } else {
      setFormError(
        ok > 0
          ? `${ok} uploaded, ${files.length - ok} failed (${firstError || "unknown error"})`
          : firstError || "Upload failed"
      );
    }
  }

  function handleRemove(item) {
    const kind = item.items ? "album" : "media";
    setPendingDelete({ kind, item });
  }

  function openEditor(item) {
    if (!item || !canManageItem(item)) return;
    setOpenAlbumKey(null);
    setFormError(null);
    setEditing({
      item,
      title: item.title || "",
      file: null,
      replaceFile: false,
    });
  }

  function openAlbumEditor(card) {
    if (!card || !canManageCard(card, user)) return;
    setFormError(null);
    setAlbumEditing({
      card,
      title: card.title || "",
      coverId: card.cover?.media_id || card.items?.[0]?.media_id || null,
    });
  }

  function closeEditor() {
    if (saving) return;
    setEditing(null);
    setFormError(null);
  }

  function closeAlbumEditor() {
    if (saving) return;
    setAlbumEditing(null);
    setFormError(null);
  }

  async function submitEdit(event) {
    event.preventDefault();
    if (!editing) return;
    const nextTitle = editing.title.trim();
    if (!nextTitle) {
      setFormError("Give the media a title.");
      return;
    }
    if (editing.replaceFile && !editing.file) {
      setFormError("Choose a replacement file, or untick replace to keep the current one.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await galleryApi.updateGalleryMedia(editing.item.media_id, {
        title: nextTitle,
        replacementFile: editing.replaceFile ? editing.file : undefined,
      });
      setEditing(null);
      toast("Updated the gallery item");
      refetch();
    } catch (err) {
      setFormError(err?.response?.data?.detail || err?.message || "Could not update the media");
    } finally {
      setSaving(false);
    }
  }

  async function submitAlbumEdit(event) {
    event.preventDefault();
    if (!albumEditing) return;
    const nextTitle = albumEditing.title.trim();
    if (!nextTitle) {
      setFormError("Give the album a title.");
      return;
    }
    setSaving(true);
    setFormError(null);
    const items = albumEditing.card.items || [];
    let failed = 0;
    for (const item of items) {
      try {
        if (item.title !== nextTitle) {
          await galleryApi.updateGalleryMedia(item.media_id, { title: nextTitle });
        }
      } catch {
        failed += 1;
      }
    }
    if (albumEditing.coverId) setAlbumCoverId(nextTitle, albumEditing.coverId);
    setSaving(false);
    if (failed === 0) {
      setAlbumEditing(null);
      setOpenAlbumKey(`album-${nextTitle}`);
      toast("Updated the album");
      refetch();
    } else {
      setFormError(`${items.length - failed} updated, ${failed} could not be updated`);
      refetch();
    }
  }

  async function addMoreToAlbum(event) {
    const chosen = Array.from(event.target.files || []);
    if (!openAlbum || chosen.length === 0) return;
    const valid = chosen.filter(
      (f) => ACCEPT.split(",").includes(f.type) && f.size <= MAX_BYTES
    );
    if (valid.length === 0) {
      toast("Choose JPEG/PNG/GIF/WebP images or MP4/WebM/MOV videos up to 5 MB each.");
      return;
    }
    setSaving(true);
    let ok = 0;
    for (let i = 0; i < valid.length; i++) {
      try {
        await galleryApi.uploadGalleryMedia(valid[i], openAlbum.title);
        ok++;
      } catch {
        // continue remaining files
      }
    }
    if (addMoreInputRef.current) addMoreInputRef.current.value = "";
    setSaving(false);
    if (ok > 0) {
      toast(ok === 1 ? "Added 1 item to the album" : `Added ${ok} items to the album`);
      refetch();
    } else {
      toast("Could not add photos to the album");
    }
  }

  async function confirmRemove() {
    if (!pendingDelete || removing) return;
    // An album card has no media_id of its own, so this used to send
    // /media/undefined and remove nothing at all.
    const ids = mediaIdsOf(pendingDelete.item);
    if (ids.length === 0) {
      setPendingDelete(null);
      return;
    }
    const isAlbum = pendingDelete.kind === "album";
    setRemoving(true);
    let failed = 0;
    // Sequentially, so one failure does not abandon the rest of an album.
    for (const id of ids) {
      try {
        await galleryApi.deleteGalleryMedia(id);
      } catch {
        failed += 1;
      }
    }
    // An album can mix several people's uploads, so report refused items
    // honestly instead of implying the whole album went.
    const rejected = ids.filter((id) => {
      const items = pendingDelete.item.items || [];
      const match = items.find((it) => it.media_id === id);
      return match && !canManageMedia(match, user);
    });
    setRemoving(false);
    setPendingDelete(null);
    // The viewer may be showing media that has just been deleted.
    setViewer(null);
    if (isAlbum) setOpenAlbumKey(null);
    if (failed === 0) {
      toast(isAlbum ? `Removed ${ids.length} item${ids.length === 1 ? "" : "s"} from the gallery` : "Removed from the gallery");
    } else if (failed < ids.length) {
      toast(`${ids.length - failed} removed, ${failed} could not be removed`);
    } else {
      toast(rejected.length
        ? "You can only remove media you uploaded — ask a school admin for the rest"
        : "Could not remove from the gallery");
    }
    refetch();
  }

  function rememberDuration(mediaId, seconds) {
    setDurations((prev) => (prev[mediaId] === seconds ? prev : { ...prev, [mediaId]: seconds }));
  }

  function renderCard(card) {
    if (card.kind === "album") {
          const cover = card.cover || card.items[0];
          return (
            <GalleryCard
              key={card.key}
              as="div"
              className={`gallery-album ${styles.tile} ${viewMode === "list" ? styles.listTile : ""}`}
            >
          <button
            type="button"
            className={`gallery-album-head ${styles.previewHit}`}
            aria-haspopup="dialog"
            onClick={(event) => {
              albumTriggerRef.current = event.currentTarget;
              setOpenAlbumKey(card.key);
            }}
          >
            <span className={styles.preview}>
              <GalleryMedia
                className={`gallery-media ${styles.previewMedia}`}
                src={resolveMediaUrl(cover?.preview_url || cover?.file_url)}
                alt={card.title}
                kind={cover?.media_kind}
                onDuration={(sec) => cover && rememberDuration(cover.media_id, sec)}
              />
              <MediaTypeBadge kind="album" albumCount={card.items.length} albumLabel={albumBadgeLabel(card.items)} />
              <span className={styles.remaining}>
                <Images size={14} aria-hidden="true" />
                +{card.remaining}
              </span>
            </span>
            <span className={`album-meta gallery-tile-meta ${styles.meta}`}>
              <b>{card.title}</b>
              {card.description && (
                <p className={styles.description}>{card.description}</p>
              )}
              <span className={styles.metaRow}>
                <span><User size={13} aria-hidden="true" /> {card.postedBy || "School Admin"}</span>
                <span><Calendar size={13} aria-hidden="true" /> {formatDateTime(card.createdAt)}</span>
              </span>
            </span>
          </button>
          <div className={`gallery-tile-actions ${styles.actions}`}>
            <ActionIcon
              label={`View album "${card.title}"`}
              onClick={(event) => {
                albumTriggerRef.current = event.currentTarget;
                setOpenAlbumKey(card.key);
              }}
            >
              <Eye size={15} />
            </ActionIcon>
            {canManageCard(card, user) && (
              <>
                <ActionIcon label={`Edit album "${card.title}"`} onClick={() => openAlbumEditor(card)}>
                  <Pencil size={15} />
                </ActionIcon>
                <ActionIcon label={`Remove album "${card.title}"`} danger onClick={() => handleRemove(card)}>
                  <Trash2 size={15} />
                </ActionIcon>
              </>
            )}
          </div>
          {/* Keep legacy remove class for contract tests; visually hidden duplicate. */}
          {canManageCard(card, user) && (
            <button type="button" className="gallery-tile-remove" title={`Remove album "${card.title}"`} onClick={() => handleRemove(card)} hidden aria-hidden="true">✕</button>
          )}
        </GalleryCard>
      );
    }

    const it = card.item;
    const isVideo = it.media_kind === "video";
    return (
      <GalleryCard key={it.media_id} className={`gallery-tile ${styles.tile} ${viewMode === "list" ? styles.listTile : ""}`}>
        {canManageItem(it) && (
          <div className="gallery-tile-actions">
            <button type="button" className="gallery-tile-edit" title={`Edit ${it.title}`} onClick={() => openEditor(it)} hidden aria-hidden="true">✎</button>
            <button type="button" className="gallery-tile-remove" title={`Remove ${it.title}`} onClick={() => handleRemove(it)} hidden aria-hidden="true">✕</button>
          </div>
        )}
        <button
          type="button"
          className={`album-open ${styles.previewHit}`}
          onClick={() => openViewer([it], 0)}
          aria-label={`Open ${it.title || "media"} full size`}
        >
          <span className={styles.preview}>
            <GalleryMedia
              className="gallery-media"
              src={resolveMediaUrl(it.preview_url || it.file_url)}
              alt={it.title}
              kind={it.media_kind}
              onDuration={(sec) => rememberDuration(it.media_id, sec)}
            />
            <MediaTypeBadge kind={isVideo ? "video" : "photo"} />
            {isVideo && (
              <>
                <span className={styles.playOverlay} aria-hidden="true">
                  <Play size={22} fill="currentColor" />
                </span>
                {durations[it.media_id] != null && (
                  <span className={styles.duration}>{formatDuration(durations[it.media_id])}</span>
                )}
              </>
            )}
          </span>
        </button>
        <div className={`gallery-tile-meta ${styles.meta}`}>
          <b>{it.title}</b>
          {it.description && (
            <p className={styles.description}>{it.description}</p>
          )}
          <span className={styles.metaRow}>
            <span><User size={13} aria-hidden="true" /> {it.posted_by || "School Admin"}</span>
            <span><Calendar size={13} aria-hidden="true" /> {it.created_at ? formatDateTime(it.created_at) : ""}</span>
          </span>
        </div>
        <div className={styles.actions}>
          <ActionIcon label={`View ${it.title || "media"}`} onClick={() => openViewer([it], 0)}>
            <Eye size={15} />
          </ActionIcon>
          {canManageItem(it) && (
            <>
              <ActionIcon label={`Edit ${it.title}`} onClick={() => openEditor(it)}>
                <Pencil size={15} />
              </ActionIcon>
              <ActionIcon label={`Remove ${it.title}`} danger onClick={() => handleRemove(it)}>
                <Trash2 size={15} />
              </ActionIcon>
            </>
          )}
        </div>
      </GalleryCard>
    );
  }

  return (
    <>
      {canUpload && formOpenProp === undefined && (
        <button className="btn gold gallery-add-button" onClick={() => setFormOpen((open) => !open)}>
          {formOpen ? "✕ Cancel" : "➕ Add to Gallery"}
        </button>
      )}

      {formOpen && canUpload && (
        <form className={`card white gallery-form ${styles.formCard}`} onSubmit={submit}>
          <div className="field">
            <label htmlFor="gallery-title">Title</label>
            <input
              id="gallery-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Annual day practice"
            />
            <div className="gallery-file-note">
              Upload one file for a single photo/video, or several files with the same title to create an album.
            </div>
          </div>
          <div className="field">
            <label>Files (photos or short videos, up to 5 MB each — you can select several)</label>
            <input ref={fileInputRef} type="file" accept={ACCEPT} multiple onChange={pickFiles} />
            {files.length > 0 && (
              <div className="gallery-file-note">
                {fileListLabel}
              </div>
            )}
          </div>
          {filePreviews.length > 0 && (
            <div className={styles.previewStrip} aria-label="Selected file previews">
              {filePreviews.map((url, index) => {
                const file = files[index];
                const isVideo = file?.type?.startsWith("video/");
                return (
                  <button
                    key={`${file?.name}-${index}`}
                    type="button"
                    className={`${styles.previewThumb}${coverIndex === index ? ` ${styles.previewThumbActive}` : ""}`}
                    onClick={() => setCoverIndex(index)}
                    title={files.length > 1 ? "Use as album cover" : file?.name}
                  >
                    {isVideo ? (
                      <video src={url} muted preload="metadata" />
                    ) : (
                      <img src={url} alt={file?.name || "Selected file"} />
                    )}
                    {files.length > 1 && coverIndex === index && <span className={styles.coverTag}>Cover</span>}
                  </button>
                );
              })}
            </div>
          )}
          {formError && <div className="error-text gallery-form-error">{formError}</div>}
          <button className="btn primary block" type="submit" disabled={saving}>
            {saving
              ? done > 0
                ? `Uploading ${done}/${files.length}…`
                : "Uploading…"
              : files.length > 1
                ? `Upload ${files.length} to Gallery`
                : "Upload to Gallery"}
          </button>
        </form>
      )}

      {editing && (
        <form className="card white gallery-form" onSubmit={submitEdit}>
          <div className="field">
            <label htmlFor="gallery-edit-title">Title</label>
            <input
              id="gallery-edit-title"
              value={editing.title}
              onChange={(e) => setEditing((s) => ({ ...s, title: e.target.value }))}
              placeholder="e.g. Annual day practice"
            />
          </div>
          <div className="field">
            <label>
              <input
                type="checkbox"
                checked={editing.replaceFile}
                onChange={(e) => setEditing((s) => ({ ...s, replaceFile: e.target.checked, file: null }))}
                className="gallery-replace-toggle"
              />
              Replace the file
            </label>
            {editing.replaceFile && (
              <input
                type="file"
                accept={ACCEPT}
                onChange={(e) => setEditing((s) => ({ ...s, file: e.target.files?.[0] || null }))}
              />
            )}
            <div className="gallery-file-note">
              Leave this unticked to keep the current photo or video.
            </div>
          </div>
          {formError && <div className="error-text gallery-form-error">{formError}</div>}
          <div className="gallery-form-actions">
            <button className="btn primary" type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save changes"}
            </button>
            <button className="btn ghost" type="button" onClick={closeEditor} disabled={saving}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {albumEditing && (
        <form className={`card white gallery-form ${styles.formCard}`} onSubmit={submitAlbumEdit}>
          <h3 className={styles.formHeading}>Edit album</h3>
          <div className="field">
            <label htmlFor="gallery-album-edit-title">Album title</label>
            <input
              id="gallery-album-edit-title"
              value={albumEditing.title}
              onChange={(e) => setAlbumEditing((s) => ({ ...s, title: e.target.value }))}
            />
          </div>
          <div className="field">
            <label>Cover image</label>
            <div className={styles.previewStrip}>
              {albumEditing.card.items.map((it) => (
                <button
                  key={it.media_id}
                  type="button"
                  className={`${styles.previewThumb}${albumEditing.coverId === it.media_id ? ` ${styles.previewThumbActive}` : ""}`}
                  onClick={() => setAlbumEditing((s) => ({ ...s, coverId: it.media_id }))}
                >
                  <GalleryMedia
                    src={resolveMediaUrl(it.preview_url || it.file_url)}
                    alt={it.title}
                    kind={it.media_kind}
                    compact
                  />
                  {albumEditing.coverId === it.media_id && <span className={styles.coverTag}>Cover</span>}
                </button>
              ))}
            </div>
          </div>
          {formError && <div className="error-text gallery-form-error">{formError}</div>}
          <div className="gallery-form-actions">
            <button className="btn primary" type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save album"}
            </button>
            <button className="btn ghost" type="button" onClick={closeAlbumEditor} disabled={saving}>
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className={styles.toolbar} role="search" aria-label="Gallery filters">
        <div className={styles.searchWrap}>
          <label className={styles.search}>
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title or description..."
              aria-label="Search gallery"
            />
          </label>
        </div>
        <div className={styles.controlGroup}>
          <span className={styles.controlLabel}>Media Type</span>
          <select
            className={styles.select}
            value={mediaType}
            onChange={(e) => setMediaType(e.target.value)}
            aria-label="Media type"
          >
            <option value="all">All Media</option>
            <option value="photo">Photos</option>
            <option value="video">Videos</option>
            <option value="album">Albums</option>
          </select>
        </div>
        <div className={styles.controlGroup}>
          <span className={styles.controlLabel}>Category</span>
          <select
            className={styles.select}
            value={albumFilter}
            onChange={(e) => setAlbumFilter(e.target.value)}
            aria-label="Category"
          >
            <option value="all">All Categories</option>
            {albumTitles.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </div>
        <div className={styles.controlGroup}>
          <span className={styles.controlLabel}>Sort By</span>
          <select
            className={styles.select}
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label="Sort by"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </div>
        <div className={styles.toolbarDivider} aria-hidden="true" />
        <div className={styles.viewToggle} role="group" aria-label="Layout">
          <button
            type="button"
            className={viewMode === "grid" ? styles.viewActive : undefined}
            aria-pressed={viewMode === "grid"}
            title="Grid view"
            onClick={() => setViewMode("grid")}
          >
            <LayoutGrid size={16} />
          </button>
          <button
            type="button"
            className={viewMode === "list" ? styles.viewActive : undefined}
            aria-pressed={viewMode === "list"}
            title="List view"
            onClick={() => setViewMode("list")}
          >
            <List size={16} />
          </button>
        </div>
      </div>

      {loading && <SkeletonCards />}
      {loading && <span className={styles.srOnly}><Spinner /></span>}
      <ErrorBanner message={error} />

      {!loading && !error &&
        (filteredCards.length ? (
          <>
            <div className={`gallery-grid ${styles.grid} ${viewMode === "list" ? styles.listGrid : ""}`}>
              {pager.pageItems.map((card) => renderCard(card))}
            </div>
            {pager.pageCount > 1 && (
              <Pagination {...pager} pageSizeOptions={PAGE_SIZE_OPTIONS} onPageSizeChange={setPageSize} className={styles.galleryPager} />
            )}
          </>
        ) : (
          <Empty>
            {cards.length
              ? "No gallery items match your search or filters."
              : (
                <span className={styles.emptyWrap}>
                  {empty}
                  {canUpload && (
                    <button className="btn gold" type="button" onClick={() => setFormOpen(true)}>
                      <Plus aria-hidden="true" /> Add to Gallery
                    </button>
                  )}
                </span>
              )}
          </Empty>
        ))}
      {openAlbum && (
        <div
          className="album-dialog-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gallery-album-title"
          onClick={() => setOpenAlbumKey(null)}
        >
          <section
            ref={albumDialogRef}
            className={`album-dialog ${styles.albumDialog}`}
            onClick={(event) => event.stopPropagation()}
          >
            <header className="album-dialog-header">
              <div className="album-dialog-heading">
                <button
                  type="button"
                  className={styles.backBtn}
                  onClick={() => setOpenAlbumKey(null)}
                >
                  <ArrowLeft size={16} aria-hidden="true" /> Back to Gallery
                </button>
                <h2 id="gallery-album-title">{openAlbum.title}</h2>
                <span>
                  {openAlbum.items.length} photo{openAlbum.items.length !== 1 ? "s" : ""}
                  {openAlbum.createdAt ? ` · ${formatDateTime(openAlbum.createdAt)}` : ""}
                  {openAlbum.postedBy ? ` · ${openAlbum.postedBy}` : ""}
                </span>
              </div>
              <div className={styles.albumHeaderActions}>
                {canManageCard(openAlbum, user) && (
                  <>
                    <button type="button" className="btn ghost sm" onClick={() => openAlbumEditor(openAlbum)}>
                      <Pencil size={14} aria-hidden="true" /> Edit
                    </button>
                    <label className="btn ghost sm">
                      <Plus size={14} aria-hidden="true" /> Add More Photos
                      <input
                        ref={addMoreInputRef}
                        type="file"
                        accept={ACCEPT}
                        multiple
                        hidden
                        onChange={addMoreToAlbum}
                      />
                    </label>
                    <button type="button" className="btn danger sm" onClick={() => handleRemove(openAlbum)}>
                      <Trash2 size={14} aria-hidden="true" /> Delete Album
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="album-dialog-close"
                  onClick={() => setOpenAlbumKey(null)}
                  aria-label="Close album"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            </header>
            <div className="album-detail">
              {openAlbum.items.length === 0 ? (
                <Empty>This album has no media yet.</Empty>
              ) : openAlbum.items.map((it, itemIndex) => (
                <div key={it.media_id} className="album-item">
                  <button
                    type="button"
                    className="album-open"
                    onClick={() => openViewer(openAlbum.items, itemIndex)}
                    aria-label={`Open ${it.title || "photo"} full size`}
                  >
                    <span className={styles.preview}>
                      <GalleryMedia
                        className="album-media"
                        src={resolveMediaUrl(it.preview_url || it.file_url)}
                        alt={it.title}
                        kind={it.media_kind}
                      />
                      {it.media_kind === "video" && (
                        <span className={styles.playOverlay} aria-hidden="true">
                          <Video size={18} />
                        </span>
                      )}
                    </span>
                  </button>
                  <div className="album-item-info">
                    <div className="album-item-meta">
                      <strong>{it.title || "Untitled media"}</strong>
                      <span>
                        {it.posted_by || "Unknown uploader"}
                        {it.created_at ? ` · ${formatDateTime(it.created_at)}` : ""}
                      </span>
                    </div>
                    {canManageItem(it) && (
                      <>
                        <button
                          type="button"
                          className="gallery-tile-edit"
                          title={`Edit ${it.title}`}
                          onClick={() => openEditor(it)}
                        >
                          <Pencil size={12} />
                        </button>
                        <button
                          type="button"
                          className="gallery-tile-remove"
                          title={`Remove ${it.title}`}
                          onClick={() => handleRemove(it)}
                        >
                          <Trash2 size={12} />
                        </button>
                        <button
                          type="button"
                          className="btn ghost sm"
                          title="Use as cover"
                          onClick={() => {
                            setAlbumCoverId(openAlbum.title, it.media_id);
                            toast("Cover image updated");
                            refetch();
                          }}
                        >
                          Cover
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
      <MediaLightbox
        items={viewer?.items}
        index={viewer?.index ?? 0}
        onClose={closeViewer}
        onNavigate={navigateViewer}
      />
      <ConfirmDialog
        open={!!pendingDelete}
        title={
          pendingDelete?.kind === "album"
            ? `Remove album "${pendingDelete?.item?.title}"?`
            : `Remove "${pendingDelete?.item?.title}"?`
        }
        message={
          pendingDelete?.kind === "album"
            ? `This will remove ${pendingDelete?.item?.items?.length || 0} photos/videos from the gallery. Their history (marks, timetable entries) stays intact but they won't appear in the gallery.`
            : `This will remove the media from the gallery. Its history (marks, timetable entries) stays intact but it won't appear in the gallery.`
        }
        confirmLabel={removing ? "Removing…" : "Remove"}
        onConfirm={confirmRemove}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
}
