// Interfaz: barra de herramientas, panel lateral, diálogos y piezas de formulario para los módulos.
import { el, $ } from './util.js';
import { icon } from './icons.js';

const tools = [];
let active = null;
let editorRef = null;

export const ui = {
  /**
   * Registra una herramienta. tool = { id, label, icon, order, title?,
   *   mount(panelEl, editor, ui)  // se llama una vez, la primera vez que se abre
   *   activate?(editor), deactivate?(editor), onSelection?(target, editor) }
   */
  registerTool(tool) {
    tools.push(tool);
    tools.sort((a, b) => (a.order ?? 50) - (b.order ?? 50));
    renderRail();
  },

  open(id) {
    const t = tools.find(x => x.id === id); if (!t) return;
    if (active && active !== t) active.deactivate?.(editorRef);
    active = t;
    for (const b of document.querySelectorAll('#rail .tool')) b.setAttribute('aria-pressed', String(b.dataset.id === id));
    $('#panel-title').textContent = t.title || t.label;
    const body = $('#panel-body');
    for (const p of body.children) p.hidden = p.dataset.tool !== id;
    let pane = body.querySelector(`[data-tool="${id}"]`);
    if (!pane) {
      pane = el('div', { 'data-tool': id });
      body.append(pane);
      try { t.mount?.(pane, editorRef, ui); } catch (e) { console.error(e); pane.append(el('p', { class: 'empty' }, 'Esta herramienta no se pudo cargar.')); }
    }
    $('#panel').classList.remove('closed');
    t.activate?.(editorRef);
    editorRef?.emit('tool', { id });
  },

  get activeTool() { return active?.id || null; },
  tools: () => tools.slice(),

  // ---------- piezas de panel (devuelven elementos DOM) ----------
  section(title, ...children) { return el('div', { class: 'sec' }, title ? el('h3', {}, title) : null, ...children); },
  button(label, onclick, { primary = false, icon: ic, block = false, danger = false, title } = {}) {
    return el('button', { class: `btn${primary ? ' primary' : ''}${block ? ' block' : ''}${danger ? ' danger' : ''}`, type: 'button', onclick, title, html: (ic ? icon(ic) : '') }, label);
  },
  iconButton(ic, label, onclick) { return el('button', { class: 'icon-btn', type: 'button', title: label, 'aria-label': label, onclick, html: icon(ic) }); },
  /** Deslizador. onInput mientras se mueve, onChange al soltar (ahí conviene editor.commit()). */
  slider({ label, min = 0, max = 100, step = 1, value = 0, format = v => v, onInput, onChange }) {
    const out = el('output', {}, format(value));
    const input = el('input', { type: 'range', min, max, step, value, 'aria-label': label });
    input.addEventListener('input', () => { out.textContent = format(+input.value); onInput?.(+input.value); });
    input.addEventListener('change', () => onChange?.(+input.value));
    const wrap = el('label', { class: 'field' }, el('span', {}, label, out), input);
    wrap.input = input;
    wrap.set = v => { input.value = v; out.textContent = format(+v); };
    return wrap;
  },
  color({ label, value = '#000000', onInput, onChange }) {
    const input = el('input', { type: 'color', value });
    input.addEventListener('input', () => onInput?.(input.value));
    input.addEventListener('change', () => onChange?.(input.value));
    const wrap = el('label', { class: 'field' }, el('span', {}, label), input);
    wrap.input = input; wrap.set = v => { input.value = v; };
    return wrap;
  },
  select({ label, options, value, onChange }) {
    const s = el('select', {}, options.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return el('option', { value: v }, t); }));
    if (value != null) s.value = value;
    s.addEventListener('change', () => onChange?.(s.value));
    const wrap = el('label', { class: 'field' }, label ? el('span', {}, label) : null, s);
    wrap.input = s; wrap.set = v => { s.value = v; };
    return wrap;
  },
  textInput({ label, value = '', placeholder = '', multiline = false, onInput, onChange }) {
    const i = el(multiline ? 'textarea' : 'input', multiline ? { placeholder } : { type: 'text', placeholder });
    i.value = value;
    i.addEventListener('input', () => onInput?.(i.value));
    i.addEventListener('change', () => onChange?.(i.value));
    const wrap = el('label', { class: 'field' }, label ? el('span', {}, label) : null, i);
    wrap.input = i; wrap.set = v => { i.value = v; };
    return wrap;
  },
  /** Botón que abre el selector de archivos. onFiles recibe un array de File. */
  fileButton(label, onFiles, { accept = 'image/*', multiple = false, primary = false, block = true } = {}) {
    const input = el('input', { type: 'file', accept, hidden: true, multiple });
    input.addEventListener('change', () => { const f = [...input.files]; input.value = ''; if (f.length) onFiles(f); });
    return el('label', { class: `btn${primary ? ' primary' : ''}${block ? ' block' : ''}` , html: icon('upload') }, label, input);
  },
  /** Botones de opción única. options: [[valor, texto], ...] */
  chips(options, value, onChange) {
    const row = el('div', { class: 'row' });
    const set = v => { for (const b of row.children) b.setAttribute('aria-pressed', String(b.dataset.v === String(v))); };
    for (const o of options) {
      const [v, t] = Array.isArray(o) ? o : [o, o];
      row.append(el('button', { class: 'chip', type: 'button', 'data-v': v, onclick: () => { set(v); onChange?.(v); } }, t));
    }
    set(value); row.set = set;
    return row;
  },
  hint(text) { return el('p', { class: 'hint' }, text); },
  empty(text) { return el('p', { class: 'empty' }, text); },

  // ---------- diálogos ----------
  /** Abre un diálogo. body: Node. actions: [{label, primary, onClick(close)}]. Devuelve close(). */
  dialog(title, body, actions = []) {
    const d = $('#dlg');
    d.replaceChildren(
      el('div', { class: 'dlg-head' }, el('h2', {}, title), el('button', { class: 'icon-btn', 'aria-label': 'Cerrar', html: icon('close'), onclick: () => d.close() })),
      el('div', { class: 'dlg-body' }, body),
      actions.length ? el('div', { class: 'dlg-foot' }, actions.map(a => el('button', { class: `btn${a.primary ? ' primary' : ''}`, type: 'button', onclick: () => a.onClick?.(() => d.close()) }, a.label))) : null,
    );
    if (!d.open) d.showModal();
    return () => d.close();
  },
};

function renderRail() {
  const rail = $('#rail'); if (!rail) return;
  rail.replaceChildren(...tools.map(t => el('button', {
    class: 'tool', type: 'button', 'data-id': t.id, 'aria-pressed': String(active?.id === t.id), title: t.title || t.label,
    html: icon(t.icon), onclick: () => {
      const mobile = window.innerWidth <= 720;
      if (mobile && active?.id === t.id && !$('#panel').classList.contains('closed')) { $('#panel').classList.add('closed'); return; }
      ui.open(t.id);
    },
  }, el('span', {}, t.label))));
}

export function initUI(editor) {
  editorRef = editor;
  $('#panel-close').innerHTML = icon('close');
  $('#panel-close').onclick = () => $('#panel').classList.add('closed');
  editor.on('selection', ({ target }) => { try { active?.onSelection?.(target, editor); } catch (e) { console.error(e); } });
}
