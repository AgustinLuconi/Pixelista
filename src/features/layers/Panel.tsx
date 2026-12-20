// Herramienta "Capas": lista de objetos del diseño, orden, visibilidad, bloqueo, alineación y volteo.
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import * as fabric from 'fabric';
import type { FabricObject } from 'fabric';
import { CUSTOM_PROPS, editor } from '@/core/editor';
import { useDocRev, useEditorEvent, useSelection } from '@/core/hooks';
import { openImages } from '@/core/open-images';
import { uiActions } from '@/core/store';
import type { PxObject } from '@/core/types';
import { cx } from '@/ui/cx';
import { Icon, type IconName } from '@/ui/icons';
import { Button, CanvasView, Empty, FileButton, Hint, Section, Slider, Stack } from '@/ui/kit';
import { useSynced } from '@/ui/useSynced';
import { isLight } from '../elements/color';
import {
  alignDelta,
  dropIndex,
  keepBackgroundsAtBottom,
  layerName,
  lockProps,
  type AlignTarget,
} from './layerModel';

const isLocked = (o: FabricObject) => o.selectable === false;
const isBg = (o: FabricObject) => {
  const r = (o as PxObject).erRole;
  return r === 'background' || r === 'bg-gradient';
};
const isTextObj = (o: FabricObject): o is fabric.FabricText => o instanceof fabric.FabricText;

const nameOf = (o: FabricObject): string => {
  const p = o as PxObject;
  return layerName({
    type: o.type,
    erRole: p.erRole,
    erData: p.erData,
    isText: isTextObj(o),
    text: isTextObj(o) ? o.text : undefined,
  });
};

// Clave estable por objeto (con el índice, React mezclaba miniaturas y foco al reordenar).
let keySeq = 0;
const keys = new WeakMap<FabricObject, number>();
function keyOf(o: FabricObject): number {
  let k = keys.get(o);
  if (k === undefined) keys.set(o, (k = ++keySeq));
  return k;
}

// ---------- miniaturas ----------
const thumbCache = new WeakMap<FabricObject, { rev: number; canvas: HTMLCanvasElement | null }>();

/** Miniatura de un objeto (máx. 64 px), recalculada solo cuando cambia el diseño. */
function thumbOf(o: FabricObject, rev: number): HTMLCanvasElement | null {
  const hit = thumbCache.get(o);
  if (hit && hit.rev === rev) return hit.canvas;
  let canvas: HTMLCanvasElement | null = null;
  try {
    const br = o.getBoundingRect();
    const m = 64 / Math.max(br.width, br.height, 1);
    const vis = o.visible;
    o.visible = true;
    canvas = o.toCanvasElement({ multiplier: m, enableRetinaScaling: false });
    o.visible = vis;
  } catch {
    canvas = null;
  }
  thumbCache.set(o, { rev, canvas });
  return canvas;
}

// ---------- íconos propios ----------
const ICONS = {
  front:
    '<rect x="8" y="8" width="12" height="12" rx="2" fill="currentColor" fill-opacity=".25"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/>',
  back: '<rect x="4" y="4" width="12" height="12" rx="2"/><path d="M20 8v10a2 2 0 0 1-2 2H8"/>',
  left: '<path d="M4 3v18"/><rect x="8" y="6" width="10" height="4" rx="1"/><rect x="8" y="14" width="6" height="4" rx="1"/>',
  center:
    '<path d="M12 3v18"/><rect x="6" y="6" width="12" height="4" rx="1"/><rect x="8" y="14" width="8" height="4" rx="1"/>',
  right:
    '<path d="M20 3v18"/><rect x="6" y="6" width="10" height="4" rx="1"/><rect x="10" y="14" width="6" height="4" rx="1"/>',
  top: '<path d="M3 4h18"/><rect x="6" y="8" width="4" height="10" rx="1"/><rect x="14" y="8" width="4" height="6" rx="1"/>',
  middle:
    '<path d="M3 12h18"/><rect x="6" y="6" width="4" height="12" rx="1"/><rect x="14" y="8" width="4" height="8" rx="1"/>',
  bottom:
    '<path d="M3 20h18"/><rect x="6" y="6" width="4" height="10" rx="1"/><rect x="14" y="10" width="4" height="6" rx="1"/>',
  grip: '<g fill="currentColor" stroke="none"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></g>',
} as const;

function Svg({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-[18px]"
      dangerouslySetInnerHTML={{ __html: ICONS[name] }}
    />
  );
}

