const API_URL =
  import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:5000" : "https://hiregrid-webversion.onrender.com");

const API_BASE = API_URL.endsWith("/api") ? API_URL : `${API_URL}/api`;

import { registerCacheClearer, clearAllClientCaches } from "./cacheManager";

const inFlightRequests = new Map();
const responseCache = new Map();
const CACHE_TTL = 30000; // 30 seconds default TTL
const MAX_CACHE_SIZE = 500; // FUNC-001 / PERF-001: bounded LRU cache

// FUNC-011: Partition every cache entry by user so account switching never leaks stale data.
function getCacheUserId() {
  try {
    const raw = localStorage.getItem("user");
    if (raw) {
      const user = JSON.parse(raw);
      return user.id || user.uid || "anon";
    }
  } catch {
    // ignore malformed localStorage entries
  }
  return "anon";
}

function getScopedCacheKey(path) {
  return `${getCacheUserId()}:${path}`;
}

function unscopeCacheKey(key) {
  const idx = key.indexOf(":");
  return idx === -1 ? key : key.slice(idx + 1);
}

export function invalidateCache(pathPattern) {
  if (!pathPattern) {
    responseCache.clear();
    return;
  }
  for (const key of responseCache.keys()) {
    if (unscopeCacheKey(key).includes(pathPattern)) {
      responseCache.delete(key);
    }
  }
}

export function clearApiCache() {
  responseCache.clear();
  inFlightRequests.clear();
}

registerCacheClearer(clearApiCache);

// Server readiness status
let isBackendReady = false;
let _isServerWaking = false;
let wakingPromise = null;

export function getIsBackendReady() {
  return isBackendReady;
}

export function setIsBackendReady(status) {
  isBackendReady = Boolean(status);
}

// Lightweight health check (does not hit heavy SQL)
export async function checkHealth(timeoutMs = 4000) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(`${API_URL}/health`, { 
      method: "GET",
      headers: { "x-platform": "web" },
      signal: controller.signal
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      if (data.status === "ok") {
        isBackendReady = true;
        return true;
      }
    }
  } catch {
    // unreachable or timed out
  }
  return false;
}

// Database Readiness check
export async function checkReady(timeoutMs = 5000) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(`${API_URL}/ready`, { 
      method: "GET",
      headers: { "x-platform": "web" },
      signal: controller.signal
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      if (data.status === "ready") {
        isBackendReady = true;
        return true;
      }
    }
  } catch {
    // unreachable or timed out
  }
  return false;
}

export async function waitForServerToWake(onProgress = null) {
  if (wakingPromise) {
    return wakingPromise;
  }

  wakingPromise = (async () => {
    isServerWaking = true;
    window.dispatchEvent(new CustomEvent("server-waking", { detail: { stage: "starting" } }));
    if (onProgress) onProgress("starting");

    const maxHealthChecks = 35; // ~70-90 seconds max wait for cold Render instance
    let attempts = 0;
    let isWoke = false;

    // 1. Wait for Node.js process to start responding on /health
    while (attempts < maxHealthChecks) {
      attempts++;
      const stage = attempts > 5 ? "waking" : "connecting";
      window.dispatchEvent(new CustomEvent("server-waking", { detail: { stage, attempt: attempts } }));
      if (onProgress) onProgress(stage);

      const ok = await checkHealth(3000);
      if (ok) {
        isWoke = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }

    // 2. Wait for database readiness if process is up
    if (isWoke) {
      attempts = 0;
      while (attempts < 10) {
        const ready = await checkReady(4000);
        if (ready) {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 2000));
        attempts++;
      }
    }

    isBackendReady = true;
    isServerWaking = false;
    wakingPromise = null;
    window.dispatchEvent(new CustomEvent("server-ready"));
  })();

  return wakingPromise;
}

