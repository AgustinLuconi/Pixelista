# Pixelista: guía para quien programa un módulo

Pixelista es un editor de diseño (tipo Canva) que corre 100% en el navegador, sin build ni bundler:
módulos ES planos, Fabric.js 6.7.1 como global `window.fabric` (cargado desde `vendor/fabric.min.js`).
Toda la interfaz y los textos están en **español rioplatense** (vos: "Subí", "Elegí").

## Reglas
- Editá **solo los archivos que te asignaron**. No toques `js/core/*`, `js/app.js`, `index.html` ni `css/app.css`.
  Si necesitás algo del núcleo, escribilo en tu informe final (qué y por qué); no lo cambies.
  Estilos propios: inyectalos desde tu módulo con un `<style>` único (id `st-<tu-modulo>`), con clases prefijadas.
- La página final se publica dentro de un iframe con política de seguridad: **no hay fetch a otros dominios**.
  Todo lo que cargues (modelos, wasm) tiene que estar en la carpeta de la app y cargarse por ruta relativa.
  Scripts de CDN sí se permiten desde cdnjs.cloudflare.com, cdn.jsdelivr.net/npm, unpkg.com, pero preferí no usarlos.
  No uses `alert/confirm/prompt` (usá `editor.toast` o `ui.dialog`). No uses `<a download>` (usá `editor.save`).
- Sin dependencias nuevas salvo que sean indispensables y con licencia MIT/Apache/BSD.
- Código claro, sin minificar, con comentarios breves en español.

## Contrato de una herramienta (`js/tools/<id>.js`)
```js
export default {
  id: 'texto', label: 'Texto', icon: 'text', order: 20, title: 'Texto',   // icon: nombre en js/core/icons.js
  mount(pane, editor, ui) { /* arma el panel una sola vez dentro de pane */ },
  activate(editor) {},      // opcional, al abrir la herramienta
  deactivate(editor) {},    // opcional, al pasar a otra (limpiá modos especiales, p. ej. pincel)
  onSelection(target, editor) {}, // opcional, cuando cambia la selección y tu herramienta está abierta
};
```
Íconos disponibles (`js/core/icons.js`): undo redo zoomIn zoomOut close templates text shapes image filters adjust cutout eraser sticker collage layers trash copy up down flipH flipV upload download sparkle crop brush lock.

## API del núcleo
`import { editor } from '../core/editor.js'` (también te llega como parámetro).
- `editor.canvas` (fabric.Canvas), `editor.fabric` (= window.fabric), `editor.width`, `editor.height` (tamaño real del diseño en px; el zoom es aparte y no afecta coordenadas de objetos).
- `editor.newDesign(w, h, background|null)`, `editor.resize(w, h, {scaleContent})`, `editor.setBackground(color|null)`, `editor.background`.
- `editor.add(obj, {select, center})`, `editor.centerObject(obj)`, `editor.getActive()`, `editor.getActiveImage()`.
- `await editor.addImage(src, {fit:'contain'|'cover'|'none', margin, select, props})` (src: File, Blob, dataURL, canvas, img).
- `await editor.replaceImageElement(imgObj, src)` reemplaza el bitmap de una imagen manteniendo posición y tamaño visual (y guarda en el historial).
- `editor.getImageCanvas(imgObj)` → canvas con el bitmap original de la imagen.
- `editor.renderToCanvas({multiplier, transparent})` → canvas del diseño completo; `await editor.exportBlob({format:'png'|'jpeg'|'webp', quality, multiplier})`.
- `await editor.save(blobOString, 'nombre.ext')` guarda un archivo (extensiones válidas: png jpg webp gif json svg…).
- Historial: agregar/quitar/modificar objetos con el mouse ya se guarda solo. Si cambiás propiedades por código, llamá `editor.commit()` al final
  (en deslizadores: en el evento de soltar, no en cada movimiento). Para varios cambios juntos: `editor.batch(() => {...}); editor.commit()`
  (o `await editor.batchAsync(async () => {...})`).
- Propiedades que se guardan: las de Fabric más `id, erRole, erData` (usalas para marcar tus objetos, p. ej. `erRole:'collage-cell'`, `erData:{...}` JSON simple).
- Eventos: `editor.on('selection'|'change'|'size'|'zoom'|'history'|'tool', fn)` devuelve una función para desuscribirse.
- Avisos: `editor.toast(texto, 'ok'|'err')`, `const b = editor.busy('Texto…'); b.update(0.5, 'Otro texto'); b.done();`

## Piezas de panel (`ui`)
`ui.section(titulo, ...nodos)`, `ui.button(texto, onclick, {primary, icon, block, danger})`, `ui.iconButton(icono, etiqueta, onclick)`,
`ui.slider({label,min,max,step,value,format,onInput,onChange})` (devuelve nodo con `.set(v)`), `ui.color({label,value,onInput,onChange})`,
`ui.select({label,options:[[v,t]],value,onChange})`, `ui.textInput({label,value,multiline,onInput,onChange})`,
`ui.fileButton(texto, files => {}, {accept, multiple, primary})`, `ui.chips([[v,t]], valor, onChange)`, `ui.hint(t)`, `ui.empty(t)`,
`ui.dialog(titulo, nodo, [{label, primary, onClick(close)}])`, `ui.open(idHerramienta)`.
Helpers en `js/core/util.js`: `el(tag, attrs, ...hijos)`, `clamp`, `uid`, `debounce`, `loadImage`, `toCanvas`, `canvasToBlob`, `nextFrame`.
Clases CSS listas: `.stack .row .grid2 .grid3 .grid4 .tile .tile .cap .chip .hint .empty .field`.

## IA compartida (contrato)
- `js/ai/segment.js` (lo hace el agente de "Quitar fondo"):
  `export async function removeBackground(source, {onProgress}) → HTMLCanvasElement` (mismo tamaño que la fuente, fondo transparente) y
  `export async function getMask(source, {onProgress}) → HTMLCanvasElement` (máscara en escala de grises, blanco = sujeto).
  `source`: HTMLCanvasElement o HTMLImageElement. Modelo: `models/u2netp.onnx` (U²-Net pequeño, Apache-2.0) con
  `vendor/ort/ort.wasm.min.js` (ONNX Runtime Web 1.22, global `ort`), wasm en `vendor/ort/`. Sin hilos (`ort.env.wasm.numThreads = 1`).
- `js/ai/inpaint.js` (lo hace el agente del "Borrador"): `export async function inpaint(imageCanvas, maskCanvas, {onProgress}) → HTMLCanvasElement`.

## Probar
Serví la carpeta con un servidor local (`python3 -m http.server 8080`) y abrí http://localhost:8080.
Para pruebas automáticas se puede usar Playwright con Chrome headless: abrir la página, ejecutar acciones con
`page.evaluate(async () => { const { editor } = await import('/js/core/editor.js'); ... })`, revisar la consola y sacar capturas.
