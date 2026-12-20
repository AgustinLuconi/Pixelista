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

export async function openTool(page: Page, id: string): Promise<void> {
  const btn = page.locator(`nav [data-tool="${id}"]`);
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  await expect(page.locator(`aside[data-panel="${id}"]`)).toBeVisible();
}
