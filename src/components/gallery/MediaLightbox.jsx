import { useCallback, useEffect, useState } from "react";
import { resolveMediaUrl } from "../../api/client";
import RightDrawer from "../ui/RightDrawer";

function ViewerMedia({ current }) {
  const [failed, setFailed] = useState(!current?.file_url);

  useEffect(() => {
    setFailed(!current?.file_url);
  }, [current?.media_id, current?.file_url]);

  if (failed) {
    return <div className="media-viewer-fallback" role="status">Media preview unavailable</div>;
  }
  if (current.media_kind === "video") {
    return (
      <video
        className="media-viewer-media"
        src={resolveMediaUrl(current.preview_url || current.file_url)}
        controls
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <img
      className="media-viewer-media"
      src={resolveMediaUrl(current.preview_url || current.file_url)}
      alt={current.title || "Gallery media"}
      onError={() => setFailed(true)}
    />
  );
}

/**
 * Full-size viewer for gallery media, shown in the shared drawer shell.
 *
 * `items` is the set the viewer can page through -- the whole album when opened
 * from inside an album, or a single-element list when opened from a lone tile.
 * `index` is which one is showing. Navigation wraps, so the arrows never dead-end.
 */
export default function MediaLightbox({ items, index, onClose, onNavigate }) {
  const list = items || [];
  const current = list[index];

  const step = useCallback(
    (delta) => {
      if (list.length === 0) return;
      onNavigate((index + delta + list.length) % list.length);
    },
    [index, list.length, onNavigate]
  );

  // The drawer owns Escape, focus trapping and background scroll. The viewer
  // only adds paging: the arrow keys move between media, and ArrowUp/ArrowDown
  // are swallowed so they cannot scroll the page behind the viewer.
  useEffect(() => {
    if (!current) return undefined;
    const onKey = (event) => {
      if (event.key === "ArrowRight") step(1);
      else if (event.key === "ArrowLeft") step(-1);
      else if (event.key === "ArrowUp" || event.key === "ArrowDown") event.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [current, step]);

  if (!current) return null;
  const many = list.length > 1;

  return (
    <RightDrawer open
      title={current.title || "Gallery media"}
      description={many ? <>{index + 1} of {list.length}</> : undefined}
      onClose={onClose}
      closeLabel="Close"
      size="wide"
      footer={many ? (
        <>
          <button type="button" className="btn ghost" onClick={() => step(-1)}>
            Previous
          </button>
          <button type="button" className="btn ghost" onClick={() => step(1)}>
            Next
          </button>
        </>
      ) : undefined}
    >
      <figure className="media-viewer-figure">
        <ViewerMedia key={current.media_id ?? index} current={current} />
      </figure>
    </RightDrawer>
  );
}
