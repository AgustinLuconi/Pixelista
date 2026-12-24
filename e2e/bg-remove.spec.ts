import { expect, test, type Page } from '@playwright/test';
import { collectErrors, openApp, openTool } from './helpers';

/** Lo que usa esta prueba del editor (se importa dentro de la página, solo en el servidor de desarrollo). */
interface Obj {
  type: string;
  left: number;
  top: number;
  erRole?: string;
  erData?: Record<string, unknown>;
  get(k: string): unknown;
}
interface EditorModule {
  editor: {
    zoom: number;
    canvas: {
      getObjects(): Obj[];
      setActiveObject(o: Obj): void;
      requestRenderAll(): void;
      upperCanvasEl: HTMLCanvasElement;
      isDrawingMode: boolean;
    };
    getActiveImage(): Obj | null;
    getImageCanvas(o: Obj): HTMLCanvasElement;
    bumpSelection(): void;
    undo(): Promise<void>;
  };
}

// Foto sintética: pared con textura + piso y una persona estilizada (800×600). Se sube por la interfaz.
async function addPhoto(page: Page): Promise<void> {
  const b64 = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 800;
    c.height = 600;
    const g = c.getContext('2d')!;
    const gr = g.createLinearGradient(0, 0, 0, 600);
    gr.addColorStop(0, '#9fb8c9');
    gr.addColorStop(0.65, '#c9d6de');
    gr.addColorStop(0.66, '#8a6f55');
    gr.addColorStop(1, '#6b533f');
    g.fillStyle = gr;
    g.fillRect(0, 0, 800, 600);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 3000; i++) {
      g.fillStyle = `rgba(${(rnd() * 255) | 0},${(rnd() * 255) | 0},${(rnd() * 255) | 0},.08)`;
      g.fillRect(rnd() * 800, rnd() * 600, 6, 6);
    }
    g.fillStyle = '#e0a47a';
    g.beginPath();
    g.arc(400, 150, 55, 0, 7);
    g.fill();
    g.fillStyle = '#3a2416';
    g.beginPath();
    g.arc(400, 130, 57, Math.PI, 0);
    g.fill();
    g.fillStyle = '#d6322f';
    g.beginPath();
    g.moveTo(320, 215);
    g.lineTo(480, 215);
    g.lineTo(500, 420);
    g.lineTo(300, 420);
    g.closePath();
    g.fill();
    g.strokeStyle = '#d6322f';
    g.lineWidth = 38;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(335, 235);
    g.lineTo(260, 380);
    g.moveTo(465, 235);
    g.lineTo(540, 380);
    g.stroke();
    g.strokeStyle = '#1f3a6b';
    g.lineWidth = 48;
    g.beginPath();
    g.moveTo(360, 420);
    g.lineTo(350, 560);
    g.moveTo(440, 420);
    g.lineTo(450, 560);
    g.stroke();
    return c.toDataURL('image/png').split(',')[1]!;
  });
  await openTool(page, 'uploads');
  await page
    .locator('aside[data-panel="uploads"] input[type=file]')
    .setInputFiles({ name: 'persona.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') });
  await expect(page.locator('aside[data-panel="uploads"] img')).toHaveCount(1);
  await expect(page.locator('[data-busy]')).toHaveCount(0);
}

/** En la compilación de producción no se puede importar el editor desde la página. */
const hasDevEditor = (page: Page) =>
  page.evaluate(async () => {
    const r = await fetch('./src/core/editor.ts');
    return !!r.headers.get('content-type')?.includes('javascript');
  });

/** Color del lienzo visible en un punto de la foto (coordenadas de la foto de 800×600, centrada). */
const screenPixel = (page: Page, x: number, y: number) =>
  page.evaluate(
    ([x, y]) => {
      const c = document.querySelector<HTMLCanvasElement>('#paper canvas.lower-canvas')!;
      const s = c.width / 1080; // diseño por defecto de 1080 × 1080
      const d = c
        .getContext('2d')!
        .getImageData(Math.round((140 + x!) * s), Math.round((240 + y!) * s), 1, 1);
      return [...d.data];
    },
    [x, y],
  );

