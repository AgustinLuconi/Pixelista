// Herramienta "Imágenes": subir fotos al diseño y acciones rápidas sobre la imagen seleccionada.
import { useState } from 'react';
import { editor } from '@/core/editor';
import { Button, Empty, FileButton, Grid, Hint, Section, Stack, Tile } from '@/ui/kit';

/** Imágenes subidas en esta sesión (sobrevive al cambiar de herramienta). */
const recent: string[] = [];

function withImage(fn: (img: NonNullable<ReturnType<typeof editor.getActiveImage>>) => void) {
  const img = editor.getActiveImage();
  if (!img) return editor.toast('Seleccioná una imagen');
  fn(img);
}

export function Panel() {
  const [list, setList] = useState<string[]>(() => [...recent]);

  const add = async (files: File[]) => {
    const b = editor.busy('Subiendo…');
    try {
      for (const f of files) {
        const url = await editor.toDataURL(f);
        recent.unshift(url);
        await editor.addImage(url);
      }
    } catch (e) {
      console.error(e);
      editor.toast('No se pudo abrir la imagen', 'err');
    } finally {
      b.done();
      setList([...recent]);
    }
  };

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
          <Button block onClick={() => fill('cover')}>
            Que cubra todo el diseño
          </Button>
          <Button block onClick={() => fill('contain')}>
            Que entre completa
          </Button>
          <Button block onClick={asBackground}>
            Usar como fondo (bloqueada)
          </Button>
        </Stack>
      </Section>
      <Section title="Subidas en esta sesión">
        {list.length ? (
          <Grid cols={3}>
            {list.map((src, i) => (
              <Tile key={i} title="Agregar al diseño" onClick={() => void editor.addImage(src)}>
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
