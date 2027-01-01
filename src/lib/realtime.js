// Real-Time Event Listener & Cache Invalidator for HireGrid React Website
import { invalidateCache } from "./api";
import { invalidateCache as invalidateApiDataCache } from "../hooks/useApiData";
import { invalidateCache as invalidateFirestoreCache } from "../firebase";

let eventSource = null;
let lastCursor = 0;
let reconnectTimer = null;
let reconnectAttempt = 0;
const listeners = new Set();

const API_URL =
  import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:5000" : "https://hiregrid-webversion.onrender.com");

const BASE_URL = API_URL.endsWith("/api") ? API_URL : `${API_URL}/api`;

// FUNC-011: Invalidate every client cache store, not just api.js.
function invalidateAllCaches(pathPattern) {
  invalidateCache(pathPattern);
  invalidateApiDataCache(pathPattern);
  invalidateFirestoreCache(pathPattern);
}

function invalidateForEvent(entity) {
  const map = {
    company: ["/companies", "/hierarchy"],
    branch: ["/branches", "/companies", "/hierarchy"],
    module: ["/modules"],
    exam: ["/exams", "/modules"],
    hierarchy: ["/hierarchy"],
    revision: ["/admin/revision-modules", "/revisions"],
    mission: ["/placement-mission", "/placement-missions"],
    plan: ["/plans"],
    payment: ["/payment-requests", "/plans", "/users"],
    paymentRequest: ["/payment-requests", "/plans", "/users"],
    user: ["/users", "/payment-requests", "/plans", "/modules", "/companies", "/hierarchy"],
    access: ["/access-requests"],
    accessRequest: ["/access-requests"],
    device: ["/device-requests"],
    deviceRequest: ["/device-requests"],
    notification: ["/notifications"],
    feedback: ["/feedbacks"],
  };
  const patterns = map[entity];
  if (patterns) {
    patterns.forEach((pattern) => invalidateAllCaches(pattern));
  } else if (entity) {
    invalidateAllCaches(`/${entity}`);
  }
}

function getReconnectDelay() {
  // PERF-006: exponential backoff with jitter (1s -> 2s -> 4s ... max 30s)
  const base = Math.min(30000, 1000 * Math.pow(2, reconnectAttempt));
  const jitter = Math.floor(Math.random() * 500);
  return base + jitter;
}

/**
 * Connect to SSE real-time sync stream using a short-lived opaque stream ticket
 * (obtained from POST /api/realtime/ticket). Raw login JWTs are no longer accepted.
 */
export function connectRealtime(ticket) {
  if (eventSource) {
    eventSource.close();
    eventSource = null;
  }

  if (!ticket) {
    console.warn("[REALTIME] No stream ticket provided; refusing to open unauthenticated SSE stream.");
    return;
  }

  const streamUrl = `${BASE_URL}/realtime/stream?platform=web&ticket=${encodeURIComponent(ticket)}${lastCursor ? `&cursor=${lastCursor}` : ""}`;

  try {
    eventSource = new EventSource(streamUrl);

    eventSource.addEventListener("handshake", (e) => {
      reconnectAttempt = 0;
      try {
        const payload = JSON.parse(e.data);
        if (payload.currentCursor) {
          lastCursor = payload.currentCursor;
        }
      } catch (err) {
        console.warn("[REALTIME] Handshake parse error:", err);
      }
    });

    eventSource.addEventListener("sync", (e) => {
      try {
        const event = JSON.parse(e.data);
        if (event.seq) {
          lastCursor = Math.max(lastCursor, event.seq);
        }

        // Automatic cache eviction across all client stores based on affected entity
        invalidateForEvent(event.entity);

        // Notify registered subscribers / React components
        for (const cb of listeners) {
          try {
            cb(event);
          } catch (listenerErr) {
            console.error("[REALTIME] Listener error:", listenerErr);
          }
        }

        // Dispatch window event for decoupled listeners
        window.dispatchEvent(new CustomEvent("hiregrid:sync", { detail: event }));
      } catch (err) {
        console.error("[REALTIME] Error handling sync event:", err);
      }
    });

    eventSource.onerror = () => {
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
      clearTimeout(reconnectTimer);
      const delay = getReconnectDelay();
      reconnectAttempt += 1;
      reconnectTimer = setTimeout(() => {
        connectRealtime(token);
      }, delay);
    };
  } catch (err) {
    console.warn("[REALTIME] Failed to establish SSE connection:", err);
  }
}

/**
 * Disconnect real-time stream
 */
export function disconnectRealtime() {
  clearTimeout(reconnectTimer);
  reconnectTimer = null;
  reconnectAttempt = 0;
  if (eventSource) {
    eventSource.close();
    eventSource = null;
  }
}

/**
 * Subscribe to sync events
 * @param {Function} callback - (event) => void
 * @returns {Function} unsubscribe function
 */
export function subscribeRealtime(callback) {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}
