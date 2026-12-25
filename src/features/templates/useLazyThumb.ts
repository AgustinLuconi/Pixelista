import { useEffect, useRef, useState } from 'react';
import type { TemplateDef } from './library';
import { cachedThumb, renderThumb } from './templates';

/** Miniatura de una plantilla: se dibuja recién cuando el mosaico está por aparecer en pantalla. */
export function useLazyThumb<T extends HTMLElement = HTMLButtonElement>(tpl: TemplateDef) {
  const ref = useRef<T>(null);
  const [thumb, setThumb] = useState(() => cachedThumb(tpl.id));
  useEffect(() => {
    if (thumb) return;
    let alive = true;
    const load = () =>
      renderThumb(tpl).then(
        (url) => alive && setThumb(url),
        (e: unknown) => console.error(e),
      );
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      void load();
      return () => {
        alive = false;
      };
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          void load();
        }
      },
      // Dentro del panel que se desplaza, se adelantan las que están por aparecer.
      { root: el.closest('.overflow-y-auto'), rootMargin: '240px 0px' },
    );
    io.observe(el);
    return () => {
      alive = false;
      io.disconnect();
    };
  }, [tpl, thumb]);
  return { ref, thumb };
}
