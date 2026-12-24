import { expect, test, type Page } from '@playwright/test';
import type * as EditorNs from '../src/core/editor';
import { collectErrors, openApp, openTool } from './helpers';

type EditorModule = typeof EditorNs;

/** Centro en pantalla del primer objeto que cumple la condición. */
const centerOf = (page: Page, what: 'text' | 'slot') =>
  page.evaluate(async (what) => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const o = editor.canvas
      .getObjects()
      .find((o) =>
        what === 'slot'
          ? (o as { erRole?: string }).erRole === 'image-slot'
          : (o.type ?? '').toLowerCase() === 'textbox',
      )!;
    const r = editor.canvas.upperCanvasEl.getBoundingClientRect();
    const c = o.getCenterPoint();
    return { x: r.left + c.x * editor.zoom, y: r.top + c.y * editor.zoom };
  }, what);

test.beforeEach(({ isMobile }) => {
  test.skip(!isMobile, 'Disposición de celular');
});

test('cinco pestañas y la barra de acciones no tapa el lienzo', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);
  await expect(page.locator('nav [data-group]')).toHaveCount(5);
  await openTool(page, 'text');
  await page.locator('aside[data-panel]').getByRole('button', { name: 'Agregar un título' }).click();
  const bar = (await page.getByTestId('selection-toolbar').boundingBox())!;
  const stage = (await page.locator('main').boundingBox())!;
  const panel = (await page.locator('aside[data-panel]').boundingBox())!;
  expect(stage.y + stage.height).toBeLessThanOrEqual(panel.y + 1);
  expect(panel.y + panel.height).toBeLessThanOrEqual(bar.y + 1);
  expect(errors).toEqual([]);
});

test('con el panel abierto, tocar un texto muestra sus opciones', async ({ page }) => {
  await openApp(page);
  await openTool(page, 'text');
  await page.locator('aside[data-panel]').getByRole('button', { name: 'Agregar un título' }).click();
  await openTool(page, 'templates');
  await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    editor.canvas.discardActiveObject();
    editor.canvas.requestRenderAll();
  });
  await page.waitForTimeout(250); // el lienzo se reacomoda
  const p = await centerOf(page, 'text');
  await page.touchscreen.tap(p.x, p.y);
  await expect(page.locator('aside[data-panel="text"]')).toBeVisible();
});

test('un toque en el marco vacío de una plantilla abre el selector de fotos', async ({ page }) => {
  await openApp(page);
  await openTool(page, 'templates');
  await page.locator('aside [data-id="post-anuncio"]').click();
  await expect(page.getByRole('status').getByText('Tocá un marco para agregar tu foto')).toBeVisible();
  await page.waitForTimeout(250);
  const p = await centerOf(page, 'slot');
  const chooser = page.waitForEvent('filechooser');
  await page.touchscreen.tap(p.x, p.y);
  await chooser;
});

test('la manija agranda el panel y, llevada hasta abajo, lo cierra', async ({ page }) => {
  await openApp(page);
  await openTool(page, 'templates');
  const panel = page.locator('aside[data-panel]');
  const handle = page.getByRole('button', { name: 'Cambiar el alto del panel' });
  const before = (await panel.boundingBox())!.height;
  const dragTo = async (y: number) => {
    const b = (await handle.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, y, { steps: 6 });
    await page.mouse.up();
  };
  await dragTo(150);
  await expect.poll(async () => (await panel.boundingBox())!.height).toBeGreaterThan(before + 80);
  await dragTo(page.viewportSize()!.height - 20);
  await expect(panel).toBeHidden();
});

test('buscar plantillas', async ({ page }) => {
  await openApp(page);
  await openTool(page, 'templates');
  const panel = page.locator('aside[data-panel="templates"]');
  await panel.getByRole('searchbox', { name: 'Buscar plantillas' }).fill('neon');
  await expect(panel.locator('[data-id]')).toHaveCount(1);
  await panel.getByRole('searchbox').fill('zzz');
  await expect(panel.getByText('No hay plantillas con ese nombre')).toBeVisible();
});
