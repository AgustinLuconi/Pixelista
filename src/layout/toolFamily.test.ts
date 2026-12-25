import { describe, expect, it } from 'vitest';
import { TOOLS } from '@/features/registry';
import { familyOf, startsFamily } from './toolFamily';

describe('familias de herramientas', () => {
  it('en la barra, cada familia queda junta y en orden', () => {
    const ids = TOOLS.map((t) => t.id);
    const starts = ids.filter((_, i) => startsFamily(ids, i));
    expect(starts.map(familyOf)).toEqual(['photo', 'assemble', 'layers']);
  });
  it('una herramienta desconocida usa el color principal', () => {
    expect(familyOf('otra')).toBe('create');
    expect(familyOf(null)).toBe('create');
  });
});
