import { expect, test, type Page } from '@playwright/test';
import { collectErrors, openApp, openTool } from './helpers';

import type * as EditorNs from '../src/core/editor';

type EditorModule = typeof EditorNs;

/** Fotos de prueba (PNG en base64) dibujadas en la página. */
async function makePics(
  page: Page,
  n: number,
): Promise<{ name: string; mimeType: string; buffer: Buffer }[]> {
  const b64 = await page.evaluate((n) => {
    const cols = ['#e63946', '#2a9d8f', '#264653', '#6a4c93', '#ffca3a'];
    return Array.from({ length: n }, (_, i) => {
      const c = document.createElement('canvas');
      c.width = i % 2 ? 600 : 900;
      c.height = i % 2 ? 900 : 600;
      const g = c.getContext('2d') as CanvasRenderingContext2D;
      g.fillStyle = cols[i % cols.length] as string;
      g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(c.width / 2, c.height / 2, Math.min(c.width, c.height) / 3, 0, 7);
      g.fill();
      return c.toDataURL('image/png').split(',')[1] as string;
    });
  }, n);
  return b64.map((b, i) => ({
    name: `foto${i}.png`,
    mimeType: 'image/png',
    buffer: Buffer.from(b, 'base64'),
  }));
}

/** Punto de la pantalla en el centro de un objeto del lienzo (espera a que el zoom se asiente). */
async function centerOf(page: Page, role: string, nth = 0) {
  let prev = '';
  for (let i = 0; i < 20; i++) {
    const p = await centerNow(page, role, nth);
    if (JSON.stringify(p) === prev) return p;
    prev = JSON.stringify(p);
    await page.waitForTimeout(120);
  }
  return centerNow(page, role, nth);
}

async function centerNow(page: Page, role: string, nth = 0) {
  return page.evaluate(
    async ([role, nth]) => {
      const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
      type O = { erRole?: string; erData?: { index?: number } };
      const idx = (o: O) => o.erData?.index ?? 0;
      const o = editor.canvas
        .getObjects()
        .filter((x) => (x as O).erRole === role)
        .sort((a, b) => idx(a as O) - idx(b as O))[nth];
      if (!o) throw new Error('no hay ' + role);
      const r = editor.canvas.upperCanvasEl.getBoundingClientRect();
      const c = o.getCenterPoint();
      return { x: r.left + c.x * editor.zoom, y: r.top + c.y * editor.zoom };
    },
    [role, nth] as const,
  );
}

/**
 * Toca un objeto del lienzo y devuelve el selector de archivos que abre. Reintenta porque a veces
 * Chrome sin ventana no avisa del selector aunque la página llamó a input.click() con un gesto
 * válido (se verificó con registros: el clic llega y el selector se pide).
 */
async function chooserFrom(page: Page, role: string, nth: number, dbl: boolean) {
  for (let i = 0; ; i++) {
    const p = await centerOf(page, role, nth);
    const chooser = page.waitForEvent('filechooser', { timeout: 4000 });
    if (dbl) await page.mouse.dblclick(p.x, p.y);
    else await page.mouse.click(p.x, p.y);
    try {
      return await chooser;
    } catch (e) {
      if (i >= 2) throw e;
    }
  }
}

/** Cajas iguales (con tolerancia de 1 px por redondeo). */
function sameBoxes(a: (number[] | undefined)[], b: (number[] | undefined)[]) {
  expect(a.length).toBe(b.length);
  a.forEach((box, i) =>
    box?.forEach((v, j) => expect(Math.abs(v - (b[i]?.[j] ?? NaN))).toBeLessThanOrEqual(1)),
  );
}

async function info(page: Page) {
  return page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const objs = editor.canvas.getObjects() as unknown as {
      erRole?: string;
      left: number;
      top: number;
      cropX: number;
      rx?: number;
      clipPath?: unknown;
      erData?: Record<string, unknown>;
      getScaledWidth(): number;
      getScaledHeight(): number;
    }[];
    const idx = (o: (typeof objs)[number]) => Number(o.erData?.index ?? 0);
    const by = (r: string) => objs.filter((o) => o.erRole === r).sort((a, b) => idx(a) - idx(b));
    const box = (o: (typeof objs)[number]) =>
      [o.left, o.top, o.getScaledWidth(), o.getScaledHeight()].map(Math.round);
    return {
      w: editor.width,
      h: editor.height,
      cells: by('collage-cell').map(box),
      photos: by('collage-photo').map(box),
      photoCells: by('collage-photo').map(idx),
      cropX: by('collage-photo').map((o) => o.cropX),
      clipped: by('collage-photo').every((o) => !!o.clipPath),
      slots: by('image-slot').map((o) => ({ box: box(o), rx: o.rx ?? 0 })),
      slotPhotos: by('slot-photo').map(box),
      active: (editor.canvas.getActiveObject() as { erRole?: string } | undefined)?.erRole ?? null,
    };
  });
}

