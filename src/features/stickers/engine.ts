// Armado del sticker con canvas 2D: recorte de márgenes, forma, contorno, sombra, inclinación y WebP para WhatsApp.
import { canvasToBlob, createCanvas, ctx2d } from '@/core/util';
import { alphaChannel, outlineRGBA } from './outline';
import { hasUsefulTransparency, opaqueBounds } from './trim';
import { encodeFirstUnder, WHATSAPP_LIMIT } from './webp';

/** Lado máximo de trabajo del sujeto (px). */
export const WORK = 1024;
/** Lado del sticker de WhatsApp: también es la escala de referencia del grosor del borde. */
export const STICKER = 512;
/** Margen recomendado alrededor del sticker en 512 × 512. */
export const MARGIN = 16;

export type StickerShape = 'rounded' | 'circle';

export interface StickerLook {
  /** Grosor del borde en px sobre un sticker de 512 px. */
  thickness: number;
  color: string;
  shadow: boolean;
  /** Inclinación en grados. */
  rotation: number;
}

type Drawable = HTMLCanvasElement | HTMLImageElement;

const sizeOf = (src: Drawable) =>
  src instanceof HTMLImageElement ? [src.naturalWidth, src.naturalHeight] : [src.width, src.height];

/** Lee los píxeles copiando a un canvas preparado para lecturas (opcionalmente achicado). */
function readPixels(src: Drawable, w?: number, h?: number): Uint8ClampedArray {
  const [sw, sh] = sizeOf(src) as [number, number];
  const c = createCanvas(w ?? sw, h ?? sh);
  const g = ctx2d(c, true);
  g.drawImage(src, 0, 0, c.width, c.height);
  return g.getImageData(0, 0, c.width, c.height).data;
}

/** Recorta los márgenes transparentes. Devuelve un canvas nuevo (o el mismo si está vacío). */
export function trimCanvas(src: HTMLCanvasElement, threshold = 8): HTMLCanvasElement {
  const b = opaqueBounds(readPixels(src), src.width, src.height, threshold);
  if (!b) return src;
  const out = createCanvas(b.w, b.h);
  ctx2d(out).drawImage(src, -b.x, -b.y);
  return out;
}

/** ¿La imagen ya trae transparencia útil? (se mira en una copia de 256 px como máximo). */
export function hasTransparency(c: HTMLCanvasElement): boolean {
  const s = Math.min(1, 256 / Math.max(c.width, c.height));
  return hasUsefulTransparency(
    readPixels(c, Math.max(1, Math.round(c.width * s)), Math.max(1, Math.round(c.height * s))),
  );
}

/** Copia una imagen o canvas, achicándola si supera max px de lado. */
export function toCanvasFit(src: Drawable, max: number): HTMLCanvasElement {
  const [w, h] = sizeOf(src) as [number, number];
  const s = Math.min(1, max / Math.max(w, h));
  const c = createCanvas(w * s, h * s);
  const g = ctx2d(c);
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

/** Recorta una foto opaca con forma redondeada o circular (cuando no se usa el recorte automático). */
export function shapeClip(src: HTMLCanvasElement, shape: StickerShape): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  if (shape === 'circle') {
    const s = Math.min(w, h);
    const out = createCanvas(s, s);
    const g = ctx2d(out);
    g.beginPath();
    g.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2);
    g.clip();
    g.drawImage(src, (s - w) / 2, (s - h) / 2);
    return out;
  }
  const out = createCanvas(w, h);
  const g = ctx2d(out);
  g.beginPath();
  g.roundRect(0, 0, w, h, Math.min(w, h) * 0.12);
  g.clip();
  g.drawImage(src, 0, 0);
  return out;
}

/** Capa del contorno: el sujeto engordado r px y pintado de un color. */
function outlineLayer(subject: HTMLCanvasElement, r: number, color: string): HTMLCanvasElement {
  const w = subject.width;
  const h = subject.height;
  const px = outlineRGBA(alphaChannel(readPixels(subject), w, h), w, h, r, color);
  const out = createCanvas(w, h);
  ctx2d(out).putImageData(new ImageData(px, w, h), 0, 0);
  return out;
}

