import { remember } from './recent';

describe('imágenes recientes', () => {
  it('la última va primero y no se repite', () => {
    expect(remember(['a', 'b'], 'c')).toEqual(['c', 'a', 'b']);
    expect(remember(['a', 'b', 'c'], 'b')).toEqual(['b', 'a', 'c']);
  });
  it('se queda con las más nuevas', () => {
    expect(remember(['a', 'b', 'c'], 'd', 3)).toEqual(['d', 'a', 'b']);
  });
});
