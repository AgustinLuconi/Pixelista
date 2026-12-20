// Estado de la interfaz (Zustand). El lienzo Fabric vive en el editor; acá solo lo que la UI necesita mostrar.
import type { ReactNode } from 'react';
import { create } from 'zustand';

export interface Toast {
  id: number;
  text: string;
  kind: '' | 'ok' | 'err';
}

export interface DialogAction {
  label: string;
  primary?: boolean;
  onClick: (close: () => void) => void | Promise<void>;
}

export interface DialogState {
  id: number;
  title: string;
  body: ReactNode;
  actions: DialogAction[];
}

export interface BusyState {
  label: string;
  progress: number | null;
}

interface UIState {
  activeTool: string | null;
  panelOpen: boolean;
  width: number;
  height: number;
  zoom: number;
  canUndo: boolean;
  canRedo: boolean;
  /** Aumenta cada vez que cambia la selección o el objeto seleccionado. */
  selectionRev: number;
  /** Aumenta con cada cambio del diseño (también deshacer y cargar). */
  docRev: number;
  busy: BusyState | null;
  toasts: Toast[];
  dialog: DialogState | null;
}

export const useUI = create<UIState>(() => ({
  activeTool: null,
  panelOpen: true,
  width: 1080,
  height: 1080,
  zoom: 1,
  canUndo: false,
  canRedo: false,
  selectionRev: 0,
  docRev: 0,
  busy: null,
  toasts: [],
  dialog: null,
}));

let toastSeq = 0;
let dialogSeq = 0;

export const uiActions = {
  openTool(id: string) {
    useUI.setState({ activeTool: id, panelOpen: true });
  },
  setPanelOpen(open: boolean) {
    useUI.setState({ panelOpen: open });
  },
  toast(text: string, kind: Toast['kind'] = '') {
    const id = ++toastSeq;
    useUI.setState((s) => ({ toasts: [...s.toasts, { id, text, kind }] }));
    setTimeout(() => useUI.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 3200);
  },
  /** Abre un diálogo. Devuelve una función para cerrarlo. */
  dialog(title: string, body: ReactNode, actions: DialogAction[] = []): () => void {
    const id = ++dialogSeq;
    useUI.setState({ dialog: { id, title, body, actions } });
    return () => useUI.setState((s) => (s.dialog?.id === id ? { dialog: null } : {}));
  },
  closeDialog() {
    useUI.setState({ dialog: null });
  },
  /** Pantalla de espera. */
  busy(label = 'Procesando…') {
    useUI.setState({ busy: { label, progress: null } });
    return {
      update(progress: number | null, text?: string) {
        useUI.setState((s) => ({
          busy: s.busy ? { label: text ?? s.busy.label, progress: progress ?? s.busy.progress } : s.busy,
        }));
      },
      done() {
        useUI.setState({ busy: null });
      },
    };
  },
};
