/**
 * Central registry for client-side cache stores.
 * Each cache module registers a clearer; logout and session changes purge all stores.
 */
const clearHandlers = new Set();

export function registerCacheClearer(clearer) {
  if (typeof clearer === "function") {
    clearHandlers.add(clearer);
  }
  return () => clearHandlers.delete(clearer);
}

export function clearAllClientCaches() {
  for (const clearer of clearHandlers) {
    try {
      clearer();
    } catch (err) {
      console.error("[cache] Failed to clear cache store:", err);
    }
  }

  // Purge persisted firebase.js cache entries for every user scope.
  try {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith("cache_")) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((key) => localStorage.removeItem(key));
  } catch (err) {
    console.error("[cache] Failed to purge localStorage cache:", err);
  }
}
