// Puente entre la lógica pura (chain.ts) y Fabric: crea los filtros, elige el motor (WebGL o 2D),
// aplica el recorte y dibuja las vistas previas.
//
// Viñeta: se hace con el filtro nativo BlendImage (modo 'multiply') y un degradado radial chico (256 px)
// generado acá. Es una clase propia de Fabric, así que el historial y el autoguardado la recuperan sin
// este módulo. El degradado se centra en el recorte actual, para que la viñeta quede bien aunque la foto
// esté recortada.
import * as fabric from 'fabric';
import type { FabricImage } from 'fabric';
import { editor, isImage } from '@/core/editor';
import type { PxObject } from '@/core/types';
import { createCanvas, ctx2d } from '@/core/util';
import { buildFilterSpecs, cropRect, type FilterSpec, type Rect } from './chain';
import { ADJ_DEFAULT, readState, writeState, type CropBox, type FilterState } from './state';

export type Img = FabricImage & PxObject;
type AnyFilter = fabric.filters.BaseFilter<string, Record<string, unknown>>;

interface Geo {
  w: number;
  h: number;
  crop: Rect;
}

// ---------- viñeta (degradado para BlendImage) ----------
const vigCache = new Map<string, FabricImage>();

/** w,h: tamaño original; crop en px del original; s: 0..1. */
function vignetteImage({ w, h, crop }: Geo, s: number): FabricImage {
  const long = 256;
  const gw = w >= h ? long : Math.max(8, Math.round((long * w) / h));
  const gh = h >= w ? long : Math.max(8, Math.round((long * h) / w));
  const fx = gw / w;
  const fy = gh / h;
  const cx = (crop.x + crop.w / 2) * fx;
  const cy = (crop.y + crop.h / 2) * fy;
  const rx = Math.max(1, (crop.w / 2) * fx);
  const ry = Math.max(1, (crop.h / 2) * fy);
  const key = [gw, gh, cx, cy, rx, ry].map(Math.round).join('_') + '_' + Math.round(s * 100);
  const cached = vigCache.get(key);
  if (cached) return cached;
  const c = createCanvas(gw, gh);
  const g = ctx2d(c);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, gw, gh);
  g.translate(cx, cy);
  g.scale(rx, ry);
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1.45);
  const edge = Math.round(255 * (1 - s * 0.88));
  const mid = Math.round((255 + edge) / 2);
  grad.addColorStop(0, '#fff');
  grad.addColorStop(0.38, '#fff');
  grad.addColorStop(0.7, `rgb(${mid},${mid},${mid})`);
  grad.addColorStop(1, `rgb(${edge},${edge},${edge})`);
  g.fillStyle = grad;
  g.fillRect((-gw / rx) * 2 - 2, (-gh / ry) * 2 - 2, (gw / rx) * 4 + 4, (gh / ry) * 4 + 4);
  const img = new fabric.FabricImage(c);
  vigCache.set(key, img);
  if (vigCache.size > 24) {
    // liberamos el más viejo (y su textura en WebGL)
    const first = vigCache.entries().next().value;
    if (first) {
      vigCache.delete(first[0]);
      const backend = fabric.getFilterBackend(false);
      if (backend instanceof fabric.WebGLFilterBackend) backend.evictCachesForKey(first[1].cacheKey);
    }
  }
  return img;
}

/** Convierte una descripción de filtro en un filtro de Fabric. */
function toFabric(spec: FilterSpec, geo: Geo | null): AnyFilter | null {
  const F = fabric.filters;
  let f: unknown;
  switch (spec.type) {
    case 'ColorMatrix':
      f = new F.ColorMatrix({ matrix: spec.matrix });
      break;
    case 'Vibrance':
      f = new F.Vibrance({ vibrance: spec.vibrance });
      break;
    case 'Convolute':
      f = new F.Convolute({ matrix: spec.matrix });
      break;
    case 'Blur':
      f = new F.Blur({ blur: spec.blur });
      break;
    case 'Noise':
      f = new F.Noise({ noise: spec.noise });
      break;
    case 'Vignette':
      if (!geo) return null;
      f = new F.BlendImage({ image: vignetteImage(geo, spec.strength), mode: 'multiply' });
      break;
  }
  return f as AnyFilter;
}

export function buildFabricFilters(st: FilterState, geo: Geo | null, opts?: { presetOnly?: boolean }) {
  return buildFilterSpecs(st, opts)
    .map((s) => toFabric(s, geo))
    .filter((f): f is AnyFilter => f !== null);
}

