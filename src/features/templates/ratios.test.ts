import { describe, expect, it } from 'vitest';
import { TEMPLATES } from './library';
import { templateRatio } from './ratios';

describe('proporción de las plantillas', () => {
  it.each(TEMPLATES.map((t) => [t.name, t] as const))('%s coincide con su diseño', (_name, t) => {
    const d = t.build();
    expect(templateRatio(t)).toBeCloseTo(d.width / d.height, 2);
  });
});
