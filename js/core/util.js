// Utilidades compartidas, sin dependencias.
export const $ = (sel, root = document) => root.querySelector(sel);

/** Crea un elemento: el('button', {class:'btn', onclick}, 'Texto', otroNodo) */
export function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'html') n.innerHTML = v; // solo para HTML propio (íconos), nunca datos de usuario
    else if (k === 'style' && typeof v === 'object') Object.assign(n.style, v);
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else if (k in n && typeof v !== 'string') n[k] = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) n.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return n;
}

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const uid = (p = 'o') => p + Math.random().toString(36).slice(2, 9);

export function debounce(fn, ms = 200) {
  let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

export function readFileAsDataURL(file) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(file); });
}

export function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('No se pudo cargar la imagen')); i.src = src; });
}

/** Lee un archivo de imagen y lo achica si supera maxSide px. Devuelve dataURL. */
export async function fileToDataURL(file, maxSide = 4096) {
  const url = await readFileAsDataURL(file);
  const img = await loadImage(url);
  const s = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  if (s >= 1) return url;
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL(file.type === 'image/png' || file.type === 'image/webp' ? 'image/png' : 'image/jpeg', 0.92);
}

/** Copia un HTMLImageElement / canvas a un canvas nuevo del mismo tamaño. */
export function toCanvas(src, w, h) {
  const c = document.createElement('canvas');
  c.width = w ?? (src.naturalWidth || src.width); c.height = h ?? (src.naturalHeight || src.height);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return c;
}

export function canvasToBlob(canvas, type = 'image/png', quality) {
  return new Promise((res, rej) => canvas.toBlob(b => b ? res(b) : rej(new Error('No se pudo exportar')), type, quality));
}

export const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
