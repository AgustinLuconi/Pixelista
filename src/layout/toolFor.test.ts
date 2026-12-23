import { describe, expect, it } from 'vitest';
import { toolFor } from './toolFor';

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
