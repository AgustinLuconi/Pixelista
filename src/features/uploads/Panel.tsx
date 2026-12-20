// Herramienta "Imágenes": subir fotos al diseño y acciones rápidas sobre la imagen seleccionada.
import { useState } from 'react';
import { editor } from '@/core/editor';
import { useActiveImage } from '@/core/hooks';
import { Button, Empty, FileButton, Grid, Hint, Section, Stack, Tile } from '@/ui/kit';
import { remember } from './recent';

/** Imágenes subidas en esta sesión (sobrevive al cambiar de herramienta). */
const recent: string[] = [];

function withImage(fn: (img: NonNullable<ReturnType<typeof editor.getActiveImage>>) => void) {
  const img = editor.getActiveImage();
  if (!img) return editor.toast('Seleccioná una imagen');
  fn(img);
}

export function Panel() {
  const [list, setList] = useState<string[]>(() => [...recent]);
  const selected = useActiveImage();

  const add = async (files: File[]) => {
    const imgs = files.filter((f) => !f.type || f.type.startsWith('image/'));
    if (imgs.length < files.length) editor.toast('Solo se pueden subir imágenes', 'err');
    if (!imgs.length) return;
    const b = editor.busy(imgs.length > 1 ? `Subiendo ${imgs.length} imágenes…` : 'Subiendo…');
    let failed = 0;
    try {
      // Todas juntas son un solo paso del historial (un Ctrl+Z las saca a todas).
      await editor.batchAsync(async () => {
        for (const [i, f] of imgs.entries()) {
          b.update(i / imgs.length);
          // Una que falle no frena a las demás.
          try {
            const url = await editor.toDataURL(f);
            await editor.addImage(url);
            recent.splice(0, recent.length, ...remember(recent, url));
          } catch (e) {
            console.error(e);
            failed++;
          }
        }
      });
      editor.commit();
    } finally {
      b.done();
      setList([...recent]);
    }
    if (failed)
      editor.toast(
        failed === 1 ? 'No se pudo abrir una de las imágenes' : `No se pudieron abrir ${failed} imágenes`,
        'err',
      );
  };

  const reuse = (src: string) =>
    void editor.addImage(src).catch((e: unknown) => {
      console.error(e);
      editor.toast('No se pudo agregar la imagen', 'err');
    });

  const fill = (mode: 'cover' | 'contain') =>
    withImage((img) => {
      const f = mode === 'cover' ? Math.max : Math.min;
      const s = f(editor.width / img.width, editor.height / img.height);
      img.set({ scaleX: s, scaleY: s, angle: 0 });
      editor.centerObject(img);
      editor.commit();
    });

  const asBackground = () =>
    withImage((img) => {
      const s = Math.max(editor.width / img.width, editor.height / img.height);
      img.set({ scaleX: s, scaleY: s, angle: 0, selectable: false, evented: false });
      img.erRole = 'background';
      editor.centerObject(img);
      editor.canvas.sendObjectToBack(img);
      editor.canvas.discardActiveObject();
      editor.canvas.requestRenderAll();
      editor.commit();
      editor.toast('Fondo bloqueado. Lo podés desbloquear desde Capas.');
    });

  return (
    <>
      <Section>
        <Stack>
          <FileButton primary multiple onFiles={(f) => void add(f)}>
            Subir imágenes
          </FileButton>
          <Hint>También podés arrastrarlas al lienzo o pegarlas con Ctrl+V.</Hint>
        </Stack>
      </Section>
      <Section title="Imagen seleccionada">
        <Stack>
          <Button block disabled={!selected} onClick={() => fill('cover')}>
            Que cubra todo el diseño
          </Button>
          <Button block disabled={!selected} onClick={() => fill('contain')}>
            Que entre completa
          </Button>
          <Button block disabled={!selected} onClick={asBackground}>
            Usar como fondo (bloqueada)
          </Button>
          {!selected && <Hint>Tocá una imagen del lienzo para usar estas opciones.</Hint>}
        </Stack>
      </Section>
      <Section title="Subidas en esta sesión">
        {list.length ? (
          <Grid cols={3}>
            {list.map((src, i) => (
              <Tile key={i} title="Agregar al diseño" onClick={() => reuse(src)}>
                <img src={src} alt="" />
              </Tile>
            ))}
          </Grid>
        ) : (
          <Empty>Las imágenes que subas aparecen acá.</Empty>
        )}
      </Section>
    </>
  );
}