/** Arma el sticker: sujeto (ya con transparencia) + contorno + sombra + inclinación, sin márgenes vacíos. */
export function buildSticker(subjectIn: HTMLCanvasElement, look: StickerLook): HTMLCanvasElement {
  const { thickness, color, shadow, rotation } = look;
  const trimmed = trimCanvas(subjectIn);
  // Escala de trabajo: el sujeto ocupa hasta WORK px (si es muy chico lo agrandamos a 512 para un borde nítido).
  const side = Math.max(trimmed.width, trimmed.height);
  const s = side > WORK ? WORK / side : Math.max(1, STICKER / side);
  const M = side * s;
  const r = (thickness * M) / (STICKER - 2 * MARGIN);
  const blur = shadow ? M * 0.03 : 0;
  const offY = shadow ? M * 0.02 : 0;
  const pad = Math.ceil(r + blur * 2 + offY + 4);
  const subject = createCanvas(trimmed.width * s + pad * 2, trimmed.height * s + pad * 2);
  const sg = ctx2d(subject);
  sg.imageSmoothingQuality = 'high';
  sg.drawImage(trimmed, pad, pad, trimmed.width * s, trimmed.height * s);

  const out = createCanvas(subject.width, subject.height);
  const g = ctx2d(out);
  const layer = r > 0.25 ? outlineLayer(subject, r, color) : subject;
  if (shadow) {
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.35)';
    g.shadowBlur = blur;
    g.shadowOffsetY = offY;
    g.drawImage(layer, 0, 0);
    g.restore();
  } else g.drawImage(layer, 0, 0);
  if (layer !== subject) g.drawImage(subject, 0, 0);

  let res = out;
  if (rotation) {
    const a = (rotation * Math.PI) / 180;
    const cos = Math.abs(Math.cos(a));
    const sin = Math.abs(Math.sin(a));
    res = createCanvas(out.width * cos + out.height * sin, out.width * sin + out.height * cos);
    const rg = ctx2d(res);
    rg.imageSmoothingQuality = 'high';
    rg.translate(res.width / 2, res.height / 2);
    rg.rotate(a);
    rg.drawImage(out, -out.width / 2, -out.height / 2);
  }
  return trimCanvas(res, 2);
}

/** Miniatura para la vista previa (lado máximo `max`). */
export function thumbnail(c: HTMLCanvasElement, max = 220): HTMLCanvasElement {
  const s = Math.min(1, max / Math.max(c.width, c.height));
  const t = createCanvas(c.width * s, c.height * s);
  const g = ctx2d(t);
  g.imageSmoothingQuality = 'high';
  g.drawImage(c, 0, 0, t.width, t.height);
  return t;
}

/** Versión más suave de un canvas: se achica a `k` y se vuelve a agrandar (menos detalle, pesa menos). */
function softened(src: HTMLCanvasElement, k: number): HTMLCanvasElement {
  const small = createCanvas(Math.max(1, Math.round(src.width * k)), Math.max(1, Math.round(src.height * k)));
  const sg = ctx2d(small);
  sg.imageSmoothingQuality = 'high';
  sg.drawImage(src, 0, 0, small.width, small.height);
  const out = createCanvas(src.width, src.height);
  const g = ctx2d(out);
  g.imageSmoothingQuality = 'high';
  g.drawImage(small, 0, 0, out.width, out.height);
  return out;
}

/**
 * Centra un render del diseño en 512 × 512 transparente y baja la calidad WebP hasta pesar menos de 100 KB.
 * Si una foto con mucho detalle no entra ni con la calidad más baja, prueba versiones un poco más suaves
 * (siempre de 512 × 512).
 */
export async function encodeWhatsApp(rendered: HTMLCanvasElement, limit = WHATSAPP_LIMIT) {
  const out = createCanvas(STICKER, STICKER);
  const g = ctx2d(out);
  g.imageSmoothingQuality = 'high';
  const s = Math.min(STICKER / rendered.width, STICKER / rendered.height);
  const w = rendered.width * s;
  const h = rendered.height * s;
  g.drawImage(rendered, (STICKER - w) / 2, (STICKER - h) / 2, w, h);
  const encoder = (c: HTMLCanvasElement) => async (q: number) => {
    const blob = await canvasToBlob(c, 'image/webp', q);
    if (blob.type !== 'image/webp')
      throw new Error('Tu navegador no puede crear WebP. Probá con Chrome, Edge o Firefox.');
    return blob;
  };
  // Las versiones suaves se crean solo si hacen falta.
  const lazy = (k: number) => {
    let c: HTMLCanvasElement | null = null;
    return (q: number) => encoder((c ??= softened(out, k)))(q);
  };
  return encodeFirstUnder([encoder(out), lazy(0.75), lazy(0.5)], limit);
}