test('collage: diseño, fotos, ajustes, celda vacía, encuadre, zoom y tamaño', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);
  await openTool(page, 'collage');
  const panel = page.locator('aside[data-panel="collage"]');
  await expect(panel.getByText('Elegí un diseño para armar el collage')).toBeVisible();

  // Filtro por cantidad y elección del diseño.
  await panel.getByRole('button', { name: '6+' }).click();
  await expect(panel.locator('[data-layout]')).toHaveCount(8);
  await panel.getByRole('button', { name: 'Todos' }).click();
  await expect(panel.locator('[data-layout]')).toHaveCount(21);
  await panel.getByRole('button', { name: '2 × 2', exact: true }).click();
  await expect(panel.locator('[data-layout="4g"]')).toHaveAttribute('aria-pressed', 'true');
  expect((await info(page)).cells).toHaveLength(4);

  // La ayuda se ve en pantalla pero no se exporta.
  const pixels = await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    editor.canvas.discardActiveObject();
    editor.canvas.renderAll();
    const cell = editor.canvas.getObjects()[0];
    if (!cell) throw new Error('sin celda');
    const { left: x, top: y } = cell;
    const w = cell.width;
    const h = cell.height;
    /** Píxeles de la zona interior de la celda que no son del color de la celda. */
    const marks = (g: CanvasRenderingContext2D | null, k: number) => {
      const d = g?.getImageData((x + 4) * k, (y + 4) * k, (w - 8) * k, (h - 8) * k).data ?? [];
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (Math.abs((d[i] ?? 0) - 230) > 12) n++;
      return n;
    };
    const k = editor.zoom * (window.devicePixelRatio || 1);
    return {
      exported: marks(editor.renderToCanvas().getContext('2d'), 1),
      screen: marks(editor.canvas.getContext(), k),
    };
  });
  expect(pixels.exported).toBe(0);
  expect(pixels.screen).toBeGreaterThan(50);

  // Subir 3 fotos: van a las celdas libres en orden y cubren su celda.
  await panel.locator('input[type=file][multiple]').setInputFiles(await makePics(page, 3));
  await expect.poll(async () => (await info(page)).photos.length).toBe(3);
  let s = await info(page);
  sameBoxes(s.photos, s.cells.slice(0, 3));

  // Ajustes: espaciado y esquinas redondeadas reacomodan celdas y fotos.
  await page.evaluate(async () =>
    ((await import('/src/core/editor.ts' as string)) as EditorModule).editor.canvas.discardActiveObject(),
  );
  await page.evaluate(async () =>
    ((await import('/src/core/editor.ts' as string)) as EditorModule).editor.bumpSelection(),
  );
  const gap = panel.getByRole('slider', { name: 'Espaciado' });
  await gap.fill('40');
  await gap.press('ArrowRight');
  await panel.getByRole('slider', { name: 'Esquinas redondeadas' }).fill('30');
  await panel.getByRole('slider', { name: 'Esquinas redondeadas' }).press('ArrowRight');
  s = await info(page);
  const [a, b] = s.cells;
  expect((b?.[0] ?? 0) - ((a?.[0] ?? 0) + (a?.[2] ?? 0))).toBeGreaterThanOrEqual(40);
  sameBoxes(s.photos, s.cells.slice(0, 3));
  expect(s.clipped).toBe(true);

  // Tocar la celda vacía abre el selector de fotos.
  const chooser = await chooserFrom(page, 'collage-cell', 3, false);
  await chooser.setFiles((await makePics(page, 4)).slice(3));
  await expect.poll(async () => (await info(page)).photos.length).toBe(4);
  await expect(panel.getByRole('slider', { name: 'Zoom de la foto' })).toBeVisible();

  // Arrastrar una foto mueve el encuadre dentro de la celda (la caja no se mueve).
  // Antes se quita la selección, para que la barra de acciones no quede encima de la foto.
  await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    editor.canvas.discardActiveObject();
    editor.canvas.requestRenderAll();
  });
  s = await info(page);
  const before = s.photos[0];
  const crop0 = s.cropX[0] ?? 0;
  const p0 = await centerOf(page, 'collage-photo', 0);
  await page.mouse.move(p0.x, p0.y);
  await page.mouse.down();
  await page.mouse.move(p0.x + 20, p0.y, { steps: 4 });
  await page.mouse.move(p0.x + 40, p0.y, { steps: 4 });
  await page.mouse.up();
  s = await info(page);
  sameBoxes([s.photos[0]], [before]);
  expect(s.cropX[0]).toBeLessThan(crop0);

  // Zoom de la foto.
  await expect(panel.getByText('Foto en el marco')).toBeVisible();
  const zoom = panel.getByRole('slider', { name: 'Zoom de la foto' });
  await zoom.fill('200');
  await zoom.press('ArrowRight');
  await expect(panel.getByText('201%')).toBeVisible();
  s = await info(page);
  sameBoxes([s.photos[0]], [before]);

  // Deshacer y rehacer conservan el collage.
  const r = await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const a = JSON.stringify(editor.serialize());
    await editor.undo();
    const b = JSON.stringify(editor.serialize());
    await editor.redo();
    return { changed: a !== b, same: a === JSON.stringify(editor.serialize()) };
  });
  expect(r).toEqual({ changed: true, same: true });

  // Cambiar a vertical reacomoda todo.
  await panel.getByRole('button', { name: 'Historia', exact: true }).click();
  s = await info(page);
  expect([s.w, s.h]).toEqual([1080, 1920]);
  sameBoxes(s.photos, s.cells);
  expect(Math.max(...s.cells.map((c) => (c[1] ?? 0) + (c[3] ?? 0)))).toBeGreaterThan(1800);

  // Un diseño con menos celdas quita las fotos que sobran.
  await panel.getByRole('button', { name: '2 lado a lado' }).click();
  s = await info(page);
  expect(s.cells).toHaveLength(2);
  expect(s.photos).toHaveLength(2);
  expect(errors).toEqual([]);
});

