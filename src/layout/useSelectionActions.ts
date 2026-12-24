// Acciones para lo seleccionado. Las usan la barra flotante (escritorio) y la barra fija (celular).
import { useEffect, useReducer, useState } from 'react';
import { editor, isImage, isLocked } from '@/core/editor';
import { uiActions, useUI } from '@/core/store';
import type { PxObject } from '@/core/types';
import { frameOf, isFrame, isFramedPhoto, photoOf, pickImageFor } from '@/lib/photofit';
import type { IconName } from '@/ui/icons';
import { toolFor } from './toolFor';

type TextLike = {
  isEditing?: boolean;
  enterEditing?: () => void;
  exitEditing?: () => void;
  selectAll?: () => void;
};
const isText = (o: unknown): o is TextLike => !!o && typeof (o as TextLike).enterEditing === 'function';

export interface SelectionAction {
  id: string;
  icon: IconName;
  label: string;
  /** Texto corto para la barra del celular. */
  short: string;
  onClick: () => void;
  danger?: boolean;
  /** En el celular van dentro de "Más". */
  secondary?: boolean;
}

/** Herramienta que corresponde a lo seleccionado (null si no hay nada). */
export function selectedTool(): string | null {
  const a = editor.mounted ? editor.getActive() : null;
  if (!a) return null;
  return toolFor({
    type: a.type,
    erRole: a.erRole,
    multiple: editor.canvas.getActiveObjects().length > 1,
  });
}

/** Cambia la foto manteniendo lugar, tamaño visible y filtros (un paso de deshacer). */
async function replacePhoto(
  img: Parameters<typeof editor.replaceImageElement>[0],
  file: File,
): Promise<void> {
  const b = editor.busy('Cambiando la foto…');
  try {
    await editor.replaceImageElement(img, file);
  } catch (e) {
    console.error(e);
    editor.toast('No se pudo abrir la imagen. Probá con un JPG, PNG o WebP.', 'err');
  } finally {
    b.done();
  }
}

let picker: HTMLInputElement | null = null;
function pickReplacement(img: Parameters<typeof replacePhoto>[0]): void {
  if (!picker) {
    picker = document.createElement('input');
    picker.type = 'file';
    picker.accept = 'image/*';
    picker.hidden = true;
    document.body.append(picker);
  }
  const input = picker;
  input.onchange = () => {
    const f = input.files?.[0];
    input.value = '';
    if (f) void replacePhoto(img, f);
  };
  input.click();
}

export interface SelectionState {
  active: PxObject | null;
  /** Se está moviendo, agrandando o girando. */
  moving: boolean;
  actions: SelectionAction[];
}

