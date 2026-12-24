import { describe, expect, it } from 'vitest';
import { groupOf, TOOL_GROUPS, toolToOpen } from './toolGroups';

describe('pestañas del celular', () => {
  it('cada herramienta está en un solo grupo', () => {
    const ids = TOOL_GROUPS.flatMap((g) => g.tools.map(([id]) => id));
    expect([...ids].sort()).toEqual(
      [
        'templates',
        'text',
        'uploads',
        'elements',
        'filters',
        'bg-remove',
        'eraser',
        'stickers',
        'collage',
        'layers',
      ].sort(),
    );
  });

  it('encuentra el grupo de una herramienta', () => {
    expect(groupOf('eraser')?.id).toBe('photos');
    expect(groupOf(null)).toBeUndefined();
  });

  it('abre lo que sirve para lo seleccionado, o la primera', () => {
    const photos = groupOf('uploads')!;
    expect(toolToOpen(photos, 'filters')).toBe('filters');
    expect(toolToOpen(photos, 'text')).toBe('uploads');
    expect(toolToOpen(photos, null)).toBe('uploads');
  });
});
