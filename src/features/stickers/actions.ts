// Acciones sobre el diseño: texto tipo meme, insignias y descargas (PNG y WebP para WhatsApp).
import * as fabric from 'fabric';
import { editor } from '@/core/editor';
import type { PxObject } from '@/core/types';
import { BADGES, loadStickerFonts, makeBadge } from './badges';
import { encodeWhatsApp, MARGIN, STICKER } from './engine';
import { useSticker } from './store';
import { WHATSAPP_LIMIT, whatsAppSummary } from './webp';

/** Suma el texto abajo del diseño: blanco con borde negro, en Bangers o Anton. */
export async function addCaption(text: string, font: 'Bangers' | 'Anton'): Promise<void> {
  const value = text.trim();
  if (!value) return editor.toast('Escribí el texto primero');
  await loadStickerFonts();
  const W = editor.width;
  const H = editor.height;
  const size = Math.round(Math.min(W, H) * (font === 'Anton' ? 0.11 : 0.13));
  const t = new fabric.Textbox(value, {
    width: W * 0.92,
    fontSize: size,
    fontFamily: font,
    fill: '#ffffff',
    stroke: '#000000',
    strokeWidth: Math.max(2, size * 0.16),
    paintFirst: 'stroke',
    strokeLineJoin: 'round',
    textAlign: 'center',
    lineHeight: 0.95,
  }) as fabric.Textbox & PxObject;
  t.erRole = 'sticker-caption';
  t.set({ left: (W - t.width) / 2, top: H - t.height - Math.max(MARGIN, H * 0.04) });
  editor.add(t);
  editor.commit();
}

/** Suma una insignia centrada (corrida un poco si ya hay otras, para que no queden encimadas). */
export async function addBadge(index: number): Promise<void> {
  const b = BADGES[index];
  if (!b) return;
  await loadStickerFonts();
  const g = makeBadge(b);
  const side = Math.min(editor.width, editor.height);
  const s = (side * 0.45) / Math.max(g.width, g.height);
  g.set({ scaleX: s, scaleY: s });
  editor.centerObject(g, false);
  const n = editor.canvas.getObjects().filter((x) => (x as PxObject).erRole === 'sticker-badge').length % 6;
  const step = side * 0.06;
  g.set({ left: g.left + n * step, top: g.top + n * step });
  g.setCoords();
  editor.add(g);
  editor.commit();
}

export async function exportPNG(): Promise<void> {
  try {
    const blob = await editor.exportBlob({ format: 'png', transparent: true });
    await editor.save(blob, 'sticker.png');
  } catch (e) {
    console.error(e);
    editor.toast('No se pudo exportar', 'err');
  }
}

export async function exportWhatsApp(): Promise<void> {
  const b = editor.busy('Preparando sticker para WhatsApp…');
  try {
    const m = STICKER / Math.max(editor.width, editor.height);
    const rendered = editor.renderToCanvas({ transparent: true, multiplier: Math.min(4, m * 2) });
    const { blob, quality, variant, ok } = await encodeWhatsApp(rendered);
    b.done();
    const fits = ok && blob.size < WHATSAPP_LIMIT;
    const text = whatsAppSummary({ size: blob.size, quality, variant, ok: fits });
    useSticker.setState({ lastExport: { text, ok: fits } });
    const saved = await editor.save(blob, 'sticker.webp');
    if (saved) editor.toast(text, fits ? 'ok' : 'err');
  } catch (e) {
    b.done();
    console.error(e);
    editor.toast(e instanceof Error ? e.message : 'No se pudo exportar', 'err');
  }
}
