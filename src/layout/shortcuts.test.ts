import { shortcutFor, type KeyLike, type ShortcutContext } from './shortcuts';

const k = (key: string, mods: Partial<KeyLike> = {}): KeyLike => ({
  key,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...mods,
});
const free: ShortcutContext = { typing: false, inPanel: false, hasSelection: true };

describe('shortcutFor', () => {
  it('deshacer y rehacer con Ctrl o Cmd', () => {
    expect(shortcutFor(k('z', { ctrlKey: true }), free)).toBe('undo');
    expect(shortcutFor(k('Z', { metaKey: true, shiftKey: true }), free)).toBe('redo');
    expect(shortcutFor(k('y', { ctrlKey: true }), free)).toBe('redo');
  });

  it('no hace nada mientras se escribe', () => {
    expect(shortcutFor(k('z', { ctrlKey: true }), { ...free, typing: true })).toBeNull();
    expect(shortcutFor(k('Backspace'), { ...free, typing: true })).toBeNull();
  });

  it('con el foco en un panel, deshacer sigue andando pero Supr y flechas no tocan el lienzo', () => {
    const panel = { ...free, inPanel: true };
    expect(shortcutFor(k('z', { ctrlKey: true }), panel)).toBe('undo');
    expect(shortcutFor(k('Delete'), panel)).toBeNull();
    expect(shortcutFor(k('ArrowUp'), panel)).toBeNull();
    expect(shortcutFor(k('c', { ctrlKey: true }), panel)).toBeNull();
  });

  it('las acciones sobre la selección necesitan algo seleccionado', () => {
    const none = { ...free, hasSelection: false };
    expect(shortcutFor(k('Delete'), none)).toBeNull();
    expect(shortcutFor(k('Escape'), none)).toBeNull();
    expect(shortcutFor(k('d', { ctrlKey: true }), none)).toBeNull();
    expect(shortcutFor(k('a', { ctrlKey: true }), none)).toBe('selectAll');
    expect(shortcutFor(k('Delete'), free)).toBe('delete');
    expect(shortcutFor(k('ArrowLeft', { shiftKey: true }), free)).toBe('nudge');
  });

  it('zoom, exportar y ayuda', () => {
    expect(shortcutFor(k('0', { ctrlKey: true }), free)).toBe('zoomFit');
    expect(shortcutFor(k('=', { ctrlKey: true }), free)).toBe('zoomIn');
    expect(shortcutFor(k('-', { metaKey: true }), free)).toBe('zoomOut');
    expect(shortcutFor(k('E', { ctrlKey: true, shiftKey: true }), free)).toBe('export');
    expect(shortcutFor(k('?', { shiftKey: true }), free)).toBe('help');
  });

  it('Alt + flecha queda libre para el panel Capas', () => {
    expect(shortcutFor(k('ArrowDown', { altKey: true }), free)).toBeNull();
  });
});