function ToolButton({
  label,
  icon,
  onClick,
  danger,
  disabled,
}: {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cx(
        'flex min-h-[44px] min-w-0 flex-col items-center justify-center gap-1 rounded-[9px] border border-line bg-panel2 px-0.5 py-1.5 text-xs leading-[1.1] font-semibold hover:border-[#44444f] disabled:cursor-default disabled:opacity-40 disabled:hover:border-line',
        danger && 'text-err',
      )}
    >
      {icon}
      {label}
    </button>
  );
}

const ic = (name: IconName) => <Icon name={name} className="size-[18px]" />;

const ALIGN: readonly [AlignTarget, string][] = [
  ['left', 'Alinear a la izquierda'],
  ['center', 'Centrar horizontalmente'],
  ['right', 'Alinear a la derecha'],
  ['top', 'Alinear arriba'],
  ['middle', 'Centrar verticalmente'],
  ['bottom', 'Alinear abajo'],
];

type Reorder = 'bringObjectForward' | 'sendObjectBackwards' | 'bringObjectToFront' | 'sendObjectToBack';

/** Título de un grupo de botones (un <label> asociaría su texto al primer botón). */
function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <span className="text-xs text-muted">{label}</span>
      {children}
    </div>
  );
}

/** Estado de un arrastre de fila: posición de origen y de destino en la lista. */
interface DragState {
  obj: FabricObject;
  from: number;
  to: number;
  pointerId: number;
}

