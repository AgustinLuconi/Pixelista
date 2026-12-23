// Acción para los estados vacíos de las herramientas de imagen (Quitar fondo, Borrador, Ajustes):
// subir una foto o, si el diseño ya tiene imágenes, cómo elegir una.
import { editor, isImage } from '@/core/editor';
import { useDocRev } from '@/core/hooks';
import { openImages } from '@/core/open-images';
import { FileButton } from '@/ui/kit';

/** true si el diseño tiene alguna imagen que se pueda elegir. */
function hasSelectableImages(): boolean {
  return editor.mounted && editor.canvas.getObjects().some((o) => isImage(o) && o.selectable !== false);
}

export function UploadAction() {
  useDocRev();
  return (
    <>
      {hasSelectableImages() && (
        <span className="text-xs" data-testid="pick-image-hint">
          Tocá una foto del lienzo para elegirla, o subí otra.
        </span>
      )}
      <FileButton primary onFiles={(f) => void openImages(f)}>
        Subir una foto
      </FileButton>
    </>
  );
}
