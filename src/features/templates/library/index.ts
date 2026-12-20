// Plantillas originales de Pixelista. Cada una devuelve { width, height, background, objects }
// con objetos Fabric nuevos (formas, degradados y texto). Los huecos para fotos son rects con
// erRole 'image-slot' (ver src/lib/photofit.ts).
import type { CategoryId, SizeDef, TemplateDef } from './types';
import { YOUTUBE } from './youtube';
import { POST } from './post';
import { STORY } from './story';
import { COVER } from './cover';
import { INVITE } from './invite';
import { PROMO } from './promo';

export type { CategoryId, SizeDef, TemplateData, TemplateDef } from './types';

export const CATEGORIES: readonly (readonly ['all' | CategoryId, string])[] = [
  ['all', 'Todas'],
  ['youtube', 'YouTube'],
  ['post', 'Posts'],
  ['story', 'Historias'],
  ['cover', 'Portadas'],
  ['invite', 'Invitaciones'],
  ['promo', 'Ofertas'],
];

export const TEMPLATES: readonly TemplateDef[] = [
  ...YOUTUBE,
  ...POST,
  ...STORY,
  ...COVER,
  ...INVITE,
  ...PROMO,
];

/** Tamaños extra (además de SIZE_PRESETS del núcleo). */
export const EXTRA_SIZES: readonly SizeDef[] = [
  { id: 'fb-cover', group: 'Portadas', name: 'Portada de Facebook', w: 851, h: 315 },
  { id: 'yt-banner', group: 'Portadas', name: 'Banner de YouTube', w: 2560, h: 1440 },
  { id: 'x-header', group: 'Portadas', name: 'Encabezado de X', w: 1500, h: 500 },
  { id: 'x-post', group: 'Redes', name: 'Post de X', w: 1600, h: 900 },
  { id: 'playlist', group: 'Portadas', name: 'Portada de playlist', w: 1000, h: 1000 },
  { id: 'pinterest', group: 'Redes', name: 'Pin vertical', w: 1000, h: 1500 },
  { id: 'flyer', group: 'Impresión', name: 'Flyer (A5, 150 ppp)', w: 874, h: 1240 },
  { id: 'card', group: 'Impresión', name: 'Tarjeta personal', w: 1050, h: 600 },
  { id: 'slide', group: 'Presentaciones', name: 'Presentación 16:9', w: 1920, h: 1080 },
];