// Ensure backend is reachable before initial request stampede
export async function ensureBackendReady() {
  if (isBackendReady) return true;
  const initialCheck = await checkHealth(2500);
  if (initialCheck) {
    isBackendReady = true;
    return true;
  }
  await waitForServerToWake();
  return isBackendReady;
}

async function request(method, path, body = null, requestOptions = {}) {
  // FUNC-009: Serialize `params` into the query string so GET calls don't drop filters.
  if (requestOptions.params && typeof requestOptions.params === "object") {
    const qs = new URLSearchParams();
    Object.entries(requestOptions.params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        qs.append(key, String(value));
      }
    });
    const query = qs.toString();
    if (query) {
      path = `${path}${path.includes("?") ? "&" : "?"}${query}`;
    }
  }

  // FUNC-011: Cache/in-flight keys are user-scoped (see getScopedCacheKey).
  const cacheKey = getScopedCacheKey(path);
  const now = Date.now();
  if (method === "GET" && !requestOptions.bypassCache) {
    const cached = responseCache.get(cacheKey);
    if (cached && (now - cached.timestamp < (requestOptions.ttl || CACHE_TTL))) {
      return cached.data;
    }
  }

  if (method === "GET" && inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey);
  }

  if (method !== "GET" && !requestOptions.bypassCacheClear) {
    responseCache.clear();
  }

  const token = localStorage.getItem("token");

  const headers = {
    "Content-Type": "application/json",
    "x-platform": "web",
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const options = {
    method,
    headers,
    signal: requestOptions.signal,
  };

  if (body) {
    options.body = JSON.stringify(body);
  }

  const reqPromise = (async () => {
    // Only retry idempotent GET requests; do not retry destructive POST/PUT/DELETE
    const isIdempotent = method === "GET";
    let attemptsLeft = isIdempotent ? 3 : 1;
    let lastError = null;

    // Timer to trigger global cold-start notification if request takes longer than 3 seconds
    let slowNoticeTimer = setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent("server-waking", {
          detail: { stage: "slow_request", path, message: "Waking up the server, this may take up to 20 seconds..." },
        })
      );
    }, 3000);

    try {
      while (attemptsLeft > 0) {
        attemptsLeft--;
        try {
          const res = await fetch(`${API_BASE}${path}`, options);
          const data = await res.json().catch(() => ({}));

          if (!res.ok) {
            const message =
              data.error ||
              data.message ||
              `Request failed with status ${res.status}`;

            // Only log out on explicit 401 Unauthorized from backend
            if (res.status === 401 || (res.status === 404 && path.includes("/users/"))) {
              clearAllClientCaches();
              localStorage.removeItem("token");
              localStorage.removeItem("user");

              if (
                window.location.pathname !== "/" &&
                window.location.pathname !== "/admin"
              ) {
                window.location.href = "/";
              }
            }

            // Infrastructure/Waking error checks (502, 503, 504, DB connection resets)
            const lowercaseMsg = message.toLowerCase();
            const isDbOrUnavailable =
              res.status === 503 ||
              res.status === 502 ||
              res.status === 504 ||
              data.code === "SERVER_TIMEOUT" ||
              lowercaseMsg.includes("econnreset") ||
              lowercaseMsg.includes("connection reset") ||
              lowercaseMsg.includes("timeout") ||
              lowercaseMsg.includes("starting up") ||
              lowercaseMsg.includes("too many connections") ||
              lowercaseMsg.includes("admin_shutdown");

            if (isDbOrUnavailable) {
              throw new Error(`DB_CONN_ERROR: ${message}`);
            }

            throw new Error(message);
          }

          // Successful request confirms backend is awake
          isBackendReady = true;

if (method === "GET") {
            // FUNC-011 / PERF-001: user-scoped cache with bounded LRU eviction
            responseCache.set(cacheKey, {
              data,
              timestamp: Date.now(),
            });
            // Evict oldest entries if over max size
            if (responseCache.size > MAX_CACHE_SIZE) {
              const keys = Array.from(responseCache.keys());
              // Remove oldest 10% or down to max, whichever is larger
              const removeCount = Math.max(1, Math.ceil(keys.length / 10));
              for (let i = 0; i < removeCount; i++) {
                responseCache.delete(keys[i]);
              }
            }
          }

          return data;
        } catch (err) {
          if (err.name === "AbortError") {
            throw err;
          }

          lastError = err;
          const isDbConnError = err.message && err.message.startsWith("DB_CONN_ERROR:");
          const isNetworkOrFetchError =
            isDbConnError ||
            !err.message ||
            err.message.includes("Failed to fetch") ||
            err.message.includes("NetworkError") ||
            err.message.includes("Network Error") ||
            err.message.includes("status") ||
            err.message.includes("fetch");

          // Non-network business error or non-idempotent mutation -> throw immediately
          if (!isNetworkOrFetchError || !isIdempotent) {
            throw err;
          }

          // Safe retry loop for GET requests with exponential backoff (300ms, 700ms, 1500ms)
          if (attemptsLeft > 0) {
            const backoff = attemptsLeft === 2 ? 300 : attemptsLeft === 1 ? 700 : 1500;
            const isHealthy = await checkHealth(2000);
            if (!isHealthy) {
              await waitForServerToWake();
            } else {
              await new Promise((resolve) => setTimeout(resolve, backoff));
            }
            continue;
          }

          // Retries exhausted
          const finalErr = isDbConnError ? new Error(err.message.replace("DB_CONN_ERROR: ", "")) : err;
          throw finalErr;
        }
      }

      throw lastError || new Error("Connection failed after retries.");
    } finally {
      clearTimeout(slowNoticeTimer);
    }
  })();

  if (method === "GET") {
    inFlightRequests.set(cacheKey, reqPromise);
    reqPromise.finally(() => {
      inFlightRequests.delete(cacheKey);
    });
  }

  return reqPromise;
}