/** Alfa de un píxel del bitmap del sujeto. */
const alphaAt = (page: Page, x: number, y: number) =>
  page.evaluate(
    async ([x, y]) => {
      const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
      const o = editor.canvas.getObjects().find((o) => o.type === 'image' && o.erRole !== 'bg-remove-fill')!;
      const c = editor.getImageCanvas(o);
      return c.getContext('2d')!.getImageData(x!, y!, 1, 1).data[3]!;
    },
    [x, y],
  );

const objects = (page: Page) =>
  page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    return editor.canvas.getObjects().map((o) => `${o.type}:${o.erRole ?? ''}`);
  });

const selectPhoto = (page: Page) =>
  page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const o = editor.canvas.getObjects().find((o) => o.type === 'image');
    if (o) editor.canvas.setActiveObject(o);
    editor.canvas.requestRenderAll();
    editor.bumpSelection();
  });

/** Espera a que no haya pantalla de espera ni acciones en cola. */
async function idle(page: Page, panel: ReturnType<Page['locator']>): Promise<void> {
  await expect(page.locator('[data-busy]')).toHaveCount(0, { timeout: 60_000 });
  await expect(panel.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 30_000 });
}

test('quitar fondo con IA en un worker: borde, fondo nuevo, pincel y restaurar', async ({ page }, info) => {
  const errors = collectErrors(page);
  const workers: string[] = [];
  page.on('worker', (w) => workers.push(w.url()));
  await openApp(page);
  const dev = await hasDevEditor(page);
  await addPhoto(page);
  await openTool(page, 'bg-remove');
  const panel = page.locator('aside[data-panel="bg-remove"]');
  await expect(panel.getByText('La primera vez se descarga el modelo de IA')).toBeVisible();
  const before = await screenPixel(page, 40, 40);
  expect(before[2]).toBeLessThan(235); // pared celeste

  const t0 = Date.now();
  await panel.getByRole('button', { name: 'Quitar fondo' }).click();
  await expect(panel.locator('[data-bg-cut]')).toBeVisible({ timeout: 60_000 });
  await idle(page, panel);
  console.log(`[${info.project.name}] recorte (con descarga del modelo): ${Date.now() - t0} ms`);
  expect(workers.some((u) => u.includes('segment'))).toBe(true);
  await expect(panel.getByText('Fondo quitado.')).toBeVisible();
  await expect(panel.getByRole('slider', { name: 'Comparar antes y después' })).toBeVisible();
  // Cerca de la esquina de la foto (lejos del control de selección) ahora se ve el fondo blanco del diseño
  await expect.poll(() => screenPixel(page, 40, 40)).toEqual([255, 255, 255, 255]);

  // Fondo nuevo de color: un rectángulo detrás del sujeto
  await panel.getByRole('button', { name: 'Color', exact: true }).click();
  await idle(page, panel);
  await expect(panel.getByLabel('Color de fondo')).toBeVisible();
  await panel.getByRole('button', { name: 'Transparente' }).click();
  await idle(page, panel);
  if (!dev) {
    expect(errors).toEqual([]);
    return;
  }

  expect(await alphaAt(page, 10, 10)).toBeLessThan(40); // esquina: fondo
  expect(await alphaAt(page, 400, 320)).toBeGreaterThan(200); // torso: sujeto
  const floor0 = await alphaAt(page, 400, 500);

  // Borde: umbral (con el teclado, se aplica al soltar cada tecla y en orden)
  const umbral = panel.getByRole('slider', { name: 'Umbral' });
  await umbral.focus();
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowRight');
  await idle(page, panel);
  await expect(panel.getByText('50%')).toBeVisible();
  expect(await alphaAt(page, 400, 500)).toBeLessThanOrEqual(floor0);
  expect(await alphaAt(page, 400, 320)).toBeGreaterThan(200);
  const refine = await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    return editor.getActiveImage()?.erData?.refine;
  });
  expect(refine).toMatchObject({ threshold: 50 });

  // Fondo nuevo: color y desenfocado (un objeto detrás del sujeto)
  await panel.getByRole('button', { name: 'Color', exact: true }).click();
  await idle(page, panel);
  expect(await objects(page)).toEqual(['rect:bg-remove-fill', 'image:']);
  await panel.getByRole('button', { name: 'Desenfocado' }).click();
  await idle(page, panel);
  expect(await objects(page)).toEqual(['image:bg-remove-fill', 'image:']);
  await panel.getByRole('button', { name: 'Transparente' }).click();
  await idle(page, panel);
  expect(await objects(page)).toEqual(['image:']);

  // Pincel "Borrar" sobre la cabeza
  await panel.getByRole('button', { name: 'Borrar' }).click();
  await panel.getByRole('button', { name: 'Usar pincel' }).click();
  await expect(panel.getByRole('button', { name: 'Terminar retoque' })).toBeVisible();
  const geo = await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const r = editor.canvas.upperCanvasEl.getBoundingClientRect();
    const img = editor.canvas.getObjects()[0]!;
    return { x: r.x, y: r.y, zoom: editor.zoom, left: img.left, top: img.top };
  });
  // Coordenadas de la foto → pantalla (la foto está a escala 1, sin girar).
  const P = (x: number, y: number): [number, number] => [
    geo.x + (geo.left + x) * geo.zoom,
    geo.y + (geo.top + y) * geo.zoom,
  ];
  expect(await alphaAt(page, 400, 150)).toBeGreaterThan(200);
  await page.mouse.move(...P(360, 150));
  await page.mouse.down();
  for (let i = 0; i <= 10; i++) await page.mouse.move(...P(360 + i * 8, 150));
  await page.mouse.up();
  await idle(page, panel);
  expect(await alphaAt(page, 400, 150)).toBeLessThan(30);
  expect(await objects(page)).toEqual(['image:']); // el trazo temporal no queda en el diseño

  // Deshacer el trazo devuelve la cabeza
  await page.evaluate(async () =>
    ((await import('/src/core/editor.ts' as string)) as EditorModule).editor.undo(),
  );
  await expect.poll(() => alphaAt(page, 400, 150)).toBeGreaterThan(200);

  // Cambiar de herramienta apaga el pincel
  await openTool(page, 'uploads');
  expect(
    await page.evaluate(
      async () =>
        ((await import('/src/core/editor.ts' as string)) as EditorModule).editor.canvas.isDrawingMode,
    ),
  ).toBe(false);
  await openTool(page, 'bg-remove');
  await selectPhoto(page);

  // Restaurar original
  await panel.getByRole('button', { name: 'Restaurar original' }).click();
  await idle(page, panel);
  await expect(panel.getByRole('button', { name: 'Quitar fondo' })).toBeVisible();
  expect(await alphaAt(page, 10, 10)).toBe(255);
  const erData = await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    return editor.canvas.getObjects()[0]?.get('erData') ?? null;
  });
  expect(erData).toBeNull();
  expect(errors).toEqual([]);
});