export function useSelectionActions(): SelectionState {
  useUI((s) => s.selectionRev);
  useUI((s) => s.docRev);
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const [moving, setMoving] = useState(false);

  // El lienzo se monta después del primer dibujo: los eventos se enganchan recién cuando existe.
  const mounted = editor.mounted;
  useEffect(() => {
    if (!mounted) return;
    const c = editor.canvas;
    const hide = () => setMoving(true);
    // Fuera del evento de Fabric: actualizar React en medio de enterEditing/exitEditing lo deja colgado.
    let frame = 0;
    const show = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        setMoving(false);
        refresh();
      });
    };
    c.on('object:moving', hide);
    c.on('object:scaling', hide);
    c.on('object:rotating', hide);
    c.on('mouse:up', show);
    c.on('text:editing:entered', show);
    c.on('text:editing:exited', show);
    c.on('text:changed', show);
    return () => {
      c.off('object:moving', hide);
      c.off('object:scaling', hide);
      c.off('object:rotating', hide);
      c.off('mouse:up', show);
      c.off('text:editing:entered', show);
      c.off('text:editing:exited', show);
      c.off('text:changed', show);
      cancelAnimationFrame(frame);
    };
  }, [mounted]);

  const active = mounted ? editor.getActive() : null;
  // Mientras se escribe, Fabric deja el texto como no seleccionable: eso no es una capa bloqueada.
  const editing = isText(active) && !!active.isEditing;
  if (!active || editor.canvas.isDrawingMode || !active.visible || (!editing && isLocked(active)))
    return { active: null, moving, actions: [] };

  if (editing) {
    const done: SelectionAction = {
      id: 'done',
      icon: 'check',
      label: 'Listo',
      short: 'Listo',
      onClick: () => {
        (active as TextLike).exitEditing?.();
        editor.canvas.requestRenderAll();
        refresh();
      },
    };
    return { active, moving, actions: [done] };
  }

  const many = editor.canvas.getActiveObjects().length > 1;
  // Marco de foto (o foto dentro de un marco): poner o cambiar la foto. En el celular el doble toque no
  // siempre llega al lienzo, así que este botón es el camino seguro.
  const frame = isFrame(active) ? active : isFramedPhoto(active) ? frameOf(active) : null;
  const plainImage =
    isImage(active) && !isFramedPhoto(active) && !(active as PxObject).erData?.bgKey && !many ? active : null;

  const actions: SelectionAction[] = [];
  if (isText(active) && !many)
    actions.push({
      id: 'edit',
      icon: 'edit',
      label: 'Editar texto',
      short: 'Editar',
      onClick: () => {
        const t = active as TextLike;
        t.enterEditing?.();
        t.selectAll?.();
        editor.canvas.requestRenderAll();
      },
    });
  actions.push({
    id: 'options',
    icon: 'adjust',
    label: 'Opciones',
    short: 'Opciones',
    onClick: () => {
      const tool = selectedTool();
      if (tool) uiActions.openTool(tool);
    },
  });
  if (frame) {
    const label = photoOf(frame) ? 'Cambiar foto' : 'Poner foto';
    actions.push({
      id: 'photo',
      icon: 'image',
      label,
      short: label,
      onClick: () => pickImageFor(frame),
    });
  }
  if (plainImage)
    actions.push({
      id: 'replace',
      icon: 'image',
      label: 'Reemplazar foto',
      short: 'Cambiar',
      onClick: () => pickReplacement(plainImage),
    });
  actions.push({
    id: 'copy',
    icon: 'copy',
    label: 'Copiar',
    short: 'Copiar',
    secondary: true,
    onClick: () =>
      void editor.copySelection().then((n) => {
        if (n) editor.toast(n === 1 ? 'Copiado' : `${n} objetos copiados`);
        refresh();
      }),
  });
  if (editor.hasClipboard)
    actions.push({
      id: 'paste',
      icon: 'paste',
      label: 'Pegar',
      short: 'Pegar',
      secondary: true,
      onClick: () => void editor.paste(),
    });
  actions.push({
    id: 'duplicate',
    icon: 'duplicate',
    label: 'Duplicar',
    short: 'Duplicar',
    onClick: () => void editor.duplicateSelection(),
  });
  if (!active.lockRotation)
    actions.push({
      id: 'rotate',
      icon: 'rotate',
      label: 'Girar 90°',
      short: 'Girar 90°',
      secondary: true,
      onClick: () => editor.rotateSelection(90),
    });
  actions.push(
    {
      id: 'forward',
      icon: 'forward',
      label: 'Traer adelante',
      short: 'Traer adelante',
      secondary: true,
      onClick: () => editor.moveLayer('up'),
    },
    {
      id: 'backward',
      icon: 'backward',
      label: 'Llevar atrás',
      short: 'Llevar atrás',
      secondary: true,
      onClick: () => editor.moveLayer('down'),
    },
    {
      id: 'delete',
      icon: 'trash',
      label: 'Eliminar',
      short: 'Eliminar',
      danger: true,
      onClick: () => editor.deleteSelection(),
    },
  );
  return { active, moving, actions };
}
