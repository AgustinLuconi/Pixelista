import { useEffect } from 'react';
import { editor } from '@/core/editor';
import { openImages } from '@/core/open-images';
import { debounce } from '@/core/util';

const commitSoon = debounce(() => editor.commit(), 400);

/** Atajos de teclado y pegar imágenes con Ctrl+V. */
export function useShortcuts(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!editor.mounted) return;
      const target = e.target as HTMLElement | null;
      const active = editor.getActive() as { isEditing?: boolean } | null;
      const typing = !!target?.closest?.('input,textarea,select,[contenteditable]') || !!active?.isEditing;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && key === 'z' && !typing) {
        e.preventDefault();
        void (e.shiftKey ? editor.redo() : editor.undo());
        return;
      }
      if (mod && key === 'y' && !typing) {
        e.preventDefault();
        void editor.redo();
        return;
      }
      if (typing) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (editor.getActive()) {
          e.preventDefault();
          editor.deleteSelection();
        }
        return;
      }
      if (mod && key === 'd') {
        e.preventDefault();
        void editor.duplicateSelection();
        return;
      }
      const a = editor.getActive();
      if (a && e.key.startsWith('Arrow')) {
        e.preventDefault();
        const s = e.shiftKey ? 10 : 1;
        if (e.key === 'ArrowLeft') a.left -= s;
        if (e.key === 'ArrowRight') a.left += s;
        if (e.key === 'ArrowUp') a.top -= s;
        if (e.key === 'ArrowDown') a.top += s;
        a.setCoords();
        editor.canvas.requestRenderAll();
        commitSoon();
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('input,textarea')) return;
      const files = [...(e.clipboardData?.files ?? [])];
      if (files.length) {
        e.preventDefault();
        void openImages(files);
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
