import { useState, useEffect, useCallback } from "react";
import { api } from "../lib/api";
import { registerCacheClearer } from "../lib/cacheManager";

// FUNC-011: Cache and listeners are partitioned by user id.
const cacheMap = new Map(); // scopedKey -> { data, timestamp }
const listenersMap = new Map(); // scopedKey -> Set<refresh>
const MAX_CACHE_SIZE = 500; // PERF-001: bounded LRU cache

function getCacheUserId() {
  try {
    const raw = localStorage.getItem("user");
    if (raw) {
      const user = JSON.parse(raw);
      return user.id || user.uid || "anon";
    }
  } catch {
    // ignore malformed user payloads
  }
  return "anon";
}

function toScopedKey(path) {
  return `${getCacheUserId()}:${path}`;
}

function unscopeKey(key) {
  const idx = key.indexOf(":");
  return idx === -1 ? key : key.slice(idx + 1);
}

function matchesPattern(key, pathPattern) {
  if (!pathPattern) return true;
  return unscopeKey(key).includes(pathPattern);
}

export function clearApiDataCache() {
  cacheMap.clear();
}

registerCacheClearer(clearApiDataCache);

/**
 * Soft-invalidate cached hook data. Matching mounted hooks immediately refetch.
 */
export function invalidateCache(pathPattern) {
  for (const key of Array.from(cacheMap.keys())) {
    if (matchesPattern(key, pathPattern)) {
      cacheMap.delete(key);
    }
  }
  for (const [key, refreshSet] of Array.from(listenersMap.entries())) {
    if (matchesPattern(key, pathPattern)) {
      for (const refresh of Array.from(refreshSet)) {
        try {
          refresh(true);
        } catch (err) {
          console.error("[useApiData] refresh on invalidate failed:", err);
        }
      }
    }
  }
}

export function useApiData(path, options = {}) {
  const { ttl = 30000, enabled = true } = options;
  const pathKey = path ? toScopedKey(path) : null;

  const [data, setData] = useState(() => {
    if (!pathKey) return null;
    const cached = cacheMap.get(pathKey);
    return cached ? cached.data : null;
  });

  const [loading, setLoading] = useState(() => {
    if (!path || !enabled) return false;
    return !cacheMap.has(toScopedKey(path));
  });

  const [error, setError] = useState(null);

  useEffect(() => {
    if (!path || !enabled) return;
    const activeKey = toScopedKey(path);

    // Refresh callback supports:
    //   refresh()        -> fetch if missing/stale
    //   refresh(true)    -> force network refetch
    //   refresh(value)   -> apply in-memory value
    const refresh = async (arg) => {
      if (arg !== undefined && arg !== true) {
        setData(arg);
        setLoading(false);
        return;
      }

      const force = arg === true;
      const now = Date.now();
      const cached = cacheMap.get(activeKey);

      if (!force && cached && now - cached.timestamp < ttl) {
        setData(cached.data);
        setLoading(false);
        return;
      }

      try {
        if (!cached) setLoading(true);
        const freshData = await api.get(path, force ? { bypassCache: true } : undefined);

        cacheMap.set(activeKey, {
          data: freshData,
          timestamp: Date.now(),
        });
        // PERF-001: bounded LRU eviction
        if (cacheMap.size > MAX_CACHE_SIZE) {
          const keys = Array.from(cacheMap.keys());
          const removeCount = Math.max(1, Math.ceil(keys.length / 10));
          for (let i = 0; i < removeCount; i++) {
            cacheMap.delete(keys[i]);
          }
        }
        setData(freshData);
        setError(null);
      } catch (err) {
        setError(err.message || "Failed to load data");
      } finally {
        setLoading(false);
      }
    };

    if (!listenersMap.has(activeKey)) {
      listenersMap.set(activeKey, new Set());
    }
    listenersMap.get(activeKey).add(refresh);

    const cached = cacheMap.get(activeKey);
    if (cached) setData(cached.data);
    refresh();

    return () => {
      const set = listenersMap.get(activeKey);
      if (set) {
        set.delete(refresh);
        if (set.size === 0) {
          listenersMap.delete(activeKey);
        }
      }
    };
  }, [path, enabled, ttl]);

  const mutate = useCallback(
    async (newData) => {
      if (!path) return;
      const activeKey = toScopedKey(path);
      const set = listenersMap.get(activeKey);

      if (newData !== undefined) {
        cacheMap.set(activeKey, {
          data: newData,
          timestamp: Date.now(),
        });
        // PERF-001: bounded LRU eviction
        if (cacheMap.size > MAX_CACHE_SIZE) {
          const keys = Array.from(cacheMap.keys());
          const removeCount = Math.max(1, Math.ceil(keys.length / 10));
          for (let i = 0; i < removeCount; i++) {
            cacheMap.delete(keys[i]);
          }
        }
        if (set) {
          set.forEach((refresh) => refresh(newData));
        }
        return;
      }

      cacheMap.delete(activeKey);
      setLoading(true);
      try {
        const freshData = await api.get(path, { bypassCache: true });
        cacheMap.set(activeKey, {
          data: freshData,
          timestamp: Date.now(),
        });
        // PERF-001: bounded LRU eviction
        if (cacheMap.size > MAX_CACHE_SIZE) {
          const keys = Array.from(cacheMap.keys());
          const removeCount = Math.max(1, Math.ceil(keys.length / 10));
          for (let i = 0; i < removeCount; i++) {
            cacheMap.delete(keys[i]);
          }
        }
        if (set) {
          set.forEach((refresh) => refresh(freshData));
        }
        setError(null);
      } catch (err) {
        setError(err.message || "Failed to refresh data");
      } finally {
        setLoading(false);
      }
    },
    [path]
  );

  return { data, loading, error, mutate };
}
