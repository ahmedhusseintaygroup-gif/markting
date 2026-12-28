export type MediaFolder = 'slots' | 'reports' | 'inspections' | 'artworks' | 'general';

export interface OfflineMediaTarget {
  kind: 'slot_photo' | 'slot_gallery' | 'report_photo' | 'inspection_item_photo' | 'category_photo' | 'booking_artwork';
  entityId: string;
  subId?: string;
}

export interface QueuedOfflineMediaItem {
  id: string;
  blob: Blob;
  folder: MediaFolder;
  fileName: string;
  createdAt: number;
  targets: OfflineMediaTarget[];
}

const DB_NAME = 'tay_offline_media_db';
const DB_VERSION = 1;
const STORE_NAME = 'pending_uploads';
export const PENDING_MEDIA_PREFIX = 'pending://';

// ذاكرة مؤقتة لعرض الصور المحفوظة محلياً فوراً عبر ObjectURL دون Base64
const pendingObjectUrlCache = new Map<string, string>();
const queueListeners = new Set<(queueId: string, uploadedUrl: string) => void>();

export const isBase64DataUrl = (val?: string | null): boolean => {
  return typeof val === 'string' && val.trim().toLowerCase().startsWith('data:image');
};

export const isPendingMediaRef = (val?: string | null): boolean => {
  return typeof val === 'string' && val.trim().startsWith(PENDING_MEDIA_PREFIX);
};

export const extractPendingQueueId = (val: string): string => {
  return val.trim().slice(PENDING_MEDIA_PREFIX.length);
};

/**
 * تنظيف أي رابط قبل إرساله لقاعدة البيانات لمنع تخزين Base64 data:image مطلقاً
 */
export const sanitizeMediaUrlForDb = (
  val?: string | null,
  fallback: string | null = 'facade'
): string | null => {
  if (!val || typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (!trimmed) return fallback;
  if (isBase64DataUrl(trimmed) || trimmed.startsWith('blob:')) {
    return fallback;
  }
  return trimmed;
};

export const sanitizeMediaListForDb = (list?: string[] | null): string[] => {
  if (!Array.isArray(list)) return [];
  return list
    .filter((u): u is string => typeof u === 'string' && u.trim().length > 0 && !isBase64DataUrl(u) && !u.startsWith('blob:'))
    .map(u => u.trim());
};

const openMediaDb = (): Promise<IDBDatabase | null> => {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
};

export const registerObjectUrlForPending = (queueId: string, blob: Blob): string => {
  const existing = pendingObjectUrlCache.get(queueId);
  if (existing) return existing;
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const objUrl = URL.createObjectURL(blob);
    pendingObjectUrlCache.set(queueId, objUrl);
    return objUrl;
  }
  return `${PENDING_MEDIA_PREFIX}${queueId}`;
};

export const getCachedPendingObjectUrl = (pendingRef: string): string | null => {
  if (!isPendingMediaRef(pendingRef)) return null;
  const qId = extractPendingQueueId(pendingRef);
  return pendingObjectUrlCache.get(qId) || null;
};

export const resolvePendingMediaFromIndexedDb = async (pendingRef: string): Promise<string | null> => {
  if (!isPendingMediaRef(pendingRef)) return null;
  const qId = extractPendingQueueId(pendingRef);
  const cached = pendingObjectUrlCache.get(qId);
  if (cached) return cached;

  const db = await openMediaDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(qId);
      req.onsuccess = () => {
        const rec = req.result as QueuedOfflineMediaItem | undefined;
        if (rec?.blob) {
          resolve(registerObjectUrlForPending(qId, rec.blob));
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
};

export const enqueueOfflineMedia = async (
  blob: Blob,
  folder: MediaFolder,
  fileName: string
): Promise<{ pendingRef: string; previewUrl: string; queueId: string }> => {
  const queueId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const previewUrl = registerObjectUrlForPending(queueId, blob);
  const pendingRef = `${PENDING_MEDIA_PREFIX}${queueId}`;

  const item: QueuedOfflineMediaItem = {
    id: queueId,
    blob,
    folder,
    fileName,
    createdAt: Date.now(),
    targets: []
  };

  const db = await openMediaDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(item);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  return { pendingRef, previewUrl, queueId };
};

export const attachTargetToOfflineMedia = async (
  pendingRef: string,
  target: OfflineMediaTarget
): Promise<void> => {
  if (!isPendingMediaRef(pendingRef)) return;
  const qId = extractPendingQueueId(pendingRef);
  const db = await openMediaDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(qId);
      getReq.onsuccess = () => {
        const item = getReq.result as QueuedOfflineMediaItem | undefined;
        if (!item) {
          resolve();
          return;
        }
        const already = item.targets.some(
          t => t.kind === target.kind && t.entityId === target.entityId && t.subId === target.subId
        );
        if (!already) {
          item.targets.push(target);
          store.put(item);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
};

export const listQueuedOfflineMedia = async (): Promise<QueuedOfflineMediaItem[]> => {
  const db = await openMediaDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
};

export const removeQueuedOfflineMedia = async (queueId: string): Promise<void> => {
  const cachedObj = pendingObjectUrlCache.get(queueId);
  if (cachedObj && typeof URL !== 'undefined') {
    try {
      URL.revokeObjectURL(cachedObj);
    } catch {
      // ignore
    }
    pendingObjectUrlCache.delete(queueId);
  }
  const db = await openMediaDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(queueId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
};

export const subscribeOfflineMediaFlushed = (
  listener: (queueId: string, uploadedUrl: string) => void
): (() => void) => {
  queueListeners.add(listener);
  return () => {
    queueListeners.delete(listener);
  };
};

export const notifyOfflineMediaFlushed = (queueId: string, uploadedUrl: string): void => {
  queueListeners.forEach(fn => {
    try {
      fn(queueId, uploadedUrl);
    } catch {
      // ignore listener errors
    }
  });
};
