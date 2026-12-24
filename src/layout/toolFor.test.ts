import { describe, expect, it } from 'vitest';
import { panelForSelection, toolFor } from './toolFor';

describe('herramienta para lo seleccionado', () => {
  it('cada tipo abre su panel', () => {
    expect(toolFor({ type: 'Textbox' })).toBe('text');
    expect(toolFor({ type: 'image' })).toBe('filters');
    expect(toolFor({ type: 'rect' })).toBe('elements');
    expect(toolFor({ type: 'image', erRole: 'collage-photo' })).toBe('collage');
    expect(toolFor({ type: 'rect', erRole: 'image-slot' })).toBe('templates');
    expect(toolFor({ type: 'textbox', erRole: 'sticker-caption' })).toBe('stickers');
    expect(toolFor({ type: 'activeselection', multiple: true })).toBe('layers');
  });
});

describe('panel que sigue a lo seleccionado', () => {
  it('cambia al panel de lo que se tocó', () => {
    expect(panelForSelection('templates', 'text')).toBe('text');
    expect(panelForSelection('text', 'filters')).toBe('filters');
    expect(panelForSelection('uploads', 'text')).toBe('text');
  });

  it('no cambia si ya sirve, si no hay nada elegido o si interrumpe otra tarea', () => {
    expect(panelForSelection('text', 'text')).toBeNull();
    expect(panelForSelection('text', null)).toBeNull();
    expect(panelForSelection('uploads', 'filters')).toBeNull();
    expect(panelForSelection('eraser', 'text')).toBeNull();
    expect(panelForSelection('text', 'layers')).toBeNull();
  });
});
