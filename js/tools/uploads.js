// Herramienta "Imágenes": subir fotos al diseño y acciones rápidas sobre la imagen seleccionada.
import { el } from '../core/util.js';

const recent = []; // dataURLs de esta sesión

export default {
  id: 'uploads', label: 'Imágenes', icon: 'image', order: 25, title: 'Tus imágenes',
  mount(pane, editor, ui) {
    const gallery = el('div', { class: 'grid3' });
    const draw = () => {
      gallery.replaceChildren(...(recent.length ? recent.map(src => el('button', { class: 'tile', type: 'button', title: 'Agregar al diseño', onclick: () => editor.addImage(src) }, el('img', { src, alt: '' }))) : [ui.empty('Las imágenes que subas aparecen acá.')]));
      if (!recent.length) gallery.style.display = 'block'; else gallery.style.display = '';
    };
    const add = async files => {
      const b = editor.busy('Subiendo…');
      try {
        for (const f of files) { const url = await editor.toDataURL(f); recent.unshift(url); await editor.addImage(url); }
      } catch (e) { console.error(e); editor.toast('No se pudo abrir la imagen', 'err'); }
      finally { b.done(); draw(); }
    };
    const fillBtn = ui.button('Que cubra todo el diseño', () => {
      const img = editor.getActiveImage(); if (!img) return editor.toast('Seleccioná una imagen');
      const s = Math.max(editor.width / img.width, editor.height / img.height);
      img.set({ scaleX: s, scaleY: s, angle: 0 }); editor.centerObject(img); img.setCoords(); editor.commit();
    }, { block: true });
    const fitBtn = ui.button('Que entre completa', () => {
      const img = editor.getActiveImage(); if (!img) return editor.toast('Seleccioná una imagen');
      const s = Math.min(editor.width / img.width, editor.height / img.height);
      img.set({ scaleX: s, scaleY: s, angle: 0 }); editor.centerObject(img); img.setCoords(); editor.commit();
    }, { block: true });
    const bgBtn = ui.button('Usar como fondo (bloqueada)', () => {
      const img = editor.getActiveImage(); if (!img) return editor.toast('Seleccioná una imagen');
      const s = Math.max(editor.width / img.width, editor.height / img.height);
      img.set({ scaleX: s, scaleY: s, angle: 0, selectable: false, evented: false, erRole: 'background' });
      editor.centerObject(img); editor.canvas.sendObjectToBack(img); editor.canvas.discardActiveObject(); editor.canvas.requestRenderAll(); editor.commit();
      editor.toast('Fondo bloqueado. Lo podés desbloquear desde Capas.');
    }, { block: true });
    pane.append(
      ui.section(null, ui.fileButton('Subir imágenes', add, { multiple: true, primary: true }), ui.hint('También podés arrastrarlas al lienzo o pegarlas con Ctrl+V.')),
      ui.section('Imagen seleccionada', el('div', { class: 'stack' }, fillBtn, fitBtn, bgBtn)),
      ui.section('Subidas en esta sesión', gallery),
    );
    draw();
  },
};
