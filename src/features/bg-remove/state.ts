// Estado de un recorte, guardado en img.erData (entra en el historial y en el diseño guardado).
// erData nunca se modifica en el lugar: siempre se arma un objeto nuevo (el historial comparte referencias).
import { isStroke, type BgStroke } from './strokes';

export interface Refine {
  /** Suavizar borde (px de la máscara de trabajo). */
  feather: number;
  /** Ajustar borde: + agranda, − achica. */
  expand: number;
  /** Umbral en %, 0 = automático. */
  threshold: number;
}

export type FillMode = 'none' | 'color' | 'blur';

export interface Fill {
  mode: FillMode;
  color: string;
  blur: number;
}

export interface BgData {
  /** Clave del recorte en la caché de la sesión. */
  bgKey: string;
  /** Imagen original (dataURL o URL) para recalcular o restaurar. */
  originalSrc: string;
  refine: Refine;
  /** Trazos del pincel de retoque, en orden (se guardan con el diseño y siguen al deshacer). */
  strokes: BgStroke[];
  fill: Fill;
}

export const DEFAULT_REFINE: Refine = { feather: 1, expand: 0, threshold: 0 };
export const DEFAULT_FILL: Fill = { mode: 'none', color: '#ffffff', blur: 24 };
/** Rol del objeto que va detrás del sujeto (color o foto desenfocada). */
export const FILL_ROLE = 'bg-remove-fill';
/** Lado máximo de la máscara de trabajo (el modelo ve 320 px, así que alcanza). */
export const WORK_SIDE = 1024;

type ErData = Record<string, unknown> | undefined;

export const isCut = (erData: ErData): boolean =>
  typeof erData?.bgKey === 'string' && typeof erData.originalSrc === 'string';

/** Lee el estado de un recorte completando lo que falte con los valores por defecto. */
export function readBgData(erData: ErData): BgData | null {
  if (!erData || !isCut(erData)) return null;
  const refine = (erData.refine ?? {}) as Partial<Refine>;
  const fill = (erData.fill ?? {}) as Partial<Fill>;
  return {
    bgKey: erData.bgKey as string,
    originalSrc: erData.originalSrc as string,
    refine: { ...DEFAULT_REFINE, ...refine },
    strokes: Array.isArray(erData.strokes) ? (erData.strokes as unknown[]).filter(isStroke) : [],
    fill: { ...DEFAULT_FILL, ...fill },
  };
}

/** Claves de erData que son de esta herramienta ('edits' es de versiones viejas). */
const KEYS = ['bgKey', 'originalSrc', 'refine', 'strokes', 'edits', 'fill'];

/** erData después de recortar (conserva lo que otras herramientas hayan guardado). */
export function startCut(erData: ErData, bgKey: string, originalSrc: string): Record<string, unknown> {
  const { edits: _old, ...rest } = erData ?? {};
  return {
    ...rest,
    bgKey,
    originalSrc,
    refine: { ...DEFAULT_REFINE },
    strokes: [],
    fill: { ...DEFAULT_FILL },
  };
}

/** erData con un trazo más del pincel (los anteriores se comparten, no se copian). */
export function addBgStroke(erData: ErData, stroke: BgStroke): Record<string, unknown> {
  const cur = readBgData(erData);
  if (!cur) throw new Error('La imagen no está recortada');
  const { edits: _old, ...rest } = erData ?? {};
  return { ...rest, strokes: [...cur.strokes, stroke] };
}

/** erData con un ajuste cambiado. */
export function patchBgData<G extends 'refine' | 'fill'>(
  erData: ErData,
  group: G,
  patch: Partial<BgData[G]>,
): Record<string, unknown> {
  const cur = readBgData(erData);
  if (!cur) throw new Error('La imagen no está recortada');
  return { ...erData, [group]: { ...cur[group], ...patch } };
}

/** erData sin los datos del recorte (al restaurar el original). undefined si no queda nada. */
export function clearCut(erData: ErData): Record<string, unknown> | undefined {
  if (!erData) return undefined;
  const rest = Object.fromEntries(Object.entries(erData).filter(([k]) => !KEYS.includes(k)));
  return Object.keys(rest).length ? rest : undefined;
}

/** Opciones para refineMaskData a partir del estado guardado (umbral de % a 0..1). */
export const refineOptions = (r: Refine) => ({ ...r, threshold: r.threshold / 100 });

export const formatExpand = (v: number): string => (v > 0 ? '+' : '') + v;
export const formatThreshold = (v: number): string => (v ? `${v}%` : 'Auto');