// ---------- tamaño y motor ----------
/** Tamaño del bitmap original de una imagen de Fabric. */
export function origSize(img: FabricImage): { w: number; h: number } {
  const e = (img._originalElement ?? img.getElement()) as HTMLImageElement | HTMLCanvasElement | undefined;
  const w = e instanceof HTMLImageElement ? e.naturalWidth : e?.width;
  const h = e instanceof HTMLImageElement ? e.naturalHeight : e?.height;
  return { w: w || img.width, h: h || img.height };
}

const geoOf = (img: FabricImage): Geo => {
  const { w, h } = origSize(img);
  return { w, h, crop: { x: img.cropX || 0, y: img.cropY || 0, w: img.width, h: img.height } };
};

let c2d: fabric.Canvas2dFilterBackend | null = null;

/** Corre fn con el backend 2D de Fabric y después restaura el que estaba. */
function with2d<T>(fn: () => T): T {
  const prev = fabric.getFilterBackend();
  fabric.setFilterBackend((c2d ??= new fabric.Canvas2dFilterBackend()));
  try {
    return fn();
  } finally {
    fabric.setFilterBackend(prev);
  }
}

// ¿WebGL es lento? (p. ej. sin placa de video: WebGL emulado por software tarda ~300 ms por pasada).
let glSlow: boolean | null = null;
function isGLSlow(): boolean {
  if (glSlow !== null) return glSlow;
  glSlow = false;
  try {
    if (!(fabric.getFilterBackend() instanceof fabric.WebGLFilterBackend)) return glSlow;
    const probe = new fabric.FabricImage(createCanvas(64, 64));
    probe.filters = [
      new fabric.filters.ColorMatrix({
        matrix: [1.1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0],
      }) as unknown as AnyFilter,
    ];
    probe.applyFilters(); // la primera compila el shader
    const t = performance.now();
    probe.applyFilters();
    glSlow = performance.now() - t > 40;
    probe.dispose();
  } catch {
    glSlow = true;
  }
  return glSlow;
}

function maxTexture(backend: fabric.WebGLFilterBackend): number {
  return backend.tileSize || fabric.config.textureSize;
}

/**
 * Aplica los filtros de una imagen eligiendo el motor:
 * WebGL normalmente; 2D si la imagen supera el tamaño de textura, si WebGL falla, o si WebGL es lento
 * (salvo desenfoque en imágenes grandes, donde aun así conviene WebGL).
 */
export function applyFiltersSafe(img: FabricImage): void {
  const backend = fabric.getFilterBackend();
  if (!(backend instanceof fabric.WebGLFilterBackend)) {
    img.applyFilters();
    return;
  }
  const { w, h } = origSize(img);
  const tooBig = Math.max(w, h) > maxTexture(backend);
  const heavyBlur = img.filters.some((f) => f.type === 'Blur') && w * h > 1e6;
  if (tooBig || (isGLSlow() && !heavyBlur)) {
    with2d(() => img.applyFilters());
    return;
  }
  try {
    img.applyFilters();
  } catch (e) {
    console.warn('Filtro WebGL falló, uso 2D', e);
    with2d(() => img.applyFilters());
  }
}

/** Reconstruye y aplica los filtros de una imagen a partir de su erData. */
export function rebuild(img: Img): void {
  img.filters = buildFabricFilters(readState(img.erData), geoOf(img));
  applyFiltersSafe(img);
  img.set('dirty', true);
}

/** Aplica el recorte manteniendo el centro de la imagen en su lugar. */
export function applyCrop(img: FabricImage, cb: CropBox): void {
  const { w, h } = origSize(img);
  const c = cropRect(w, h, cb);
  const center = img.getCenterPoint();
  img.set({ cropX: c.x, cropY: c.y, width: c.w, height: c.h, dirty: true });
  img.setPositionByOrigin(center, 'center', 'center');
  img.setCoords();
}

/** Guarda el estado en la imagen y vuelve a aplicar los filtros (y el recorte si se pide). */
export function pushState(img: Img, st: FilterState, { commit = false, crop = false } = {}): void {
  if (!img.canvas) return;
  img.erData = writeState(img.erData, st);
  if (crop) applyCrop(img, st.cropBox);
  try {
    rebuild(img);
  } catch (e) {
    console.error(e);
    editor.toast('No se pudo aplicar el ajuste', 'err');
  }
  editor.canvas.requestRenderAll();
  if (commit) editor.commit();
}

