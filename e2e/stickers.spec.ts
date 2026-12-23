import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { editor as Editor } from '../src/core/editor';
import { collectErrors, openApp, openTool } from './helpers';

type EditorModule = { editor: typeof Editor };

/** Imagen sintética: mancha de colores sobre fondo transparente (no necesita el recorte con IA). */
async function transparentPNG(page: Page): Promise<Buffer> {
  const b64 = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 600;
    c.height = 500;
    const g = c.getContext('2d')!;
    const grd = g.createLinearGradient(0, 0, 600, 500);
    grd.addColorStop(0, '#ff2d55');
    grd.addColorStop(0.5, '#7c3aed');
    grd.addColorStop(1, '#06b6d4');
    g.fillStyle = grd;
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const rr = 170 + 40 * Math.sin(a * 5);
      const x = 300 + Math.cos(a) * rr;
      const y = 250 + Math.sin(a) * rr * 0.8;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.fill();
    return c.toDataURL('image/png').split(',')[1]!;
  });
  return Buffer.from(b64, 'base64');
}

async function opaqueJPG(page: Page): Promise<Buffer> {
  const b64 = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 480;
    const g = c.getContext('2d')!;
    g.fillStyle = '#9ec5e8';
    g.fillRect(0, 0, 640, 480);
    g.fillStyle = '#e8553a';
    g.beginPath();
    g.arc(320, 230, 130, 0, 7);
    g.fill();
    return c.toDataURL('image/jpeg', 0.9).split(',')[1]!;
  });
  return Buffer.from(b64, 'base64');
}

const panel = (page: Page) => page.locator('aside[data-panel="stickers"]');

/** Resumen de los objetos del diseño. */
const objects = (page: Page) =>
  page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    return {
      size: [editor.width, editor.height, editor.background] as const,
      objs: editor.canvas.getObjects().map((o) => {
        const p = o as typeof o & { erRole?: string; erData?: { sid?: string } };
        return {
          type: o.type,
          role: p.erRole,
          sid: p.erData?.sid,
          w: o.width,
          sw: Math.round(o.getScaledWidth()),
        };
      }),
    };
  });

async function nuevoSticker(page: Page) {
  await panel(page).getByRole('button', { name: 'Nuevo sticker (512 × 512)' }).click();
}

