import { expect, test, type Page } from '@playwright/test';
import type * as EditorNs from '../src/core/editor';
import { collectErrors, openApp, openTool } from './helpers';

type EditorModule = typeof EditorNs;

async function count(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    return editor.canvas.getObjects().length;
  });
}
async function zoom(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    return editor.zoom;
  });
}

test('bienvenida en el lienzo vacío: lleva a la herramienta y se va al haber contenido', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);
  const welcome = page.getByTestId('welcome');
  await expect(welcome).toBeVisible();
  await welcome.getByRole('button', { name: /Empezar con un texto/ }).click();
  await expect(page.locator('aside[data-panel="text"]')).toBeVisible();
  await expect(welcome).toBeHidden();
  await page.locator('aside[data-panel]').getByRole('button', { name: 'Agregar un título' }).click();
  await expect.poll(() => count(page)).toBe(1);
  expect(errors).toEqual([]);
});

test('portada: volver con el logo conserva el diseño y "Lienzo en blanco" se puede deshacer', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page);
  const home = page.getByTestId('welcome');
  await openTool(page, 'text');
  await page.locator('aside[data-panel]').getByRole('button', { name: 'Agregar un título' }).click();
  await expect.poll(() => count(page)).toBe(1);
  await page.getByRole('button', { name: 'Pixelista: ir al inicio' }).click();
  await expect(home).toBeVisible();
  // Con el lienzo tapado, los atajos no tocan el diseño.
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  expect(await count(page)).toBe(1);
  await home.getByRole('button', { name: 'Seguir con tu diseño' }).click();
  await expect(home).toBeHidden();
  expect(await count(page)).toBe(1);

  await page.getByRole('button', { name: 'Pixelista: ir al inicio' }).click();
  await home.getByRole('button', { name: /Lienzo en blanco/ }).click();
  await expect(home).toBeHidden();
  await expect.poll(() => count(page)).toBe(0);
  await page.getByRole('button', { name: 'Deshacer (Ctrl+Z)' }).click();
  await expect.poll(() => count(page)).toBe(1);
  expect(errors).toEqual([]);
});

test('portada: elegir una plantilla y un tamaño', async ({ page }) => {
  await openApp(page);
  const home = page.getByTestId('welcome');
  await home.getByRole('button', { name: 'YouTube', exact: true }).click();
  await expect(home.locator('[data-id]')).toHaveCount(5);
  await home.locator('[data-id="yt-gamer"]').click();
  await expect(home).toBeHidden();
  await expect(page.getByTestId('size-badge')).toHaveText('1280 × 720 px');
  await page.getByRole('button', { name: 'Pixelista: ir al inicio' }).click();
  await home.getByRole('button', { name: /Historia o reel/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Empezar en blanco' }).click();
  await expect(home).toBeHidden();
  await expect(page.getByTestId('size-badge')).toHaveText('1080 × 1920 px');
});

test('atajos: copiar y pegar, Esc, borrar y deshacer en un paso', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);
  await openTool(page, 'text');
  await page.locator('aside[data-panel]').getByRole('button', { name: 'Agregar un título' }).click();
  await expect.poll(() => count(page)).toBe(1);
  await page.keyboard.press('ControlOrMeta+c');
  await expect(page.getByText('Copiado')).toBeVisible();
  // Chromium sin permisos de portapapeles: se dispara el evento de pegar como lo haría Ctrl+V.
  await page.evaluate(() => document.dispatchEvent(new ClipboardEvent('paste', { bubbles: true })));
  await expect.poll(() => count(page)).toBe(2);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => count(page)).toBe(1);

  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await expect.poll(() => count(page)).toBe(0);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => count(page)).toBe(1);

  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Delete');
  expect(await count(page)).toBe(1);

  await page.keyboard.press('?');
  await expect(page.getByRole('dialog').getByText('Seleccionar todo')).toBeVisible();
  await page.getByRole('button', { name: 'Entendido' }).click();
  expect(errors).toEqual([]);
});

test('deshacer muchas veces seguidas no mezcla los pasos', async ({ page }) => {
  await openApp(page);
  await openTool(page, 'text');
  const add = page.locator('aside[data-panel]').getByRole('button', { name: 'Agregar un título' });
  for (let i = 0; i < 4; i++) await add.click();
  await expect.poll(() => count(page)).toBe(4);
  await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    void editor.undo();
    void editor.undo();
    await editor.undo();
  });
  expect(await count(page)).toBe(1);
  await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    void editor.redo();
    await editor.redo();
  });
  expect(await count(page)).toBe(3);
});

test('"Nuevo" se puede deshacer', async ({ page }) => {
  await openApp(page);
  await openTool(page, 'text');
  await page.locator('aside[data-panel]').getByRole('button', { name: 'Agregar un título' }).click();
  await expect.poll(() => count(page)).toBe(1);
  await page.getByRole('button', { name: 'Nuevo', exact: true }).click();
  await page.getByRole('button', { name: 'Crear' }).click();
  await expect.poll(() => count(page)).toBe(0);
  await page.getByRole('button', { name: 'Deshacer (Ctrl+Z)' }).click();
  await expect.poll(() => count(page)).toBe(1);
});

test('zoom con Ctrl + rueda y ajustar a la pantalla', async ({ page, isMobile }) => {
  test.skip(isMobile, 'la rueda del mouse es de escritorio');
  await openApp(page);
  await page.getByRole('button', { name: /Lienzo en blanco/ }).click();
  const start = await zoom(page);
  const box = (await page.locator('#paper').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -300);
  await page.keyboard.up('Control');
  await expect.poll(() => zoom(page)).toBeGreaterThan(start);
  await page.keyboard.press('ControlOrMeta+0');
  await expect.poll(() => zoom(page)).toBeCloseTo(start, 2);
});
