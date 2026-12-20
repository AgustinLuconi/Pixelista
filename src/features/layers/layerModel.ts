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

/** Nombre legible de una capa. */
export function layerName(o: LayerLike): string {
  if (o.erRole === 'bg-gradient') return 'Fondo degradado';
  if (o.erRole === 'background') return 'Fondo (imagen)';
  if (o.isText) {
    const words = String(o.text ?? '')
      .trim()
      .split(/\s+/)
      .slice(0, 4)
      .join(' ');
    return 'Texto: ' + (words.length > 28 ? words.slice(0, 28) + '…' : words || '(vacío)');
  }
  if (o.type === 'image') return 'Imagen';
  if (o.type === 'group') return 'Grupo';
  const shape = typeof o.erData?.shape === 'string' ? shapeName(o.erData.shape) : undefined;
  if (shape) return 'Forma: ' + shape;
  if (o.type === 'path' && !o.erData) return 'Dibujo';
  return 'Forma';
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