/**
 * Muestra la foto sin filtros (para comparar) sin tocar img.filters: el diseño guardado y el historial
 * no cambian aunque se guarden mientras tanto. Devuelve la función que vuelve a mostrar los filtros.
 */
export function showOriginal(img: FabricImage): () => void {
  const filtered = img._element;
  img._element = img._originalElement;
  img.set('dirty', true);
  img.canvas?.requestRenderAll();
  return () => {
    // si mientras tanto se volvieron a aplicar filtros, ya está bien
    if (img._element === img._originalElement) img._element = filtered;
    img.set('dirty', true);
    img.canvas?.requestRenderAll();
  };
}

/** Aplica filtro, intensidad y ajustes a todas las imágenes del diseño (cada una conserva su recorte). */
export function applyToAll(st: FilterState): number {
  const imgs = editor.canvas.getObjects().filter(isImage);
  editor.batch(() => {
    for (const o of imgs) {
      const own = readState(o.erData);
      o.erData = writeState(o.erData, {
        ...own,
        adjust: { ...st.adjust },
        preset: st.preset,
        amount: st.amount,
      });
      try {
        rebuild(o);
      } catch (e) {
        console.error(e);
      }
    }
  });
  editor.canvas.requestRenderAll();
  editor.commit();
  return imgs.length;
}

// ---------- vistas previas ----------
export const THUMB = 96;

/** Clave que cambia cuando cambia lo que muestran las vistas previas (bitmap o recorte). */
export function thumbsKey(img: FabricImage): string {
  const src = img._originalElement as HTMLImageElement | HTMLCanvasElement | undefined;
  const len = src instanceof HTMLImageElement ? src.src.length : (src?.width ?? 0);
  return [img.cacheKey, len, img.cropX, img.cropY, img.width, img.height].join('|');
}

/** Dibuja la vista previa de cada filtro (sobre una copia chica de la imagen, con su recorte). */
export function drawThumbs(img: FabricImage, targets: { id: string; canvas: HTMLCanvasElement }[]): void {
  const src = img._originalElement as CanvasImageSource | undefined;
  if (!src) return;
  const T = THUMB;
  const s = Math.max(T / img.width, T / img.height);
  const tw = Math.max(1, Math.round(img.width * s));
  const th = Math.max(1, Math.round(img.height * s));
  const base = createCanvas(T, T);
  try {
    ctx2d(base).drawImage(
      src,
      img.cropX || 0,
      img.cropY || 0,
      img.width,
      img.height,
      (T - tw) / 2,
      (T - th) / 2,
      tw,
      th,
    );
  } catch {
    return;
  }
  const thumb = new fabric.FabricImage(base);
  const geo: Geo = { w: T, h: T, crop: { x: 0, y: 0, w: T, h: T } };
  for (const { id, canvas } of targets) {
    const ctx = ctx2d(canvas);
    try {
      thumb.filters = buildFabricFilters(
        { ...readState(null), adjust: { ...ADJ_DEFAULT }, preset: id, amount: 100 },
        geo,
        {
          presetOnly: true,
        },
      );
      with2d(() => thumb.applyFilters());
      ctx.clearRect(0, 0, T, T);
      ctx.drawImage(thumb.getElement() as CanvasImageSource, 0, 0, T, T);
    } catch (e) {
      console.warn('Vista previa', e);
      ctx.drawImage(base, 0, 0);
    }
  }
}

// ---------- imágenes más grandes que la textura ----------
// Al cargar o deshacer, Fabric vuelve a aplicar los filtros con WebGL. Las imágenes más grandes que la
// textura de WebGL saldrían mal: se las vuelve a filtrar en 2D.
function fixOversize(): void {
  if (!editor.mounted) return;
  const backend = fabric.getFilterBackend(false);
  if (!(backend instanceof fabric.WebGLFilterBackend)) return;
  let n = 0;
  for (const o of editor.canvas.getObjects()) {
    if (!isImage(o) || !o.filters.length) continue;
    const { w, h } = origSize(o);
    if (Math.max(w, h) > maxTexture(backend)) {
      try {
        with2d(() => o.applyFilters());
        n++;
      } catch (e) {
        console.warn(e);
      }
    }
  }
  if (n) editor.canvas.requestRenderAll();
}

let watching = false;
/** Se registra una sola vez (al importar la herramienta, antes de abrir el panel). */
export function watchOversize(): void {
  if (watching) return;
  watching = true;
  editor.on('change', (d) => {
    const reason = (d as { reason?: string } | null)?.reason;
    if (reason === 'history' || reason === 'load') fixOversize();
  });
  setTimeout(fixOversize, 0);
}
