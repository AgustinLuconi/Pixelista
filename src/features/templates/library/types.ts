import type { FabricObject } from 'fabric';

export type CategoryId = 'youtube' | 'post' | 'story' | 'cover' | 'invite' | 'promo';

/** Lo que arma una plantilla: objetos Fabric nuevos en cada llamada. */
export interface TemplateData {
  width: number;
  height: number;
  /** Color liso del lienzo (los degradados van en un rect de fondo bloqueado). */
  background: string;
  objects: FabricObject[];
}

export interface TemplateDef {
  id: string;
  cat: CategoryId;
  name: string;
  build(): TemplateData;
}

export interface SizeDef {
  id: string;
  group: string;
  name: string;
  w: number;
  h: number;
}
