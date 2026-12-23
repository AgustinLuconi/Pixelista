import { expect, test, type Page } from '@playwright/test';
import type * as EditorNs from '../src/core/editor';
import { collectErrors, openApp, openTool } from './helpers';

// Módulo del editor en el servidor de desarrollo (la ruta se resuelve en el navegador).
type EditorModule = typeof EditorNs;
type Obj = Record<string, unknown> & { erData?: Record<string, unknown> };

/** Objetos del diseño (serializados) en orden de abajo hacia arriba. */
async function objects(page: Page): Promise<Obj[]> {
  return page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    return (editor.serialize().objects as Obj[]).map((o) => ({ ...o, type: String(o.type).toLowerCase() }));
  });
}

async function active(page: Page): Promise<Obj | null> {
  return page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const a = editor.getActive();
    return a ? ({ ...a.toObject(['erData', 'erRole', 'selectable', 'evented']), type: a.type } as Obj) : null;
  });
}

const panel = (page: Page) => page.locator('aside[data-panel]');

test('texto: agregar, estilos listos y controles', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);
  await openTool(page, 'text');
  const p = panel(page);
  await p.getByRole('button', { name: 'Agregar un título' }).click();
  await expect(p.getByRole('heading', { name: 'Texto seleccionado' })).toBeVisible();
  let t = await active(page);
  expect(t).toMatchObject({ type: 'textbox', text: 'Tu título', fontFamily: 'Outfit', fontWeight: '800' });

  await p.getByRole('slider', { name: 'Tamaño', exact: true }).fill('150');
  await expect.poll(async () => (await active(page))?.fontSize).toBe(150);
  await p.getByRole('button', { name: 'Mayúsculas' }).click();
  await expect.poll(async () => (await active(page))?.text).toBe('TU TÍTULO');
  await p.getByRole('button', { name: 'Subrayado' }).click();
  await expect(p.getByRole('button', { name: 'Subrayado' })).toHaveAttribute('aria-pressed', 'true');
  await p.getByRole('button', { name: 'Izq.' }).click();
  await p.getByLabel('Agregar sombra').check();
  await expect(p.getByRole('slider', { name: 'Desenfoque', exact: true })).toBeVisible();
  await p.getByRole('textbox', { name: 'Contenido' }).fill('Hola Pixelista');
  await p.getByRole('button', { name: /^Fuente:/ }).click();
  await p.getByRole('group', { name: 'Fuentes' }).getByRole('button', { name: 'Anton', exact: true }).click();
  await expect(p.getByRole('button', { name: 'Fuente: Anton' })).toBeVisible();
  await expect.poll(async () => (await active(page))?.fontFamily, { timeout: 8000 }).toBe('Anton');
  t = await active(page);
  expect(t).toMatchObject({ text: 'Hola Pixelista', underline: true, textAlign: 'left', fontSize: 150 });
  expect(t?.shadow).toBeTruthy();

  await p.getByRole('button', { name: 'Agregar estilo Neón' }).click();
  await expect.poll(async () => (await active(page))?.text, { timeout: 8000 }).toBe('Neón');
  t = await active(page);
  expect(t).toMatchObject({ fontFamily: 'Righteous', fill: '#fff1fc' });
  expect((t?.shadow as { blur: number }).blur).toBeGreaterThan(0);
  expect((await objects(page)).filter((o) => o.type === 'textbox')).toHaveLength(2);
  expect(errors).toEqual([]);
});

