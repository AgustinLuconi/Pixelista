# Pixelista: guía para programar

Pixelista es un editor de diseño (tipo Canva) que corre 100 % en el navegador. Interfaz y textos en **español rioplatense** (vos: "Subí", "Elegí").

## Stack

- **Vite 7** + **React 19** + **TypeScript 5.9** (modo estricto, `noUncheckedIndexedAccess`).
- **Zustand** para el estado de la interfaz (`src/core/store.ts`). El lienzo es **Fabric.js 6.7** (import `fabric` de npm).
- **Tailwind CSS 4** (tema en `src/styles/index.css`: `bg-panel`, `bg-panel2`, `border-line`, `text-muted`, `text-accent`, `bg-accent-soft`…).
- IA en el navegador con **ONNX Runtime Web 1.22** (`onnxruntime-web`, solo backend wasm, sin hilos) dentro de **Web Workers**.
- Calidad: **ESLint 9** (typescript-eslint + react-hooks), **Prettier**, **Vitest** (unitarios, jsdom) y **Playwright** (e2e).
- App instalable (PWA) con `vite-plugin-pwa`. Se publica en GitHub Pages con GitHub Actions.

## Estructura

```
src/
  core/        editor.ts (Fabric, historial, imágenes, exportar), store.ts (Zustand), hooks.ts, history.ts, util.ts, assets.ts…
  ui/          icons.tsx (Icon), kit.tsx (Section, Button, IconButton, Slider, ColorField, Select, TextField, Chips,
               FileButton, Tile, Hint, Empty, Stack, Grid, CanvasView, DialogFooter), cx.ts, useSynced.ts
  layout/      portada (Home), barra superior, barra de herramientas, panel, lienzo, diálogos
  features/    una carpeta por herramienta: index.ts (exporta `tool`) + Panel.tsx + lógica + *.test.ts
  services/    capa de datos: `services.projects`, `services.assets`, `services.ai` (interfaces en types.ts, hoy implementación local)
  lib/ai/      segment.ts (quitar fondo) e inpaint.ts (borrador): implementación local que usa services.ai
  workers/     *.worker.ts (cálculo pesado fuera del hilo principal)
public/        logo, íconos, models/u2netp.onnx, ort/ (wasm, se copia en postinstall)
e2e/           pruebas de Playwright
```

## Contrato de una herramienta

`src/features/<id>/index.ts`:

```ts
export const tool: ToolDefinition = {
  id: 'text',
  label: 'Texto',
  icon: 'text',
  order: 20,
  title: 'Texto',
  Panel,
};
```

`Panel` es un componente de React. Se monta al abrir la herramienta y **se desmonta al cambiar de herramienta**:
limpiá modos especiales (pincel, eventos de Fabric) en el `return` de un `useEffect`.
Estado que tiene que sobrevivir al cambio de herramienta: variable de módulo o un store de Zustand propio del feature.
El registro está en `src/features/registry.ts` (ya incluye las 10 herramientas).
En el celular se agrupan en cinco pestañas: si sumás una herramienta, agregala también en `src/layout/toolGroups.ts`.
Cada herramienta pertenece a una familia con un color del logo (`src/layout/toolFamily.ts`): crear (rosa), fotos (menta),
armar (amarillo) y capas (blanco). El panel lleva `data-family` y todo lo que usa `accent` adentro toma ese color:
usá siempre `bg-accent` con `text-on-accent`, nunca texto blanco sobre un color de familia.

## API del núcleo (`import { editor } from '@/core/editor'`)

- `editor.canvas` (fabric.Canvas), `editor.width/height` (tamaño real; el zoom no afecta las coordenadas).
- `newDesign(w, h, bg|null, {keepHistory})` (con `keepHistory: true` se puede deshacer), `resize(w, h, {scaleContent})`, `setBackground(color|null)`, `background`.
- `add(obj, {select, center})`, `centerObject(obj)`, `getActive()`, `getActiveImage()`, `isImage(obj)` (export aparte).
- `await addImage(src, {fit, margin, select, props})`, `await replaceImageElement(img, src, {keepCrop})`, `getImageCanvas(img)`.
- Zoom: `setZoom(z)`, `zoomAt(z, x?, y?)` (deja fijo el punto de la pantalla), `fit()`.
- Selección: `selectAll()`, `await copySelection()`, `await paste()`, `duplicateSelection()`, `deleteSelection()` (no borra capas bloqueadas).
- `renderToCanvas({multiplier, transparent})`, `await exportBlob({format, quality, multiplier, transparent})`, `await save(blob, nombre)`.
- Historial: los cambios con el mouse se guardan solos. Si cambiás propiedades por código, llamá `editor.commit()` al final
  (en deslizadores: en `onCommit`, al soltar). Varios cambios juntos: `editor.batch(() => …)` + `commit()`.
- Después de cambiar el objeto seleccionado por código, `editor.bumpSelection()` refresca los paneles.
- Objetos temporales (marcas de pincel): `obj.excludeFromHistory = true` antes de agregarlos.
- Propiedades propias que se guardan: `id`, `erRole`, `erData` (tipos en `src/core/types.ts`, `PxObject`).
- Eventos: `editor.on('change' | 'selection' | 'object-added', fn)` devuelve la desuscripción. En React: `useEditorEvent`.
- Hooks: `useSelection()`, `useActiveImage()`, `useDocRev()` (`src/core/hooks.ts`).
- Atajos de teclado: la tabla está en `src/layout/shortcuts.ts` (lógica pura + ayuda que se abre con `?`).
- Errores para mostrar: `UserFacingError` y `userMessage(e)` de `@/lib/ai/errors` (nunca mostrar mensajes del navegador en inglés).
- Cursor de pincel en el lienzo: `src/features/eraser/brushCursor.ts`.
- Avisos y diálogos: `editor.toast(texto, 'ok'|'err')`, `const b = editor.busy('…'); b.update(0.5, 'texto'); b.done()` (se pueden abrir varias a la vez; se cierra cuando terminan todas),
  `uiActions.dialog(título, <Componente/>, acciones?)` (`src/core/store.ts`); un diálogo con estado propio usa `DialogFooter`.
- Archivos de public/: `assetUrl('ruta')` y `modelUrl('u2netp.onnx')` (`src/core/assets.ts`). Pasá URLs absolutas a los workers.

## Capa de datos

Guardar o cargar proyectos, subir imágenes y usar IA se hace siempre con `import { services } from '@/services'`
(`services.projects`, `services.assets`, `services.ai`), nunca importando IndexedDB, workers o un servidor directo.
Así se puede sumar un backend (por ejemplo Supabase) escribiendo otra implementación de las interfaces de `src/services/types.ts`.

## Reglas

- Nada de `any` salvo con comentario que lo justifique. Nada de `alert/confirm/prompt` ni `<a download>` propio (usá `editor.save`).
- Sin pedidos a otros dominios (la app tiene que andar sin conexión y dentro de iframes con CSP), salvo Google Fonts ya incluido.
- Sin dependencias nuevas salvo que sean indispensables y MIT/Apache/BSD.
- Lógica pura en archivos `.ts` aparte, con tests de Vitest al lado (`*.test.ts`).

## Comandos

`npm run dev` · `npm run check` (typecheck, lint, formato, unitarios) · `npm run test:e2e` · `npm run build` · `npm run build:claude`.
Para usar un Chrome ya instalado en las pruebas e2e: `CHROME_PATH=/ruta/al/chrome npm run test:e2e`.
