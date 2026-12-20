// Plantillas, miniaturas, tamaños y marcos para fotos (lo que no es interfaz).
import * as fabric from 'fabric';
import type { FabricObject } from 'fabric';
import { editor } from '@/core/editor';
import type { PxObject } from '@/core/types';
import { uid } from '@/core/util';
import type { TemplateData, TemplateDef } from './library';

/** Descripciones de fuente ("italic 700 40px "Inter"") que usa una lista de objetos. */
export function fontSpecs(objects: readonly FabricObject[]): string[] {
  const specs = new Set<string>();
  const walk = (o: FabricObject) => {
    if (o instanceof fabric.FabricText)
      specs.add(`${o.fontStyle === 'italic' ? 'italic ' : ''}${o.fontWeight} 40px "${o.fontFamily}"`);
    if (o instanceof fabric.Group) o.getObjects().forEach(walk);
  };
  objects.forEach(walk);
  return [...specs];
}

const loadedFonts = new Set<string>();

/** Carga las fuentes que faltan. Devuelve true si cargó alguna (hay que volver a medir el texto). */
export async function ensureFonts(objects: readonly FabricObject[]): Promise<boolean> {
  const pending = fontSpecs(objects).filter((s) => !loadedFonts.has(s));
  if (!pending.length || typeof document === 'undefined' || !document.fonts) return false;
  const timeout = new Promise<void>((r) => setTimeout(r, 4000));
  await Promise.race([Promise.all(pending.map((s) => document.fonts.load(s).catch(() => null))), timeout]);
  pending.forEach((s) => loadedFonts.add(s));
  fabric.cache.clearFontCache();
  return true;
}

/** Construye una plantilla con las fuentes ya cargadas (si faltaban, la vuelve a construir). */
export async function buildTemplate(tpl: TemplateDef): Promise<TemplateData> {
  let data = tpl.build();
  if (await ensureFonts(data.objects)) data = tpl.build();
  return data;
}

const isSlot = (o: FabricObject) => (o as PxObject).erRole === 'image-slot';

// ---------- miniaturas (se guardan mientras dure la sesión) ----------
const thumbs = new Map<string, string>();
const pendingThumbs = new Map<string, Promise<string>>();

export const cachedThumb = (id: string): string | undefined => thumbs.get(id);

/** Dibuja la miniatura de una plantilla en un lienzo aparte (JPG de hasta 360 px). */
export function renderThumb(tpl: TemplateDef): Promise<string> {
  const hit = thumbs.get(tpl.id);
  if (hit) return Promise.resolve(hit);
  let p = pendingThumbs.get(tpl.id);
  if (!p) {
    p = drawThumb(tpl).finally(() => pendingThumbs.delete(tpl.id));
    pendingThumbs.set(tpl.id, p);
  }
  return p;
}

async function drawThumb(tpl: TemplateDef): Promise<string> {
  const data = await buildTemplate(tpl);
  const el = document.createElement('canvas');
  const sc = new fabric.StaticCanvas(el, {
    width: data.width,
    height: data.height,
    enableRetinaScaling: false,
    renderOnAddRemove: false,
    backgroundColor: data.background,
  });
  try {
    sc.add(...data.objects);
    // Los huecos para fotos se ven con un ícono de imagen para que se entienda que van fotos.
    for (const o of data.objects.filter(isSlot)) {
      const s = Math.min(o.width, o.height) * 0.3;
      const ico = new fabric.Path('M2 5h20v14H2z M5 16l5-6 4 4 3-3 4 5', {
        left: o.left + o.width / 2,
        top: o.top + o.height / 2,
        originX: 'center',
        originY: 'center',
        fill: '',
        stroke: 'rgba(255,255,255,0.85)',
        strokeWidth: 1.4,
        strokeLineJoin: 'round',
        scaleX: s / 24,
        scaleY: s / 24,
      });
      sc.insertAt(sc.getObjects().indexOf(o) + 1, ico);
    }
    sc.renderAll();
    const multiplier = Math.min(1, 360 / Math.max(data.width, data.height));
    const url = sc.toDataURL({ format: 'jpeg', quality: 0.85, multiplier });
    thumbs.set(tpl.id, url);
    return url;
  } finally {
    void sc.dispose();
  }
}

// ---------- aplicar ----------
/** Reemplaza el diseño por la plantilla y guarda el paso. */
export async function applyTemplate(tpl: TemplateDef): Promise<void> {
  const b = editor.busy('Armando la plantilla…');
  try {
    const data = await buildTemplate(tpl);
    const c = editor.canvas;
    editor.batch(() => {
      c.discardActiveObject();
      c.remove(...c.getObjects());
      editor.resize(data.width, data.height);
      c.backgroundColor = data.background || '#ffffff';
      c.add(...data.objects);
    });
    editor.fit();
    c.requestRenderAll();
    editor.commit();
    editor.bumpSelection();
    editor.toast(
      data.objects.some(isSlot)
        ? 'Listo. Hacé doble clic (o tocá dos veces) en un marco para poner tu foto.'
        : 'Listo. Tocá un texto para editarlo.',
      'ok',
    );
  } catch (e) {
    console.error(e);
    editor.toast('No se pudo aplicar la plantilla', 'err');
  } finally {
    b.done();
  }
}

// ---------- marcos para fotos ----------
/** Agrega un marco vacío (cuadrado o redondo) en el centro del diseño. */
export function addFrame(round: boolean): void {
  const s = Math.round(Math.min(editor.width, editor.height) * 0.5);
  const f = new fabric.Rect({
    left: (editor.width - s) / 2,
    top: (editor.height - s) / 2,
    width: s,
    height: s,
    rx: round ? s / 2 : 0,
    ry: round ? s / 2 : 0,
    fill: '#d9dce3',
    strokeWidth: 0,
    lockRotation: true,
  }) as fabric.Rect & PxObject;
  f.id = uid('slot');
  f.erRole = 'image-slot';
  f.erData = { slot: true };
  f.setControlVisible('mtr', false);
  editor.add(f);
}
