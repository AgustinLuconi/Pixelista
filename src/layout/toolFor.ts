// Qué herramienta abre el botón "Opciones" de la barra de la selección, según lo seleccionado.

export interface Selected {
  type?: string;
  erRole?: string;
  multiple?: boolean;
}

export function toolFor(o: Selected): string {
  if (o.multiple) return 'layers';
  const role = o.erRole ?? '';
  if (role.startsWith('collage')) return 'collage';
  if (role === 'image-slot' || role === 'slot-photo') return 'templates';
  if (role === 'sticker' || role.startsWith('sticker-')) return 'stickers';
  const t = (o.type ?? '').toLowerCase();
  if (t === 'textbox' || t === 'i-text' || t === 'text') return 'text';
  if (t === 'image') return 'filters';
  return 'elements';
}
