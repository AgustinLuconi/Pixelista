import { expect, test, type CDPSession, type Page } from '@playwright/test';
import type * as EditorNs from '../src/core/editor';
import { collectErrors, openApp, openTool } from './helpers';

type EditorModule = typeof EditorNs;
type Pt = { x: number; y: number };

// Toques reales con el protocolo de Chrome (Playwright solo trae "tap").
async function touch(cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', pts: Pt[]) {
  await cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: pts.map((p, id) => ({ x: p.x, y: p.y, id })),
  });
}
async function drag(cdp: CDPSession, from: Pt, to: Pt, steps = 8) {
  await touch(cdp, 'touchStart', [from]);
  for (let i = 1; i <= steps; i++)
    await touch(cdp, 'touchMove', [
      { x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps },
    ]);
  await touch(cdp, 'touchEnd', []);
}

const state = (page: Page) =>
  page.evaluate(async () => {
    const { editor } = (await import('/src/core/editor.ts' as string)) as EditorModule;
    const o = editor.canvas.getObjects()[0];
    const r = editor.canvas.upperCanvasEl.getBoundingClientRect();
    const c = o?.getCenterPoint();
    return {
      zoom: editor.zoom,
      left: o?.left ?? 0,
      top: o?.top ?? 0,
      w: o?.getScaledWidth() ?? 0,
      screen: c ? { x: r.left + c.x * editor.zoom, y: r.top + c.y * editor.zoom } : { x: 0, y: 0 },
      corner: o
        ? (() => {
            const br = o.getCoords()[2]!;
            return { x: r.left + br.x * editor.zoom, y: r.top + br.y * editor.zoom };
          })()
        : { x: 0, y: 0 },
    };
  });

test('en el celular: arrastrar, agrandar desde la esquina y pellizcar para hacer zoom', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Gestos táctiles');
  const errors = collectErrors(page);
  await openApp(page);
  await openTool(page, 'elements');
  await page
    .locator('aside[data-panel]')
    .getByRole('button', { name: /Rectángulo|Cuadrado/ })
    .first()
    .click();
  await page.locator('aside[data-panel] button[aria-label="Cerrar panel"]').click();
  const cdp = await page.context().newCDPSession(page);

  // Arrastrar con un dedo mueve la figura (y no hace scroll de la página).
  let s = await state(page);
  await drag(cdp, s.screen, { x: s.screen.x + 40, y: s.screen.y + 60 });
  let s2 = await state(page);
  expect(s2.left).toBeGreaterThan(s.left + 20);
  expect(s2.top).toBeGreaterThan(s.top + 30);
  // Un paso de deshacer por movimiento.
  await page.getByRole('button', { name: 'Deshacer (Ctrl+Z)' }).click();
  await expect.poll(async () => Math.round((await state(page)).left)).toBe(Math.round(s.left));

  // Seleccionar y agrandar desde la esquina.
  s = await state(page);
  await page.touchscreen.tap(s.screen.x, s.screen.y);
  s = await state(page);
  await drag(cdp, s.corner, { x: s.corner.x + 40, y: s.corner.y + 40 });
  s2 = await state(page);
  expect(s2.w).toBeGreaterThan(s.w * 1.1);

  // Pellizcar con dos dedos acerca el diseño.
  const z = (await state(page)).zoom;
  const vp = page.viewportSize()!;
  const cx = vp.width / 2;
  const cy = vp.height * 0.3;
  await touch(cdp, 'touchStart', [
    { x: cx - 30, y: cy },
    { x: cx + 30, y: cy },
  ]);
  for (let i = 1; i <= 6; i++)
    await touch(cdp, 'touchMove', [
      { x: cx - 30 - i * 15, y: cy },
      { x: cx + 30 + i * 15, y: cy },
    ]);
  await touch(cdp, 'touchEnd', []);
  await expect.poll(async () => (await state(page)).zoom).toBeGreaterThan(z * 1.5);
  expect(errors).toEqual([]);
});

test('el botón atrás cierra el diálogo y el panel en vez de salir de la app', async ({ page, isMobile }) => {
  await openApp(page);
  await page.getByRole('button', { name: /Exportar/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.locator('#paper canvas').first()).toBeVisible();
  if (isMobile) {
    await openTool(page, 'text');
    await page.goBack();
    await expect(page.locator('aside[data-panel="text"]')).toBeHidden();
    await expect(page.locator('#paper canvas').first()).toBeVisible();
  }
});
