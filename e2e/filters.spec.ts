import { expect, test, type Page } from '@playwright/test';
import { collectErrors, openApp, openTool } from './helpers';

/** Lo que usa esta prueba del módulo del editor (se importa dentro de la página, en el servidor de desarrollo). */
interface PageImage {
  erData?: Record<string, unknown>;
  filters: { type: string }[];
  cropX: number;
  cropY: number;
  width: number;
  height: number;
  angle: number;
  flipX: boolean;
  getElement(): unknown;
}
interface EditorModule {
  editor: {
    canvas: { getObjects(): unknown[]; setActiveObject(o: unknown): void };
    fabric: { Textbox: new (text: string, opts: Record<string, number>) => unknown };
    newDesign(w: number, h: number, bg: string): void;
    addImage(src: HTMLCanvasElement, opts?: { select?: boolean }): Promise<unknown>;
    add(o: unknown): void;
    bumpSelection(): void;
  };
  isImage(o: unknown): o is PageImage;
}

/** Agrega una foto de prueba (900×600) al diseño. */
async function addPhoto(page: Page) {
  await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const c = document.createElement('canvas');
    c.width = 900;
    c.height = 600;
    const g = c.getContext('2d')!;
    const sky = g.createLinearGradient(0, 0, 0, 600);
    sky.addColorStop(0, '#4a90d9');
    sky.addColorStop(0.6, '#f6c28b');
    sky.addColorStop(1, '#e07a5f');
    g.fillStyle = sky;
    g.fillRect(0, 0, 900, 600);
    g.fillStyle = '#ffd34e';
    g.beginPath();
    g.arc(620, 260, 90, 0, 7);
    g.fill();
    g.fillStyle = '#2d6a4f';
    g.fillRect(0, 430, 900, 170);
    editor.newDesign(1080, 1080, '#ffffff');
    await editor.addImage(c);
  });
}

type Info = {
  erData: Record<string, unknown> | undefined;
  filters: string[];
  crop: number[];
  angle: number;
  flipX: boolean;
  center: number[];
  corner: number[];
};

/** Estado de la (primera) imagen y algunos píxeles del bitmap filtrado. */
const info = (page: Page): Promise<Info> =>
  page.evaluate(async () => {
    const { editor, isImage } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const img = editor.canvas.getObjects().find(isImage)!;
    const el = img.getElement() as HTMLCanvasElement;
    const c = document.createElement('canvas');
    c.width = el.width;
    c.height = el.height;
    const g = c.getContext('2d')!;
    g.drawImage(el, 0, 0);
    const at = (x: number, y: number) => Array.from(g.getImageData(x, y, 1, 1).data.slice(0, 3));
    return {
      erData: img.erData,
      filters: img.filters.map((f) => f.type),
      crop: [img.cropX, img.cropY, img.width, img.height],
      angle: img.angle,
      flipX: img.flipX,
      center: at(Math.floor(el.width / 2), Math.floor(el.height / 3)),
      corner: at(3, 3),
    };
  });

/** Mueve un deslizador como un arrastre: varios input y al final se suelta (pointerup). */
async function drag(page: Page, label: string, value: number) {
  const input = page.locator('aside[data-panel="filters"]').getByRole('slider', { name: label, exact: true });
  await input.evaluate(async (el: HTMLInputElement, v) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    const start = Number(el.value);
    for (let i = 1; i <= 6; i++) {
      set.call(el, String(Math.round(start + ((v - start) * i) / 6)));
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(r));
    }
    el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  }, value);
}