test('después de recargar, el ajuste del borde vuelve a calcular la máscara', async ({ page }, info) => {
  test.skip(info.project.name !== 'escritorio', 'Alcanza con probarlo una vez');
  const errors = collectErrors(page);
  await openApp(page);
  test.skip(!(await hasDevEditor(page)), 'Necesita el servidor de desarrollo');
  await addPhoto(page);
  await openTool(page, 'bg-remove');
  const panel = page.locator('aside[data-panel="bg-remove"]');
  await panel.getByRole('button', { name: 'Quitar fondo' }).click();
  await expect(panel.locator('[data-bg-cut]')).toBeVisible({ timeout: 60_000 });
  await idle(page, panel);
  // El diseño se guarda solo en el navegador; esperamos a que termine.
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(page.locator('#paper canvas').first()).toBeVisible();
  await openTool(page, 'bg-remove');
  await selectPhoto(page);
  await expect(panel.locator('[data-bg-cut]')).toBeVisible();
  const t0 = Date.now();
  await panel.getByRole('slider', { name: 'Ajustar borde' }).focus();
  await page.keyboard.press('ArrowRight');
  await idle(page, panel);
  console.log(`[${info.project.name}] reaplicar después de recargar: ${Date.now() - t0} ms`);
  const data = await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    return editor.canvas.getObjects()[0]?.get('erData') as { refine?: unknown; originalSrc?: string };
  });
  expect(data.refine).toMatchObject({ expand: 1 });
  expect(data.originalSrc).toBeTruthy();
  expect(await alphaAt(page, 10, 10)).toBeLessThan(40);
  expect(errors).toEqual([]);
});