export function Panel() {
  const active = useSelection();
  const rev = useDocRev();
  // Capa elegida en la lista: puede estar bloqueada u oculta, por eso no siempre es la selección del lienzo.
  const [picked, setPicked] = useState<FabricObject | null>(null);
  const holdPick = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);
  const rowEls = useRef(new Map<FabricObject, HTMLElement>());
  const [drag, setDragState] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const setDrag = (d: DragState | null) => {
    dragRef.current = d;
    setDragState(d);
  };

  const onSelection = useCallback((detail: unknown) => {
    const t = detail as FabricObject | null;
    if (t) setPicked(t instanceof fabric.ActiveSelection ? null : t);
    else if (!holdPick.current) setPicked(null);
  }, []);
  useEditorEvent('selection', onSelection);

  const canvasReady = editor.mounted;
  const objs = canvasReady ? editor.canvas.getObjects() : [];
  const pickedOk = picked && objs.includes(picked) ? picked : null;
  const current = active ?? pickedOk;
  const selectedSet: FabricObject[] =
    active instanceof fabric.ActiveSelection ? active.getObjects() : current ? [current] : [];
  const firstSelected = selectedSet[0] ?? null;

  // Al elegir algo en el lienzo, su fila se muestra en la lista (sin mover todo el panel si ya se ve).
  useEffect(() => {
    if (!firstSelected) return;
    rowEls.current.get(firstSelected)?.scrollIntoView?.({ block: 'nearest' });
  }, [firstSelected]);

  if (!canvasReady) return null;
  const canvas = editor.canvas;
  const single = current && !(current instanceof fabric.ActiveSelection) ? current : null;
  const lockedCurrent = !!single && isLocked(single);

  /** Deselecciona el lienzo sin perder la capa elegida. */
  const discard = () => {
    holdPick.current = true;
    try {
      canvas.discardActiveObject();
    } finally {
      holdPick.current = false;
    }
  };

  const select = (o: FabricObject) => {
    setPicked(o);
    if (o.visible !== false && !isLocked(o)) canvas.setActiveObject(o);
    else discard();
    canvas.requestRenderAll();
    editor.bumpSelection();
  };

  const toggleVisible = (o: FabricObject) => {
    o.set('visible', o.visible === false);
    if (o.visible === false && canvas.getActiveObjects().includes(o)) {
      discard();
      setPicked(o);
    }
    canvas.requestRenderAll();
    editor.commit();
    editor.bumpSelection();
  };

  const toggleLock = (o: FabricObject) => {
    const lock = !isLocked(o);
    o.set(lockProps(lock));
    if (lock && canvas.getActiveObjects().includes(o)) {
      discard();
      setPicked(o);
    }
    if (!lock && o.visible !== false) {
      canvas.setActiveObject(o);
      setPicked(o);
    }
    canvas.requestRenderAll();
    editor.commit();
    editor.bumpSelection();
    editor.toast(lock ? 'Capa bloqueada' : 'Capa desbloqueada');
  };

  const warnLocked = () => editor.toast('La capa está bloqueada: desbloqueala para cambiarla');

  /** Acción sobre la capa elegida. Las bloqueadas no se mueven, voltean ni borran desde acá. */
  const withCurrent = (fn: (o: FabricObject) => void) => () => {
    if (!current) return editor.toast('Elegí una capa primero');
    if (lockedCurrent) return warnLocked();
    fn(current);
    canvas.requestRenderAll();
    editor.commit();
    editor.bumpSelection();
  };

  const lockedBg = (x: FabricObject) => isBg(x) && isLocked(x);

  /** Para cambiar el orden con una selección múltiple, se mueven sus objetos uno por uno. */
  const reorder = (method: Reorder) =>
    withCurrent((o) => {
      const moved = o instanceof fabric.ActiveSelection ? o.getObjects().slice() : [o];
      const idx = (x: FabricObject) => canvas.getObjects().indexOf(x);
      moved.sort((a, b) => (method.startsWith('bring') ? idx(b) - idx(a) : idx(a) - idx(b)));
      moved.forEach((x) => canvas[method](x));
      // "Al fondo" deja el objeto arriba de los fondos bloqueados (imagen o degradado de fondo).
      if (method === 'sendObjectToBack') {
        const order = keepBackgroundsAtBottom(canvas.getObjects(), lockedBg, moved);
        order.forEach((x, i) => canvas.moveObjectTo(x, i));
      }
    });

  /** Mueve una capa a otra posición de la lista (0 = arriba). Los fondos bloqueados siguen abajo de todo. */
  const moveTo = (o: FabricObject, toList: number) => {
    if (isLocked(o)) return warnLocked();
    const n = canvas.getObjects().length;
    const target = Math.max(0, Math.min(n - 1, n - 1 - toList));
    if (canvas.getObjects().indexOf(o) === target) return;
    canvas.moveObjectTo(o, target);
    const order = keepBackgroundsAtBottom(canvas.getObjects(), lockedBg, [o]);
    order.forEach((x, i) => canvas.moveObjectTo(x, i));
    canvas.requestRenderAll();
    editor.commit();
    editor.bumpSelection();
  };

  const alignTo = (where: AlignTarget) =>
    withCurrent((o) => {
      const { dx, dy } = alignDelta(where, o.getBoundingRect(), editor.width, editor.height);
      o.set({ left: o.left + dx, top: o.top + dy });
      o.setCoords();
      if (o instanceof fabric.ActiveSelection) o.getObjects().forEach((x) => x.setCoords());
    });

  const duplicate = async () => {
    if (!current) return editor.toast('Elegí una capa primero');
    if (lockedCurrent) return warnLocked();
    if (active) return editor.duplicateSelection();
    const clone = (await current.clone(CUSTOM_PROPS)) as FabricObject;
    clone.set({ left: current.left + 24, top: current.top + 24 });
    editor.add(clone, { select: clone.visible !== false && !isLocked(clone) });
    setPicked(clone);
    editor.bumpSelection();
  };

  const remove = () => {
    if (!current) return editor.toast('Elegí una capa primero');
    if (lockedCurrent) return warnLocked();
    if (active) editor.deleteSelection();
    else {
      canvas.remove(current);
      canvas.requestRenderAll();
    }
    setPicked(null);
    editor.bumpSelection();
  };

  const list = objs.slice().reverse();

  const focusRow = (i: number) => {
    const o = list[i];
    if (o) rowEls.current.get(o)?.focus();
  };

  const onRowKey = (e: KeyboardEvent, o: FabricObject, i: number) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      select(o);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation(); // que el atajo global no mueva además el objeto en el lienzo
      const to = e.key === 'ArrowUp' ? i - 1 : i + 1;
      if (to < 0 || to >= list.length) return;
      // Alt + flecha mueve la capa; la flecha sola pasa a la fila vecina.
      if (e.altKey) {
        moveTo(o, to);
        requestAnimationFrame(() => rowEls.current.get(o)?.focus());
      } else focusRow(to);
    }
  };

  // ---------- arrastrar filas (mouse y dedo) ----------
  const centers = () =>
    list.map((o) => {
      const r = rowEls.current.get(o)?.getBoundingClientRect();
      return r ? r.top + r.height / 2 : 0;
    });

  const startDrag = (e: ReactPointerEvent<HTMLElement>, o: FabricObject, i: number) => {
    if (e.button > 0 || isLocked(o)) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDrag({ obj: o, from: i, to: i, pointerId: e.pointerId });
  };
  const moveDrag = (e: ReactPointerEvent<HTMLElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    // Cerca de los bordes del panel, la lista se desplaza sola.
    const host = listRef.current?.closest('.overflow-y-auto');
    if (host) {
      const r = host.getBoundingClientRect();
      if (e.clientY < r.top + 36) host.scrollTop -= 10;
      else if (e.clientY > r.bottom - 36) host.scrollTop += 10;
    }
    const to = dropIndex(centers(), d.from, e.clientY);
    if (to !== d.to) setDrag({ ...d, to });
  };
  const endDrag = (e: ReactPointerEvent<HTMLElement>, cancel = false) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    setDrag(null);
    if (cancel) return;
    if (d.to !== d.from) moveTo(d.obj, d.to);
    else select(d.obj); // un toque sin arrastrar elige la capa, como en el resto de la fila
  };

  return (
    <>
      <Section title="Capas (de arriba hacia abajo)">
        {list.length ? (
          <Stack>
            <div ref={listRef} role="listbox" aria-label="Capas del diseño" className="grid gap-1">
              {list.map((o, i) => {
                const hidden = o.visible === false;
                const locked = isLocked(o);
                const name = nameOf(o);
                const textCol = isTextObj(o) ? (typeof o.fill === 'string' ? o.fill : '#333333') : null;
                const dragging = drag?.obj === o;
                const dropHere = !!drag && drag.to !== drag.from && i === drag.to;
                return (
                  <div
                    key={keyOf(o)}
                    ref={(el) => {
                      if (el) rowEls.current.set(o, el);
                      else rowEls.current.delete(o);
                    }}
                    role="option"
                    tabIndex={0}
                    aria-selected={selectedSet.includes(o)}
                    aria-label={name}
                    data-locked={locked ? '' : undefined}
                    onClick={() => select(o)}
                    onKeyDown={(e) => onRowKey(e, o, i)}
                    className={cx(
                      'flex min-h-12 cursor-pointer items-center gap-1.5 rounded-[9px] border border-line bg-panel2 py-1 pr-1 pl-0.5 hover:border-[#44444f] aria-selected:border-accent aria-selected:bg-accent-soft',
                      dragging && 'opacity-60 ring-2 ring-accent',
                      dropHere &&
                        (drag.to < drag.from
                          ? 'shadow-[inset_0_3px_0_var(--color-accent)]'
                          : 'shadow-[inset_0_-3px_0_var(--color-accent)]'),
                    )}
                  >
                    {locked ? (
                      <span className="w-6 flex-none" aria-hidden="true" />
                    ) : (
                      <span
                        aria-hidden="true"
                        title="Arrastrá para cambiar el orden"
                        data-drag-handle=""
                        onPointerDown={(e) => startDrag(e, o, i)}
                        onPointerMove={moveDrag}
                        onPointerUp={(e) => endDrag(e)}
                        onPointerCancel={(e) => endDrag(e, true)}
                        onClick={(e) => e.stopPropagation()}
                        className="grid h-10 w-6 flex-none cursor-grab touch-none place-items-center text-dim hover:text-ink active:cursor-grabbing"
                      >
                        <Svg name="grip" />
                      </span>
                    )}
                    <div
                      className={cx(
                        'grid size-10 flex-none place-items-center overflow-hidden rounded-md [&_canvas]:block [&_canvas]:max-h-full [&_canvas]:max-w-full',
                        textCol && isLight(textCol) ? 'bg-[#3a3a44]' : 'checker',
                        hidden && 'opacity-45',
                      )}
                      style={textCol && isLight(textCol) ? undefined : { backgroundSize: '8px 8px' }}
                    >
                      {textCol ? (
                        <b
                          className="text-lg leading-none"
                          style={{
                            fontFamily: `"${(o as fabric.FabricText).fontFamily}", sans-serif`,
                            color: textCol,
                          }}
                        >
                          T
                        </b>
                      ) : (
                        <ThumbView canvas={thumbOf(o, rev)} />
                      )}
                    </div>
                    <span
                      className={cx('min-w-0 flex-1 truncate text-[13px]', hidden && 'opacity-45')}
                      title={name}
                    >
                      {name}
                    </span>
                    <RowButton
                      label={hidden ? 'Mostrar' : 'Ocultar'}
                      icon={hidden ? 'eyeOff' : 'eye'}
                      onClick={() => toggleVisible(o)}
                    />
                    <RowButton
                      label={locked ? 'Desbloquear' : 'Bloquear'}
                      icon={locked ? 'lock' : 'unlock'}
                      on={locked}
                      onClick={() => toggleLock(o)}
                    />
                  </div>
                );
              })}
            </div>
            {list.length > 1 && (
              <Hint>Arrastrá desde los puntitos para cambiar el orden (con teclado: Alt + flechas).</Hint>
            )}
          </Stack>
        ) : (
          <Empty
            action={
              <div className="grid grid-cols-2 gap-2">
                <Button onClick={() => uiActions.openTool('text')}>Agregar texto</Button>
                <FileButton multiple onFiles={(f) => void openImages(f)}>
                  Subir imagen
                </FileButton>
              </div>
            }
          >
            Tu diseño todavía no tiene capas. Agregá texto, formas o imágenes.
          </Empty>
        )}
      </Section>
      <Section title="Capa elegida">
        {current ? (
          <Stack>
            <Hint>
              {current instanceof fabric.ActiveSelection
                ? `${current.getObjects().length} capas seleccionadas`
                : nameOf(current) + (lockedCurrent ? ' (bloqueada)' : '')}
            </Hint>
            {lockedCurrent && (
              <Hint>
                Está bloqueada para que no se mueva ni se borre sin querer. Tocá el candado para editarla.
              </Hint>
            )}
            <div className="grid grid-cols-4 gap-1.5">
              <ToolButton
                label="Subir"
                icon={ic('up')}
                onClick={reorder('bringObjectForward')}
                disabled={lockedCurrent}
              />
              <ToolButton
                label="Bajar"
                icon={ic('down')}
                onClick={reorder('sendObjectBackwards')}
                disabled={lockedCurrent}
              />
              <ToolButton
                label="Al frente"
                icon={<Svg name="front" />}
                onClick={reorder('bringObjectToFront')}
                disabled={lockedCurrent}
              />
              <ToolButton
                label="Al fondo"
                icon={<Svg name="back" />}
                onClick={reorder('sendObjectToBack')}
                disabled={lockedCurrent}
              />
              <ToolButton
                label="Voltear H"
                icon={ic('flipH')}
                onClick={withCurrent((o) => o.set('flipX', !o.flipX))}
                disabled={lockedCurrent}
              />
              <ToolButton
                label="Voltear V"
                icon={ic('flipV')}
                onClick={withCurrent((o) => o.set('flipY', !o.flipY))}
                disabled={lockedCurrent}
              />
              <ToolButton
                label="Duplicar"
                icon={ic('copy')}
                onClick={() => void duplicate()}
                disabled={lockedCurrent}
              />
              <ToolButton
                label="Eliminar"
                icon={ic('trash')}
                onClick={remove}
                danger
                disabled={lockedCurrent}
              />
            </div>
            {!lockedCurrent && (
              <>
                <Group label="Alinear al diseño">
                  <div className="grid grid-cols-6 gap-1">
                    {ALIGN.map(([where, label]) => (
                      <button
                        key={where}
                        type="button"
                        title={label}
                        aria-label={label}
                        onClick={alignTo(where)}
                        className="grid h-[38px] min-w-0 place-items-center rounded-[9px] border border-line bg-panel2 hover:border-[#44444f]"
                      >
                        <Svg name={where} />
                      </button>
                    ))}
                  </div>
                </Group>
                <OpacitySlider target={current} />
              </>
            )}
          </Stack>
        ) : (
          <Hint>Tocá una capa de la lista o un objeto del lienzo para ordenarlo, alinearlo o voltearlo.</Hint>
        )}
      </Section>
    </>
  );
}

function ThumbView({ canvas }: { canvas: HTMLCanvasElement | null }) {
  if (!canvas) return <b className="text-lg leading-none text-[#333]">?</b>;
  return (
    <CanvasView
      canvas={canvas}
      className="grid place-items-center [&>canvas]:size-auto [&>canvas]:object-contain"
    />
  );
}

function RowButton({
  label,
  icon,
  on,
  onClick,
}: {
  label: string;
  icon: IconName;
  on?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={cx(
        'grid size-[34px] flex-none place-items-center rounded-lg hover:bg-panel',
        on && 'text-accent',
      )}
    >
      <Icon name={icon} className="size-[18px]" />
    </button>
  );
}

function OpacitySlider({ target }: { target: FabricObject }) {
  const [value, setValue] = useSynced(Math.round((target.opacity ?? 1) * 100));
  return (
    <Slider
      label="Opacidad"
      value={value}
      format={(v) => `${v}%`}
      onChange={(v) => {
        setValue(v);
        target.set('opacity', v / 100);
        editor.canvas.requestRenderAll();
      }}
      onCommit={() => {
        editor.commit();
        editor.bumpSelection();
      }}
    />
  );
}
