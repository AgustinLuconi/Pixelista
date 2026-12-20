// Filtros predefinidos (un clic). Lógica pura.
import { compose, lerpM, OPS, type Matrix, type Op } from './matrix';

/** Matrices clásicas que trae Fabric. */
const FAB = {
  kodachrome: [
    1.12855, -0.39673, -0.03992, 0, 0.24991, -0.16404, 1.08352, -0.05498, 0, 0.09698, -0.16786, -0.56034,
    1.60148, 0, 0.13972, 0, 0, 0, 1, 0,
  ],
  technicolor: [
    1.91252, -0.85453, -0.09155, 0, 0.04624, -0.30878, 1.76589, -0.10601, 0, -0.27589, -0.2311, -0.75018,
    1.84759, 0, 0.12137, 0, 0, 0, 1, 0,
  ],
  polaroid: [
    1.438, -0.062, -0.062, 0, 0, -0.122, 1.378, -0.122, 0, 0, -0.016, -0.016, 1.483, 0, 0, 0, 0, 0, 1, 0,
  ],
  brownie: [
    0.5997, 0.34553, -0.27082, 0, 0.186, -0.0377, 0.86095, 0.15059, 0, -0.1449, 0.24113, -0.07441, 0.44972, 0,
    -0.02965, 0, 0, 0, 1, 0,
  ],
  vintage: [
    0.62793, 0.32021, -0.03965, 0, 0.03784, 0.02578, 0.64411, 0.03259, 0, 0.02926, 0.0466, -0.08512, 0.52416,
    0, 0.02023, 0, 0, 0, 1, 0,
  ],
};

export interface Preset {
  id: string;
  name: string;
  /** Operaciones de color. */
  ops: Op[];
  /** Grano y viñeta que también escalan con la intensidad (0..100). */
  extra?: { grain?: number; vignette?: number };
}

export const PRESETS: readonly Preset[] = [
  { id: 'original', name: 'Original', ops: [] },
  {
    id: 'vivido',
    name: 'Vívido',
    ops: [
      ['saturation', 0.4],
      ['contrast', 0.14],
      ['brightness', 0.02],
    ],
  },
  {
    id: 'calido',
    name: 'Cálido',
    ops: [
      ['temperature', 0.6],
      ['saturation', 0.1],
      ['brightness', 0.03],
    ],
  },
  {
    id: 'frio',
    name: 'Frío',
    ops: [
      ['temperature', -0.6],
      ['saturation', -0.05],
      ['brightness', 0.02],
    ],
  },
  {
    id: 'byn',
    name: 'B/N',
    ops: [
      ['saturation', -1],
      ['contrast', 0.12],
    ],
  },
  { id: 'sepia', name: 'Sepia', ops: [['sepia'], ['contrast', 0.05]] },
  {
    id: 'retro',
    name: 'Retro',
    ops: [
      ['raw', lerpM(OPS.sepia(), 0.4)],
      ['fade', 0.12],
      ['contrast', -0.08],
      ['temperature', 0.25],
    ],
    extra: { grain: 18 },
  },
  {
    id: 'mate',
    name: 'Mate',
    ops: [
      ['fade', 0.2],
      ['contrast', -0.12],
      ['saturation', -0.18],
    ],
  },
  {
    id: 'drama',
    name: 'Drama',
    ops: [
      ['contrast', 0.5],
      ['saturation', -0.3],
      ['brightness', -0.06],
    ],
    extra: { vignette: 55 },
  },
  {
    id: 'noche',
    name: 'Noche',
    ops: [
      ['temperature', -0.7],
      ['tint', [0.75, 0.85, 1.1], 0.4],
      ['brightness', -0.12],
      ['contrast', 0.15],
      ['saturation', -0.25],
    ],
    extra: { vignette: 35 },
  },
  {
    id: 'vintage',
    name: 'Vintage',
    ops: [
      ['raw', FAB.vintage],
      ['fade', 0.08],
    ],
    extra: { vignette: 40, grain: 12 },
  },
  {
    id: 'pastel',
    name: 'Pastel',
    ops: [
      ['fade', 0.22],
      ['saturation', -0.3],
      ['brightness', 0.08],
      ['tint', [1.05, 0.96, 1.05], 0.5],
    ],
  },
  { id: 'kodachrome', name: 'Kodachrome', ops: [['raw', FAB.kodachrome]] },
  {
    id: 'technicolor',
    name: 'Technicolor',
    ops: [
      ['raw', FAB.technicolor],
      ['saturation', -0.1],
    ],
  },
  {
    id: 'polaroid',
    name: 'Polaroid',
    ops: [
      ['raw', FAB.polaroid],
      ['fade', 0.06],
    ],
  },
  {
    id: 'dorado',
    name: 'Dorado',
    ops: [
      ['temperature', 0.45],
      ['tint', [1.08, 0.98, 0.78], 0.6],
      ['contrast', 0.1],
      ['saturation', 0.15],
    ],
  },
  {
    id: 'pop',
    name: 'Pop',
    ops: [
      ['saturation', 0.75],
      ['contrast', 0.28],
      ['hue', 6],
    ],
  },
  {
    id: 'lomo',
    name: 'Lomo',
    ops: [
      ['contrast', 0.35],
      ['saturation', 0.3],
      ['temperature', 0.15],
    ],
    extra: { vignette: 75 },
  },
  {
    id: 'cine',
    name: 'Cine',
    ops: [
      ['contrast', 0.2],
      ['tint', [0.92, 1.0, 1.08], 0.5],
      ['saturation', -0.12],
      ['fade', 0.05],
    ],
    extra: { vignette: 25 },
  },
  { id: 'brownie', name: 'Café', ops: [['raw', FAB.brownie]] },
  {
    id: 'noir',
    name: 'Noir',
    ops: [
      ['saturation', -1],
      ['contrast', 0.6],
      ['brightness', -0.05],
    ],
    extra: { vignette: 50, grain: 10 },
  },
  { id: 'negativo', name: 'Negativo', ops: [['invert']] },
];

const ORIGINAL = PRESETS[0] as Preset;
const matrices = new Map<string, Matrix>(PRESETS.map((p) => [p.id, compose(p.ops)]));

/** Filtro por id (si no existe, "Original"). */
export const presetById = (id: unknown): Preset => PRESETS.find((p) => p.id === id) ?? ORIGINAL;

/** Matriz completa (intensidad 100 %) de un filtro. */
export const presetMatrix = (id: string): Matrix => [...(matrices.get(presetById(id).id) ?? [])];