test('sticker desde PNG transparente: colocar, retocar, texto, insignias y descargas', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);
  await openTool(page, 'stickers');
  const p = panel(page);
  await expect(p.getByRole('button', { name: 'Agregar ¡Wow!' })).toBeVisible();

  await p.locator('input[type=file]').setInputFiles({
    name: 'mancha.png',
    mimeType: 'image/png',
    buffer: await transparentPNG(page),
  });
  await expect(p.getByText('Foto: mancha.png')).toBeVisible();
  await expect(p.locator('[data-testid="sticker-preview"] canvas')).toBeVisible();

  await nuevoSticker(page);
  await expect(page.getByText('Sticker listo')).toBeVisible();
  let s = await objects(page);
  expect(s.size).toEqual([512, 512, null]);
  expect(s.objs).toHaveLength(1);
  expect(s.objs[0]!.role).toBe('sticker');
  expect(s.objs[0]!.sw).toBe(512 - 32); // margen de 16 px

  // El borde blanco aparece alrededor del sujeto y las esquinas quedan transparentes.
  const px = await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const c = editor.renderToCanvas({ transparent: true });
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let white = 0;
    for (let i = 0; i < d.length; i += 4)
      if (d[i + 3]! > 250 && d[i]! > 245 && d[i + 1]! > 245 && d[i + 2]! > 245) white++;
    return { white, corner: d[3] };
  });
  expect(px.white).toBeGreaterThan(2000);
  expect(px.corner).toBe(0);

  // Más grosor: se actualiza el sticker colocado (el bitmap crece, sigue respetando el margen).
  const before = s.objs[0]!.w;
  const thick = p.getByRole('slider', { name: 'Grosor del borde' });
  await thick.focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
  await expect(p.getByText('20 px')).toBeVisible();
  await expect.poll(async () => (await objects(page)).objs[0]!.w).toBeGreaterThan(before!);

  // Texto abajo.
  await p.getByLabel('Texto del sticker').fill('¡Qué onda!');
  await p.getByRole('button', { name: 'Anton' }).click();
  await p.getByRole('button', { name: 'Agregar texto abajo' }).click();
  // Insignia.
  await p.getByRole('button', { name: 'Agregar OK' }).click();
  s = await objects(page);
  expect(s.objs.map((o) => o.role)).toEqual(['sticker', 'sticker-caption', 'sticker-badge']);

  // Descarga para WhatsApp: WebP 512 × 512 de menos de 100 KB.
  let download = page.waitForEvent('download');
  await p.getByRole('button', { name: /WhatsApp/ }).click();
  let file = await download;
  expect(file.suggestedFilename()).toBe('sticker.webp');
  const webp = readFileSync((await file.path())!);
  expect(webp.subarray(0, 4).toString()).toBe('RIFF');
  expect(webp.subarray(8, 12).toString()).toBe('WEBP');
  expect(webp.length).toBeLessThan(100 * 1024);
  const dims = await page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
    const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }));
    return [bmp.width, bmp.height];
  }, webp.toString('base64'));
  expect(dims).toEqual([512, 512]);
  // El panel dice cuánto pesó el archivo final.
  await expect(p.getByTestId('sticker-size')).toContainText(/\d+,\d KB/);

  download = page.waitForEvent('download');
  await p.getByRole('button', { name: 'Descargar sticker PNG' }).click();
  file = await download;
  expect(
    readFileSync((await file.path())!)
      .subarray(1, 4)
      .toString(),
  ).toBe('PNG');

  // Un segundo sticker en el diseño actual; después retocamos el primero al seleccionarlo.
  await p.getByRole('button', { name: 'Agregar al diseño actual' }).click();
  await expect.poll(async () => (await objects(page)).objs.length).toBe(4);
  s = await objects(page);
  const [first, , , second] = s.objs;
  expect(second!.role).toBe('sticker');
  expect(second!.sid).not.toBe(first!.sid);
  await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    editor.canvas.setActiveObject(editor.canvas.getObjects()[0]!);
    editor.canvas.requestRenderAll();
  });
  await expect(p.getByText('Editando el sticker seleccionado.')).toBeVisible();
  const w0 = first!.w;
  await p.getByRole('checkbox', { name: 'Sombra suave' }).uncheck();
  await expect.poll(async () => (await objects(page)).objs[0]!.w).toBeLessThan(w0!);
  expect((await objects(page)).objs[3]!.w).toBe(second!.w);

  // "Nuevo sticker" con un diseño que ya tiene cosas pregunta antes de reemplazar.
  await nuevoSticker(page);
  const dialog = page.locator('dialog[open]');
  await expect(dialog.getByText(/reemplaza el diseño actual/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  expect((await objects(page)).objs).toHaveLength(4);
  await nuevoSticker(page);
  await dialog.getByRole('button', { name: 'Sí, crear sticker' }).click();
  await expect.poll(async () => (await objects(page)).objs.length).toBe(1);

  expect(errors).toEqual([]);
});

test('foto opaca sin recorte automático: forma de círculo', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);
  await openTool(page, 'stickers');
  const p = panel(page);
  await p.getByRole('checkbox', { name: 'Recortar el sujeto automáticamente' }).uncheck();
  await p.getByRole('button', { name: 'Círculo' }).click();
  await p.locator('input[type=file]').setInputFiles({
    name: 'foto.jpg',
    mimeType: 'image/jpeg',
    buffer: await opaqueJPG(page),
  });
  await expect(p.locator('[data-testid="sticker-preview"] canvas')).toBeVisible();
  await nuevoSticker(page);
  const dialog = page.locator('dialog[open]');
  if (await dialog.isVisible()) await dialog.getByRole('button', { name: 'Sí, crear sticker' }).click();
  await expect.poll(async () => (await objects(page)).size[0]).toBe(512);
  const r = await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const o = editor.canvas.getObjects()[0]!;
    const c = editor.renderToCanvas({ transparent: true });
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    const at = (x: number, y: number) => d[(y * c.width + x) * 4 + 3];
    return { ratio: o.width / o.height, corner: at(40, 40), center: at(256, 256) };
  });
  expect(r.ratio).toBeCloseTo(1, 1);
  expect(r.corner).toBe(0);
  expect(r.center).toBe(255);
  expect(errors).toEqual([]);
});