test('collage: intercambiar fotos, cada foto conserva su celda y tocar una celda vacía desde otra herramienta', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openApp(page);
  await openTool(page, 'collage');
  const panel = page.locator('aside[data-panel="collage"]');
  await panel.getByRole('button', { name: '2 × 2', exact: true }).click();
  await panel.locator('input[type=file][multiple]').setInputFiles(await makePics(page, 2));
  await expect.poll(async () => (await info(page)).photoCells).toEqual([0, 1]);

  // La última foto queda elegida: se muda a la celda 4 (vacía).
  await panel.getByRole('button', { name: 'Intercambiar con la celda 4' }).click();
  let s = await info(page);
  expect(s.photoCells).toEqual([0, 3]);
  sameBoxes(s.photos, [s.cells[0], s.cells[3]]);

  // Cambiar el espaciado no mueve las fotos a las celdas libres.
  await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    editor.canvas.discardActiveObject();
    editor.bumpSelection();
  });
  const gap = panel.getByRole('slider', { name: 'Espaciado' });
  await gap.fill('50');
  await gap.press('ArrowRight');
  s = await info(page);
  expect(s.photoCells).toEqual([0, 3]);
  sameBoxes(s.photos, [s.cells[0], s.cells[3]]);

  // Un paso para el espaciado y otro para el intercambio.
  await page.evaluate(async () =>
    ((await import('/src/core/editor.ts' as string)) as EditorModule).editor.undo(),
  );
  expect((await info(page)).photoCells).toEqual([0, 3]);
  await page.evaluate(async () =>
    ((await import('/src/core/editor.ts' as string)) as EditorModule).editor.undo(),
  );
  expect((await info(page)).photoCells).toEqual([0, 1]);

  // Con otra herramienta abierta, tocar una celda vacía también abre el selector de fotos.
  await openTool(page, 'text');
  const chooser = await chooserFrom(page, 'collage-cell', 2, false);
  await chooser.setFiles((await makePics(page, 3)).slice(2));
  await expect.poll(async () => (await info(page)).photoCells).toEqual([0, 1, 2]);
  expect(errors).toEqual([]);
});