export function getDeviceId() {
  let deviceId = localStorage.getItem("hiregrid_device_id");
  if (!deviceId) {
    deviceId = "dev_" + Math.random().toString(36).substring(2) + Date.now().toString(36);
    localStorage.setItem("hiregrid_device_id", deviceId);
  }
  return deviceId;
}

export function getDeviceName() {
  const ua = navigator.userAgent || "";
  let browser = "Browser";
  if (ua.includes("Chrome")) browser = "Chrome";
  else if (ua.includes("Firefox")) browser = "Firefox";
  else if (ua.includes("Safari")) browser = "Safari";
  else if (ua.includes("Edge")) browser = "Edge";
  
  let os = "Device";
  if (ua.includes("Linux")) os = "Linux";
  else if (ua.includes("Windows")) os = "Windows";
  else if (ua.includes("Macintosh")) os = "Mac";
  else if (ua.includes("Android")) os = "Android";
  else if (ua.includes("iPhone")) os = "iPhone";

  return `${browser} on ${os}`;
}

export const api = {
  get: (path, options = {}) => request("GET", path, null, options),
  post: (path, body, options = {}) => request("POST", path, body, options),
  put: (path, body, options = {}) => request("PUT", path, body, options),
  delete: (path, options = {}) => request("DELETE", path, null, options),
};

// Razorpay Payment Gateway Helpers
export const createRazorpayOrder = async (itemId, receipt, notes = {}, itemType = "plan") => {
  return api.post("/payments/order", { planId: itemId, itemId, itemType, receipt, notes });
};

export const verifyRazorpayPayment = async (razorpayOrderId, razorpayPaymentId, razorpaySignature, paymentRequestId) => {
  return api.post("/payments/verify", {
    razorpay_order_id: razorpayOrderId,
    razorpay_payment_id: razorpayPaymentId,
    razorpay_signature: razorpaySignature,
    paymentRequestId,
  });
};
