import { expect, type Page } from '@playwright/test';

/** Junta errores de consola de la página para verificar que no haya ninguno. */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
}

/** Abre la app limpia (sin el diseño guardado de otra prueba). */
export async function openApp(page: Page): Promise<void> {
  await page.goto('./');
  await page.evaluate(() => indexedDB.deleteDatabase('pixelista'));
  await page.reload();
  await expect(page.locator('#paper canvas').first()).toBeVisible();
}

const GROUPS: Record<string, string> = {
  templates: 'designs',
  collage: 'designs',
  uploads: 'photos',
  filters: 'photos',
  'bg-remove': 'photos',
  eraser: 'photos',
  stickers: 'elements',
};

export async function openTool(page: Page, id: string): Promise<void> {
  const btn = page.locator(`nav [data-tool="${id}"]`);
  if (await btn.count()) await btn.click();
  else {
    // Celular: las herramientas están agrupadas en pestañas, con otra fila adentro del panel.
    const sub = page.locator(`aside [data-subtool="${id}"]`);
    if (!(await sub.isVisible())) {
      await page.locator(`nav [data-group="${GROUPS[id] ?? id}"]`).click();
      await expect(page.locator('aside[data-panel]')).toBeVisible();
    }
    if (await sub.isVisible()) await sub.click();
  }
  await expect(page.locator(`aside[data-panel="${id}"]`)).toBeVisible();
}
