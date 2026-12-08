// Saved runs in the browser's IndexedDB. They stay on this device and in this browser only; nothing is uploaded.
import type { SavedRun } from "./runs";

const DB_NAME = "meru";
const STORE = "runs";

let opening: Promise<IDBDatabase> | null = null;
const listeners = new Set<() => void>();

export function historyAvailable(): boolean {
  return typeof indexedDB !== "undefined";
}

function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      opening = null;
      reject(request.error ?? new Error("Couldn't open saved runs."));
    };
  });
  return opening;
}

async function transact<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = work(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(tx.error ?? new Error("Saved runs: failed."));
    tx.onabort = () => reject(tx.error ?? new Error("Saved runs: aborted."));
  });
}

/** Every saved run, newest first. */
export async function listRuns(): Promise<SavedRun[]> {
  const runs = await transact<SavedRun[]>("readonly", (s) => s.getAll());
  return runs.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export async function getRun(id: string): Promise<SavedRun | undefined> {
  return transact<SavedRun | undefined>("readonly", (s) => s.get(id));
}

export async function saveRun(run: SavedRun): Promise<void> {
  await transact("readwrite", (s) => s.put(run));
  // Ask the browser not to evict saved runs under storage pressure. Browsers may say no; that's fine.
  void navigator.storage?.persist?.().catch(() => false);
  notify();
}

export async function deleteRun(id: string): Promise<void> {
  await transact("readwrite", (s) => s.delete(id));
  notify();
}

export async function clearRuns(): Promise<void> {
  await transact("readwrite", (s) => s.clear());
  notify();
}

/** Called after any save or delete, so open screens can refresh. */
export function onRunsChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify() {
  for (const listener of listeners) listener();
}
