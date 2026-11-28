import { useSyncExternalStore } from "react";

// A minimal History API router. Meru has six fixed routes and no parameters, so a library is not needed.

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

/** Goes to an app path, adding a history entry. Does nothing if already there. */
export function navigate(path: string): void {
  if (getSnapshot() === path) return;
  window.history.pushState(null, "", toHref(path));
  for (const listener of listeners) listener();
}
