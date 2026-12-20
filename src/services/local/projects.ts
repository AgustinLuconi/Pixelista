// Proyectos guardados en el navegador con IndexedDB.
import type { DesignData } from '@/core/types';
import type { ProjectStore, ProjectSummary } from '../types';

interface Row {
  data: DesignData;
  name?: string;
  savedAt: number;
}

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

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export class IndexedDBProjectStore implements ProjectStore {
  async load(id: string): Promise<DesignData | null> {
    try {
      return ((await tx('readonly', (s) => s.get(id))) as Row | undefined)?.data ?? null;
    } catch {
      return null;
    }
  }

  async save(id: string, data: DesignData, name?: string): Promise<void> {
    const row: Row = { data, name, savedAt: Date.now() };
    await tx('readwrite', (s) => s.put(row, id));
  }

  async list(): Promise<ProjectSummary[]> {
    const db = await open();
    try {
      return await new Promise<ProjectSummary[]>((resolve, reject) => {
        const out: ProjectSummary[] = [];
        const req = db.transaction(STORE).objectStore(STORE).openCursor();
        req.onsuccess = () => {
          const c = req.result;
          if (!c) return resolve(out.sort((a, b) => b.updatedAt - a.updatedAt));
          const row = c.value as Row;
          out.push({ id: String(c.key), name: row.name ?? 'Sin título', updatedAt: row.savedAt });
          c.continue();
        };
        req.onerror = () => reject(req.error);
      });
    } finally {
      db.close();
    }
  }

  async remove(id: string): Promise<void> {
    await tx('readwrite', (s) => s.delete(id));
  }
}
