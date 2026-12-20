import { useState } from 'react';
import { editor } from '@/core/editor';
import { uiActions } from '@/core/store';
import type { ImageFormat } from '@/core/types';
import { safeFilename } from '@/core/util';
import { Button, Chips, DialogFooter, Field, Slider, Stack } from '@/ui/kit';

export function ExportDialog() {
  const [format, setFormat] = useState<ImageFormat>('png');
  const [mult, setMult] = useState(1);
  const [quality, setQuality] = useState(92);
  const [transparent, setTransparent] = useState(() => !editor.background);
  const [name, setName] = useState('pixelista-diseño');

  const download = async () => {
    const b = editor.busy('Preparando archivo…');
    try {
      const blob = await editor.exportBlob({ format, quality: quality / 100, multiplier: mult, transparent });
      b.done();
      uiActions.closeDialog();
      const ext = format === 'jpeg' ? 'jpg' : format;
      await editor.save(blob, `${safeFilename(name, 'pixelista-diseño')}.${ext}`);
    } catch (e) {
      console.error(e);
      b.done();
      editor.toast('No se pudo exportar', 'err');
    }
  };

  return (
    <Stack>
      <Field label="Formato">
        <Chips
          options={[
            ['png', 'PNG'],
            ['jpeg', 'JPG'],
            ['webp', 'WebP'],
          ]}
          value={format}
          onChange={setFormat}
        />
      </Field>
      {format !== 'png' && (
        <Slider
          label="Calidad"
          min={50}
          max={100}
          value={quality}
          format={(v) => `${v}%`}
          onChange={setQuality}
        />
      )}
      <Field label="Tamaño">
        <Chips
          options={[
            ['0.5', '0,5×'],
            ['1', '1× (original)'],
            ['2', '2×'],
          ]}
          value={String(mult)}
          onChange={(v) => setMult(Number(v))}
        />
      </Field>
      <small className="text-[12.5px] text-muted">
        Tamaño final: {Math.round(editor.width * mult)} × {Math.round(editor.height * mult)} px
      </small>
      {format !== 'jpeg' && (
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={transparent} onChange={(e) => setTransparent(e.target.checked)} />
          Fondo transparente
        </label>
      )}
      <Field label="Nombre del archivo">
        <input
          className="min-h-[38px] rounded-lg border border-line bg-panel2 px-2.5 text-base"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <DialogFooter>
        <Button onClick={() => uiActions.closeDialog()}>Cancelar</Button>
        <Button primary onClick={() => void download()}>
          Descargar
        </Button>
      </DialogFooter>
    </Stack>
  );
}
