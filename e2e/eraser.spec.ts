import { expect, test, type Page } from '@playwright/test';
import { collectErrors, openApp, openTool } from './helpers';

// Módulos de la app cargados en el navegador (tsconfig.node no resuelve src/): tipos mínimos.
type Mat = number[];
interface Img {
  width: number;
  height: number;
  cropX?: number;
  cropY?: number;
  angle: number;
  flipX: boolean;
  set(props: Record<string, unknown>): void;
  setCoords(): void;
  calcTransformMatrix(): Mat;
}
interface EditorModule {
  isImage(o: unknown): o is Img;
  editor: {
    zoom: number;
    fabric: {
      Point: new (x: number, y: number) => { x: number; y: number };
      util: { transformPoint(p: { x: number; y: number }, m: Mat): { x: number; y: number } };
    };
    canvas: {
      getObjects(): unknown[];
      setActiveObject(o: Img): void;
      upperCanvasEl: HTMLCanvasElement;
    };
    newDesign(w: number, h: number, bg: string | null): void;
    addImage(src: HTMLCanvasElement, opts: { fit: 'contain'; margin: number }): Promise<Img>;
    centerObject(o: Img): void;
    commit(): void;
    undo(): Promise<void>;
    serialize(): { objects: unknown[] };
    getImageCanvas(o: Img): HTMLCanvasElement;
  };
}
interface InpaintModule {
  inpaintStats: { lastMs: number; usedWorker: boolean; size: [number, number] };
}

type Pt = { x: number; y: number };
interface Setup {
  angle?: number;
  flip?: boolean;
  crop?: { x: number; y: number; w: number; h: number };
}

/**
 * Agrega una foto sintética (cielo + pasto con un círculo rojo grande y otro chico) y devuelve
 * los recorridos en pantalla para tapar cada círculo, calculados con la transformación de la imagen.
 */
async function addPhoto(page: Page, setup: Setup): Promise<void> {
  await page.evaluate(async ({ angle = 0, flip = false, crop }) => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    editor.newDesign(1080, 1080, '#ffffff');
    const W = 900;
    const H = 640;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d')!;
    const id = g.createImageData(W, H);
    const d = id.data;
    let s = 11;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        if (y < 260) {
          d[i] = 90 + y * 0.3 + rnd() * 8;
          d[i + 1] = 150 + y * 0.2 + rnd() * 8;
          d[i + 2] = 235 + rnd() * 8;
        } else {
          const n = rnd() * 70;
          d[i] = 40 + n * 0.4;
          d[i + 1] = 110 + n + 20 * Math.sin(x / 3);
          d[i + 2] = 30 + n * 0.3;
        }
        d[i + 3] = 255;
      }
    g.putImageData(id, 0, 0);
    g.fillStyle = '#e01010';
    g.beginPath();
    g.arc(560, 400, 110, 0, 7);
    g.fill();
    g.fillStyle = '#dd1111';
    g.beginPath();
    g.arc(220, 140, 35, 0, 7);
    g.fill();
    const img = await editor.addImage(c, { fit: 'contain', margin: 0.8 });
    if (crop) img.set({ cropX: crop.x, cropY: crop.y, width: crop.w, height: crop.h });
    img.set({ angle, flipX: flip });
    img.setCoords();
    editor.centerObject(img);
    editor.canvas.setActiveObject(img);
    editor.commit();
  }, setup);
}

/** Recorridos en pantalla para tapar cada círculo (con la transformación y el zoom actuales). */
async function screenPaths(page: Page): Promise<{ big: Pt[]; small: Pt[]; stray: Pt[] }> {
  await page.waitForTimeout(250); // el lienzo se reacomoda al abrir el panel
  return page.evaluate(async () => {
    const { editor, isImage } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const img = editor.canvas.getObjects().find(isImage)!;
    const M = img.calcTransformMatrix();
    const f = editor.fabric;
    const rect = editor.canvas.upperCanvasEl.getBoundingClientRect();
    const cx0 = img.cropX ?? 0;
    const cy0 = img.cropY ?? 0;
    const toScreen = (bx: number, by: number) => {
      const p = f.util.transformPoint(new f.Point(bx - cx0 - img.width / 2, by - cy0 - img.height / 2), M);
      return { x: rect.left + p.x * editor.zoom, y: rect.top + p.y * editor.zoom };
    };
    const rings = (cx: number, cy: number, r: number) => {
      const pts = [];
      for (let k = r; k >= 0; k -= 20)
        for (let a = 0; a <= 360; a += 15)
          pts.push(toScreen(cx + k * Math.cos((a * Math.PI) / 180), cy + k * Math.sin((a * Math.PI) / 180)));
      return pts;
    };
    return {
      big: rings(560, 400, 128),
      small: rings(220, 140, 48),
      stray: [toScreen(700, 120), toScreen(760, 150)],
    };
  });
}

async function paint(page: Page, pts: Pt[]): Promise<void> {
  await page.mouse.move(pts[0]!.x, pts[0]!.y);
  await page.mouse.down();
  for (const p of pts) await page.mouse.move(p.x, p.y, { steps: 2 });
  await page.mouse.up();
}