test('formas, fondo degradado y capas', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);
  await openTool(page, 'elements');
  const p = panel(page);

  await p.getByRole('button', { name: 'Estrella', exact: true }).click();
  expect(await active(page)).toMatchObject({ type: 'polygon', erData: { shape: 'star' }, fill: '#ff4f7b' });
  await expect(p.getByRole('heading', { name: 'Figura seleccionada' })).toBeVisible();
  await p.getByRole('button', { name: 'Color #3ddc97' }).click();
  await expect.poll(async () => (await active(page))?.fill).toBe('#3ddc97');
  // Los colores que ya usa el diseño quedan a mano.
  await expect(p.getByRole('button', { name: 'Color del diseño #3ddc97' })).toBeVisible();
  await p.getByRole('slider', { name: 'Opacidad', exact: true }).fill('50');
  await expect.poll(async () => (await active(page))?.opacity).toBe(0.5);
  await p.getByRole('slider', { name: 'Grosor del borde', exact: true }).fill('6');
  await expect.poll(async () => (await active(page))?.strokeWidth).toBe(6);

  await p.getByRole('button', { name: 'Rectángulo redondeado' }).click();
  await expect(p.getByRole('slider', { name: 'Redondeo de esquinas', exact: true })).toBeVisible();

  // Degradado de fondo: bloqueado, al fondo y sigue al tamaño del diseño en un solo paso del historial.
  await p.getByRole('button', { name: 'Degradado Océano' }).click();
  let objs = await objects(page);
  expect(objs[0]).toMatchObject({ erRole: 'bg-gradient', width: 1080, height: 1080, selectable: false });
  // Ángulo del degradado: se guarda al soltar.
  const angle = p.getByRole('slider', { name: 'Ángulo del degradado' });
  await angle.fill('90');
  await angle.press('ArrowRight');
  objs = await objects(page);
  expect(objs[0]?.erData).toMatchObject({ gradient: 'Océano', angle: 105 });
  await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    editor.resize(1280, 720);
  });
  objs = await objects(page);
  expect(objs[0]).toMatchObject({ erRole: 'bg-gradient', width: 1280, height: 720 });
  await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    await editor.undo();
  });
  objs = await objects(page);
  expect(objs[0]).toMatchObject({ erRole: 'bg-gradient', width: 1080, height: 1080 });

  await p.getByRole('button', { name: 'Fondo #ffd23f' }).click();
  objs = await objects(page);
  expect(objs.some((o) => o.erRole === 'bg-gradient')).toBe(false);
  await p.getByRole('button', { name: 'Fondo transparente' }).click();
  expect(
    await page.evaluate(
      async () => ((await import('/src/core/editor.ts' as string)) as EditorModule).editor.background,
    ),
  ).toBeNull();
  await p.getByRole('button', { name: 'Degradado Atardecer' }).click();

  // Una imagen usada como fondo (bloqueada), como hace la herramienta Imágenes.
  await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const c = document.createElement('canvas');
    c.width = c.height = 40;
    const g = c.getContext('2d');
    if (g) g.fillStyle = '#4361ee';
    g?.fillRect(0, 0, 40, 40);
    const img = await editor.addImage(c.toDataURL(), { select: false });
    img.set({ selectable: false, evented: false });
    img.erRole = 'background';
    editor.canvas.sendObjectToBack(img);
    editor.commit();
  });

  await openTool(page, 'layers');
  const rows = p.getByRole('option');
  await expect(rows).toHaveCount(4);
  await expect(rows.first()).toHaveAccessibleName('Forma: Rectángulo redondeado');
  await expect(rows.last()).toHaveAccessibleName('Fondo (imagen)');

  // Desbloquear la imagen de fondo.
  await rows.last().click();
  await expect(p.getByText('Fondo (imagen) (bloqueada)')).toBeVisible();
  await rows.last().getByRole('button', { name: 'Desbloquear' }).click();
  await expect.poll(async () => (await active(page))?.erRole).toBe('background');
  expect(await active(page)).toMatchObject({ selectable: true, evented: true });
  await rows.last().getByRole('button', { name: 'Bloquear' }).click();
  expect((await objects(page))[0]).toMatchObject({ erRole: 'background', selectable: false });

  // Estrella: al fondo queda arriba de los fondos bloqueados; alinear, voltear y ocultar.
  await p.getByRole('option', { name: 'Forma: Estrella' }).click();
  await p.getByRole('button', { name: 'Al fondo' }).click();
  objs = await objects(page);
  expect(objs.map((o) => o.erRole ?? o.type)).toEqual(['background', 'bg-gradient', 'polygon', 'rect']);
  await p.getByRole('button', { name: 'Alinear a la izquierda' }).click();
  await p.getByRole('button', { name: 'Alinear arriba' }).click();
  const box = await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    return editor.getActive()?.getBoundingRect();
  });
  expect(box?.left).toBeCloseTo(0, 0);
  expect(box?.top).toBeCloseTo(0, 0);
  await p.getByRole('button', { name: 'Voltear H' }).click();
  expect((await active(page))?.flipX).toBe(true);
  await p.getByRole('button', { name: 'Subir' }).click();
  expect((await objects(page))[3]?.type).toBe('polygon');
  await p.getByRole('button', { name: 'Duplicar' }).click();
  await expect(rows).toHaveCount(5);
  await p.getByRole('button', { name: 'Eliminar' }).click();
  await expect(rows).toHaveCount(4);

  const star = p.getByRole('option', { name: 'Forma: Estrella' });
  await star.getByRole('button', { name: 'Ocultar' }).click();
  await expect(star.getByRole('button', { name: 'Mostrar' })).toBeVisible();
  expect((await objects(page)).find((o) => o.type === 'polygon')?.visible).toBe(false);
  expect(errors).toEqual([]);
});

