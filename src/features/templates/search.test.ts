import { describe, expect, it } from 'vitest';
import { matchesSearch } from './search';

describe('buscador de plantillas', () => {
  it('ignora tildes y mayúsculas', () => {
    expect(matchesSearch('NEON', ['Gamer neón', 'YouTube'])).toBe(true);
    expect(matchesSearch('cumpleaños', ['Cumpleaños', 'Invitaciones'])).toBe(true);
  });

  it('busca también por categoría y pide todas las palabras', () => {
    expect(matchesSearch('youtube gamer', ['Gamer neón', 'YouTube'])).toBe(true);
    expect(matchesSearch('youtube boda', ['Gamer neón', 'YouTube'])).toBe(false);
  });

  it('sin texto muestra todo', () => {
    expect(matchesSearch('  ', ['Frase'])).toBe(true);
  });
});
