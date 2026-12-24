import { expect, test } from '@playwright/test';
import { openApp, openTool } from './helpers';

// Recorrido de capturas para revisar el diseño a ojo (CI las sube como "capturas").
const TOOLS = [
  'templates',
  'text',
  'uploads',
  'elements',
  'filters',
  'bg-remove',
  'eraser',
  'stickers',
  'collage',
  'layers',
];

test('capturas de cada pantalla', async ({ page }, info) => {
  const shot = (name: string) =>
    page.screenshot({ path: `test-results/capturas/${info.project.name}-${name}.png` });
  await openApp(page);
  await shot('00-inicio');
  await openTool(page, 'templates');
  await page.locator('aside[data-panel]').getByRole('button', { name: 'Gamer neón' }).click();
  await expect(page.getByTestId('size-badge')).toHaveText('1280 × 720 px');
  await page.waitForTimeout(600);
  await shot('01-plantilla');
  for (const [i, id] of TOOLS.entries()) {
    // Tocar la herramienta que ya está abierta la cierra en el celular.
    if (!(await page.locator(`aside[data-panel="${id}"]`).isVisible())) await openTool(page, id);
    await page.waitForTimeout(300);
    await shot(`${String(i + 2).padStart(2, '0')}-${id}`);
  }
  if (!(await page.locator('aside[data-panel="text"]').isVisible())) await openTool(page, 'text');
  await page.locator('aside[data-panel]').getByRole('button', { name: 'Agregar un título' }).click();
  await expect(page.getByTestId('selection-toolbar')).toBeVisible();
  await shot('20-texto-seleccionado');
  await page.getByRole('button', { name: /Exportar/ }).click();
  await shot('21-exportar');
});
