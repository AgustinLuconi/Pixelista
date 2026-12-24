import { expect, test, type Page } from '@playwright/test';
import type * as EditorNs from '../src/core/editor';
import { collectErrors, openApp, openTool } from './helpers';

type EditorModule = typeof EditorNs;

const objs = (page: Page) =>
  page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    return editor.canvas
      .getObjects()
      .map((o) => ({ type: o.type, angle: o.angle, text: (o as { text?: string }).text }));
  });

/** Centro en pantalla del objeto n (para tocarlo con el dedo o el mouse). */
const centerOf = (page: Page, n: number) =>
  page.evaluate(async (n) => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const o = editor.canvas.getObjects()[n]!;
    const r = editor.canvas.upperCanvasEl.getBoundingClientRect();
    const c = o.getCenterPoint();
    return { x: r.left + c.x * editor.zoom, y: r.top + c.y * editor.zoom };
  }, n);

async function tapOrClick(page: Page, p: { x: number; y: number }, touch: boolean) {
  if (touch) await page.touchscreen.tap(p.x, p.y);
  else await page.mouse.click(p.x, p.y);
}

test('barra de la selección: eliminar, copiar y pegar, duplicar, girar y deshacer, con el dedo', async ({
  page,
  isMobile,
}) => {
  const errors = collectErrors(page);
  await openApp(page);
  await openTool(page, 'text');
  await page.locator('aside[data-panel]').getByRole('button', { name: 'Agregar un título' }).click();
  const bar = page.getByTestId('selection-toolbar');
  await expect(bar).toBeVisible();
  // La barra entra entera en la pantalla.
  const vp = page.viewportSize()!;
  const box = (await bar.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 1);
  // No tapa el control para girar (el círculo arriba de la selección).
  const rot = await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const a = editor.getActive() as unknown as { oCoords: { mtr: { x: number; y: number } } };
    const r = editor.canvas.upperCanvasEl.getBoundingClientRect();
    return { x: r.left + a.oCoords.mtr.x, y: r.top + a.oCoords.mtr.y };
  });
  const overlaps =
    rot.x >= box.x && rot.x <= box.x + box.width && rot.y >= box.y - 8 && rot.y <= box.y + box.height + 8;
  expect(overlaps).toBe(false);

  await bar.getByRole('button', { name: 'Eliminar' }).click();
  await expect.poll(async () => (await objs(page)).length).toBe(0);
  await expect(bar).toBeHidden();
  await page.getByRole('button', { name: 'Deshacer (Ctrl+Z)' }).click();
  await expect.poll(async () => (await objs(page)).length).toBe(1);

  // Tocar el texto en el lienzo lo selecciona y muestra la barra.
  if (isMobile) await page.locator('aside[data-panel] button[aria-label="Cerrar panel"]').click();
  await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    editor.canvas.discardActiveObject();
    editor.canvas.requestRenderAll();
  });
  await expect(bar).toBeHidden();
  await tapOrClick(page, await centerOf(page, 0), isMobile);
  await expect(bar).toBeVisible();
  if (isMobile) await bar.getByRole('button', { name: 'Más acciones' }).click();
  await bar.getByRole('button', { name: 'Copiar' }).click();
  await bar.getByRole('button', { name: 'Pegar' }).click();
  await expect.poll(async () => (await objs(page)).length).toBe(2);
  await bar.getByRole('button', { name: 'Duplicar' }).click();
  await expect.poll(async () => (await objs(page)).length).toBe(3);
  // Al duplicar queda elegida la copia y "Más" se cierra.
  if (isMobile) await bar.getByRole('button', { name: 'Más acciones' }).click();
  await bar.getByRole('button', { name: 'Girar 90°' }).click();
  await expect.poll(async () => (await objs(page))[2]?.angle).toBe(90);
  await bar.getByRole('button', { name: 'Llevar atrás' }).click();
  await expect.poll(async () => (await objs(page))[1]?.angle).toBe(90);

  // Opciones abre el panel del texto.
  await bar.getByRole('button', { name: 'Opciones' }).click();
  await expect(page.locator('aside[data-panel="text"]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('editar un texto desde la barra y terminar con Listo', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);
  await openTool(page, 'text');
  await page.locator('aside[data-panel]').getByRole('button', { name: 'Agregar un título' }).click();
  const bar = page.getByTestId('selection-toolbar');
  await bar.getByRole('button', { name: 'Editar texto' }).click();
  await expect(bar.getByRole('button', { name: 'Listo' })).toBeVisible();
  await page.keyboard.type('Hola');
  await bar.getByRole('button', { name: 'Listo' }).click();
  await expect.poll(async () => (await objs(page))[0]?.text).toBe('Hola');
  await expect(bar.getByRole('button', { name: 'Eliminar' })).toBeVisible();
  expect(errors).toEqual([]);
});
