// Estado de un recorte, guardado en img.erData (entra en el historial y en el diseño guardado).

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
  /** Cuántos trazos de pincel están vigentes (los deshechos se descartan). */
  edits: number;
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
    edits: typeof erData.edits === 'number' ? erData.edits : 0,
    fill: { ...DEFAULT_FILL, ...fill },
  };
}

/** erData después de recortar (conserva lo que otras herramientas hayan guardado). */
export function startCut(erData: ErData, bgKey: string, originalSrc: string): Record<string, unknown> {
  return {
    ...erData,
    bgKey,
    originalSrc,
    refine: { ...DEFAULT_REFINE },
    edits: 0,
    fill: { ...DEFAULT_FILL },
  };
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
  const rest = Object.fromEntries(
    Object.entries(erData).filter(([k]) => !['bgKey', 'originalSrc', 'refine', 'edits', 'fill'].includes(k)),
  );
  return Object.keys(rest).length ? rest : undefined;
}

/** Opciones para refineMaskData a partir del estado guardado (umbral de % a 0..1). */
export const refineOptions = (r: Refine) => ({ ...r, threshold: r.threshold / 100 });

export const formatExpand = (v: number): string => (v > 0 ? '+' : '') + v;
export const formatThreshold = (v: number): string => (v ? `${v}%` : 'Auto');