test('texto: dos títulos seguidos no quedan encimados', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);
  await openTool(page, 'text');
  const p = panel(page);
  await p.getByRole('button', { name: 'Agregar un título' }).click();
  await expect.poll(async () => (await objects(page)).length).toBe(1);
  await p.getByRole('button', { name: 'Agregar un título' }).click();
  await expect.poll(async () => (await objects(page)).length).toBe(2);
  const [a, b] = await objects(page);
  expect(Number(b?.left)).toBeGreaterThan(Number(a?.left));
  expect(Number(b?.top)).toBeGreaterThan(Number(a?.top));
  // El nuevo queda elegido y dentro del diseño.
  expect(await active(page)).toMatchObject({ left: b?.left, top: b?.top });
  expect(Number(b?.top)).toBeLessThan(1080);
  expect(errors).toEqual([]);
});

test('capas: arrastrar para reordenar, teclado y capas bloqueadas', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);
  await openTool(page, 'elements');
  const p = panel(page);
  for (const name of ['Círculo', 'Estrella', 'Corazón'])
    await p.getByRole('button', { name, exact: true }).click();
  await openTool(page, 'layers');
  const rows = p.getByRole('option');
  const names = async () => rows.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  await expect(rows).toHaveCount(3);
  expect(await names()).toEqual(['Forma: Corazón', 'Forma: Estrella', 'Forma: Círculo']);

  // Arrastrar el círculo (abajo) desde los puntitos hasta arriba de todo.
  const handle = await rows.nth(2).locator('[data-drag-handle]').boundingBox();
  const top = await rows.nth(0).boundingBox();
  if (!handle || !top) throw new Error('sin cajas');
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2, top.y + top.height / 2, { steps: 6 });
  await page.mouse.move(handle.x + handle.width / 2, top.y + 3, { steps: 3 });
  await page.mouse.up();
  await expect.poll(names).toEqual(['Forma: Círculo', 'Forma: Corazón', 'Forma: Estrella']);
  expect((await objects(page)).map((o) => (o.erData as { shape?: string } | undefined)?.shape)).toEqual([
    'star',
    'heart',
    'circle',
  ]);

  // Con teclado: Alt + flecha abajo baja la capa enfocada.
  await rows.nth(0).focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect.poll(names).toEqual(['Forma: Corazón', 'Forma: Círculo', 'Forma: Estrella']);

  // Una capa bloqueada no se mueve ni se borra desde el panel.
  const star = p.getByRole('option', { name: 'Forma: Estrella' });
  await star.getByRole('button', { name: 'Bloquear' }).click();
  await star.click();
  await expect(p.getByRole('button', { name: 'Eliminar' })).toBeDisabled();
  await expect(p.getByRole('button', { name: 'Subir' })).toBeDisabled();
  await expect(star.locator('[data-drag-handle]')).toHaveCount(0);
  await expect(rows).toHaveCount(3);
  expect(errors).toEqual([]);
});
