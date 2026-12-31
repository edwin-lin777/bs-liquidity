import { useMemo, useSyncExternalStore } from "react";

export const WATCHLIST_KEY = "bs-liquidity.watchlist";
export const HINT_KEY = "bs-liquidity.hint-dismissed";

const CHANGED = "bs-liquidity-stored";

// Used only when the browser refuses localStorage, for example with storage blocked.
const memory = new Map<string, string>();

export function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return memory.get(key) ?? null;
  }
}

export function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    memory.set(key, value);
  }
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(onChange: () => void) {
  // "storage" fires when another tab saves, CHANGED when this tab does.
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGED, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGED, onChange);
  };
}

/** What the browser has saved under this key. `onServer` stands in until the page is live in the browser. */
export function useStored(key: string, onServer: string | null) {
  return useSyncExternalStore(
    subscribe,
    () => read(key),
    () => onServer,
  );
}

export function useStoredList(key: string) {
  const raw = useStored(key, null);
  return useMemo(() => {
    try {
      const list: unknown = JSON.parse(raw ?? "[]");
      return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
    } catch {
      return [];
    }
  }, [raw]);
}
