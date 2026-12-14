import axios from "axios";

export const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000/api/v1";

/** Turn a stored upload path into a browser-loadable URL.
 *
 *  Returns a path under /api/v1 so media requests go through Vite's dev proxy
 *  (http://localhost:5173/api/v1/* -> http://localhost:8000/*) and work in
 *  production when frontend and backend share a domain. Absolute URLs are
 *  passed through unchanged.
 */
export function resolveMediaUrl(url) {
  if (!url) return "";
  if (/^(https?:|data:|blob:)/.test(url)) return url;
  const path = url.startsWith("/") ? url : `/${url}`;
  return path.startsWith("/api/v1") ? path : `/api/v1${path}`;
}

const client = axios.create({ baseURL: BASE_URL });

client.interceptors.request.use((config) => {
  const token = localStorage.getItem("schoolers_access_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const REFRESH_SKEW_MS = 30_000;

function tokenNeedsRefresh(token) {
  if (!token) return true;
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = payload.padEnd(Math.ceil(payload.length / 4) * 4, "=");
    const { exp } = JSON.parse(atob(padded));
    return typeof exp !== "number" || exp * 1000 - Date.now() <= REFRESH_SKEW_MS;
  } catch {
    return true;
  }
}

let isRefreshing = false;
let queue = [];

/** Refresh once and share the new token with every request waiting on it. */
function refreshAccessToken() {
  if (isRefreshing) {
    return new Promise((resolve, reject) => queue.push({ resolve, reject }));
  }
  isRefreshing = true;
  const refresh_token = localStorage.getItem("schoolers_refresh_token");
  return axios.post(`${BASE_URL}/auth/refresh`, { refresh_token })
    .then(({ data }) => {
      localStorage.setItem("schoolers_access_token", data.access_token);
      queue.forEach((p) => p.resolve(data.access_token));
      queue = [];
      return data.access_token;
    })
    .catch((refreshErr) => {
      queue.forEach((p) => p.reject(refreshErr));
      queue = [];
      localStorage.clear();
      window.location.href = "/login";
      throw refreshErr;
    })
    .finally(() => {
      isRefreshing = false;
    });
}

// Refresh before a request starts when the stored access token is expired or
// about to expire. Otherwise a page's parallel mount requests all fail with
// 401 first and are only recovered by the response interceptor below.
client.interceptors.request.use(async (config) => {
  if (config.url?.includes("/auth/refresh")) return config;
  const token = localStorage.getItem("schoolers_access_token");
  if (localStorage.getItem("schoolers_refresh_token") && tokenNeedsRefresh(token)) {
    config.headers.Authorization = `Bearer ${await refreshAccessToken()}`;
    return config;
  }
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

client.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original._retry && localStorage.getItem("schoolers_refresh_token")) {
      original._retry = true;
      const token = await refreshAccessToken();
      original.headers.Authorization = `Bearer ${token}`;
      return client(original);
    }
    return Promise.reject(error);
  }
);

/** Extracts a readable message from an API error for display. */
export function apiErrorMessage(err) {
  const detail = err?.response?.data?.detail;
  // FastAPI 422 returns detail as an array of {loc,msg,type} objects; rendering
  // that array as a React child throws and unmounts the tree. Flatten it.
  if (Array.isArray(detail)) {
    const parts = detail.map((d) =>
      (d && typeof d === "object" ? d.msg || JSON.stringify(d) : String(d)));
    return parts.join("; ") || "Something went wrong";
  }
  return detail || err?.message || "Something went wrong";
}

/**
 * Friendly copy for end-user error banners. The raw backend detail for a
 * disabled feature flag reads like a server message; parents and teachers
 * get plain language instead, everyone else keeps the original text.
 */
export function friendlyApiMessage(message) {
  if (!message) return null;
  if (message === "Examinations are not enabled for this school") {
    return "Marks and exams aren't available yet — results will appear here once examinations are enabled for this school.";
  }
  return message;
}

export default client;
