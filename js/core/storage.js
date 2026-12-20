// Autoguardado del diseño actual en el navegador (IndexedDB). Si no está disponible, no pasa nada.
const DB = 'pixelista', STORE = 'designs';

function open() {
  return new Promise((res, rej) => {
    if (!('indexedDB' in window)) return rej(new Error('sin IndexedDB'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}

export async function saveDesign(data, key = 'current') {
  try {
    const db = await open();
    await new Promise((res, rej) => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put({ data, savedAt: Date.now() }, key); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
    db.close(); return true;
  } catch { return false; }
}

export async function loadDesign(key = 'current') {
  try {
    const db = await open();
    const v = await new Promise((res, rej) => { const r = db.transaction(STORE).objectStore(STORE).get(key); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    db.close(); return v?.data || null;
  } catch { return null; }
}
