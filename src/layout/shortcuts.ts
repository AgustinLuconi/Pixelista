// Atajos de teclado: lógica pura (qué acción corresponde a cada tecla) y la lista que muestra la ayuda.

export type ShortcutAction =
  | 'undo'
  | 'redo'
  | 'delete'
  | 'duplicate'
  | 'copy'
  | 'cut'
  | 'selectAll'
  | 'deselect'
  | 'nudge'
  | 'zoomIn'
  | 'zoomOut'
  | 'zoomFit'
  | 'zoom100'
  | 'export'
  | 'help';

export interface KeyLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

export interface ShortcutContext {
  /** El foco está en un campo de texto o se está editando un texto del lienzo. */
  typing: boolean;
  /** El foco está en un panel o diálogo (botones, lista de capas). */
  inPanel: boolean;
  hasSelection: boolean;
}

/** Devuelve la acción del atajo, o null si la tecla no es un atajo en este contexto. */
export function shortcutFor(e: KeyLike, ctx: ShortcutContext): ShortcutAction | null {
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  if (ctx.typing) return null;
  if (mod && !e.altKey) {
    if (key === 'z') return e.shiftKey ? 'redo' : 'undo';
    if (key === 'y') return 'redo';
    if (key === 'e' && e.shiftKey) return 'export';
    if (key === '0') return 'zoomFit';
    if (key === '1') return 'zoom100';
    if (key === '=' || key === '+') return 'zoomIn';
    if (key === '-') return 'zoomOut';
    if (ctx.inPanel) return null;
    if (key === 'd') return ctx.hasSelection ? 'duplicate' : null;
    if (key === 'c') return ctx.hasSelection ? 'copy' : null;
    if (key === 'x') return ctx.hasSelection ? 'cut' : null;
    if (key === 'a') return 'selectAll';
    return null;
  }
  if (mod || e.altKey) return null;
  if (e.key === '?') return 'help';
  if (ctx.inPanel) return null;
  if (e.key === 'Escape') return ctx.hasSelection ? 'deselect' : null;
  if (e.key === 'Delete' || e.key === 'Backspace') return ctx.hasSelection ? 'delete' : null;
  if (e.key.startsWith('Arrow')) return ctx.hasSelection ? 'nudge' : null;
  return null;
}

const MAC =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const MOD = MAC ? '⌘' : 'Ctrl';

/** Lista para el diálogo de ayuda. */
export const SHORTCUT_HELP: readonly (readonly [string, string])[] = [
  [`${MOD} + Z`, 'Deshacer'],
  [`${MOD} + Shift + Z  ·  ${MOD} + Y`, 'Rehacer'],
  [`${MOD} + C  ·  ${MOD} + V`, 'Copiar y pegar'],
  [`${MOD} + X`, 'Cortar'],
  [`${MOD} + D`, 'Duplicar'],
  [`${MOD} + A`, 'Seleccionar todo'],
  ['Supr', 'Borrar lo seleccionado'],
  ['Flechas (con Shift, de a 10 px)', 'Mover lo seleccionado'],
  ['Esc', 'Quitar la selección'],
  ['Alt mientras movés', 'Mover sin imán (sin pegarse al centro ni a los bordes)'],
  [`${MOD} + rueda del mouse  ·  pellizcar`, 'Acercar o alejar'],
  [`${MOD} + 0`, 'Ajustar a la pantalla'],
  [`${MOD} + 1`, 'Tamaño real (100 %)'],
  [`${MOD} + Shift + E`, 'Exportar'],
  [`${MOD} + V con una imagen copiada`, 'Pegar la imagen en el diseño'],
  ['?', 'Ver esta ayuda'],
];
