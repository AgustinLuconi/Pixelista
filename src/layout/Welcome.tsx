import { useState } from 'react';
import { editor } from '@/core/editor';
import { openImages } from '@/core/open-images';
import { uiActions, useUI } from '@/core/store';
import { Icon, type IconName } from '@/ui/icons';
import { IconButton } from '@/ui/kit';

function Option({
  icon,
  title,
  text,
  onClick,
}: {
  icon: IconName;
  title: string;
  text: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-3 rounded-xl border border-line bg-panel2 px-3 py-2.5 text-left hover:border-accent"
    >
      <span className="grid size-9 flex-none place-items-center rounded-lg bg-accent-soft text-accent">
        <Icon name={icon} />
      </span>
      <span className="grid">
        <b className="font-semibold">{title}</b>
        <small className="text-muted">{text}</small>
      </span>
    </button>
  );
}

/** Tarjeta de bienvenida sobre el lienzo vacío: los tres caminos para empezar. */
export function Welcome() {
  useUI((s) => s.docRev);
  const busy = useUI((s) => !!s.busy);
  const [hidden, setHidden] = useState(false);
  const [pick, setPick] = useState<HTMLInputElement | null>(null);
  const empty = editor.mounted && editor.canvas.getObjects().length === 0;
  if (!empty || hidden || busy) return null;

  const go = (tool: string) => {
    uiActions.openTool(tool);
    setHidden(true);
  };
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center p-4">
      <section
        aria-label="Empezar un diseño"
        data-testid="welcome"
        className="pointer-events-auto relative grid w-[min(340px,100%)] animate-pop gap-2.5 rounded-2xl border border-line bg-panel/95 p-4 shadow-[0_10px_40px_rgba(0,0,0,.45)] backdrop-blur"
      >
        <IconButton
          icon="close"
          label="Cerrar y empezar en blanco"
          className="absolute top-2 right-2"
          onClick={() => setHidden(true)}
        />
        <h2 className="m-0 pr-9 font-display text-lg font-bold">¿Qué querés crear?</h2>
        <p className="m-0 text-[13px] text-muted">
          Todo se hace en tu navegador: tus fotos no se suben a ningún lado.
        </p>
        <Option
          icon="templates"
          title="Usar una plantilla"
          text="Miniaturas, posts, historias…"
          onClick={() => go('templates')}
        />
        <Option
          icon="upload"
          title="Subir una foto"
          text="O arrastrala y soltala acá"
          onClick={() => pick?.click()}
        />
        <Option icon="text" title="Empezar con un texto" text="Lienzo en blanco" onClick={() => go('text')} />
        <input
          ref={setPick}
          type="file"
          accept="image/*"
          multiple
          hidden
          tabIndex={-1}
          onChange={(e) => {
            const f = [...(e.target.files ?? [])];
            e.target.value = '';
            void openImages(f);
          }}
        />
      </section>
    </div>
  );
}