test('filtros, ajustes, recorte, giro y deshacer', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);
  await openTool(page, 'filters');
  const panel = page.locator('aside[data-panel="filters"]');
  await expect(panel.getByText('Seleccioná una imagen del diseño')).toBeVisible();

  await addPhoto(page);
  await expect(panel.getByRole('listitem')).toHaveCount(22);
  const before = await info(page);
  // las vistas previas se dibujan (no quedan negras)
  await expect
    .poll(() =>
      panel.locator('[data-preset="calido"] canvas').evaluate((c: HTMLCanvasElement) => {
        const d = c.getContext('2d')!.getImageData(48, 20, 1, 1).data;
        return d[0]! + d[1]! + d[2]!;
      }),
    )
    .toBeGreaterThan(100);

  // filtro con un clic
  await panel.getByRole('button', { name: 'Drama', exact: true }).click();
  await expect(panel.getByRole('button', { name: 'Drama', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  let s = await info(page);
  expect(s.erData).toMatchObject({ preset: 'drama', amount: 100 });
  expect(s.filters).toEqual(['ColorMatrix', 'BlendImage']);
  expect(s.corner).not.toEqual(before.corner);
  await drag(page, 'Intensidad del filtro', 40);
  await expect.poll(async () => (await info(page)).erData?.amount).toBe(40);

  // ajustes
  await panel.getByRole('button', { name: 'Ajustes', exact: true }).click();
  await drag(page, 'Brillo', 40);
  await drag(page, 'Temperatura', 60);
  await drag(page, 'Nitidez', 30);
  s = await info(page);
  expect(s.erData).toMatchObject({ adjust: { brightness: 40, temperature: 60, sharpen: 30 } });
  expect(s.filters).toEqual(['ColorMatrix', 'Convolute', 'BlendImage']);
  await expect(panel.getByText('+40')).toBeVisible();
  // doble clic vuelve a cero
  await panel.getByText('Nitidez').dblclick();
  await expect.poll(async () => (await info(page)).filters).toEqual(['ColorMatrix', 'BlendImage']);

  // deseleccionar y volver: el panel muestra los valores guardados
  await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const img = editor.canvas.getObjects()[0]!;
    editor.add(new editor.fabric.Textbox('Hola', { left: 40, top: 40, width: 300 }));
    await new Promise((r) => setTimeout(r, 50));
    editor.canvas.setActiveObject(img);
    editor.bumpSelection();
  });
  await expect(panel.getByRole('slider', { name: 'Brillo' })).toHaveValue('40');
  await expect(panel.getByRole('slider', { name: 'Temperatura' })).toHaveValue('60');

  // recortar y girar
  await panel.getByRole('button', { name: 'Recortar y girar' }).click();
  await panel.getByRole('button', { name: '1:1' }).click();
  await expect.poll(async () => (await info(page)).crop).toEqual([150, 0, 600, 600]);
  await drag(page, 'Acercar', 50);
  await expect(panel.getByText('2,0×')).toBeVisible();
  await expect.poll(async () => (await info(page)).crop).toEqual([300, 150, 300, 300]);
  await panel.getByRole('button', { name: /Girar ⟳/ }).click();
  await panel.getByRole('button', { name: 'Horizontal' }).click();
  s = await info(page);
  expect(s.angle).toBe(90);
  expect(s.flipX).toBe(true);
  await panel.getByRole('button', { name: 'Quitar recorte' }).click();
  await expect.poll(async () => (await info(page)).crop).toEqual([0, 0, 900, 600]);

  // deshacer vuelve a poner el recorte; el panel se relee
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await info(page)).crop).toEqual([300, 150, 300, 300]);
  await expect(panel.getByRole('slider', { name: 'Acercar' })).toHaveValue('50');

  // restablecer
  await panel.getByRole('button', { name: 'Restablecer' }).click();
  await expect(page.getByText('Ajustes restablecidos')).toBeVisible();
  s = await info(page);
  expect(s.erData).toMatchObject({ preset: 'original', adjust: { brightness: 0 } });
  expect(s.filters).toEqual([]);
  expect(errors).toEqual([]);
});

test('aplicar a todas las imágenes', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);
  await addPhoto(page);
  await page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const c = document.createElement('canvas');
    c.width = c.height = 200;
    c.getContext('2d')!.fillRect(0, 0, 200, 200);
    await editor.addImage(c, { select: false });
  });
  await openTool(page, 'filters');
  const panel = page.locator('aside[data-panel="filters"]');
  await panel.getByRole('button', { name: 'B/N', exact: true }).click();
  await panel.getByRole('button', { name: 'Aplicar a todas' }).click();
  await expect(page.getByText('Aplicado a 2 imágenes')).toBeVisible();
  const presets = await page.evaluate(async () => {
    const { editor, isImage } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    return editor.canvas
      .getObjects()
      .filter(isImage)
      .map((o) => [o.erData?.preset, o.filters.length]);
  });
  expect(presets).toEqual([
    ['byn', 1],
    ['byn', 1],
  ]);
  expect(errors).toEqual([]);
});
