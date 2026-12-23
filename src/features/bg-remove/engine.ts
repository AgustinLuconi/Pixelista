// Lógica de "Quitar fondo" sobre el lienzo: recortar, recomponer con los ajustes, fondo nuevo,
// trazos de pincel y restaurar el original. El panel (Panel.tsx) solo llama a estas funciones.
import * as fabric from 'fabric';
import type { FabricImage, FabricObject, Path } from 'fabric';
import { editor, isImage } from '@/core/editor';
import type { PxObject } from '@/core/types';
import { createCanvas, ctx2d, loadImage, uid } from '@/core/util';
import { strokeToBitmap } from '@/features/eraser/mask';
import { fitSize } from '@/lib/ai/mask';
import { applyMask, blurImage, refineMask } from '@/lib/ai/segment';
import { services } from '@/services';
import {
  FILL_ROLE,
  WORK_SIDE,
  addBgStroke,
  clearCut,
  patchBgData,
  readBgData,
  refineOptions,
  startCut,
  type BgData,
  type Fill,
  type Refine,
} from './state';
import { drawStrokes, encodeStroke, type BgStroke, type BrushMode } from './strokes';

export type { BrushMode } from './strokes';
export type Img = FabricImage & PxObject;
type Progress = (fraction: number, label?: string) => void;

interface CacheEntry {
  /** Foto original a tamaño real. */
  src: HTMLCanvasElement;
  /** Máscara cruda del modelo, a tamaño de trabajo. */
  mask: HTMLCanvasElement;
  /** Huella de erData.originalSrc de la que salió src (cambia con el borrador; deshacer la vuelve atrás). */
  srcOf: string;
}

/** Huella barata de un dataURL largo. */
export const srcPrint = (url: string): string => `${url.length}:${url.slice(-64)}`;

/**
 * Caché por recorte (clave = erData.bgKey): foto y máscara del modelo. Sobrevive al cambiar de herramienta,
 * no a recargar (ahí se recalcula). Los ajustes y los trazos del pincel NO van acá: están en erData.
 */
const cache = new Map<string, CacheEntry>();

/**
 * erData que corresponde a lo que se ve, guardado antes de un cambio que todavía no se aplicó.
 * Si el recálculo falla (sin conexión, error del modelo) se vuelve a este estado.
 */
const lastGood = new WeakMap<Img, Record<string, unknown> | undefined>();
const remember = (img: Img) => {
  if (!lastGood.has(img)) lastGood.set(img, img.erData);
};
function rollback(img: Img): void {
  if (!lastGood.has(img)) return;
  img.erData = lastGood.get(img);
  lastGood.delete(img);
  editor.bumpSelection();
}

/** Tamaño del bitmap completo de una imagen (sin recorte). */
function bitmapSize(img: FabricImage): { w: number; h: number } {
  const e = (img._originalElement ?? img.getElement()) as HTMLImageElement | HTMLCanvasElement | undefined;
  const w = e instanceof HTMLImageElement ? e.naturalWidth : e?.width;
  const h = e instanceof HTMLImageElement ? e.naturalHeight : e?.height;
  return { w: w || img.width, h: h || img.height };
}

