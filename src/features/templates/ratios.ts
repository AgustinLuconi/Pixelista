// Proporción (ancho / alto) de cada plantilla sin tener que armarla: reserva el lugar de la miniatura.
import type { CategoryId, TemplateDef } from './library';

const BY_CATEGORY: Record<CategoryId, number> = {
  youtube: 16 / 9,
  post: 1,
  story: 9 / 16,
  cover: 16 / 9,
  invite: 4 / 5,
  promo: 1,
};
const BY_ID: Record<string, number> = { 'cover-fb': 851 / 315, 'cover-x': 3 };

export const templateRatio = (t: Pick<TemplateDef, 'id' | 'cat'>): number =>
  BY_ID[t.id] ?? BY_CATEGORY[t.cat];
