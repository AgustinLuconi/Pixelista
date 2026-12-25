import { useRef } from 'react';
import { editor } from '@/core/editor';
import { openImages } from '@/core/open-images';
import { useUI } from '@/core/store';
import { Icon } from '@/ui/icons';
import { Button, IconButton } from '@/ui/kit';
import { openExport, openHelp, openNewDesign } from './dialogs/open';
import { openHome } from './homeActions';
import { InstallButton } from './InstallButton';
import { SaveStatus } from './SaveStatus';

export function TopBar() {
  const canUndo = useUI((s) => s.canUndo);
  const canRedo = useUI((s) => s.canRedo);
  const zoom = useUI((s) => s.zoom);
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <header className="flex items-center gap-3 pr-4 pl-3 [grid-area:top] max-md:gap-1.5 max-md:px-2">
      <button
        type="button"
        title="Ir al inicio"
        aria-label="Pixelista: ir al inicio"
        onClick={openHome}
        className="flex min-h-11 flex-none items-center gap-2.5 rounded-xl px-1.5 font-display text-[21px] font-bold whitespace-nowrap hover:bg-panel2"
      >
        <img
          src={`${import.meta.env.BASE_URL}logo.svg`}
          alt=""
          width={36}
          height={36}
          className="block size-9"
        />
        <span className="max-md:hidden">Pixelista</span>
      </button>
      <div className="flex flex-1 items-center justify-center gap-1.5 overflow-x-auto [scrollbar-width:none] max-md:justify-start">
        <Button ghost onClick={openNewDesign} title="Nuevo diseño" className="max-md:px-2.5">
          <Icon name="plus" className="size-5 md:hidden" />
          <span className="max-md:sr-only">Nuevo</span>
        </Button>
        <Button
          ghost
          onClick={() => fileRef.current?.click()}
          title="Abrir una imagen de tu equipo"
          className="max-md:hidden"
        >
          Abrir imagen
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
        <span className="w-4 flex-none max-md:hidden" />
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
        <span className="w-4 flex-none max-md:hidden" />
        <div className="flex items-center">
          <IconButton
            icon="zoomOut"
            label="Alejar (Ctrl + -)"
            className="max-md:hidden"
            onClick={() => editor.zoomAt(editor.zoom / 1.25)}
          />
          <Button
            className="min-w-16 px-2 tabular-nums max-md:min-w-12"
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
        <SaveStatus className="ml-1 max-md:hidden" />
      </div>
      <InstallButton />
      <Button
        primary
        className="min-h-[46px] rounded-xl px-5 text-[15px] font-bold max-md:min-h-11 max-md:px-4"
        onClick={openExport}
        title="Exportar (Ctrl + Shift + E)"
      >
        Exportar
      </Button>
    </header>
  );
}
