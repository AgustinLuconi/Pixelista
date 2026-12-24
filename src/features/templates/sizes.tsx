// Tamaños listos (panel Diseños y portada).
import { editor } from '@/core/editor';
import { SIZE_PRESETS } from '@/core/presets';
import { uiActions } from '@/core/store';
import { Hint } from '@/ui/kit';
import { EXTRA_SIZES, type SizeDef } from './library';
import { startBlank } from './templates';

export const SIZES: readonly SizeDef[] = [...SIZE_PRESETS, ...EXTRA_SIZES];

/** Cambia el tamaño del diseño; si ya hay algo, pregunta si adaptarlo o empezar en blanco. */
export function askSize(p: SizeDef): void {
  if (!editor.canvas.getObjects().length) {
    editor.resize(p.w, p.h);
    uiActions.setHomeOpen(false);
    editor.toast(`Tamaño: ${p.name}`);
    return;
  }
  uiActions.dialog(
    p.name,
    <Hint>
      {p.w} × {p.h} px. ¿Querés empezar un diseño en blanco o adaptar el que tenés? Las dos opciones se pueden
      deshacer.
    </Hint>,
    [
      { label: 'Cancelar', onClick: (close) => close() },
      {
        label: 'Adaptar el actual',
        onClick: (close) => {
          close();
          uiActions.setHomeOpen(false);
          editor.resize(p.w, p.h, { scaleContent: true });
        },
      },
      {
        label: 'Empezar en blanco',
        primary: true,
        onClick: (close) => {
          close();
          uiActions.setHomeOpen(false);
          startBlank(p.w, p.h);
        },
      },
    ],
  );
}
