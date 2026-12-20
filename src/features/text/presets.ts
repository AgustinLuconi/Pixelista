// Estilos de texto listos y botones de "Agregar". Datos y cuentas puras (sin Fabric).
import type { CSSProperties } from 'react';

export interface ShadowSpec {
  color: string;
  blur: number;
  offsetX: number;
  offsetY: number;
}

/** Propiedades de un texto nuevo (subconjunto de las de Fabric). */
export interface TextProps {
  fontFamily: string;
  fontSize: number;
  fontWeight?: string;
  fontStyle?: string;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  charSpacing?: number;
  textBackgroundColor?: string;
  lineHeight?: number;
  width?: number;
  shadow?: ShadowSpec;
}

export interface TextPreset {
  name: string;
  text: string;
  /** Tamaño de letra como fracción de la escala del diseño. */
  k: number;
  props: Omit<TextProps, 'fontSize' | 'strokeWidth' | 'shadow'> & {
    /** Grosor del contorno como fracción del tamaño de letra. */
    sw?: number;
    /** Sombra con blur y desplazamientos como fracción del tamaño de letra. */
    shadow?: ShadowSpec;
  };
  /** Vista previa del panel. */
  css: CSSProperties;
  bg: string;
}

export const TEXT_PRESETS: readonly TextPreset[] = [
  {
    name: 'Impacto',
    text: 'IMPACTO',
    k: 0.11,
    props: { fontFamily: 'Anton', fill: '#ffffff', stroke: '#111111', sw: 0.07, charSpacing: 20 },
    css: {
      fontFamily: 'Anton',
      color: '#fff',
      WebkitTextStroke: '1.4px #111',
      paintOrder: 'stroke fill',
      fontSize: 22,
      letterSpacing: '.02em',
    },
    bg: '#ffcf33',
  },
  {
    name: 'Neón',
    text: 'Neón',
    k: 0.1,
    props: {
      fontFamily: 'Righteous',
      fill: '#fff1fc',
      shadow: { color: '#ff2fd6', blur: 0.35, offsetX: 0, offsetY: 0 },
    },
    css: {
      fontFamily: 'Righteous',
      color: '#fff1fc',
      textShadow: '0 0 6px #ff2fd6,0 0 12px #ff2fd6',
      fontSize: 22,
    },
    bg: '#17112b',
  },
  {
    name: 'A mano',
    text: 'Escrito a mano',
    k: 0.075,
    props: { fontFamily: 'Caveat', fontWeight: 'bold', fill: '#2b2b2b' },
    css: { fontFamily: 'Caveat', fontWeight: 700, color: '#2b2b2b', fontSize: 20 },
    bg: '#fff8e6',
  },
  {
    name: 'Contorno',
    text: 'CONTORNO',
    k: 0.12,
    props: { fontFamily: 'Bebas Neue', fill: 'rgba(0,0,0,0)', stroke: '#ff4f7b', sw: 0.025, charSpacing: 60 },
    css: {
      fontFamily: '"Bebas Neue"',
      color: 'transparent',
      WebkitTextStroke: '1px #ff4f7b',
      fontSize: 24,
      letterSpacing: '.06em',
    },
    bg: '#ffffff',
  },
  {
    name: 'Elegante',
    text: 'Elegante',
    k: 0.09,
    props: { fontFamily: 'Playfair Display', fontWeight: '900', fontStyle: 'italic', fill: '#1d1d1f' },
    css: {
      fontFamily: '"Playfair Display"',
      fontWeight: 900,
      fontStyle: 'italic',
      color: '#1d1d1f',
      fontSize: 20,
    },
    bg: '#f1ece4',
  },
  {
    name: 'Cómic',
    text: '¡BOOM!',
    k: 0.12,
    props: {
      fontFamily: 'Bangers',
      fill: '#ffd400',
      stroke: '#111111',
      sw: 0.05,
      charSpacing: 40,
      shadow: { color: '#111111', blur: 0, offsetX: 0.05, offsetY: 0.05 },
    },
    css: {
      fontFamily: 'Bangers',
      color: '#ffd400',
      WebkitTextStroke: '1px #111',
      paintOrder: 'stroke fill',
      textShadow: '2px 2px 0 #111',
      fontSize: 24,
      letterSpacing: '.04em',
    },
    bg: '#3aa0ff',
  },
  {
    name: 'Etiqueta',
    text: 'OFERTA',
    k: 0.07,
    props: {
      fontFamily: 'Montserrat',
      fontWeight: '900',
      fill: '#ffffff',
      textBackgroundColor: '#ff4f7b',
      charSpacing: 80,
    },
    css: {
      fontFamily: 'Montserrat',
      fontWeight: 900,
      color: '#fff',
      background: '#ff4f7b',
      padding: '2px 4px',
      fontSize: 15,
      letterSpacing: '.08em',
    },
    bg: '#ffffff',
  },
  {
    name: 'Retro',
    text: 'Retro',
    k: 0.1,
    props: {
      fontFamily: 'Pacifico',
      fill: '#ff6b35',
      shadow: { color: '#2ec4b6', blur: 0, offsetX: 0.04, offsetY: 0.04 },
    },
    css: { fontFamily: 'Pacifico', color: '#ff6b35', textShadow: '2px 2px 0 #2ec4b6', fontSize: 20 },
    bg: '#fff3d6',
  },
  {
    name: 'Marcador',
    text: 'Marcador',
    k: 0.085,
    props: { fontFamily: 'Permanent Marker', fill: '#0a84ff' },
    css: { fontFamily: '"Permanent Marker"', color: '#0a84ff', fontSize: 18 },
    bg: '#ffffff',
  },
];