test('diseños: plantillas, marcos con foto, tamaños y marcos nuevos', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);
  await openTool(page, 'templates');
  const panel = page.locator('aside[data-panel="templates"]');
  await expect(panel.locator('[data-id]')).toHaveCount(24);
  await panel.getByRole('button', { name: 'Posts', exact: true }).click();
  await expect(panel.locator('[data-id]')).toHaveCount(5);
  await expect(panel.locator('[data-id="post-anuncio"] img')).toBeVisible({ timeout: 20_000 });

  // Lienzo vacío: se aplica sin preguntar.
  await panel.locator('[data-id="post-anuncio"]').click();
  await expect.poll(async () => (await info(page)).slots.length).toBe(1);

  // Imagen nueva con el marco seleccionado: entra en el marco.
  await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const slot = editor.canvas.getObjects().find((o) => (o as { erRole?: string }).erRole === 'image-slot');
    if (!slot) throw new Error('sin marco');
    editor.canvas.setActiveObject(slot);
    editor.bumpSelection();
  });
  await expect(panel.getByText('Marco seleccionado')).toBeVisible();
  await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const c = document.createElement('canvas');
    c.width = 800;
    c.height = 1000;
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.fillStyle = '#0af';
    g.fillRect(0, 0, 800, 1000);
    await editor.addImage(c);
  });
  await expect.poll(async () => (await info(page)).slotPhotos.length).toBe(1);
  let s = await info(page);
  sameBoxes([s.slotPhotos[0]], [s.slots[0]?.box]);
  expect(s.active).toBe('slot-photo');
  await expect(panel.getByRole('button', { name: 'Separar del marco' })).toBeVisible();

  // Otra plantilla: se aplica enseguida (sin diálogo), avisa que se puede deshacer y es un solo paso.
  const summary = (x: Awaited<ReturnType<typeof info>>) => ({
    size: [x.w, x.h],
    slots: x.slots.length,
    slotPhotos: x.slotPhotos.length,
  });
  const before = summary(await info(page));
  await panel.getByRole('button', { name: 'Invitaciones' }).click();
  await panel.locator('[data-id="inv-boda"]').click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect.poll(async () => (await info(page)).h).toBe(1350);
  await expect(page.getByRole('status').getByText(/Plantilla aplicada\. Podés deshacer/)).toBeVisible();
  await page.evaluate(async () =>
    ((await import('/src/core/editor.ts' as string)) as EditorModule).editor.undo(),
  );
  expect(summary(await info(page))).toEqual(before);
  await page.evaluate(async () =>
    ((await import('/src/core/editor.ts' as string)) as EditorModule).editor.redo(),
  );
  await expect.poll(async () => (await info(page)).h).toBe(1350);
  s = await info(page);
  expect(s.slots).toHaveLength(1);
  expect(s.slots[0]?.rx).toBe(200);
  expect(s.slotPhotos).toHaveLength(0);

  // Doble clic en el marco vacío abre el selector y la foto queda redonda.
  const picker = await chooserFrom(page, 'image-slot', 0, true);
  await picker.setFiles((await makePics(page, 1)).slice(0, 1));
  await expect.poll(async () => (await info(page)).slotPhotos.length).toBe(1);

  // Tamaños: adaptar el diseño actual.
  await panel.getByRole('button', { name: /Tarjeta personal/ }).click();
  await page.getByRole('button', { name: 'Adaptar el actual' }).click();
  s = await info(page);
  expect([s.w, s.h]).toEqual([1050, 600]);
  sameBoxes([s.slotPhotos[0]], [s.slots[0]?.box]);

  // Empezar en blanco y sumar marcos.
  await panel.getByRole('button', { name: /Historia o reel/ }).click();
  await page.getByRole('button', { name: 'Empezar en blanco' }).click();
  await panel.getByRole('button', { name: 'Marco redondo' }).click();
  await panel.getByRole('button', { name: 'Marco cuadrado' }).click();
  s = await info(page);
  expect([s.w, s.h]).toEqual([1080, 1920]);
  expect(s.slots.map((x) => x.rx)).toEqual([270, 0]);
  await expect(panel.getByText('Subí una foto y se acomoda sola dentro del marco.')).toBeVisible();
  expect(errors).toEqual([]);
});
