import type { FabricObject } from 'fabric';

/** Diseño serializado: lo que se guarda en el historial y en el navegador. */
export interface DesignData {
  v: 1;
  width: number;
  height: number;
  background: string | null;
  objects: Record<string, unknown>[];
}

/** Propiedades propias de Pixelista que se guardan con cada objeto. */
export interface PixelistaProps {
  id?: string;
  /** Rol del objeto: 'background', 'bg-gradient', 'collage-cell', 'image-slot', 'vignette'… */
  erRole?: string;
  /** Datos de la herramienta que creó el objeto (JSON simple). */
  erData?: Record<string, unknown>;
  /** Objetos temporales (marcas de pincel, guías) que no entran en el historial. */
  excludeFromHistory?: boolean;
}

export type PxObject = FabricObject & PixelistaProps;

export type ImageFormat = 'png' | 'jpeg' | 'webp';
