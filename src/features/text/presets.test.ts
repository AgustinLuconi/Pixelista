import { describe, expect, it } from 'vitest';
import { TEXT_PRESETS, addButtonProps, isBoldWeight, presetProps, toggleUpper } from './presets';
import { FONTS } from './fonts';

describe('estilos de texto', () => {
  it('hay 9 estilos y todos usan fuentes incluidas', () => {
    expect(TEXT_PRESETS).toHaveLength(9);
    for (const p of TEXT_PRESETS) expect(FONTS).toContain(p.props.fontFamily);
  });

  it('escala tamaño, contorno y sombra con el diseño', () => {
    const impacto = TEXT_PRESETS.find((p) => p.name === 'Impacto');
    expect(impacto).toBeDefined();
    const props = presetProps(impacto!, 1000);
    expect(props.fontSize).toBe(110);
    expect(props.strokeWidth).toBe(8);
    expect(props).not.toHaveProperty('sw');

    const comic = presetProps(
      TEXT_PRESETS.find((p) => p.name === 'Cómic')!,
      1000,
    );
    expect(comic.shadow).toEqual({ color: '#111111', blur: 0, offsetX: 6, offsetY: 6 });
  });

  it('el contorno nunca queda en 0', () => {
    const contorno = presetProps(
      TEXT_PRESETS.find((p) => p.name === 'Contorno')!,
      200,
    );
    expect(contorno.strokeWidth).toBe(1);
  });

  it('botones de agregar', () => {
    expect(addButtonProps('title', 1080, 1080)).toMatchObject({
      text: 'Tu título',
      props: { fontSize: 97, fontWeight: '800' },
    });
    expect(addButtonProps('subtitle', 1080, 1080).props.fontSize).toBe(59);
    expect(addButtonProps('body', 1080, 1000).props).toMatchObject({ width: 600, lineHeight: 1.35 });
  });

  it('mayúsculas guarda y recupera el texto original', () => {
    const on = toggleUpper('Hola Mundo', { foo: 1 }, true);
    expect(on).toEqual({ text: 'HOLA MUNDO', data: { foo: 1, upper: true, raw: 'Hola Mundo' } });
    const off = toggleUpper(on.text, on.data, false);
    expect(off).toEqual({ text: 'Hola Mundo', data: { foo: 1 } });
  });

  it('si el texto se editó en mayúsculas, se deja como está', () => {
    const on = toggleUpper('hola', undefined, true);
    expect(toggleUpper('CHAU', on.data, false).text).toBe('CHAU');
  });

  it('reconoce la negrita', () => {
    expect(isBoldWeight('bold')).toBe(true);
    expect(isBoldWeight('800')).toBe(true);
    expect(isBoldWeight(600)).toBe(true);
    expect(isBoldWeight('normal')).toBe(false);
    expect(isBoldWeight(400)).toBe(false);
  });
});
