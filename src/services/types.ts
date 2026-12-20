// Capa de datos y servicios. La app solo habla con estas interfaces, nunca con IndexedDB, la IA o
// un servidor directamente. Hoy todo es local (en el navegador); para sumar un backend (por ejemplo
// Supabase) alcanza con escribir otra implementación y elegirla en src/services/index.ts.
import type { DesignData } from '@/core/types';

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: number;
}

/** Dónde se guardan los diseños. Local: IndexedDB. A futuro: base de datos en la nube con cuentas. */
export interface ProjectStore {
  load(id: string): Promise<DesignData | null>;
  save(id: string, data: DesignData, name?: string): Promise<void>;
  list(): Promise<ProjectSummary[]>;
  remove(id: string): Promise<void>;
}

/** Dónde se guardan las imágenes de un diseño. Local: dentro del diseño como dataURL. A futuro: almacenamiento de archivos. */
export interface AssetStore {
  /** Guarda un archivo y devuelve la URL con la que el diseño lo referencia. */
  put(file: Blob): Promise<string>;
}

export interface AIProgress {
  onProgress?: (fraction: number, label?: string) => void;
}

export type ImageInput = HTMLCanvasElement | HTMLImageElement;

/** Procesamiento con IA. Local: modelos en Web Workers. A futuro: modelos más grandes en un servidor. */
export interface AIService {
  /** Máscara del sujeto (blanco = sujeto), del mismo tamaño que la imagen. */
  getMask(image: ImageInput, opts?: AIProgress): Promise<HTMLCanvasElement>;
  /** Copia de la imagen con el fondo transparente. */
  removeBackground(image: ImageInput, opts?: AIProgress): Promise<HTMLCanvasElement>;
  /** Rellena lo marcado en blanco en la máscara. */
  inpaint(image: HTMLCanvasElement, mask: HTMLCanvasElement, opts?: AIProgress): Promise<HTMLCanvasElement>;
  /** true si el modelo de quitar fondo ya está cargado (para avisar que la primera vez tarda más). */
  isSegmentationReady(): boolean;
}

export interface Services {
  /** Nombre de la implementación activa ('local' por ahora). */
  readonly backend: string;
  readonly projects: ProjectStore;
  readonly assets: AssetStore;
  readonly ai: AIService;
}
