import client from "./client";

export const createBroadcast = (data) => client.post("/broadcasts", data).then((r) => r.data);
export const listBroadcasts = (params) => client.get("/broadcasts", { params }).then((r) => r.data);
export const updateBroadcast = (id, data) => client.patch(`/broadcasts/${id}`, data).then((r) => r.data);
export const deleteBroadcast = (id) => client.delete(`/broadcasts/${id}`).then((r) => r.data);
export const uploadBroadcastAttachment = (id, file) => {
  const body = new FormData();
  body.append("file", file);
  return client.post(`/broadcasts/${id}/attachments`, body).then((r) => r.data);
};
export const downloadBroadcastAttachment = async (broadcastId, attachmentId, filename) => {
  const response = await client.get(
    `/broadcasts/${broadcastId}/attachments/${attachmentId}`,
    { responseType: "blob" },
  );
  const blob = response.data instanceof Blob ? response.data : new Blob([response.data]);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename || `attachment-${attachmentId}`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
};

export const createMedia = (data) => client.post("/media", data).then((r) => r.data);
export const listMedia = (params) => client.get("/media", { params }).then((r) => r.data);

// ---------------------------------------------------------------------------
// Parent Portal Communication. Every call is scoped by the server to the
// authenticated parent, their school and their linked children; the client
// never supplies a school or parent id.
// ---------------------------------------------------------------------------

export const parentCommunicationFeed = (params) =>
  client.get("/parent/communication", { params }).then((r) => r.data);
export const parentCommunicationSummary = (params) =>
  client.get("/parent/communication/summary", { params }).then((r) => r.data);
export const parentEvents = (params) =>
  client.get("/parent/events", { params }).then((r) => r.data);

export const parentAnnouncements = (params) =>
  client.get("/parent/announcements", { params }).then((r) => r.data);
export const parentAnnouncementDetail = (id, params) =>
  client.get(`/parent/announcements/${id}`, { params }).then((r) => r.data);
export const acknowledgeParentAnnouncement = (id, params) =>
  client.post(`/parent/announcements/${id}/acknowledge`, null, { params }).then((r) => r.data);
export const downloadParentAttachment = async (
  broadcastId,
  attachmentId,
  filename,
  params,
) => {
  const response = await client.get(
    `/parent/announcements/${broadcastId}/attachments/${attachmentId}`,
    { params, responseType: "blob" },
  );
  const blob =
    response.data instanceof Blob ? response.data : new Blob([response.data]);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename || `attachment-${attachmentId}`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Give the browser a turn to start the download before releasing the URL.
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
};

export const parentNotifications = (params) =>
  client.get("/parent/notifications", { params }).then((r) => r.data);
export const parentNotificationDetail = (id, params) =>
  client.get(`/parent/notifications/${id}`, { params }).then((r) => r.data);
export const markParentNotificationRead = (id) =>
  client.patch(`/parent/notifications/${id}/read`).then((r) => r.data);
export const markParentNotificationUnread = (id) =>
  client.patch(`/parent/notifications/${id}/unread`).then((r) => r.data);
export const markAllParentNotificationsRead = (params) =>
  client.patch("/parent/notifications/read-all", null, { params }).then((r) => r.data);
export const parentUnreadCount = (params) =>
  client.get("/parent/notifications/unread-count", { params }).then((r) => r.data);

export const parentNotificationPreferences = () =>
  client.get("/parent/notification-preferences").then((r) => r.data);
export const updateParentNotificationPreferences = (preferences) =>
  client.put("/parent/notification-preferences", { preferences }).then((r) => r.data);

// ---------------------------------------------------------------------------
// Teacher Portal inbox. Every endpoint is scoped by the authenticated teacher;
// the client never supplies a user, school or teacher id.
// ---------------------------------------------------------------------------

export const teacherNotifications = (params) =>
  client.get("/teacher-notifications", { params }).then((r) => r.data);
export const teacherNotificationDetail = (id) =>
  client.get(`/teacher-notifications/${id}`).then((r) => r.data);
export const teacherUnreadCount = () =>
  client.get("/teacher-notifications/unread-count").then((r) => r.data);
export const markTeacherNotificationRead = (id) =>
  client.patch(`/teacher-notifications/${id}/read`).then((r) => r.data);
export const markTeacherNotificationUnread = (id) =>
  client.patch(`/teacher-notifications/${id}/unread`).then((r) => r.data);
export const markAllTeacherNotificationsRead = () =>
  client.patch("/teacher-notifications/read-all").then((r) => r.data);

