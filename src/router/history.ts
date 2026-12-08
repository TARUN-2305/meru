import { useSyncExternalStore } from "react";

// A minimal History API router. Meru has a few fixed routes and one query parameter (?run= on Compose), so a library
// is not needed.

/** The deploy base without a trailing slash: '' when the app is served from '/'. */
export const BASE = import.meta.env.BASE_URL.replace(/\/+$/, "");

/** Converts a browser pathname to an app path: base removed, no trailing slash, '/' for home. */
export function toAppPath(pathname: string, base: string = BASE): string {
  const withoutBase =
    base && (pathname === base || pathname.startsWith(`${base}/`))
      ? pathname.slice(base.length)
      : pathname;
  const trimmed = withoutBase.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

/** Converts an app path back to a browser href under the deploy base. */
export function toHref(path: string, base: string = BASE): string {
  return `${base}${path}`;
}

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("popstate", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("popstate", listener);
  };
}

function getSnapshot(): string {
  return toAppPath(window.location.pathname);
}

/** The current app path. Re-renders on navigate() and on back/forward. */
export function usePath(): string {
  return useSyncExternalStore(subscribe, getSnapshot, () => "/");
}

function getSearch(): string {
  return window.location.search;
}

/** A query parameter of the current URL, or null. Re-renders when it changes. */
export function useSearchParam(name: string): string | null {
  const search = useSyncExternalStore(subscribe, getSearch, () => "");
  return new URLSearchParams(search).get(name);
}

/**
 * Goes to an app path, which may carry a query ("/compose?run=…"). Adds a history entry unless `replace` is set.
 * Does nothing if already there.
 */
export function navigate(to: string, options: { replace?: boolean } = {}) {
  if (getSnapshot() + getSearch() === to) return;
  const href = toHref(to);
  if (options.replace) window.history.replaceState(null, "", href);
  else window.history.pushState(null, "", href);
  for (const listener of listeners) listener();
}