/** Píxeles rojos del bitmap de la imagen (opcionalmente dentro de un rectángulo). */
async function redPixels(page: Page, area?: [number, number, number, number]): Promise<number> {
  return page.evaluate(async (area) => {
    const { editor, isImage } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const img = editor.canvas.getObjects().find(isImage)!;
    const cv = editor.getImageCanvas(img);
    const [x0, y0, x1, y1] = area ?? [0, 0, cv.width, cv.height];
    const d = cv.getContext('2d')!.getImageData(x0, y0, x1 - x0, y1 - y0).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i]! > 180 && d[i + 1]! < 60 && d[i + 2]! < 60) n++;
    return n;
  }, area);
}

const count = (page: Page) => page.getByTestId('eraser-count');

test('marcar, quitar un trazo y borrar el objeto (sin tocar el historial)', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);
  await openTool(page, 'eraser');
  await expect(page.getByText('Seleccioná una imagen del diseño para empezar.')).toBeVisible();
  await addPhoto(page, {});
  const paths = await screenPaths(page);
  await expect(page.getByText('Pincel activo: pintá encima de lo que querés borrar.')).toBeVisible();

  // tamaño del pincel
  const slider = page.getByRole('slider', { name: 'Tamaño del pincel' });
  await slider.fill('50');
  await expect(page.getByText('50 px')).toBeVisible();

  await paint(page, paths.stray);
  await expect(count(page)).toHaveText('1 trazo marcado');
  await page.getByRole('button', { name: 'Quitar último trazo' }).click();
  await expect(count(page)).toHaveText('Sin marcas todavía');

  await paint(page, paths.big);
  await paint(page, paths.small);
  await expect(count(page)).toHaveText('2 trazos marcados');
  // los trazos están en el lienzo pero no en el diseño guardado
  const state = await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    return { onCanvas: editor.canvas.getObjects().length, saved: editor.serialize().objects.length };
  });
  expect(state).toEqual({ onCanvas: 3, saved: 1 });

  const before = await redPixels(page);
  expect(before).toBeGreaterThan(30000);
  const t0 = Date.now();
  await page.getByRole('button', { name: 'Borrar lo marcado' }).click();
  await expect(page.getByText('Listo, se borró lo marcado')).toBeVisible({ timeout: 30000 });
  const stats = await page.evaluate(async () => {
    const { inpaintStats } = (await import('/src/lib/ai/inpaint.ts' as string)) as InpaintModule;
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    return { ...inpaintStats, objects: editor.canvas.getObjects().length };
  });
  console.log(
    `borrado: ${Date.now() - t0} ms (algoritmo ${stats.lastMs} ms, zona ${stats.size.join('×')}, worker ${stats.usedWorker})`,
  );
  expect(stats.usedWorker).toBe(true);
  expect(stats.objects).toBe(1);
  expect(await redPixels(page)).toBeLessThan(before * 0.01);
  await expect(count(page)).toHaveText('Sin marcas todavía');

  // un solo paso de historial: deshacer trae el objeto de vuelta
  await page.evaluate(async () =>
    ((await import('/src/core/editor.ts' as string)) as EditorModule).editor.undo(),
  );
  await expect.poll(() => redPixels(page)).toBeGreaterThan(before * 0.95);

  // limpiar marcas
  await paint(page, paths.stray);
  await expect(count(page)).toHaveText('1 trazo marcado');
  await page.getByRole('button', { name: 'Limpiar marcas' }).click();
  await expect(count(page)).toHaveText('Sin marcas todavía');
  expect(errors).toEqual([]);
});

test('imagen girada, espejada y recortada: borra solo lo marcado y conserva el recorte', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);
  const crop = { x: 100, y: 60, w: 700, h: 520 };
  await addPhoto(page, { angle: 25, flip: true, crop });
  await openTool(page, 'eraser');
  const paths = await screenPaths(page);
  await expect(page.getByText('Pincel activo: pintá encima de lo que querés borrar.')).toBeVisible();
  const hidden = await page.evaluate(async () => {
    const { editor, isImage } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const img = editor.canvas.getObjects().find(isImage)!;
    return Array.from(
      editor.getImageCanvas(img).getContext('2d')!.getImageData(0, 0, 100, 640).data.slice(0, 4000),
    );
  });
  const smallBefore = await redPixels(page, [180, 100, 260, 180]);
  await paint(page, paths.big);
  await expect(count(page)).toHaveText('1 trazo marcado');
  await page.getByRole('button', { name: 'Borrar lo marcado' }).click();
  await expect(page.getByText('Listo, se borró lo marcado')).toBeVisible({ timeout: 30000 });

  expect(await redPixels(page, [440, 280, 680, 520])).toBeLessThan(300);
  expect(await redPixels(page, [180, 100, 260, 180])).toBe(smallBefore); // el chico no se marcó
  const after = await page.evaluate(async () => {
    const { editor, isImage } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const img = editor.canvas.getObjects().find(isImage)!;
    const cv = editor.getImageCanvas(img);
    return {
      crop: { x: img.cropX, y: img.cropY, w: img.width, h: img.height },
      bitmap: [cv.width, cv.height],
      angle: img.angle,
      flipX: img.flipX,
      hidden: Array.from(cv.getContext('2d')!.getImageData(0, 0, 100, 640).data.slice(0, 4000)),
    };
  });
  expect(after.crop).toEqual(crop);
  expect(after.bitmap).toEqual([900, 640]);
  expect(after.angle).toBe(25);
  expect(after.flipX).toBe(true);
  expect(after.hidden).toEqual(hidden);
  expect(errors).toEqual([]);
});
