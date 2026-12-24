import { useEffect } from 'react';
import { editor } from '@/core/editor';
import { openImages } from '@/core/open-images';
import { uiActions, useUI } from '@/core/store';
import { debounce } from '@/core/util';
import { openExport, openHelp } from './dialogs/open';
import { shortcutFor, type ShortcutAction } from './shortcuts';

const commitSoon = debounce(() => {
  editor.commit();
  editor.bumpSelection();
}, 400);

function run(action: ShortcutAction, e: KeyboardEvent): void {
  switch (action) {
    case 'undo':
      return void editor.undo();
    case 'redo':
      return void editor.redo();
    case 'delete':
      return editor.deleteSelection();
    case 'duplicate':
      return void editor.duplicateSelection();
    case 'copy':
      return void editor.copySelection().then((n) => {
        if (!n) return;
        // Así Ctrl+V pega lo copiado acá y no una imagen que quedó en el portapapeles del sistema.
        void navigator.clipboard?.writeText?.('').catch(() => undefined);
        editor.toast(n === 1 ? 'Copiado' : `${n} objetos copiados`);
      });
    case 'cut':
      return void editor.copySelection().then((n) => {
        if (!n) return;
        void navigator.clipboard?.writeText?.('').catch(() => undefined);
        editor.deleteSelection();
      });
    case 'selectAll':
      return editor.selectAll();
    case 'deselect':
      editor.canvas.discardActiveObject();
      editor.canvas.requestRenderAll();
      return;
    case 'zoomIn':
      return editor.zoomAt(editor.zoom * 1.25);
    case 'zoomOut':
      return editor.zoomAt(editor.zoom / 1.25);
    case 'zoomFit':
      return editor.fit();
    case 'zoom100':
      return editor.zoomAt(1);
    case 'export':
      return openExport();
    case 'help':
      return openHelp();
    case 'nudge': {
      const a = editor.getActive();
      if (!a || a.lockMovementX || a.lockMovementY) return;
      const s = e.shiftKey ? 10 : 1;
      if (e.key === 'ArrowLeft') a.left -= s;
      if (e.key === 'ArrowRight') a.left += s;
      if (e.key === 'ArrowUp') a.top -= s;
      if (e.key === 'ArrowDown') a.top += s;
      a.setCoords();
      editor.canvas.requestRenderAll();
      commitSoon();
      return;
    }
  }
}

const isEditingText = () => !!(editor.getActive() as { isEditing?: boolean } | null)?.isEditing;

/** Atajos de teclado (la lista está en shortcuts.ts), pegar imágenes y pegar objetos copiados. */
export function useShortcuts(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const ui = useUI.getState();
      if (!editor.mounted || ui.dialog || ui.busy) return;
      // En la portada el lienzo no se ve: solo vale Esc, para volver a él.
      if (ui.homeOpen) {
        if (e.key === 'Escape') uiActions.setHomeOpen(false);
        return;
      }
      const target = e.target as HTMLElement | null;
      const action = shortcutFor(e, {
        typing: !!target?.closest?.('input,textarea,select,[contenteditable]') || isEditingText(),
        // Con el foco en la lista de Capas las flechas y Supr son de la lista, no del lienzo.
        inPanel: !!target?.closest?.('[role=listbox],[role=option],[role=slider]'),
        hasSelection: !!editor.getActive(),
      });
      if (!action) return;
      e.preventDefault();
      run(action, e);
    };
    const onPaste = (e: ClipboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('input,textarea') || isEditingText()) return;
      if (useUI.getState().dialog) return;
      const files = [...(e.clipboardData?.files ?? [])];
      if (files.length) {
        e.preventDefault();
        void openImages(files);
      } else if (editor.hasClipboard) {
        e.preventDefault();
        void editor.paste();
      }
    };
    addEventListener('keydown', onKey);
    addEventListener('paste', onPaste);
    return () => {
      removeEventListener('keydown', onKey);
      removeEventListener('paste', onPaste);
    };
  }, []);
}
