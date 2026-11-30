// ─── Local Storage & IndexedDB Persistence ────────────────────────────────────
// Keeps 100% of data on-device:
// 1. IndexedDB ("anagnosi-db" / "documents") caches recently opened files so
//    users can reopen local or web documents in one click without re-uploading.
// 2. localStorage ("anagnosi-reading-positions") persists scroll & TTS progress
//    keyed by content fingerprint, so even large (>25 MB) or URL-opened files
//    resume where the user left off.

import type { SupportedFormat } from "../shared/fileTypes";

const DB_NAME = "anagnosi-db";
const DB_VERSION = 1;
const STORE_NAME = "documents";

const POSITIONS_KEY = "anagnosi-reading-positions";
const ANNOTATIONS_KEY = "anagnosi-annotations";
const SESSION_ACTIVE_DOC_KEY = "anagnosi-active-doc-id";

const MAX_RECENT_DOCS = 8;
const MAX_STORED_POSITIONS = 30;
const MAX_STORED_ANNOTATIONS = 40;
const MAX_CACHED_FILE_BYTES = 25 * 1024 * 1024; // 25 MB per cached file

export type HighlightColor = "yellow" | "green" | "blue" | "pink";

export interface BookmarkItem {
  id: string;
  label: string;
  scrollRatio: number;
  createdAt: number;
}

export interface HighlightItem {
  id: string;
  text: string;
  color: HighlightColor;
  note?: string;
  occurrence: number;
  createdAt: number;
}

export interface DocAnnotations {
  bookmarks: BookmarkItem[];
  highlights: HighlightItem[];
  updatedAt: number;
}

export interface ReadingPosition {
  scrollRatio: number;
  scrollTop: number;
  ttsBlockIndex: number;
  ttsTotalBlocks: number;
  updatedAt: number;
}

export interface RecentDocumentRecord {
  id: string;
  name: string;
  size: number;
  format: SupportedFormat;
  buffer: ArrayBuffer;
  lastOpened: number;
  scrollRatio: number;
  scrollTop: number;
  ttsBlockIndex: number;
  ttsTotalBlocks: number;
  wordCount: number;
  readingTime: number;
}

export type RecentDocumentSummary = Omit<RecentDocumentRecord, "buffer">;

// ─── Document Fingerprinting ──────────────────────────────────────────────────

function fnv1aHex(bytes: Uint8Array): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  const step = Math.max(1, Math.floor(bytes.length / 65536));
  for (let i = 0; i < bytes.length; i += step) {
    h1 ^= bytes[i];
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= bytes[bytes.length - 1 - i];
    h2 = Math.imul(h2, 0x01000193);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, "0") +
    (h2 >>> 0).toString(16).padStart(8, "0") +
    "-" +
    bytes.length.toString(16)
  );
}

/** Computes a deterministic content ID for an ArrayBuffer. */
export async function computeDocId(buffer: ArrayBuffer): Promise<string> {
  try {
    if (typeof crypto !== "undefined" && crypto.subtle?.digest) {
      const digest = await crypto.subtle.digest("SHA-256", buffer);
      const bytes = new Uint8Array(digest);
      let hex = "";
      for (let i = 0; i < bytes.length; i++) {
        hex += bytes[i].toString(16).padStart(2, "0");
      }
      return hex;
    }
  } catch {
    // Fall through to deterministic hash if SubtleCrypto is unavailable
  }
  return fnv1aHex(new Uint8Array(buffer));
}

// ─── Session Active Document ──────────────────────────────────────────────────

