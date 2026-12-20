// Tamaños de diseño listos para usar. La herramienta de plantillas suma más.
export interface SizePreset {
  id: string;
  group: string;
  name: string;
  w: number;
  h: number;
}

export const SIZE_PRESETS: SizePreset[] = [
  { id: 'ig-post', group: 'Redes', name: 'Publicación cuadrada', w: 1080, h: 1080 },
  { id: 'ig-portrait', group: 'Redes', name: 'Publicación vertical', w: 1080, h: 1350 },
  { id: 'story', group: 'Redes', name: 'Historia o reel', w: 1080, h: 1920 },
  { id: 'yt-thumb', group: 'Portadas', name: 'Miniatura de YouTube', w: 1280, h: 720 },
  { id: 'sticker', group: 'Stickers', name: 'Sticker', w: 512, h: 512 },
  { id: 'a4', group: 'Impresión', name: 'Hoja A4 (150 ppp)', w: 1240, h: 1754 },
];
