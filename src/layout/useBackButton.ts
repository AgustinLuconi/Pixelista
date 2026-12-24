import { useEffect } from 'react';
import { editor } from '@/core/editor';
import { uiActions, useUI } from '@/core/store';
import { isPhone } from './phone';

const hasContent = () => editor.mounted && editor.canvas.getObjects().length > 0;

/**
 * Botón "atrás" del celular (y del navegador): cierra el diálogo o el panel abierto en vez de salir de la app.
 * Al abrir algo se agrega una entrada al historial (una sola por vez); "atrás" la consume y cierra lo de arriba.
 * Si se cerró con un botón, la entrada queda: el próximo "atrás" no hace nada visible, y el siguiente sale.
 * Nunca se llama a history.back() por código, para no salir de la app por error.
 */
export function useBackButton(): void {
  useEffect(() => {
    let pending = false;
    const onPop = () => {
      pending = false;
      const s = useUI.getState();
      if (s.dialog) uiActions.closeDialog();
      else if (s.homeOpen && hasContent()) uiActions.setHomeOpen(false);
      else if (isPhone() && s.panelOpen) uiActions.setPanelOpen(false);
    };
    addEventListener('popstate', onPop);
    const unsub = useUI.subscribe((s, prev) => {
      const opened =
        (!!s.dialog && !prev.dialog) ||
        // La portada con un diseño detrás se puede cerrar; la del arranque, no.
        (s.homeOpen && !prev.homeOpen && hasContent()) ||
        (isPhone() && s.panelOpen && !prev.panelOpen);
      if (opened && !pending) {
        history.pushState({ pixelista: 'overlay' }, '');
        pending = true;
      }
    });
    return () => {
      removeEventListener('popstate', onPop);
      unsub();
    };
  }, []);
}
