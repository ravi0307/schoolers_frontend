// Albums are not a server concept. The gallery API returns a flat list of media,
// each carrying its own `title`, and the album is assembled on the client from
// everything sharing a title. Two media sharing a title form an album; one on
// its own is shown as a plain tile.

const COVER_STORAGE_KEY = "schoolers_gallery_covers";

/** The group key a media item belongs to. Untitled media groups under its id,
 *  so two untitled uploads never collapse into one album by accident. */
export function albumKeyOf(item) {
  return item?.title || `Untitled ${item?.media_id}`;
}

function readCoverMap() {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(COVER_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

/** Preferred cover media_id for an album title, if the admin picked one. */
export function getAlbumCoverId(title) {
  if (!title) return null;
  const id = readCoverMap()[title];
  return id == null ? null : Number(id);
}

/** Remember which media is the cover for an album title (client-side only). */
export function setAlbumCoverId(title, mediaId) {
  if (!title || mediaId == null) return;
  const map = readCoverMap();
  map[title] = mediaId;
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(COVER_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota / private-mode failures; cover simply falls back to first item.
  }
}

/** Cover for an album: preferred id if still present, else first image, else first item. */
export function albumCoverOf(items, title) {
  const list = items || [];
  if (!list.length) return null;
  const preferredId = getAlbumCoverId(title);
  if (preferredId != null) {
    const preferred = list.find((it) => it.media_id === preferredId);
    if (preferred) return preferred;
  }
  return list.find((it) => it.media_kind !== "video") || list[0];
}

/** Remaining count shown as +N on album cards (total minus the cover preview). */
export function albumRemainingCount(total) {
  return Math.max(0, (total || 0) - 1);
}

export function albumBadgeLabel(items) {
  const total = items?.length || 0;
  const videos = (items || []).filter((it) => it.media_kind === "video").length;
  const photos = total - videos;
  if (videos === 0) return `Album · ${total} photo${total === 1 ? "" : "s"}`;
  if (photos === 0) return `Album · ${total} video${total === 1 ? "" : "s"}`;
  return `Album · ${total} items`;
}

/** Media with no `file_url` has nothing to show and is dropped entirely. */
export function buildGalleryCards(data) {
  const groups = new Map();
  (data || []).forEach((item) => {
    if (!item?.file_url) return;
    const key = albumKeyOf(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  });

  const cards = [];
  // A Map preserves insertion order, so cards come back in the order the API
  // first introduced each album. A plain object would reorder integer-like
  // titles ("2026", "12") ahead of the rest.
  groups.forEach((groupItems, title) => {
    groupItems.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    if (groupItems.length >= 2) {
      const cover = albumCoverOf(groupItems, title);
      cards.push({
        kind: "album",
        key: `album-${title}`,
        title,
        items: groupItems,
        createdAt: groupItems[0].created_at,
        cover,
        remaining: albumRemainingCount(groupItems.length),
        postedBy: cover?.posted_by || groupItems[0].posted_by,
      });
    } else {
      cards.push({
        kind: "single",
        key: `single-${groupItems[0].media_id}`,
        item: groupItems[0],
      });
    }
  });
  return cards;
}

/**
 * Filter and sort gallery cards for the toolbar.
 * mediaType: all | photo | video | album
 * sort: newest | oldest
 */
export function filterGalleryCards(cards, { search = "", mediaType = "all", sort = "newest" } = {}) {
  const q = search.trim().toLowerCase();
  let list = (cards || []).filter((card) => {
    if (mediaType === "album" && card.kind !== "album") return false;
    if (mediaType === "photo") {
      if (card.kind === "album") {
        if (!(card.items || []).some((it) => it.media_kind !== "video")) return false;
      } else if (card.item?.media_kind === "video") {
        return false;
      }
    }
    if (mediaType === "video") {
      if (card.kind === "album") {
        if (!(card.items || []).some((it) => it.media_kind === "video")) return false;
      } else if (card.item?.media_kind !== "video") {
        return false;
      }
    }
    if (!q) return true;
    if (card.kind === "album") {
      const hay = `${card.title || ""} ${card.postedBy || ""}`.toLowerCase();
      return hay.includes(q);
    }
    const it = card.item || {};
    const hay = `${it.title || ""} ${it.posted_by || ""}`.toLowerCase();
    return hay.includes(q);
  });

  const stamp = (card) => {
    const raw = card.kind === "album" ? card.createdAt : card.item?.created_at;
    const t = raw ? new Date(raw).getTime() : 0;
    return Number.isNaN(t) ? 0 : t;
  };
  list = [...list].sort((a, b) => (sort === "oldest" ? stamp(a) - stamp(b) : stamp(b) - stamp(a)));
  return list;
}

/** Album titles available for the category/album filter. */
export function albumTitlesFromCards(cards) {
  return (cards || [])
    .filter((card) => card.kind === "album")
    .map((card) => card.title)
    .filter(Boolean);
}

/** Every media id in a card, so removing an album removes all of its media.
 *  An album card has no `media_id` of its own -- only single tiles do. */
export function mediaIdsOf(card) {
  if (!card) return [];
  if (card.kind === "album") return (card.items || []).map((it) => it.media_id);
  return card.item?.media_id ? [card.item.media_id] : [];
}

/** Can the signed-in user edit/remove this media item?
 *
 *  A school admin may manage anything in their own school. Staff may only
 *  manage media they uploaded, compared by user id. This is display logic
 *  only -- the server repeats the same check, so hiding a button is a
 *  convenience and never the enforcement.
 */
export function canManageMedia(item, user) {
  if (!item || !user) return false;
  if (user.role === "admin" || user.role === "subadmin") return true;
  if (user.role !== "teacher" && user.role !== "staff" && user.role !== "admin" && user.role !== "subadmin") return false;
  if (item.uploader_user_id == null) return false;
  return item.uploader_user_id === user.userId;
}

/** An album can only be removed as a whole if the user may manage every item in
 *  it. Albums are grouped client-side by title, so one of them can legitimately
 *  mix several people's uploads. */
export function canManageCard(card, user) {
  if (!card) return false;
  if (card.kind === "album") return (card.items || []).every((it) => canManageMedia(it, user));
  return canManageMedia(card.item, user);
}
