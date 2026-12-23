// Lógica pura de la herramienta "Capas": nombres legibles y cuentas de alineación.
import { shapeName } from '../elements/shapes';

/** Lo mínimo de un objeto que hace falta para nombrarlo. */
export interface LayerLike {
  type: string;
  erRole?: string;
  erData?: Record<string, unknown>;
  text?: string;
  isText?: boolean;
}

/** Nombres de las capas con un rol propio de Pixelista (marcos, collage, stickers). */
const ROLE_NAMES: Record<string, string> = {
  'image-slot': 'Marco para foto',
  'slot-photo': 'Foto en marco',
  'collage-cell': 'Celda del collage',
  'collage-photo': 'Foto del collage',
  sticker: 'Sticker',
  'sticker-badge': 'Insignia',
};

/** Nombre legible de una capa. */
export function layerName(o: LayerLike): string {
  if (o.erRole === 'bg-gradient') return 'Fondo degradado';
  if (o.erRole === 'background') return o.type === 'image' ? 'Fondo (imagen)' : 'Fondo';
  if (o.isText) {
    const words = String(o.text ?? '')
      .trim()
      .split(/\s+/)
      .slice(0, 4)
      .join(' ');
    return 'Texto: ' + (words.length > 28 ? words.slice(0, 28) + '…' : words || '(vacío)');
  }
  const role = o.erRole ? ROLE_NAMES[o.erRole] : undefined;
  if (role) {
    const index = o.erData?.index;
    if (o.erRole?.startsWith('collage') && typeof index === 'number') return `${role} ${index + 1}`;
    const name = o.erData?.name;
    if (o.erRole === 'sticker-badge' && typeof name === 'string') return `${role}: ${name}`;
    return role;
  }
  if (o.type === 'image') return 'Imagen';
  if (o.type === 'group') return 'Grupo';
  const shape = typeof o.erData?.shape === 'string' ? shapeName(o.erData.shape) : undefined;
  if (shape) return 'Forma: ' + shape;
  if (o.type === 'path' && !o.erData) return 'Dibujo';
  return 'Forma';
}

/**
 * Posición final (en la lista de capas, 0 = arriba) de una fila arrastrada.
 * centers: centro vertical de cada fila en pantalla, en el orden de la lista; y: puntero.
 */
export function dropIndex(centers: readonly number[], from: number, y: number): number {
  let to = 0;
  centers.forEach((c, i) => {
    if (i !== from && y > c) to++;
  });
  return to;
}

/** Mueve un elemento de la posición `from` a `to` (devuelve una copia). */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const out = list.slice();
  const [item] = out.splice(from, 1);
  if (item === undefined) return out;
  out.splice(Math.max(0, Math.min(to, out.length)), 0, item);
  return out;
}

export type AlignTarget = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

/** Desplazamiento para alinear una caja visible con el diseño completo. */
export function alignDelta(
  where: AlignTarget,
  box: { left: number; top: number; width: number; height: number },
  width: number,
  height: number,
): { dx: number; dy: number } {
  switch (where) {
    case 'left':
      return { dx: -box.left, dy: 0 };
    case 'center':
      return { dx: (width - box.width) / 2 - box.left, dy: 0 };
    case 'right':
      return { dx: width - box.width - box.left, dy: 0 };
    case 'top':
      return { dx: 0, dy: -box.top };
    case 'middle':
      return { dx: 0, dy: (height - box.height) / 2 - box.top };
    case 'bottom':
      return { dx: 0, dy: height - box.height - box.top };
  }
}

/** Propiedades que bloquean o desbloquean una capa. */
export function lockProps(locked: boolean) {
  return {
    selectable: !locked,
    evented: !locked,
    hasControls: !locked,
    lockMovementX: locked,
    lockMovementY: locked,
    lockScalingX: locked,
    lockScalingY: locked,
    lockRotation: locked,
  };
}

/**
 * Orden final de la pila después de "Al fondo": los fondos bloqueados (imagen o degradado)
 * vuelven a quedar debajo de todo, en el mismo orden relativo.
 */
export function keepBackgroundsAtBottom<T>(
  stack: readonly T[],
  isLockedBg: (o: T) => boolean,
  moved: readonly T[],
): T[] {
  const bgs = stack.filter((o) => isLockedBg(o) && !moved.includes(o));
  return [...bgs, ...stack.filter((o) => !bgs.includes(o))];
}