test('los retoques con pincel quedan guardados: sobreviven a recargar y a recalcular el borde', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'escritorio', 'Alcanza con probarlo una vez');
  const errors = collectErrors(page);
  await openApp(page);
  test.skip(!(await hasDevEditor(page)), 'Necesita el servidor de desarrollo');
  await addPhoto(page);
  await openTool(page, 'bg-remove');
  const panel = page.locator('aside[data-panel="bg-remove"]');
  await panel.getByRole('button', { name: 'Quitar fondo' }).click();
  await expect(panel.locator('[data-bg-cut]')).toBeVisible({ timeout: 60_000 });
  await idle(page, panel);
  expect(await alphaAt(page, 400, 150)).toBeGreaterThan(200); // cabeza: sujeto

  // Pincel "Borrar" sobre la cabeza
  await panel.getByRole('button', { name: 'Borrar' }).click();
  await panel.getByRole('button', { name: 'Usar pincel' }).click();
  await expect(panel.getByRole('button', { name: 'Terminar retoque' })).toBeVisible();
  const geo = await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const r = editor.canvas.upperCanvasEl.getBoundingClientRect();
    const img = editor.canvas.getObjects()[0]!;
    return { x: r.x, y: r.y, zoom: editor.zoom, left: img.left, top: img.top };
  });
  const P = (x: number, y: number): [number, number] => [
    geo.x + (geo.left + x) * geo.zoom,
    geo.y + (geo.top + y) * geo.zoom,
  ];
  await page.mouse.move(...P(360, 150));
  await page.mouse.down();
  for (let i = 0; i <= 10; i++) await page.mouse.move(...P(360 + i * 8, 150));
  await page.mouse.up();
  await idle(page, panel);
  expect(await alphaAt(page, 400, 150)).toBeLessThan(30);
  // El trazo queda en erData, relativo a la foto
  const strokes = await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const o = editor.canvas.getObjects().find((o) => o.type === 'image' && o.erRole !== 'bg-remove-fill');
    return (o?.erData?.strokes ?? []) as { mode: string; p: number[] }[];
  });
  expect(strokes).toHaveLength(1);
  expect(strokes[0]!.mode).toBe('erase');
  await panel.getByRole('button', { name: 'Terminar retoque' }).click();

  // Recargar: el diseño guardado tiene el trazo
  await page.waitForTimeout(1500); // autoguardado
  await page.reload();
  await expect(page.locator('#paper canvas').first()).toBeVisible();
  await openTool(page, 'bg-remove');
  await selectPhoto(page);
  await expect(panel.locator('[data-bg-cut]')).toBeVisible();
  expect(await alphaAt(page, 400, 150)).toBeLessThan(30);

  // Ajustar el borde vuelve a correr el modelo (no hay caché después de recargar) y aplica el trazo guardado
  await panel.getByRole('slider', { name: 'Ajustar borde' }).focus();
  await page.keyboard.press('ArrowRight');
  await idle(page, panel);
  const after = await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const o = editor.canvas.getObjects().find((o) => o.type === 'image' && o.erRole !== 'bg-remove-fill');
    return o?.erData as { refine?: unknown; strokes?: unknown[] };
  });
  expect(after.refine).toMatchObject({ expand: 1 });
  expect(after.strokes).toHaveLength(1);
  expect(await alphaAt(page, 400, 150)).toBeLessThan(30); // la cabeza sigue borrada
  expect(await alphaAt(page, 400, 320)).toBeGreaterThan(200); // el torso sigue
  expect(await alphaAt(page, 10, 10)).toBeLessThan(40); // el fondo sigue quitado

  // Deshacer el ajuste del borde no devuelve la cabeza (el trazo es anterior)
  await page.evaluate(async () =>
    ((await import('/src/core/editor.ts' as string)) as EditorModule).editor.undo(),
  );
  await expect.poll(() => alphaAt(page, 400, 150)).toBeLessThan(30);
  expect(errors).toEqual([]);
});

