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
  /** Diálogo ancho, en dos columnas en escritorio. */
  wide: boolean;
}

export interface BusyState {
  label: string;
  progress: number | null;
}

interface UIState {
  activeTool: string | null;
  panelOpen: boolean;
  /** Portada ("¿Qué querés crear?") sobre el lienzo. */
  homeOpen: boolean;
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
  /** Autoguardado en el navegador (null: todavía no hubo cambios). */
  saveState: 'saving' | 'saved' | 'error' | null;
}

export const useUI = create<UIState>(() => ({
  activeTool: null,
  panelOpen: true,
  homeOpen: false,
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
  saveState: null,
}));

let toastSeq = 0;
let dialogSeq = 0;
let busySeq = 0;
let busyStack: (BusyState & { id: number })[] = [];

/** Muestra la tarea de espera más reciente (o ninguna). */
function showBusy(): void {
  const top = busyStack[busyStack.length - 1];
  useUI.setState({ busy: top ? { label: top.label, progress: top.progress } : null });
}

export const uiActions = {
  openTool(id: string) {
    useUI.setState({ activeTool: id, panelOpen: true, homeOpen: false });
  },
  setHomeOpen(homeOpen: boolean) {
    useUI.setState({ homeOpen });
  },
  setPanelOpen(open: boolean) {
    useUI.setState({ panelOpen: open });
  },
  toast(text: string, kind: Toast['kind'] = '') {
    const id = ++toastSeq;
    useUI.setState((s) => ({ toasts: [...s.toasts, { id, text, kind }] }));
    setTimeout(
      () => useUI.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
      kind === 'err' ? 6000 : 3200,
    );
  },
  /** Abre un diálogo. Devuelve una función para cerrarlo. */
  dialog(title: string, body: ReactNode, actions: DialogAction[] = [], wide = false): () => void {
    const id = ++dialogSeq;
    useUI.setState({ dialog: { id, title, body, actions, wide } });
    return () => useUI.setState((s) => (s.dialog?.id === id ? { dialog: null } : {}));
  },
  closeDialog() {
    useUI.setState({ dialog: null });
  },
  /** Pantalla de espera. Si dos tareas la piden a la vez, se cierra cuando terminan las dos. */
  busy(label = 'Procesando…') {
    const id = ++busySeq;
    busyStack.push({ id, label, progress: null });
    showBusy();
    let finished = false;
    return {
      update(progress: number | null, text?: string) {
        const b = busyStack.find((x) => x.id === id);
        if (!b) return;
        if (text !== undefined) b.label = text;
        if (progress !== null) b.progress = progress;
        showBusy();
      },
      done() {
        if (finished) return;
        finished = true;
        busyStack = busyStack.filter((x) => x.id !== id);
        showBusy();
      },
    };
  },
};
