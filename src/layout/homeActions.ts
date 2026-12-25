// Abrir la portada y empezar algo nuevo desde ella.
import { editor } from '@/core/editor';
import { uiActions } from '@/core/store';
import { startBlank } from '@/features/templates/templates';
import { isPhone } from './phone';

const hasContent = () => editor.canvas.getObjects().length > 0;

/** Vuelve a la portada. El diseño sigue ahí: no se borra nada. */
export function openHome(): void {
  if (!editor.mounted) return;
  editor.canvas.discardActiveObject();
  editor.canvas.requestRenderAll();
  if (isPhone()) uiActions.setPanelOpen(false);
  uiActions.setHomeOpen(true);
}

/** Lienzo en blanco. Si había un diseño, lo reemplaza en un paso que se puede deshacer. */
export function blankCanvas(): void {
  if (hasContent()) {
    startBlank(1080, 1080);
    editor.toast('Lienzo en blanco. Con Deshacer volvés al diseño anterior.');
  }
  uiActions.setHomeOpen(false);
}