test('lo que se cambia con el borrador en una foto recortada no se pierde al tocar Quitar fondo', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'escritorio', 'Alcanza con probarlo una vez');
  const errors = collectErrors(page);
  await openApp(page);
  test.skip(!(await hasDevEditor(page)), 'Necesita el servidor de desarrollo');
  await addPhoto(page);
  await openTool(page, 'bg-remove');
  const panel = page.locator('aside[data-panel="bg-remove"]');
  await panel.getByRole('button', { name: 'Quitar fondo' }).click();
  await expect(panel.locator('[data-bg-cut]')).toBeVisible({ timeout: 60_000 });
  await idle(page, panel);

  const colorAt = (x: number, y: number) =>
    page.evaluate(
      async ([x, y]) => {
        const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
        const o = editor.canvas
          .getObjects()
          .find((o) => o.type === 'image' && o.erRole !== 'bg-remove-fill')!;
        return [...editor.getImageCanvas(o).getContext('2d')!.getImageData(x!, y!, 1, 1).data];
      },
      [x, y],
    );

  const isGreen = ([r, g, b, a]: number[]) => r! <= 15 && g! >= 240 && b! <= 15 && a! > 200;

  // Lo mismo que hace el borrador mágico: cambia la foto original (acá, un cuadrado verde en el torso).
  await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    type Engine = {
      originalCanvas(o: unknown): Promise<HTMLCanvasElement | null>;
      replaceOriginal(o: unknown, c: HTMLCanvasElement): Promise<void>;
    };
    const eng = (await import('/src/features/bg-remove/engine.ts' as string)) as Engine;
    const o = editor.canvas.getObjects().find((o) => o.type === 'image' && o.erRole !== 'bg-remove-fill')!;
    const orig = (await eng.originalCanvas(o))!;
    const g = orig.getContext('2d')!;
    g.fillStyle = '#00ff00';
    g.fillRect(380, 300, 40, 40);
    await eng.replaceOriginal(o, orig);
  });
  await idle(page, panel);
  expect(isGreen(await colorAt(400, 320))).toBe(true);

  // Ajustar el borde vuelve a recortar desde la original: el cambio sigue ahí.
  await panel.getByRole('slider', { name: 'Ajustar borde' }).focus();
  await page.keyboard.press('ArrowRight');
  await idle(page, panel);
  expect(isGreen(await colorAt(400, 320))).toBe(true);
  expect(await alphaAt(page, 10, 10)).toBeLessThan(40);

  // Deshacer dos veces (borde y borrador) vuelve al torso original, también al recalcular.
  await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    await editor.undo();
    await editor.undo();
  });
  await expect.poll(async () => (await colorAt(400, 320))[1]).toBeLessThan(250);
  await selectPhoto(page);
  await panel.getByRole('slider', { name: 'Ajustar borde' }).focus();
  await page.keyboard.press('ArrowRight');
  await idle(page, panel);
  expect((await colorAt(400, 320))[1]).toBeLessThan(250);
  expect(errors).toEqual([]);
});
