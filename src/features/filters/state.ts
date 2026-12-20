// Estado de la herramienta guardado en obj.erData. Lógica pura.
//   erData = { ...otrosDatos, adjust:{...}, preset:'vivido', amount:100, cropBox:{ratio, zoom, x, y} }
// Importante: erData nunca se modifica en el lugar; siempre se arma un objeto nuevo
// (las instantáneas del historial pueden compartir la referencia).
import { presetById } from './presets';

export interface Adjust {
  brightness: number;
  contrast: number;
  saturation: number;
  vibrance: number;
  temperature: number;
  hue: number;
  exposure: number;
  sharpen: number;
  blur: number;
  grain: number;
  vignette: number;
}
export type AdjustKey = keyof Adjust;

export type Ratio = 'free' | '1:1' | '4:5' | '16:9' | '9:16' | '3:2';

export interface CropBox {
  ratio: Ratio;
  /** % del lado que queda visible (100 = sin recorte, 20 = 5×). */
  zoom: number;
  /** Posición del recorte, 0..100. */
  x: number;
  y: number;
}

export interface FilterState {
  adjust: Adjust;
  preset: string;
  /** Intensidad del filtro, 0..100. */
  amount: number;
  cropBox: CropBox;
}

export const ADJ_DEFAULT: Readonly<Adjust> = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  vibrance: 0,
  temperature: 0,
  hue: 0,
  exposure: 0,
  sharpen: 0,
  blur: 0,
  grain: 0,
  vignette: 0,
};
export const CROP_DEFAULT: Readonly<CropBox> = { ratio: 'free', zoom: 100, x: 50, y: 50 };
export const RATIOS: readonly Ratio[] = ['free', '1:1', '4:5', '16:9', '9:16', '3:2'];

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** Lee el estado guardado en erData, completando lo que falte con los valores por defecto. */
export function readState(erData: Record<string, unknown> | undefined | null): FilterState {
  const d = erData ?? {};
  const a = isObj(d.adjust) ? d.adjust : {};
  const adjust = { ...ADJ_DEFAULT };
  for (const k of Object.keys(ADJ_DEFAULT) as AdjustKey[]) adjust[k] = num(a[k], ADJ_DEFAULT[k]);
  const c = isObj(d.cropBox) ? d.cropBox : {};
  const ratio = RATIOS.includes(c.ratio as Ratio) ? (c.ratio as Ratio) : CROP_DEFAULT.ratio;
  return {
    adjust,
    preset: presetById(d.preset).id,
    amount: num(d.amount, 100),
    cropBox: {
      ratio,
      zoom: num(c.zoom, CROP_DEFAULT.zoom),
      x: num(c.x, CROP_DEFAULT.x),
      y: num(c.y, CROP_DEFAULT.y),
    },
  };
}

/** Devuelve un erData NUEVO con el estado (conserva los otros datos). */
export function writeState(
  erData: Record<string, unknown> | undefined | null,
  st: FilterState,
): Record<string, unknown> {
  return {
    ...(erData ?? {}),
    adjust: { ...st.adjust },
    preset: st.preset,
    amount: st.amount,
    cropBox: { ...st.cropBox },
  };
}

export const isNeutralAdjust = (a: Adjust): boolean =>
  (Object.keys(ADJ_DEFAULT) as AdjustKey[]).every((k) => !a[k]);
