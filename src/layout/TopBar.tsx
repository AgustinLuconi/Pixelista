import { useRef } from 'react';
import { editor } from '@/core/editor';
import { openImages } from '@/core/open-images';
import { useUI } from '@/core/store';
import { Icon } from '@/ui/icons';
import { Button, IconButton } from '@/ui/kit';
import { openExport, openHelp, openNewDesign } from './dialogs/open';
import { InstallButton } from './InstallButton';

export function TopBar() {
  const canUndo = useUI((s) => s.canUndo);
  const canRedo = useUI((s) => s.canRedo);
  const zoom = useUI((s) => s.zoom);
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <header className="flex items-center gap-3 border-b border-line bg-rail pr-3 pl-4 [grid-area:top] max-md:gap-1.5 max-md:px-2">
      <div className="flex items-center gap-2.5 font-display text-lg font-extrabold whitespace-nowrap">
        <img
          src={`${import.meta.env.BASE_URL}logo.svg`}
          alt=""
          width={28}
          height={28}
          className="block size-7"
        />
        <span className="max-md:hidden">Pixelista</span>
      </div>
      <div className="flex flex-1 items-center justify-center gap-1.5 overflow-x-auto [scrollbar-width:none] max-md:justify-start">
        <Button ghost onClick={openNewDesign} title="Nuevo diseño" className="max-md:px-2.5">
          <Icon name="plus" className="size-5 md:hidden" />
          <span className="max-md:sr-only">Nuevo</span>
        </Button>
        <Button
          ghost
          onClick={() => fileRef.current?.click()}
          title="Abrir una imagen de tu equipo"
          className="max-md:px-2.5"
        >
          <Icon name="image" className="size-5 md:hidden" />
          <span className="max-md:sr-only">Abrir imagen</span>
        </Button>
        <input
          ref={fileRef}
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
        <span className="mx-1 h-6 w-px flex-none bg-line" />
        <IconButton
          icon="undo"
          label="Deshacer (Ctrl+Z)"
          disabled={!canUndo}
          onClick={() => void editor.undo()}
        />
        <IconButton
          icon="redo"
          label="Rehacer (Ctrl+Y)"
          disabled={!canRedo}
          onClick={() => void editor.redo()}
        />
        <span className="mx-1 h-6 w-px flex-none bg-line max-md:hidden" />
        <div className="flex items-center">
          <IconButton
            icon="zoomOut"
            label="Alejar (Ctrl + -)"
            className="max-md:hidden"
            onClick={() => editor.zoomAt(editor.zoom / 1.25)}
          />
          <Button
            ghost
            className="min-w-16 px-2 tabular-nums"
            title="Ajustar a la pantalla (Ctrl + 0)"
            onClick={() => editor.fit()}
          >
            {Math.round(zoom * 100)}%
          </Button>
          <IconButton
            icon="zoomIn"
            label="Acercar (Ctrl + +)"
            className="max-md:hidden"
            onClick={() => editor.zoomAt(editor.zoom * 1.25)}
          />
        </div>
        <IconButton icon="help" label="Atajos de teclado (?)" className="max-md:hidden" onClick={openHelp} />
      </div>
      <InstallButton />
      <Button primary onClick={openExport} title="Exportar (Ctrl + Shift + E)">
        <Icon name="download" className="size-5 md:hidden" />
        <span className="max-md:sr-only">Exportar</span>
      </Button>
    </header>
  );
}
