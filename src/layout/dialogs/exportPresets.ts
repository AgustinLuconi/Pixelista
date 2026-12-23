// Usos listos del diálogo Exportar (lógica pura).
import type { ImageFormat } from '@/core/types';

export interface ExportSettings {
  format: ImageFormat;
  mult: number;
  quality: number;
  transparent: boolean;
}

export interface ExportPreset extends ExportSettings {
  id: string;
  name: string;
  info: string;
}

export const EXPORT_PRESETS: readonly ExportPreset[] = [
  {
    id: 'social',
    name: 'Instagram y redes',
    info: 'JPG en buena calidad',
    format: 'jpeg',
    mult: 1,
    quality: 92,
    transparent: false,
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    info: 'JPG liviano, se manda rápido',
    format: 'jpeg',
    mult: 1,
    quality: 80,
    transparent: false,
  },
  {
    id: 'print',
    name: 'Imprimir',
    info: 'PNG al doble de tamaño',
    format: 'png',
    mult: 2,
    quality: 92,
    transparent: false,
  },
  {
    id: 'transparent',
    name: 'Fondo transparente',
    info: 'PNG sin el color de fondo',
    format: 'png',
    mult: 1,
    quality: 92,
    transparent: true,
  },
];

/** Uso que coincide con los ajustes elegidos, o null si se tocaron a mano. */
export function matchPreset(s: ExportSettings): string | null {
  const p = EXPORT_PRESETS.find(
    (p) =>
      p.format === s.format &&
      p.mult === s.mult &&
      (p.format === 'png' ? p.transparent === s.transparent : p.quality === s.quality),
  );
  return p?.id ?? null;
}
