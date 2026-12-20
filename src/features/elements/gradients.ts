// Degradados para el fondo del diseño. Datos y cuentas puras (sin Fabric).

export interface GradientDef {
  name: string;
  stops: readonly string[];
  /** Ángulo como en CSS: 0° hacia arriba, 90° hacia la derecha, 180° hacia abajo. */
  angle: number;
}

export const GRADIENTS: readonly GradientDef[] = [
  { name: 'Atardecer', stops: ['#ff7e5f', '#feb47b'], angle: 135 },
  { name: 'Océano', stops: ['#2193b0', '#6dd5ed'], angle: 180 },
  { name: 'Uva', stops: ['#8e2de2', '#4a00e0'], angle: 135 },
  { name: 'Menta', stops: ['#43e97b', '#38f9d7'], angle: 135 },
  { name: 'Fuego', stops: ['#f12711', '#f5af19'], angle: 90 },
  { name: 'Noche', stops: ['#0f2027', '#2c5364'], angle: 180 },
  { name: 'Rosa', stops: ['#ff9a9e', '#fecfef'], angle: 135 },
  { name: 'Durazno', stops: ['#ffecd2', '#fcb69f'], angle: 180 },
  { name: 'Neón', stops: ['#fc466b', '#3f5efb'], angle: 90 },
];

/** Coordenadas (en proporción 0..1) de un degradado lineal con ángulo CSS. */
export function gradientCoords(angle: number): { x1: number; y1: number; x2: number; y2: number } {
  const a = (angle * Math.PI) / 180;
  const dx = Math.sin(a) / 2;
  const dy = -Math.cos(a) / 2;
  const r = (n: number) => Math.round(n * 1e6) / 1e6;
  return { x1: r(0.5 - dx), y1: r(0.5 - dy), x2: r(0.5 + dx), y2: r(0.5 + dy) };
}

/** Paradas de color repartidas de forma pareja entre 0 y 1. */
export function colorStops(stops: readonly string[]): { offset: number; color: string }[] {
  return stops.map((color, k) => ({ offset: stops.length > 1 ? k / (stops.length - 1) : 0, color }));
}

/** CSS equivalente (para la vista previa del panel). */
export const cssGradient = (g: GradientDef): string =>
  `linear-gradient(${g.angle}deg, ${g.stops.join(', ')})`;