/** Propiedades reales de un estilo listo para un diseño de escala `scale`. */
export function presetProps(p: TextPreset, scale: number): TextProps {
  const fontSize = Math.round(scale * p.k);
  const { sw, shadow, ...rest } = p.props;
  const props: TextProps = { ...rest, fontSize };
  if (sw) props.strokeWidth = Math.max(1, Math.round(fontSize * sw));
  if (shadow)
    props.shadow = {
      color: shadow.color,
      blur: Math.round(fontSize * shadow.blur),
      offsetX: Math.round(fontSize * shadow.offsetX),
      offsetY: Math.round(fontSize * shadow.offsetY),
    };
  return props;
}

export type AddKind = 'title' | 'subtitle' | 'body';

/** Texto y propiedades de los botones "Agregar un título / subtítulo / texto de cuerpo". */
export function addButtonProps(
  kind: AddKind,
  scale: number,
  designWidth: number,
): { text: string; props: TextProps } {
  switch (kind) {
    case 'title':
      return {
        text: 'Tu título',
        props: {
          fontFamily: 'Outfit',
          fontWeight: '800',
          fontSize: Math.round(scale * 0.09),
          fill: '#111111',
        },
      };
    case 'subtitle':
      return {
        text: 'Tu subtítulo',
        props: {
          fontFamily: 'Outfit',
          fontWeight: '600',
          fontSize: Math.round(scale * 0.055),
          fill: '#222222',
        },
      };
    case 'body':
      return {
        text: 'Escribí acá tu texto. Hacé doble clic para editarlo.',
        props: {
          fontFamily: 'Inter',
          fontSize: Math.round(scale * 0.032),
          fill: '#333333',
          width: designWidth * 0.6,
          lineHeight: 1.35,
        },
      };
  }
}

/** Mayúsculas: Fabric no tiene text-transform; se guarda el texto original en erData. */
export function toggleUpper(
  text: string,
  data: Record<string, unknown> | undefined,
  on: boolean,
): { text: string; data: Record<string, unknown> } {
  const d: Record<string, unknown> = { ...(data ?? {}) };
  if (on) {
    if (!d.upper) d.raw = text;
    d.upper = true;
    return { text: text.toUpperCase(), data: d };
  }
  const raw = typeof d.raw === 'string' ? d.raw : null;
  delete d.upper;
  delete d.raw;
  return { text: raw != null && raw.toUpperCase() === text ? raw : text, data: d };
}

/** true si un peso de letra es negrita. */
export const isBoldWeight = (w: unknown): boolean => w === 'bold' || Number(w) >= 600;
