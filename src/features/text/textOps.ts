// Operaciones de Fabric para la herramienta "Texto".
import * as fabric from 'fabric';
import type { FabricObject, FabricText } from 'fabric';
import { editor } from '@/core/editor';
import type { PxObject } from '@/core/types';
import { cascadeSpot } from '../elements/shapes';
import { baseFamily, ensureFont } from './fonts';
import type { ShadowSpec, TextProps } from './presets';

export type TextObj = FabricText & PxObject;

export const isText = (o: FabricObject | null | undefined): o is TextObj =>
  !!o && o instanceof fabric.FabricText;

/** Textos dentro de la selección (uno solo o una selección múltiple). */
export function textsIn(o: FabricObject | null): TextObj[] {
  if (o instanceof fabric.ActiveSelection) return o.getObjects().filter(isText);
  return isText(o) ? [o] : [];
}

/** Todos los textos del diseño, también dentro de grupos. */
export function allTexts(): TextObj[] {
  const out: TextObj[] = [];
  const walk = (list: FabricObject[]) =>
    list.forEach((o) => {
      if (isText(o)) out.push(o);
      else if (o instanceof fabric.Group) walk(o.getObjects());
    });
  walk(editor.canvas.getObjects());
  return out;
}

/** Vuelve a medir los textos (después de que llega una fuente nueva). */
export function refreshTexts(family?: string): void {
  if (!editor.mounted) return;
  try {
    fabric.cache.clearFontCache(family);
  } catch {
    // nada
  }
  for (const o of allTexts()) {
    if (family && baseFamily(o.fontFamily) !== family) continue;
    o.initDimensions();
    o.setCoords();
    o.dirty = true;
  }
  editor.canvas.requestRenderAll();
}

export const makeShadow = (s: ShadowSpec): fabric.Shadow =>
  new fabric.Shadow({ color: s.color, blur: s.blur, offsetX: s.offsetX, offsetY: s.offsetY });

/** Agrega un cuadro de texto centrado y seleccionado (espera la fuente, como máximo unos segundos). */
export async function addText(text: string, props: TextProps): Promise<fabric.Textbox> {
  const fam = baseFamily(props.fontFamily);
  await ensureFont(fam, props.fontWeight ?? 'normal', props.fontStyle ?? 'normal');
  try {
    fabric.cache.clearFontCache(fam);
  } catch {
    // nada
  }
  const { shadow, ...rest } = props;
  const t = new fabric.Textbox(text, {
    textAlign: 'center',
    fill: '#111111',
    lineHeight: 1.15,
    splitByGrapheme: false,
    paintFirst: 'stroke',
    strokeLineJoin: 'round',
    ...rest,
    fontFamily: fam,
    width: props.width ?? editor.width * 0.8,
    shadow: shadow ? makeShadow(shadow) : null,
  });
  // Centrado en el diseño; si ya hay otro objeto justo ahí (por ejemplo, el título anterior), se corre un poco.
  editor.centerObject(t, false);
  const step = Math.max(12, Math.round(Math.min(editor.width, editor.height) * 0.03));
  t.set(cascadeSpot({ left: t.left, top: t.top }, editor.canvas.getObjects(), step));
  t.setCoords();
  editor.add(t, { select: true });
  return t;
}

const REMEASURE = [
  'fontSize',
  'charSpacing',
  'lineHeight',
  'fontWeight',
  'fontStyle',
  'text',
  'strokeWidth',
  'fontFamily',
];

/** Aplica propiedades a varios textos, quitando los estilos por letra que las pisan. */
export function setTextProps(targets: TextObj[], props: Record<string, unknown>, commit = false): void {
  if (!targets.length) return;
  const keys = Object.keys(props);
  targets.forEach((o) => {
    o.set(props);
    for (const k of keys) o.removeStyle(k as keyof fabric.CompleteTextStyleDeclaration);
    if (keys.some((k) => REMEASURE.includes(k))) o.initDimensions();
    o.dirty = true;
    o.setCoords();
  });
  editor.canvas.requestRenderAll();
  if (commit) editor.commit();
}

let warnedFont = false;
let fontSeq = 0;
/**
 * Cambia la fuente: espera a que cargue antes de medir el texto (si no llega, avisa una vez y se muestra
 * una parecida). Si mientras tanto se eligió otra fuente, no hace nada y devuelve false.
 */
export async function applyFont(targets: TextObj[], family: string): Promise<boolean> {
  const my = ++fontSeq;
  const ok = await Promise.all(targets.map((o) => ensureFont(family, o.fontWeight, o.fontStyle)));
  if (my !== fontSeq) return false;
  if (!ok.every(Boolean) && !warnedFont) {
    warnedFont = true;
    editor.toast('No se pudo cargar esa fuente; se muestra una parecida.', 'err');
  }
  setTextProps(targets, { fontFamily: family });
  refreshTexts(family);
  return true;
}

let installed = false;
/** Cuando llegan las fuentes (o un diseño guardado se carga antes que ellas), se vuelven a medir los textos. */
export function installFontRefresh(): void {
  if (installed || typeof document === 'undefined' || !document.fonts) return;
  installed = true;
  document.fonts.addEventListener?.('loadingdone', () => refreshTexts());
  void document.fonts.ready?.then(() => refreshTexts());
}
