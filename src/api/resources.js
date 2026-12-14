import client from "./client";

export const listResources = (params = {}) =>
  client.get("/resources", { params }).then((response) => response.data);

export async function listAllResources(params = {}) {
  const first = await listResources(Object.assign({}, params, { page: 1, page_size: 100 }));
  const pages = await Promise.all(Array.from({ length: Math.max(0, (first.total_pages || 1) - 1) }, (_, index) =>
    listResources(Object.assign({}, params, { page: index + 2, page_size: 100 }))));
  return Object.assign({}, first, { items: [ ...(first.items || []), ...pages.flatMap((page) => page.items || []) ] });
}

export const uploadResource = (resource, { onProgress } = {}) => {
  const body = new FormData();
  for (const [key, value] of Object.entries(resource)) {
    if (value !== undefined && value !== null && value !== "") body.append(key, value);
  }
  return client
    .post("/resources", body, {
      headers: { "Content-Type": "multipart/form-data" },
      onUploadProgress: onProgress ? (event) => onProgress(event.loaded, event.total) : undefined,
    })
    .then((response) => response.data);
};

export const updateResource = (resourceId, changes) =>
  client.patch(`/resources/${resourceId}`, changes).then((response) => response.data);

export const deleteResource = (resourceId) =>
  client.delete(`/resources/${resourceId}`);

export const resourceDetails = (resourceId) =>
  client.get(`/resources/${resourceId}`).then((response) => response.data);

export const resourceFile = (resourceId) =>
  client.get(`/resources/${resourceId}/download`, { responseType: "blob" }).then((response) => ({
    blob: response.data,
    contentType: response.headers?.["content-type"] || "application/octet-stream",
    filename: response.headers?.["content-disposition"]?.match(/filename="?([^";]+)"?/i)?.[1],
  }));

export async function downloadResource(resource) {
  const { blob, filename } = await resourceFile(resource.resource_id);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename || resource.original_filename || resource.title || "resource";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