function scaledCopy(src: HTMLCanvasElement | HTMLImageElement, w: number, h: number): HTMLCanvasElement {
  const c = createCanvas(w, h);
  const g = ctx2d(c, true);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

const workMask = (mask: HTMLCanvasElement) =>
  scaledCopy(mask, ...fitSize(mask.width, mask.height, WORK_SIDE));

export const bgData = (img: Img | null | undefined): BgData | null => (img ? readBgData(img.erData) : null);

export const findByKey = (key: string): Img | null =>
  (editor.canvas
    .getObjects()
    .find((o) => o instanceof fabric.FabricImage && bgData(o as Img)?.bgKey === key) as Img | undefined) ??
  null;

export const findFill = (key: string): PxObject | null =>
  (editor.canvas
    .getObjects()
    .find((o) => (o as PxObject).erRole === FILL_ROLE && (o as PxObject).erData?.forKey === key) as
    PxObject | undefined) ?? null;

/** Indica si recomponer va a necesitar volver a correr el modelo (por ejemplo, después de recargar). */
export const needsModel = (img: Img): boolean => !cache.has(bgData(img)?.bgKey ?? '');

/** Bitmap visible de la imagen sin filtros (si está recortada con cropX/cropY, solo esa parte). */
function sourceCanvas(img: Img): { canvas: HTMLCanvasElement; cropped: boolean } {
  const full = editor.getImageCanvas(img);
  const w = Math.round(img.width);
  const h = Math.round(img.height);
  const cx = Math.round(img.cropX || 0);
  const cy = Math.round(img.cropY || 0);
  if (!cx && !cy && w === full.width && h === full.height) return { canvas: full, cropped: false };
  const c = createCanvas(w, h);
  ctx2d(c).drawImage(full, cx, cy, w, h, 0, 0, w, h);
  return { canvas: c, cropped: true };
}

/** Asegura que haya fuente y máscara en caché (tras recargar la página hay que recalcular). */
async function ensureCache(data: BgData, onProgress?: Progress): Promise<CacheEntry> {
  const hit = cache.get(data.bgKey);
  const print = srcPrint(data.originalSrc);
  if (hit && hit.srcOf === print) return hit;
  const el = await loadImage(data.originalSrc);
  const src = scaledCopy(el, el.naturalWidth, el.naturalHeight);
  if (hit) {
    // Otra versión de la misma foto (borrador mágico o deshacer): la máscara del modelo sigue sirviendo.
    const entry: CacheEntry = { ...hit, src, srcOf: print };
    cache.set(data.bgKey, entry);
    return entry;
  }
  const mask = await services.ai.getMask(src, { onProgress });
  const entry: CacheEntry = { src, mask: workMask(mask), srcOf: print };
  cache.set(data.bgKey, entry);
  return entry;
}

/** Máscara final = máscara refinada + trazos del pincel guardados en erData. */
function finalMask(c: CacheEntry, data: BgData): HTMLCanvasElement {
  const m = refineMask(c.mask, refineOptions(data.refine));
  if (data.strokes.length) drawStrokes(ctx2d(m), data.strokes, m.width, m.height);
  return m;
}

/** Crea, actualiza o quita el objeto de fondo que va detrás del sujeto. */
async function syncFill(img: Img, c: CacheEntry, fill: Fill, key: string): Promise<void> {
  const old = findFill(key);
  if (old) editor.canvas.remove(old);
  if (fill.mode === 'none') return;
  const geo = {
    left: img.left,
    top: img.top,
    angle: img.angle,
    originX: img.originX,
    originY: img.originY,
    flipX: img.flipX,
    flipY: img.flipY,
    skewX: img.skewX,
    skewY: img.skewY,
  };
  let obj: FabricObject;
  if (fill.mode === 'color') {
    obj = new fabric.Rect({
      ...geo,
      width: img.width,
      height: img.height,
      scaleX: img.scaleX,
      scaleY: img.scaleY,
      fill: fill.color,
      strokeWidth: 0,
    });
  } else {
    const small = blurImage(c.src, fill.blur);
    obj = await fabric.FabricImage.fromURL(small.toDataURL('image/jpeg', 0.9));
    obj.set({ ...geo, scaleX: img.getScaledWidth() / obj.width, scaleY: img.getScaledHeight() / obj.height });
  }
  const px = obj as PxObject;
  // El fondo sigue al sujeto (ver followSubjects): no se elige ni se mueve solo.
  obj.set({ selectable: false, evented: false });
  px.erRole = FILL_ROLE;
  px.erData = { forKey: key };
  const idx = editor.canvas.getObjects().indexOf(img);
  editor.canvas.insertAt(Math.max(0, idx), obj);
  obj.setCoords();
  editor.canvas.requestRenderAll();
}

/** Vuelve a recortar la imagen con los ajustes de erData (sin volver a correr el modelo si está en caché). */
export async function recompose(img: Img): Promise<void> {
  const data = bgData(img);
  if (!data) return;
  const b = needsModel(img) ? editor.busy('Preparando el recorte…') : null;
  try {
    const c = await ensureCache(data, (f, t) => b?.update(f, t));
    const out = applyMask(c.src, finalMask(c, data));
    // Mismo tamaño de bitmap: se conserva el recorte que se le haya hecho a la foto (Ajustes > Recortar).
    const size = bitmapSize(img);
    const keepCrop = size.w === out.width && size.h === out.height;
    await editor.batchAsync(async () => {
      await editor.replaceImageElement(img, out, { keepCrop });
      await syncFill(img, c, data.fill, data.bgKey);
    });
    lastGood.delete(img);
    editor.commit();
    editor.bumpSelection();
  } catch (e) {
    rollback(img);
    throw e;
  } finally {
    b?.done();
  }
}

// ---------- acciones ----------

/** Quita el fondo de la imagen. Devuelve el tiempo que tardó (ms). */
export async function cut(img: Img): Promise<number> {
  const first = !services.ai.isSegmentationReady();
  const b = editor.busy(first ? 'Descargando el modelo de IA (solo la primera vez)…' : 'Quitando el fondo…');
  const t0 = performance.now();
  const before = img.erData;
  const key = uid('bg');
  try {
    const { canvas: src, cropped } = sourceCanvas(img);
    const originalSrc = cropped ? src.toDataURL('image/png') : img.getSrc();
    const mask = await services.ai.getMask(src, { onProgress: (f, t) => b.update(f, t) });
    cache.set(key, { src, mask: workMask(mask), srcOf: srcPrint(originalSrc) });
    img.erData = startCut(img.erData, key, originalSrc);
    b.update(1, 'Recortando…');
    await recompose(img);
    editor.canvas.setActiveObject(img);
    editor.canvas.requestRenderAll();
    editor.bumpSelection();
    const ms = Math.round(performance.now() - t0);
    console.info(`[bg-remove] listo en ${ms} ms`);
    return ms;
  } catch (e) {
    cache.delete(key);
    img.erData = before;
    editor.bumpSelection();
    throw e;
  } finally {
    b.done();
  }
}

/** Vuelve a la foto original y borra el fondo agregado. */
export async function restoreOriginal(img: Img): Promise<void> {
  const data = bgData(img);
  if (!data) return;
  const el = await loadImage(data.originalSrc);
  const size = bitmapSize(img);
  // Mismo tamaño que el recorte: se conserva el recorte de la foto (Ajustes > Recortar), si lo tiene.
  const keepCrop = size.w === el.naturalWidth && size.h === el.naturalHeight;
  await editor.batchAsync(async () => {
    const f = findFill(data.bgKey);
    if (f) editor.canvas.remove(f);
    img.erData = clearCut(img.erData);
    await editor.replaceImageElement(img, data.originalSrc, { keepCrop });
  });
  editor.commit();
  editor.bumpSelection();
}

/** Foto original (sin recortar) de una imagen con el fondo quitado, como canvas. null si no está recortada. */
export async function originalCanvas(img: Img): Promise<HTMLCanvasElement | null> {
  const data = bgData(img);
  if (!data) return null;
  const el = await loadImage(data.originalSrc);
  return scaledCopy(el, el.naturalWidth, el.naturalHeight);
}

/**
 * Cambia la foto original de un recorte (por ejemplo, después del borrador mágico) y vuelve a recortar con la
 * misma máscara, ajustes y trazos. Así cambiar después un ajuste de Quitar fondo no pierde ese cambio.
 * Un solo paso del historial.
 */
export async function replaceOriginal(img: Img, original: HTMLCanvasElement): Promise<void> {
  const data = bgData(img);
  if (!data) return;
  remember(img);
  const url = original.toDataURL('image/png');
  const hit = cache.get(data.bgKey);
  // La máscara del modelo sigue sirviendo: solo cambió el contenido, no el sujeto.
  if (hit) cache.set(data.bgKey, { ...hit, src: original, srcOf: srcPrint(url) });
  img.erData = { ...img.erData, originalSrc: url };
  await recompose(img);
}

/** Guarda un ajuste del borde en erData (después hay que llamar a recompose). */
export function patchRefine(img: Img, patch: Partial<Refine>): void {
  remember(img);
  img.erData = patchBgData(img.erData, 'refine', patch);
  editor.bumpSelection();
}

/** Guarda un ajuste del fondo nuevo en erData (después hay que llamar a refreshFill). */
export function patchFill(img: Img, patch: Partial<Fill>): void {
  remember(img);
  img.erData = patchBgData(img.erData, 'fill', patch);
  editor.bumpSelection();
}

/** Rehace el fondo nuevo según erData (no hace falta recomponer el sujeto). */
export async function refreshFill(img: Img): Promise<void> {
  const data = bgData(img);
  if (!data) return;
  const b = needsModel(img) ? editor.busy('Preparando el recorte…') : null;
  try {
    const c = await ensureCache(data, (f, t) => b?.update(f, t));
    await editor.batchAsync(() => syncFill(img, c, data.fill, data.bgKey));
    lastGood.delete(img);
    editor.commit();
    editor.bumpSelection();
  } catch (e) {
    rollback(img);
    throw e;
  } finally {
    b?.done();
  }
}

/** Vista previa del color de fondo mientras se elige (sin guardar en el historial). */
export function previewFillColor(img: Img, color: string): void {
  const data = bgData(img);
  const f = data && findFill(data.bgKey);
  if (!data || !f || data.fill.mode !== 'color') return;
  f.set({ fill: color });
  img.erData = patchBgData(img.erData, 'fill', { color });
  editor.canvas.requestRenderAll();
  editor.bumpSelection();
}

// ---------- pincel ----------

/**
 * Convierte un trazo del pincel de Fabric (coordenadas del diseño) en un trazo para guardar, relativo a la
 * foto: tiene en cuenta posición, escala, giro, espejo y recorte. null si el trazo está vacío.
 */
export function strokeFromPath(img: Img, path: Path, mode: BrushMode): BgStroke | null {
  // Espacio propio del trazo → píxeles del bitmap (misma cuenta que el borrador mágico).
  const m = strokeToBitmap(img, path);
  const scale = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
  const { w, h } = bitmapSize(img);
  return encodeStroke(path.path, m, path.pathOffset, w, h, path.strokeWidth * scale, mode, WORK_SIDE);
}

/** Suma un trazo de pincel (Recuperar o Borrar) al recorte y recompone (un paso del historial). */
export async function addStroke(img: Img, stroke: BgStroke): Promise<void> {
  if (!bgData(img)) return;
  remember(img);
  img.erData = addBgStroke(img.erData, stroke);
  await recompose(img);
}

export const brushColor = (mode: BrushMode): string =>
  mode === 'restore' ? 'rgba(61,220,151,.55)' : 'rgba(255,79,123,.55)';

// ---------- el fondo nuevo sigue al sujeto ----------

const GEO_KEYS = ['left', 'top', 'angle', 'originX', 'originY', 'flipX', 'flipY', 'skewX', 'skewY'] as const;

/** Antes de dibujar, cada fondo nuevo copia posición, tamaño y giro de su sujeto (si se movió). */
function followSubjects(): void {
  const objs = editor.canvas.getObjects() as PxObject[];
  const fills = objs.filter((o) => o.erRole === FILL_ROLE);
  if (!fills.length) return;
  for (const f of fills) {
    const key = f.erData?.forKey;
    const img = objs.find((o) => isImage(o) && o.erRole !== FILL_ROLE && bgData(o)?.bgKey === key);
    if (!img) continue;
    const next: Record<string, unknown> = {};
    for (const k of GEO_KEYS) if (f[k] !== img[k]) next[k] = img[k];
    const sx = img.getScaledWidth() / (f.width || 1);
    const sy = img.getScaledHeight() / (f.height || 1);
    if (Math.abs(f.scaleX - sx) > 1e-6) next.scaleX = sx;
    if (Math.abs(f.scaleY - sy) > 1e-6) next.scaleY = sy;
    if (Object.keys(next).length) {
      f.set(next);
      f.setCoords();
    }
  }
}

/** Quita los fondos nuevos cuyo sujeto ya no está (por ejemplo, si se borró la foto). */
function removeOrphans(): void {
  const objs = editor.canvas.getObjects() as PxObject[];
  const keys = new Set(objs.map((o) => (isImage(o) ? bgData(o)?.bgKey : undefined)).filter(Boolean));
  const orphans = objs.filter((o) => o.erRole === FILL_ROLE && !keys.has(o.erData?.forKey as string));
  if (!orphans.length) return;
  // Sin guardar un paso aparte: el próximo paso del historial ya no los tiene.
  editor.batch(() => orphans.forEach((o) => editor.canvas.remove(o)));
  editor.canvas.requestRenderAll();
}

let watching = false;
/** Se registra una sola vez al importar la herramienta (funciona aunque el panel esté cerrado). */
export function watchFills(): void {
  if (watching) return;
  watching = true;
  let hooked = false;
  editor.on('change', () => {
    if (!editor.mounted) return;
    if (!hooked) {
      hooked = true;
      editor.canvas.on('before:render', followSubjects);
    }
    removeOrphans();
  });
}
