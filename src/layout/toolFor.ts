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

/** Paneles que muestran opciones de lo seleccionado: estos pueden cambiar solos. Los demás no se interrumpen. */
const FOLLOWS = ['templates', 'text', 'elements', 'filters'];

/**
 * En el celular, con el panel abierto: qué panel mostrar al tocar un objeto que corresponde a la herramienta
 * `selected`. Devuelve null si el panel abierto ya sirve o si no hay que interrumpirlo.
 */
export function panelForSelection(current: string | null, selected: string | null): string | null {
  if (!current || !selected || selected === current || selected === 'layers') return null;
  // En "Subir" hay opciones para la foto elegida: solo se cambia si se tocó otra cosa.
  if (current === 'uploads') return selected === 'filters' ? null : selected;
  return FOLLOWS.includes(current) ? selected : null;
}
