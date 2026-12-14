import client from "./client";

/** List every media file (photo/video) uploaded by staff for this school. */
export const listGallery = () => client.get("/media").then((r) => r.data);

export const teacherGallery = (params = {}) =>
  client.get("/media/gallery/teacher", { params }).then((r) => r.data);
export const teacherGalleryAlbums = (params = {}) =>
  client.get("/media/gallery/albums/managed", { params }).then((r) => r.data);
export const teacherGalleryCategories = () =>
  client.get("/media/gallery/categories/managed").then((r) => r.data);
export const teacherGalleryAcademicYears = () =>
  client.get("/media/gallery/academic-years/managed").then((r) => r.data);
export const createTeacherGalleryAlbum = (payload) =>
  client.post("/media/gallery/albums", payload).then((r) => r.data);
export const updateTeacherGalleryAlbum = (albumId, payload) =>
  client.patch(`/media/gallery/albums/${albumId}`, payload).then((r) => r.data);
export const deleteTeacherGalleryAlbum = (albumId) =>
  client.delete(`/media/gallery/albums/${albumId}`);
export const teacherGalleryFile = (mediaId) =>
  client.get(`/media/${mediaId}/file`, { responseType: "blob" }).then((r) => r.data);

/** Upload a photo or short video to the school gallery. */
export function uploadGalleryMedia(file, title, classId = null) {
  const form = new FormData();
  form.append("file", file);
  form.append("title", title);
  if (classId) form.append("class_id", classId);
  return client
    .post("/media", form, { headers: { "Content-Type": "multipart/form-data" } })
    .then((r) => r.data);
}

/**
 * Edit a gallery item. The caller may only pass media they uploaded, or any
 * media in their own school if they are an admin — the server enforces this,
 * this function just shapes the request.
 *
 * `replacementFile` swaps the stored file for a new upload; when omitted the
 * existing file is kept as-is (the server unlinks the old one only after the
 * row has stopped pointing at it).
 */
export function updateGalleryMedia(mediaId, { title, description, classId, setClassId = false, replacementFile } = {}) {
  const form = new FormData();
  if (title !== undefined) form.append("title", title);
  if (description !== undefined) form.append("description", description);
  if (setClassId) form.append("class_id", classId ?? "");
  if (setClassId) form.append("set_class_id", "true");
  if (replacementFile) form.append("file", replacementFile);
  return client
    .patch(`/media/${mediaId}`, form, { headers: { "Content-Type": "multipart/form-data" } })
    .then((r) => r.data);
}

/** Remove a gallery item (soft delete). Allowed for admins school-wide, and for
 *  staff on media they uploaded. */
export const deleteGalleryMedia = (mediaId) =>
  client.delete(`/media/${mediaId}`).then((r) => r.data);

// ---------------------------------------------------------------------------
// Parent gallery
//
// Parents only ever reach the read-only /media/parent/gallery/* routes. The
// server resolves the school from the session and hides drafts, private items
// and other schools' rows, so no client-side filtering is needed for safety.
// ---------------------------------------------------------------------------

export const parentGallerySummary = () =>
  client.get("/media/parent/gallery/summary").then((r) => r.data);

export const parentGalleryCategories = () =>
  client.get("/media/parent/gallery/categories").then((r) => r.data);

export const parentGalleryAcademicYears = () =>
  client.get("/media/parent/gallery/academic-years").then((r) => r.data);

export const parentGalleryMedia = (filters = {}) =>
  client.get("/media/parent/gallery", { params: filters }).then((r) => r.data);

export const parentGalleryAlbums = (filters = {}) =>
  client.get("/media/parent/gallery/albums", { params: filters }).then((r) => r.data);

export const parentGalleryAlbum = (albumId) =>
  client.get(`/media/parent/gallery/albums/${albumId}`).then((r) => r.data);

export const parentGalleryChildActivities = (studentId, params = {}) =>
  client
    .get(`/media/parent/gallery/children/${studentId}/activities`, { params })
    .then((r) => r.data);

export const parentGalleryMediaDetail = (mediaId) =>
  client.get(`/media/parent/gallery/media/${mediaId}`).then((r) => r.data);

/** Download through the authenticated API so the storage path stays private. */
export async function downloadParentGalleryMedia(mediaId, title) {
  const response = await client.get(`/media/parent/gallery/media/${mediaId}/download`, {
    responseType: "blob",
  });
  const url = URL.createObjectURL(response.data);
  const anchor = document.createElement("a");
  anchor.href = url;
  const suffix = String(response.headers?.["content-type"] || "").includes("video") ? ".mp4" : ".jpg";
  anchor.download = `${String(title || `gallery-${mediaId}`).replace(/[^a-z0-9-_]+/gi, "-").toLowerCase()}${suffix}`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export const reportParentGalleryMedia = (mediaId, payload) =>
  client.post(`/media/parent/gallery/media/${mediaId}/reports`, payload).then((r) => r.data);

// ---------------------------------------------------------------------------
// Teacher Portal gallery workflow. Batch uploads arrive as drafts and stay
// hidden from parents until an admin approves them through the same API.
// ---------------------------------------------------------------------------

export function uploadGalleryBatch({ files, title, classId, albumId, studentIds = [], description, onProgress }) {
  const form = new FormData();
  for (const file of files) form.append("files", file);
  form.append("title", title);
  if (classId) form.append("class_id", classId);
  if (albumId) form.append("album_id", albumId);
  for (const studentId of studentIds) form.append("student_ids", studentId);
  if (description) form.append("description", description);
  return client
    .post("/media/gallery/uploads", form, {
      headers: { "Content-Type": "multipart/form-data" },
      onUploadProgress: onProgress ? (event) => onProgress(event.loaded, event.total) : undefined,
    })
    .then((r) => r.data);
}

export const pendingGalleryUploads = () =>
  client.get("/media/gallery/pending").then((r) => r.data);
export const approveGalleryUpload = (mediaId) =>
  client.post(`/media/gallery/${mediaId}/approve`).then((r) => r.data);
export const rejectGalleryUpload = (mediaId) =>
  client.post(`/media/gallery/${mediaId}/reject`).then((r) => r.data);
