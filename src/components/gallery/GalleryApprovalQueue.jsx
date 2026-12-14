import { useState } from "react";
import { Check, X } from "lucide-react";
import { Empty, ErrorBanner, Pill, Spinner } from "../ui/Primitives";
import { useToast } from "../../context/ToastContext";
import { approveGalleryUpload, rejectGalleryUpload } from "../../api/gallery";
import { apiErrorMessage, resolveMediaUrl } from "../../api/client";
import { asArray, formatDateTime } from "../../utils/teacherPortal";

/** Admin-only review of teacher batch uploads before parents can see them. */
export default function GalleryApprovalQueue({ items, loading, error, onRefresh }) {
  const toast = useToast();
  const [busyId, setBusyId] = useState(null);
  const pending = asArray(items);

  async function decide(mediaId, approve) {
    setBusyId(mediaId);
    try {
      if (approve) {
        await approveGalleryUpload(mediaId);
        toast("Upload approved and published to parents");
      } else {
        await rejectGalleryUpload(mediaId);
        toast("Upload rejected; it stays hidden from parents");
      }
      onRefresh?.();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="card white" style={{ marginBottom: 16 }}>
      <div className="section-label">Pending gallery approvals</div>
      <ErrorBanner message={error} />
      {loading ? (
        <Spinner />
      ) : pending.length ? (
        pending.map((item) => {
          const preview = item.preview_url
            ? resolveMediaUrl(item.preview_url)
            : resolveMediaUrl(item.file_url);
          return (
            <div key={item.media_id} className="listitem" style={{ flexWrap: "wrap" }}>
              {preview && item.media_kind === "video" ? (
                <video
                  src={preview}
                  controls
                  muted
                  preload="metadata"
                  aria-label={`Preview of ${item.title || "pending video"}`}
                  style={{ width: 96, height: 56, borderRadius: 8, background: "#000" }}
                />
              ) : preview ? (
                <img
                  src={preview}
                  alt=""
                  style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 8 }}
                />
              ) : (
                <div className="avatar" aria-hidden="true">{item.title?.[0] || "?"}</div>
              )}
              <div className="meta" style={{ flex: 1 }}>
                <b>{item.title}</b>
                <span>
                  {item.posted_by || "Staff upload"} · {formatDateTime(item.created_at)} · {item.media_kind || "media"}
                </span>
              </div>
              <Pill tone="warn">Pending</Pill>
              <button
                className="btn primary sm"
                type="button"
                disabled={busyId === item.media_id}
                onClick={() => decide(item.media_id, true)}
              >
                <Check size={15} aria-hidden="true" /> Approve
              </button>
              <button
                className="btn ghost sm"
                type="button"
                disabled={busyId === item.media_id}
                onClick={() => decide(item.media_id, false)}
              >
                <X size={15} aria-hidden="true" /> Reject
              </button>
            </div>
          );
        })
      ) : (
        <Empty
          title="Nothing to review"
          description="Teacher batch uploads appear here until you approve or reject them."
        />
      )}
    </section>
  );
}
