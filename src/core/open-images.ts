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
      editor.newDesign(i.naturalWidth, i.naturalHeight, null);
      await editor.addImage(url, { fit: 'none', props: { left: 0, top: 0 } });
      for (const f of rest) await editor.addImage(f);
    } else {
      for (const f of imgs) await editor.addImage(f);
    }
  } catch (e) {
    console.error(e);
    editor.toast('No se pudo abrir la imagen', 'err');
  } finally {
    b.done();
  }
}
