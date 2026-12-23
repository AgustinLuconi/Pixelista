// Círculo que sigue al puntero sobre el lienzo y muestra el tamaño real del pincel (Borrador y Quitar fondo).
// Es un elemento del DOM encima del lienzo: no entra en el diseño ni en el historial.
import type { Canvas } from 'fabric';

export interface BrushCursor {
  /** Diámetro en píxeles de pantalla. */
  setSize(px: number): void;
  setColor(css: string): void;
  destroy(): void;
}

export function attachBrushCursor(canvas: Canvas, size: number, color: string): BrushCursor {
  const upper = canvas.upperCanvasEl;
  const host = canvas.wrapperEl;
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  el.dataset.brushCursor = '';
  Object.assign(el.style, {
    position: 'absolute',
    left: '0',
    top: '0',
    zIndex: '3',
    pointerEvents: 'none',
    borderRadius: '50%',
    boxSizing: 'border-box',
    border: '1.5px solid #fff',
    boxShadow: '0 0 0 1px rgba(0,0,0,.55), inset 0 0 0 1px rgba(0,0,0,.35)',
    display: 'none',
    willChange: 'transform',
  } satisfies Partial<CSSStyleDeclaration>);
  host.append(el);

  let d = size;
  let x = 0;
  let y = 0;
  const place = () => {
    el.style.width = el.style.height = `${d}px`;
    el.style.transform = `translate(${x - d / 2}px, ${y - d / 2}px)`;
  };
  const move = (e: PointerEvent) => {
    const r = upper.getBoundingClientRect();
    x = e.clientX - r.left;
    y = e.clientY - r.top;
    el.style.display = 'block';
    place();
  };
  const hide = () => (el.style.display = 'none');
  // Con el dedo no hay "pasar por encima": el círculo se ve solo mientras se pinta.
  const up = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') hide();
  };
  upper.addEventListener('pointermove', move);
  upper.addEventListener('pointerdown', move);
  upper.addEventListener('pointerup', up);
  upper.addEventListener('pointerleave', hide);
  upper.addEventListener('pointercancel', hide);
  const setColor = (css: string) => (el.style.background = css.replace(/[\d.]+\)$/, '0.18)'));
  setColor(color);
  place();

  return {
    setSize(px) {
      d = Math.max(2, px);
      place();
    },
    setColor,
    destroy() {
      upper.removeEventListener('pointermove', move);
      upper.removeEventListener('pointerdown', move);
      upper.removeEventListener('pointerup', up);
      upper.removeEventListener('pointerleave', hide);
      upper.removeEventListener('pointercancel', hide);
      el.remove();
    },
  };
}
