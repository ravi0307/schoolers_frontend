import { useEffect, useState } from "react";
import { CalendarDays, Flag, Images, Video } from "lucide-react";
import Button from "../ui/Button";
import SideDrawer from "../ui/SideDrawer";
import { ErrorBanner, Spinner } from "../ui/Primitives";
import { REPORT_REASONS } from "../../utils/parentGallery";
import styles from "./ParentGalleryDrawers.module.css";

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(String(value).slice(0, 10).length === 10 ? `${String(value).slice(0, 10)}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function DetailPreview({ media }) {
  // The detail view shows the full signed preview; the thumbnail is only a
  // fallback for rows that never received a preview URL.
  const source = media?.preview_url || media?.thumbnail_url;
  const [failed, setFailed] = useState(!source);
  useEffect(() => {
    setFailed(!source);
  }, [source, media?.media_id]);

  if (!source || failed) {
    return (
      <div className={styles.previewFallback}>
        <Images size={34} aria-hidden="true" />
        <span>Preview unavailable</span>
      </div>
    );
  }
  if (media.media_kind === "video") {
    // Keep the player mounted on load errors: the poster still explains what
    // the item is, and a short-lived signed URL can be refreshed by reopening.
    return (
      <video
        className={styles.preview}
        src={media.preview_url}
        poster={media.thumbnail_url}
        controls
        preload="metadata"
        aria-label={media.title}
      />
    );
  }
  return (
    <img
      className={styles.preview}
      src={source}
      alt={media.title}
      onError={() => setFailed(true)}
    />
  );
}

export function MediaDetailsDrawer({ media, loading, error, busy, onClose, onDownload, onReport }) {
  const footer = (
    <>
      <Button variant="outline" onClick={onClose}>Close</Button>
      {media?.allow_download && (
        <Button variant="primary" loading={busy} onClick={() => onDownload(media)}>
          Download
        </Button>
      )}
      <Button variant="outline" onClick={() => onReport(media)}>
        <Flag size={16} aria-hidden="true" /> Report
      </Button>
    </>
  );

  return (
    <SideDrawer
      title={media?.title || "Gallery media"}
      subtitle={media?.album_title || "School gallery"}
      icon={media?.media_kind === "video" ? <Video size={18} /> : <Images size={18} />}
      onClose={onClose}
      footer={footer}
    >
      {loading && <Spinner label="Loading media..." />}
      <ErrorBanner message={error} />
      {media && (
        <div className={styles.details}>
          <DetailPreview media={media} />
          {media.description && <p className={styles.description}>{media.description}</p>}
          <dl className={styles.meta}>
            <div>
              <dt>Album</dt>
              <dd>{media.album_title || "School gallery"}</dd>
            </div>
            <div>
              <dt>Category</dt>
              <dd>{media.category_name || "General"}</dd>
            </div>
            {media.duration_seconds > 0 && (
              <div>
                <dt>Duration</dt>
                <dd>
                  {Math.floor(media.duration_seconds / 60)}:
                  {String(media.duration_seconds % 60).padStart(2, "0")}
                </dd>
              </div>
            )}
            <div>
              <dt>Event date</dt>
              <dd>{formatDate(media.event_date)}</dd>
            </div>
            <div>
              <dt>Shared on</dt>
              <dd>{formatDate(media.published_at)}</dd>
            </div>
          </dl>
          <p className={styles.note}>
            <CalendarDays size={15} aria-hidden="true" />
            This media is published for parents by your school. Downloads are available only when the school allows them.
          </p>
        </div>
      )}
    </SideDrawer>
  );
}

export function ReportDrawer({ media, busy, error, onClose, onSubmit }) {
  const [reason, setReason] = useState(REPORT_REASONS[0].value);
  const [description, setDescription] = useState("");

  useEffect(() => {
    setReason(REPORT_REASONS[0].value);
    setDescription("");
  }, [media?.media_id]);

  const footer = (
    <>
      <Button variant="outline" onClick={onClose}>Cancel</Button>
      <Button
        variant="primary"
        loading={busy}
        onClick={() => onSubmit({ reason, description: description.trim() || null })}
      >
        Submit report
      </Button>
    </>
  );

  return (
    <SideDrawer
      title="Report this media"
      subtitle={media?.title || "School gallery"}
      icon={<Flag size={18} />}
      onClose={onClose}
      footer={footer}
    >
      <ErrorBanner message={error} />
      <div className={styles.reportForm}>
        <label className={styles.field} htmlFor="gallery-report-reason">
          <span>Reason</span>
          <select
            id="gallery-report-reason"
            className={styles.control}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          >
            {REPORT_REASONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
        <label className={styles.field} htmlFor="gallery-report-description">
          <span>What should the school know? <em>(optional)</em></span>
          <textarea
            id="gallery-report-description"
            className={styles.textarea}
            rows={5}
            maxLength={1000}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Add a short explanation for the school"
          />
        </label>
        <p className={styles.note}>Your report is sent privately to your school. It is not shown to other parents.</p>
      </div>
    </SideDrawer>
  );
}