export function setActiveSessionDocId(docId: string | null) {
  try {
    if (docId) {
      sessionStorage.setItem(SESSION_ACTIVE_DOC_KEY, docId);
    } else {
      sessionStorage.removeItem(SESSION_ACTIVE_DOC_KEY);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function getActiveSessionDocId(): string | null {
  try {
    return sessionStorage.getItem(SESSION_ACTIVE_DOC_KEY);
  } catch {
    return null;
  }
}

// ─── Reading Positions (localStorage) ─────────────────────────────────────────

function readPositionsMap(): Record<string, ReadingPosition> {
  try {
    const raw = localStorage.getItem(POSITIONS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writePositionsMap(map: Record<string, ReadingPosition>) {
  try {
    const entries = Object.entries(map);
    if (entries.length > MAX_STORED_POSITIONS) {
      entries.sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0));
      const trimmed: Record<string, ReadingPosition> = {};
      for (const [k, v] of entries.slice(0, MAX_STORED_POSITIONS)) {
        trimmed[k] = v;
      }
      localStorage.setItem(POSITIONS_KEY, JSON.stringify(trimmed));
      return;
    }
    localStorage.setItem(POSITIONS_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota / private-browsing errors
  }
}

export function getReadingPosition(docId: string): ReadingPosition | null {
  const map = readPositionsMap();
  return map[docId] ?? null;
}

export function saveReadingPosition(
  docId: string,
  partial: Partial<Omit<ReadingPosition, "updatedAt">>,
) {
  if (!docId) return;
  const map = readPositionsMap();
  const prev: ReadingPosition = map[docId] ?? {
    scrollRatio: 0,
    scrollTop: 0,
    ttsBlockIndex: -1,
    ttsTotalBlocks: 0,
    updatedAt: Date.now(),
  };

  const next: ReadingPosition = {
    scrollRatio:
      partial.scrollRatio !== undefined ? partial.scrollRatio : prev.scrollRatio,
    scrollTop:
      partial.scrollTop !== undefined ? partial.scrollTop : prev.scrollTop,
    ttsBlockIndex:
      partial.ttsBlockIndex !== undefined
        ? partial.ttsBlockIndex
        : prev.ttsBlockIndex,
    ttsTotalBlocks:
      partial.ttsTotalBlocks !== undefined
        ? partial.ttsTotalBlocks
        : prev.ttsTotalBlocks,
    updatedAt: Date.now(),
  };

  map[docId] = next;
  writePositionsMap(map);

  // Keep cached IndexedDB metadata in sync (best-effort, non-blocking)
  void updateIndexedDbPosition(docId, next);
}

// ─── Bookmarks & Highlights (localStorage) ──────────────────────────────────

function readAnnotationsMap(): Record<string, DocAnnotations> {
  try {
    const raw = localStorage.getItem(ANNOTATIONS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeAnnotationsMap(map: Record<string, DocAnnotations>) {
  try {
    const entries = Object.entries(map);
    if (entries.length > MAX_STORED_ANNOTATIONS) {
      entries.sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0));
      const trimmed: Record<string, DocAnnotations> = {};
      for (const [k, v] of entries.slice(0, MAX_STORED_ANNOTATIONS)) {
        trimmed[k] = v;
      }
      localStorage.setItem(ANNOTATIONS_KEY, JSON.stringify(trimmed));
      return;
    }
    localStorage.setItem(ANNOTATIONS_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}

export function getDocAnnotations(docId: string): DocAnnotations {
  if (!docId) return { bookmarks: [], highlights: [], updatedAt: 0 };
  const map = readAnnotationsMap();
  return (
    map[docId] ?? {
      bookmarks: [],
      highlights: [],
      updatedAt: 0,
    }
  );
}

export function addBookmark(docId: string, item: BookmarkItem) {
  if (!docId) return;
  const map = readAnnotationsMap();
  const current = getDocAnnotations(docId);
  current.bookmarks.unshift(item);
  current.updatedAt = Date.now();
  map[docId] = current;
  writeAnnotationsMap(map);
}

export function removeBookmark(docId: string, id: string) {
  if (!docId) return;
  const map = readAnnotationsMap();
  const current = getDocAnnotations(docId);
  current.bookmarks = current.bookmarks.filter((b) => b.id !== id);
  current.updatedAt = Date.now();
  map[docId] = current;
  writeAnnotationsMap(map);
}

export function addHighlight(docId: string, item: HighlightItem) {
  if (!docId) return;
  const map = readAnnotationsMap();
  const current = getDocAnnotations(docId);
  current.highlights.push(item);
  current.updatedAt = Date.now();
  map[docId] = current;
  writeAnnotationsMap(map);
}

export function removeHighlight(docId: string, id: string) {
  if (!docId) return;
  const map = readAnnotationsMap();
  const current = getDocAnnotations(docId);
  current.highlights = current.highlights.filter((h) => h.id !== id);
  current.updatedAt = Date.now();
  map[docId] = current;
  writeAnnotationsMap(map);
}

// ─── IndexedDB Recent Documents ───────────────────────────────────────────────

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);

  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
          store.createIndex("lastOpened", "lastOpened", { unique: false });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function updateIndexedDbPosition(docId: string, pos: ReadingPosition) {
  const db = await openDatabase();
  if (!db) return;

  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(docId);

      getReq.onsuccess = () => {
        const record = getReq.result as RecentDocumentRecord | undefined;
        if (record) {
          record.scrollRatio = pos.scrollRatio;
          record.scrollTop = pos.scrollTop;
          record.ttsBlockIndex = pos.ttsBlockIndex;
          record.ttsTotalBlocks = pos.ttsTotalBlocks;
          record.lastOpened = pos.updatedAt;
          store.put(record);
        }
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Ignore background sync failures
  } finally {
    db.close();
  }
}

export async function saveRecentDocument(entry: {
  id: string;
  name: string;
  size: number;
  format: SupportedFormat;
  buffer: ArrayBuffer;
  wordCount: number;
  readingTime: number;
}): Promise<void> {
  if (entry.buffer.byteLength > MAX_CACHED_FILE_BYTES) {
    // File too large to cache binary in IndexedDB; still keep position entry
    saveReadingPosition(entry.id, {});
    return;
  }

  const db = await openDatabase();
  if (!db) return;

  const existingPos = getReadingPosition(entry.id);

  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);

      const getReq = store.get(entry.id);
      getReq.onsuccess = () => {
        const existing = getReq.result as RecentDocumentRecord | undefined;
        // Clone buffer in case caller detaches or transfers it
        const bufferCopy = entry.buffer.slice(0);
        const record: RecentDocumentRecord = {
          id: entry.id,
          name: entry.name,
          size: entry.size,
          format: entry.format,
          buffer: bufferCopy,
          lastOpened: Date.now(),
          scrollRatio: existingPos?.scrollRatio ?? existing?.scrollRatio ?? 0,
          scrollTop: existingPos?.scrollTop ?? existing?.scrollTop ?? 0,
          ttsBlockIndex:
            existingPos?.ttsBlockIndex ?? existing?.ttsBlockIndex ?? -1,
          ttsTotalBlocks:
            existingPos?.ttsTotalBlocks ?? existing?.ttsTotalBlocks ?? 0,
          wordCount: entry.wordCount,
          readingTime: entry.readingTime,
        };
        store.put(record);
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });

    await pruneOldDocuments(db);
  } catch {
    // Ignore quota errors
  } finally {
    db.close();
  }
}

async function pruneOldDocuments(db: IDBDatabase): Promise<void> {
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const summaries: Array<{ id: string; lastOpened: number }> = [];

      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          const val = cursor.value as RecentDocumentRecord;
          summaries.push({ id: val.id, lastOpened: val.lastOpened || 0 });
          cursor.continue();
        } else {
          if (summaries.length > MAX_RECENT_DOCS) {
            summaries.sort((a, b) => b.lastOpened - a.lastOpened);
            for (const old of summaries.slice(MAX_RECENT_DOCS)) {
              store.delete(old.id);
            }
          }
        }
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function listRecentDocuments(): Promise<RecentDocumentSummary[]> {
  const db = await openDatabase();
  if (!db) return [];

  try {
    return await new Promise<RecentDocumentSummary[]>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const list: RecentDocumentSummary[] = [];

      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          const r = cursor.value as RecentDocumentRecord;
          const pos = getReadingPosition(r.id);
          list.push({
            id: r.id,
            name: r.name,
            size: r.size,
            format: r.format,
            lastOpened: Math.max(r.lastOpened || 0, pos?.updatedAt || 0),
            scrollRatio: pos?.scrollRatio ?? r.scrollRatio ?? 0,
            scrollTop: pos?.scrollTop ?? r.scrollTop ?? 0,
            ttsBlockIndex: pos?.ttsBlockIndex ?? r.ttsBlockIndex ?? -1,
            ttsTotalBlocks: pos?.ttsTotalBlocks ?? r.ttsTotalBlocks ?? 0,
            wordCount: r.wordCount || 0,
            readingTime: r.readingTime || 1,
          });
          cursor.continue();
        } else {
          list.sort((a, b) => b.lastOpened - a.lastOpened);
          resolve(list);
        }
      };

      tx.onerror = () => resolve([]);
      tx.onabort = () => resolve([]);
    });
  } catch {
    return [];
  } finally {
    db.close();
  }
}

export async function getRecentDocument(
  id: string,
): Promise<RecentDocumentRecord | null> {
  const db = await openDatabase();
  if (!db) return null;

  try {
    return await new Promise<RecentDocumentRecord | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () =>
        resolve((req.result as RecentDocumentRecord | undefined) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  } finally {
    db.close();
  }
}

export async function deleteRecentDocument(id: string): Promise<void> {
  const map = readPositionsMap();
  if (id in map) {
    delete map[id];
    writePositionsMap(map);
  }

  const db = await openDatabase();
  if (!db) return;

  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Ignore errors
  } finally {
    db.close();
  }
}

export async function clearRecentDocuments(): Promise<void> {
  try {
    localStorage.removeItem(POSITIONS_KEY);
  } catch {
    // Ignore errors
  }

  const db = await openDatabase();
  if (!db) return;

  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Ignore errors
  } finally {
    db.close();
  }
}

// ─── Formatting Helpers ───────────────────────────────────────────────────────

export function formatRelativeTime(timestamp: number): string {
  if (!timestamp) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(timestamp).toLocaleDateString();
}
