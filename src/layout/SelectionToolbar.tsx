import { useEffect, useLayoutEffect, useReducer, useRef, useState, type RefObject } from 'react';
import { editor, isImage, isLocked } from '@/core/editor';
import { frameOf, isFrame, isFramedPhoto, photoOf, pickImageFor } from '@/lib/photofit';
import { uiActions, useUI } from '@/core/store';
import type { PxObject } from '@/core/types';
import { Icon, type IconName } from '@/ui/icons';
import { toolFor } from './toolFor';
import { toolbarPosition } from './toolbarPosition';

type TextLike = {
  isEditing?: boolean;
  enterEditing?: () => void;
  exitEditing?: () => void;
  selectAll?: () => void;
};
const isText = (o: unknown): o is TextLike => !!o && typeof (o as TextLike).enterEditing === 'function';

function Tool({
  icon,
  label,
  onClick,
  danger,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      // Que el toque no le saque el foco al lienzo ni cierre el texto en edición antes de tiempo.
      onPointerDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`inline-grid size-10 flex-none place-items-center rounded-lg hover:bg-panel2 active:bg-panel2 ${danger ? 'text-err' : ''}`}
    >
      <Icon name={icon} />
    </button>
  );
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

/**
 * Barra que aparece arriba de lo seleccionado (como en Canva): editar texto, copiar, pegar, duplicar, girar,
 * subir o bajar capa y eliminar. Sirve en especial en el celular, donde no hay teclado para los atajos.
 */
export function SelectionToolbar({
  rootRef,
  scrollRef,
}: {
  rootRef: RefObject<HTMLElement | null>;
  scrollRef: RefObject<HTMLElement | null>;
}) {
  useUI((s) => s.selectionRev);
  useUI((s) => s.docRev);
  useUI((s) => s.zoom);
  const dialog = useUI((s) => !!s.dialog);
  const busy = useUI((s) => !!s.busy);
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const [moving, setMoving] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);

  // Se esconde mientras se mueve, escala o gira el objeto, y vuelve a ubicarse al soltar o al hacer scroll.
  useEffect(() => {
    if (!editor.mounted) return;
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
    const sc = scrollRef.current;
    sc?.addEventListener('scroll', show, { passive: true });
    addEventListener('resize', show);
    return () => {
      c.off('object:moving', hide);
      c.off('object:scaling', hide);
      c.off('object:rotating', hide);
      c.off('mouse:up', show);
      c.off('text:editing:entered', show);
      c.off('text:editing:exited', show);
      c.off('text:changed', show);
      cancelAnimationFrame(frame);
      sc?.removeEventListener('scroll', show);
      removeEventListener('resize', show);
    };
  }, [scrollRef]);

  const active = editor.mounted ? editor.getActive() : null;
  // Mientras se escribe, Fabric deja el texto como no seleccionable: eso no es una capa bloqueada.
  const editingNow = isText(active) && !!active.isEditing;
  const visible =
    !!active &&
    !moving &&
    !dialog &&
    !busy &&
    !editor.canvas.isDrawingMode &&
    (editingNow || !isLocked(active)) &&
    active.visible;

  // La posición depende del tamaño de la barra y de dónde está el lienzo: se calcula después de dibujar.
  // Corre en cada dibujo a propósito (lo que cambia está en Fabric, no en React); solo actualiza si se movió.
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- ver comentario de arriba
  useLayoutEffect(() => {
    const el = barRef.current;
    const root = rootRef.current?.getBoundingClientRect();
    const a = editor.mounted ? editor.getActive() : null;
    if (!el || !root || !a) return;
    const paper = editor.canvas.upperCanvasEl.getBoundingClientRect();
    const r = a.getBoundingRect();
    const z = editor.zoom;
    const p = toolbarPosition(
      {
        left: paper.left - root.left + r.left * z,
        top: paper.top - root.top + r.top * z,
        width: r.width * z,
        height: r.height * z,
      },
      { w: root.width, h: root.height },
      { w: el.offsetWidth, h: el.offsetHeight },
    );
    if (!pos || Math.abs(pos.left - p.left) > 0.5 || Math.abs(pos.top - p.top) > 0.5)
      setPos({ left: p.left, top: p.top });
  });

  if (!visible || !active) return null;
  const editing = isText(active) && !!active.isEditing;
  const many = editor.canvas.getActiveObjects().length > 1;
  // Marco de foto (o foto dentro de un marco): poner o cambiar la foto. En el celular el doble toque no
  // siempre llega al lienzo, así que este botón es el camino seguro.
  const frame = isFrame(active) ? active : isFramedPhoto(active) ? frameOf(active) : null;
  const plainImage =
    isImage(active) && !isFramedPhoto(active) && !(active as PxObject).erData?.bgKey && !many ? active : null;

  return (
    <div
      ref={barRef}
      role="toolbar"
      aria-label="Acciones de la selección"
      data-testid="selection-toolbar"
      className="absolute z-10 flex max-w-[calc(100%-16px)] animate-pop items-center gap-0.5 overflow-x-auto rounded-xl border border-line bg-panel p-1 shadow-[0_8px_28px_rgba(0,0,0,.5)] [scrollbar-width:none]"
      style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? 'visible' : 'hidden' }}
    >
      {editing ? (
        <Tool
          icon="check"
          label="Listo"
          onClick={() => {
            (active as TextLike).exitEditing?.();
            editor.canvas.requestRenderAll();
            refresh();
          }}
        />
      ) : (
        <>
          {isText(active) && !many && (
            <Tool
              icon="edit"
              label="Editar texto"
              onClick={() => {
                const t = active as TextLike;
                t.enterEditing?.();
                t.selectAll?.();
                editor.canvas.requestRenderAll();
              }}
            />
          )}
          <Tool
            icon="adjust"
            label="Opciones"
            onClick={() =>
              uiActions.openTool(
                toolFor({ type: active.type, erRole: (active as PxObject).erRole, multiple: many }),
              )
            }
          />
          {frame && (
            <Tool
              icon="image"
              label={photoOf(frame) ? 'Cambiar foto' : 'Poner foto'}
              onClick={() => pickImageFor(frame)}
            />
          )}
          {plainImage && (
            <Tool icon="image" label="Reemplazar foto" onClick={() => replaceRef.current?.click()} />
          )}
          <Tool
            icon="copy"
            label="Copiar"
            onClick={() =>
              void editor.copySelection().then((n) => {
                if (n) editor.toast(n === 1 ? 'Copiado' : `${n} objetos copiados`);
                refresh();
              })
            }
          />
          {editor.hasClipboard && <Tool icon="paste" label="Pegar" onClick={() => void editor.paste()} />}
          <Tool icon="duplicate" label="Duplicar" onClick={() => void editor.duplicateSelection()} />
          {!active.lockRotation && (
            <Tool icon="rotate" label="Girar 90°" onClick={() => editor.rotateSelection(90)} />
          )}
          <Tool icon="forward" label="Traer adelante" onClick={() => editor.moveLayer('up')} />
          <Tool icon="backward" label="Llevar atrás" onClick={() => editor.moveLayer('down')} />
          <span className="mx-0.5 h-6 w-px flex-none bg-line" />
          <Tool icon="trash" label="Eliminar" danger onClick={() => editor.deleteSelection()} />
        </>
      )}
      <input
        ref={replaceRef}
        type="file"
        accept="image/*"
        hidden
        tabIndex={-1}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f && plainImage) void replacePhoto(plainImage, f);
        }}
      />
    </div>
  );
}
