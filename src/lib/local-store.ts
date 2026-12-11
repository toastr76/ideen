/**
 * Kleiner, an localStorage gebundener Store für useSyncExternalStore.
 * Server-Snapshot ist immer der Fallback → keine Hydration-Mismatches.
 */
export interface LocalStore<T> {
  get: () => T;
  getServer: () => T;
  set: (next: T | ((prev: T) => T)) => void;
  subscribe: (listener: () => void) => () => void;
}

export function createLocalStore<T>(key: string, fallback: T): LocalStore<T> {
  let cache: { value: T } | null = null;
  const listeners = new Set<() => void>();

  const read = (): T => {
    if (cache) return cache.value;
    let value = fallback;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw !== null) value = JSON.parse(raw) as T;
    } catch {
      value = fallback;
    }
    cache = { value };
    return value;
  };

  return {
    get: read,
    getServer: () => fallback,
    set(next) {
      const value =
        typeof next === "function" ? (next as (prev: T) => T)(read()) : next;
      cache = { value };
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
      } catch {
        // Speicher voll / privat – Wert bleibt im Speicher erhalten.
      }
      listeners.forEach((l) => l());
    },
    subscribe(listener) {
      listeners.add(listener);
      const onStorage = (e: StorageEvent) => {
        if (e.key !== key) return;
        cache = null;
        listener();
      };
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(listener);
        window.removeEventListener("storage", onStorage);
      };
    },
  };
}
