const DB_NAME = 'cleardoc_pdf_library_v1';
const STORE_NAME = 'pdfs';
const DB_VERSION = 1;

const memoryStore = new Map<string, Blob>();

function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined' && typeof indexedDB.open === 'function';
}

function openLibraryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open PDF library store.'));
  });
}

export async function saveLibraryPdf(id: string, blob: Blob): Promise<void> {
  if (!id || !blob) return;
  memoryStore.set(id, blob);
  if (!isIndexedDbAvailable()) return;
  try {
    const db = await openLibraryDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(blob, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Keep in-memory fallback if IndexedDB quota or private mode rejects writes
  }
}

export async function getLibraryPdf(id: string): Promise<Blob | null> {
  if (!id) return null;
  const cached = memoryStore.get(id);
  if (cached) return cached;
  if (!isIndexedDbAvailable()) return null;
  try {
    const db = await openLibraryDb();
    const blob = await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result instanceof Blob ? req.result : null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (blob) memoryStore.set(id, blob);
    return blob;
  } catch {
    return null;
  }
}

export async function pruneLibraryPdfs(keepIds: string[]): Promise<void> {
  const keepSet = new Set(keepIds);
  for (const key of Array.from(memoryStore.keys())) {
    if (!keepSet.has(key)) memoryStore.delete(key);
  }
  if (!isIndexedDbAvailable()) return;
  try {
    const db = await openLibraryDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const keysReq = store.getAllKeys();
      keysReq.onsuccess = () => {
        for (const key of keysReq.result) {
          if (typeof key === 'string' && !keepSet.has(key)) {
            store.delete(key);
          }
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage cleanup errors gracefully
  }
}

export async function clearLibraryPdfs(): Promise<void> {
  memoryStore.clear();
  if (!isIndexedDbAvailable()) return;
  try {
    const db = await openLibraryDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage errors gracefully
  }
}
