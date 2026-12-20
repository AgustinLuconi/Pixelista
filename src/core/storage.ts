// Autoguardado del diseño actual en el navegador (IndexedDB). Si no está disponible, no pasa nada.
import type { DesignData } from './types';

const DB = 'pixelista';
const STORE = 'designs';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) return reject(new Error('sin IndexedDB'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export async function saveDesign(data: DesignData, key = 'current'): Promise<boolean> {
  try {
    const db = await open();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put({ data, savedAt: Date.now() }, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return true;
  } catch {
    return false;
  }
}

export async function loadDesign(key = 'current'): Promise<DesignData | null> {
  try {
    const db = await open();
    const v = await new Promise<{ data?: DesignData } | undefined>((resolve, reject) => {
      const r = db.transaction(STORE).objectStore(STORE).get(key);
      r.onsuccess = () => resolve(r.result as { data?: DesignData } | undefined);
      r.onerror = () => reject(r.error);
    });
    db.close();
    return v?.data ?? null;
  } catch {
    return null;
  }
}
