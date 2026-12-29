const DB_NAME = 'resq_user_offline';
const DB_VERSION = 1;
const STORE_NAME = 'active_emergency_cache';
const CACHE_TTL_MS = 4 * 60 * 60 * 1000;

export interface CachedEmergencyState {
  key: 'active_sos' | 'medical_id';
  data: Record<string, unknown>;
  cachedAt: number;
  expiresAt: number;
}

const openDb = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });

export const cacheUserRecord = async (
  key: 'active_sos' | 'medical_id',
  data: Record<string, unknown>,
): Promise<void> => {
  const now = Date.now();
  const entry: CachedEmergencyState = {
    key,
    data,
    cachedAt: now,
    expiresAt: now + CACHE_TTL_MS,
  };
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage quota / private mode failures
  }
};

export const getCachedUserRecord = async (
  key: 'active_sos' | 'medical_id',
): Promise<CachedEmergencyState | null> => {
  try {
    const db = await openDb();
    const record = await new Promise<CachedEmergencyState | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result as CachedEmergencyState | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!record || record.expiresAt <= Date.now()) {
      await clearCachedUserRecord(key);
      return null;
    }
    return record;
  } catch {
    return null;
  }
};

export const clearCachedUserRecord = async (key: 'active_sos' | 'medical_id'): Promise<void> => {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
};
