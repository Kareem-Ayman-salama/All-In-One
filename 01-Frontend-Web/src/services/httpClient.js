const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL || "/api/v1";
const API_BASE_URL = configuredBaseUrl.replace(/\/+$/, "");
const MOCK_API_REQUESTED = import.meta.env.VITE_USE_MOCK_API === "true";

if (import.meta.env.PROD && MOCK_API_REQUESTED) {
  throw new Error("Production builds cannot enable VITE_USE_MOCK_API.");
}

const USE_MOCK_API = import.meta.env.DEV && MOCK_API_REQUESTED;
const tokenKey = "aiofront_token";

export function shouldUseMockApi() {
  return USE_MOCK_API;
}

export async function httpClient(path, options = {}) {
  return request(path, options, false);
}

export async function downloadFile(path, fallbackName = "aio-export") {
  return requestDownload(path, fallbackName, false);
}

async function request(path, options, retried) {
  const token = readToken();
  const isFormData = options.body instanceof FormData;
  const response = await fetchApi(path, {
    ...options,
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...(!isFormData && options.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });

  if (response.status === 401 && !retried && canRefresh(path)) {
    const refreshed = await refreshAccessToken();
    if (refreshed) return request(path, options, true);
  }

  const payload = await parseResponse(response);
  if (!response.ok) throw apiError(response, payload);
  if (response.status === 204) return null;
  return payload?.data ?? payload;
}

const DEFAULT_TIMEOUT_MS = 30000;
let inFlightRefreshPromise = null;

async function refreshAccessToken() {
  if (inFlightRefreshPromise) {
    return inFlightRefreshPromise;
  }

  inFlightRefreshPromise = (async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: "{}"
      });
      const payload = await parseResponse(response);
      if (!response.ok || !payload?.data?.accessToken) {
        announceSessionExpired();
        return false;
      }
      replaceToken(payload.data.accessToken);
      if (payload.data.user) replaceUser(payload.data.user);
      return true;
    } catch {
      announceSessionExpired();
      return false;
    } finally {
      inFlightRefreshPromise = null;
    }
  })();

  return inFlightRefreshPromise;
}

async function requestDownload(path, fallbackName, retried) {
  const token = readToken();
  const response = await fetchApi(path, {
    credentials: "include",
    headers: {
      Accept: "application/vnd.ms-excel,text/csv,application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    }
  });

  if (response.status === 401 && !retried && canRefresh(path)) {
    const refreshed = await refreshAccessToken();
    if (refreshed) return requestDownload(path, fallbackName, true);
  }
  if (!response.ok) {
    const payload = await parseResponse(response);
    throw apiError(response, payload);
  }

  const disposition = response.headers.get("content-disposition") || "";
  const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const plain = disposition.match(/filename="?([^";]+)"?/i)?.[1];
  const filename = encoded ? decodeURIComponent(encoded) : plain || fallbackName;
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  return filename;
}

async function fetchApi(path, options) {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, signal: externalSignal, ...fetchOptions } = options || {};
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  let timedOut = false;
  let timerId = null;

  const onExternalAbort = () => controller?.abort();
  if (controller && externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }
  if (controller && timeoutMs > 0) {
    timerId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
  }

  try {
    return await fetch(`${API_BASE_URL}${path}`, {
      ...fetchOptions,
      ...(controller ? { signal: controller.signal } : {})
    });
  } catch (cause) {
    if (timedOut) {
      const error = new Error("The request timed out. Please try again.", { cause });
      error.code = "TIMEOUT";
      error.details = { retryable: true };
      throw error;
    }
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    const error = new Error(offline ? "The device is offline." : "The service could not be reached.", { cause });
    error.code = offline ? "OFFLINE" : "NETWORK_ERROR";
    error.details = { retryable: true };
    throw error;
  } finally {
    if (timerId !== null) clearTimeout(timerId);
    if (externalSignal) externalSignal.removeEventListener("abort", onExternalAbort);
  }
}

async function parseResponse(response) {
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    const text = await response.text();
    return text ? { message: text } : null;
  }
  return response.json();
}

function apiError(response, payload) {
  const details = payload?.error;
  const error = new Error(details?.message || payload?.message || `Request failed with ${response.status}`);
  error.code = details?.code || `HTTP_${response.status}`;
  error.details = details?.details || {};
  error.catalog = details?.catalog || null;
  error.requestId = details?.requestId || payload?.requestId;
  error.status = response.status;
  return error;
}

function canRefresh(path) {
  return !path.startsWith("/auth/login")
    && !path.startsWith("/auth/register")
    && !path.startsWith("/auth/refresh")
    && !path.startsWith("/auth/verify-email")
    && !path.startsWith("/auth/forgot-password")
    && !path.startsWith("/auth/reset-password");
}

function readToken() {
  const legacyToken = window.localStorage.getItem(tokenKey);
  if (legacyToken) {
    window.localStorage.removeItem(tokenKey);
    window.sessionStorage.setItem(tokenKey, legacyToken);
  }
  return window.sessionStorage.getItem(tokenKey);
}

function replaceToken(token) {
  window.localStorage.removeItem(tokenKey);
  window.sessionStorage.setItem(tokenKey, token);
}

function replaceUser(user) {
  const key = "aiofront_user";
  const storage = window.localStorage.getItem(key) ? window.localStorage : window.sessionStorage;
  storage.setItem(key, JSON.stringify(user));
}

function announceSessionExpired() {
  window.localStorage.removeItem("aiofront_user");
  window.localStorage.removeItem(tokenKey);
  window.sessionStorage.removeItem("aiofront_user");
  window.sessionStorage.removeItem(tokenKey);
  window.dispatchEvent(new CustomEvent("aio:session-expired"));
}
