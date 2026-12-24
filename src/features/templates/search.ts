// Buscador de plantillas (lógica pura): sin importar mayúsculas ni tildes.

const plain = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** Verdadero si todas las palabras buscadas aparecen en alguno de los textos. */
export function matchesSearch(query: string, texts: readonly string[]): boolean {
  const all = plain(texts.join(' '));
  return plain(query)
    .split(/\s+/)
    .every((w) => all.includes(w));
}
