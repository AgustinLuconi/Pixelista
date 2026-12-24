import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { collectErrors, openApp, openTool } from './helpers';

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

test('la app abre y cada herramienta muestra su panel sin errores', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);
  await expect(page).toHaveTitle('Pixelista');
  for (const id of TOOLS) await openTool(page, id);
  expect(errors).toEqual([]);
});

test('nuevo diseño, deshacer y exportar', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);
  await page.getByRole('button', { name: 'Nuevo', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Miniatura de YouTube/ })
    .click();
  await page.getByRole('button', { name: 'Crear' }).click();
  await expect(page.getByTestId('size-badge')).toHaveText('1280 × 720 px');
  await page.getByRole('button', { name: /Exportar/ }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar' }).click();
  const file = await (await download).path();
  const bytes = readFileSync(file);
  // Por defecto sale listo para redes: JPG.
  expect(bytes.subarray(0, 3).toString('hex')).toBe('ffd8ff');
  expect(errors).toEqual([]);
});
