import { useState, useEffect, useRef, useCallback } from "react";
import { api } from "../lib/api";

/**
 * useDataFetch - Clean data fetching hook with deduplication, caching,
 * AbortController lifecycle cleanup, retry resilience, and skeleton-ready states.
 */
export function useDataFetch(path, options = {}) {
  const [data, setData] = useState(options.initialData || null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const isMountedRef = useRef(true);
  // FUNC-010: Track the active request controller so it can be aborted on unmount/refetch.
  const abortControllerRef = useRef(null);

  const fetchData = useCallback(async (forceBypassCache = false) => {
    if (!path) return;

    // Cancel any in-flight request before starting a new one.
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    setError(null);

    try {
      const res = await api.get(path, {
        signal: controller.signal,
        bypassCache: forceBypassCache || options.bypassCache,
        ttl: options.ttl,
      });

      if (isMountedRef.current && !controller.signal.aborted) {
        setData(res);
        setLoading(false);
      }
    } catch (err) {
      if (err.name !== "AbortError" && isMountedRef.current) {
        setError(err);
        setLoading(false);
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  }, [path, options.bypassCache, options.ttl]);

  useEffect(() => {
    isMountedRef.current = true;
    fetchData();

    return () => {
      isMountedRef.current = false;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
    };
  }, [fetchData]);

  const refetch = useCallback(() => {
    return fetchData(true);
  }, [fetchData]);

  return { data, loading, error, refetch, setData };
}
