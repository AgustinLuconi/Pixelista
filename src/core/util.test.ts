import { describe, expect, it } from 'vitest';
import { clamp, safeFilename } from './util';

describe('util', () => {
  it('clamp limita el valor', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
  });
  it('safeFilename quita caracteres inválidos', () => {
    expect(safeFilename('mi/diseño:1', 'x')).toBe('mi-diseño-1');
    expect(safeFilename('   ', 'pixelista')).toBe('pixelista');
  });
});
