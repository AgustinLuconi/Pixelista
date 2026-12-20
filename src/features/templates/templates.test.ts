import { describe, expect, it } from 'vitest';
import type { PxObject } from '@/core/types';
import { CATEGORIES, EXTRA_SIZES, TEMPLATES } from './library';
import { fontSpecs } from './templates';
import { SIZE_PRESETS } from '@/core/presets';

describe('biblioteca de plantillas', () => {
  it('hay 24 plantillas con ids únicos en 6 categorías', () => {
    expect(TEMPLATES).toHaveLength(24);
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(24);
    const cats = new Set(CATEGORIES.map(([id]) => id));
    expect(cats.size).toBe(7);
    for (const t of TEMPLATES) expect(cats.has(t.cat)).toBe(true);
    for (const [id] of CATEGORIES.slice(1)) expect(TEMPLATES.some((t) => t.cat === id)).toBe(true);
  });

  it('cada plantilla arma objetos nuevos en cada llamada', () => {
    for (const t of TEMPLATES) {
      const a = t.build();
      const b = t.build();
      expect(a.width, t.id).toBeGreaterThan(0);
      expect(a.height, t.id).toBeGreaterThan(0);
      expect(a.objects.length, t.id).toBeGreaterThan(0);
      expect(a.objects[0]).not.toBe(b.objects[0]);
      expect(a.background).toMatch(/^#/);
    }
  });

  it('los huecos para fotos tienen rol, id y no se repiten entre llamadas', () => {
    const t = TEMPLATES.find((x) => x.id === 'yt-podcast');
    if (!t) throw new Error('falta yt-podcast');
    const slots = t.build().objects.filter((o) => (o as PxObject).erRole === 'image-slot') as PxObject[];
    expect(slots).toHaveLength(2);
    expect(slots[0]?.id).toMatch(/^slot/);
    expect(slots[0]?.id).not.toBe(slots[1]?.id);
    const again = t.build().objects.find((o) => (o as PxObject).erRole === 'image-slot') as PxObject;
    expect(again.id).not.toBe(slots[0]?.id);
  });

  it('los fondos con degradado quedan bloqueados', () => {
    const t = TEMPLATES.find((x) => x.id === 'yt-gamer');
    const first = t?.build().objects[0] as PxObject | undefined;
    expect(first?.erRole).toBe('background');
    expect(first?.selectable).toBe(false);
  });

  it('suma 15 tamaños entre los del núcleo y los extra', () => {
    const all = [...SIZE_PRESETS, ...EXTRA_SIZES];
    expect(all).toHaveLength(15);
    expect(new Set(all.map((s) => s.id)).size).toBe(15);
  });
});

describe('fontSpecs', () => {
  it('junta las fuentes de los textos sin repetir', () => {
    const t = TEMPLATES.find((x) => x.id === 'inv-boda');
    if (!t) throw new Error('falta inv-boda');
    const specs = fontSpecs(t.build().objects);
    expect(specs).toContain('italic 400 40px "Playfair Display"');
    expect(specs).toContain('900 40px "Playfair Display"');
    expect(new Set(specs).size).toBe(specs.length);
  });
});
