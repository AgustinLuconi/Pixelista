// Abre imágenes del usuario: si el diseño está vacío, la primera define el tamaño del diseño.
import { editor } from './editor';
import { loadImage } from './util';

export async function openImages(files: File[]): Promise<void> {
  const imgs = files.filter((f) => f.type.startsWith('image/'));
  if (!imgs.length) return;
  const b = editor.busy('Abriendo imagen…');
  try {
    const [first, ...rest] = imgs;
    if (first && !editor.canvas.getObjects().length) {
      const url = await editor.toDataURL(first);
      const i = await loadImage(url);
      // El diseño toma el tamaño de la foto. Todo junto es un solo paso de deshacer.
      await editor.batchAsync(async () => {
        editor.newDesign(i.naturalWidth, i.naturalHeight, null, { keepHistory: true });
        await editor.addImage(url, { fit: 'none', props: { left: 0, top: 0 } });
        for (const f of rest) await editor.addImage(f);
      });
      editor.commit();
    } else {
      await editor.batchAsync(async () => {
        for (const f of imgs) await editor.addImage(f);
      });
      editor.commit();
    }
  } catch (e) {
    console.error(e);
    editor.commit();
    editor.toast('No se pudo abrir la imagen. Probá con un JPG, PNG o WebP.', 'err');
  } finally {
    b.done();
  }
}
