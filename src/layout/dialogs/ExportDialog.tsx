import { useState } from 'react';
import { editor } from '@/core/editor';
import { uiActions } from '@/core/store';
import type { ImageFormat } from '@/core/types';
import { safeFilename } from '@/core/util';
import { Icon } from '@/ui/icons';
import { Button, Chips, DialogFooter, Field, Slider, Stack } from '@/ui/kit';
import { ExportPreview } from './ExportPreview';
import { EXPORT_PRESETS, matchPreset, type ExportSettings } from './exportPresets';

/** El navegador puede compartir imágenes (celulares y algunos equipos). */
function canShareFiles(format: ImageFormat): boolean {
  try {
    const probe = new File([new Uint8Array(1)], `x.${format === 'jpeg' ? 'jpg' : format}`, {
      type: `image/${format}`,
    });
    return typeof navigator.canShare === 'function' && navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

export function ExportDialog() {
  // Un diseño sin fondo se exporta transparente; el resto, listo para redes.
  const [settings, setSettings] = useState<ExportSettings>(() => {
    const id = editor.background ? 'social' : 'transparent';
    const { format, mult, quality, transparent } = EXPORT_PRESETS.find((p) => p.id === id)!;
    return { format, mult, quality, transparent };
  });
  const { format, mult, quality, transparent } = settings;
  const set = (patch: Partial<ExportSettings>) => setSettings((s) => ({ ...s, ...patch }));
  const preset = matchPreset(settings);
  const [name, setName] = useState('pixelista-diseño');

  const ext = format === 'jpeg' ? 'jpg' : format;
  const filename = `${safeFilename(name, 'pixelista-diseño')}.${ext}`;

  const render = async (): Promise<Blob | null> => {
    const b = editor.busy('Preparando archivo…');
    try {
      return await editor.exportBlob({ format, quality: quality / 100, multiplier: mult, transparent });
    } catch (e) {
      console.error(e);
      editor.toast('No se pudo exportar. Probá con un tamaño más chico.', 'err');
      return null;
    } finally {
      b.done();
    }
  };

  const download = async () => {
    const blob = await render();
    if (!blob) return;
    uiActions.closeDialog();
    await editor.save(blob, filename);
  };

  // En el celular, "Compartir" manda la imagen directo a WhatsApp, Instagram, la galería, etc.
  const share = async () => {
    const blob = await render();
    if (!blob) return;
    const file = new File([blob], filename, { type: blob.type });
    try {
      await navigator.share({ files: [file], title: 'Diseño de Pixelista' });
      uiActions.closeDialog();
    } catch (e) {
      if ((e as { name?: string } | null)?.name === 'AbortError') return;
      console.error(e);
      editor.toast('No se pudo compartir. Probá con Descargar.', 'err');
    }
  };

  return (
    <div className="grid grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-x-6 gap-y-3 max-md:grid-cols-1">
      <ExportPreview mult={mult} transparent={transparent && format !== 'jpeg'} />
      <Stack>
        <div role="radiogroup" aria-label="¿Dónde lo vas a usar?" className="grid gap-2">
          <span className="text-[13px] text-muted">¿Dónde lo vas a usar?</span>
          {EXPORT_PRESETS.map((p) => (
            <label
              key={p.id}
              className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-transparent bg-panel2 px-3.5 py-2 hover:bg-panel3 has-checked:border-accent has-checked:bg-accent-soft"
            >
              <span className="grid flex-1">
                <b className="font-semibold">{p.name}</b>
                <small className="text-muted">
                  {p.info} · {Math.round(editor.width * p.mult)} × {Math.round(editor.height * p.mult)} px
                </small>
              </span>
              <input
                type="radio"
                name="export-preset"
                className="size-5 flex-none accent-accent"
                checked={preset === p.id}
                onChange={() =>
                  setSettings({
                    format: p.format,
                    mult: p.mult,
                    quality: p.quality,
                    transparent: p.transparent,
                  })
                }
              />
            </label>
          ))}
        </div>
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-semibold text-muted">
            Avanzado: formato, tamaño y nombre
            <Icon name="down" className="size-5 group-open:rotate-180" />
          </summary>
          <Stack className="pt-1">
            <Field label="Formato">
              <Chips<ImageFormat>
                options={[
                  ['png', 'PNG'],
                  ['jpeg', 'JPG'],
                  ['webp', 'WebP'],
                ]}
                value={format}
                onChange={(v) => set({ format: v })}
              />
            </Field>
            {format !== 'png' && (
              <Slider
                label="Calidad"
                min={50}
                max={100}
                value={quality}
                format={(v) => `${v}%`}
                onChange={(v) => set({ quality: v })}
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
                onChange={(v) => set({ mult: Number(v) })}
              />
            </Field>
            {format !== 'jpeg' && (
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  checked={transparent}
                  onChange={(e) => set({ transparent: e.target.checked })}
                />
                Fondo transparente
              </label>
            )}
            <Field label="Nombre del archivo">
              <input
                className="min-h-11 rounded-lg border border-transparent bg-panel2 px-2.5 text-base"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
          </Stack>
        </details>
        <DialogFooter>
          <Button onClick={() => uiActions.closeDialog()}>Cancelar</Button>
          {canShareFiles(format) && (
            <Button icon="share" onClick={() => void share()}>
              Compartir
            </Button>
          )}
          <Button primary onClick={() => void download()}>
            Descargar
          </Button>
        </DialogFooter>
      </Stack>
    </div>
  );
}
