<p align="center"><img src="public/logo.svg" width="96" alt="Logo de Pixelista"></p>

<h1 align="center">Pixelista</h1>

<p align="center">Editor de diseño gratuito que funciona en el navegador: stickers, portadas, collages, filtros, quitar fondo y borrar objetos.</p>

Pixelista es la primera app de una suite libre pensada para reemplazar herramientas pagas de diseño. Todo se procesa en tu equipo: las fotos no se suben a ningún servidor, no hace falta crear una cuenta y se puede instalar como app.

## Qué podés hacer

| Herramienta         | Para qué sirve                                                                                                         |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Diseños**         | 24 plantillas (miniaturas de YouTube, posts, historias, portadas, invitaciones, ofertas), 15 tamaños y marcos de foto. |
| **Texto**           | 15 fuentes libres, 9 estilos (neón, contorno, cómic, a mano…), borde, sombra, espaciado y alineación.                  |
| **Imágenes**        | Subir, arrastrar o pegar fotos; ajustarlas al diseño o usarlas de fondo.                                               |
| **Formas**          | 12 formas, colores rápidos, fondos sólidos, transparentes o con degradé.                                               |
| **Ajustes**         | 22 filtros con vista previa, 11 ajustes (brillo, contraste, temperatura, viñeta…), recortar y girar.                   |
| **Quitar fondo**    | Recorta el sujeto con IA, con pincel para retocar y fondo de color o desenfocado.                                      |
| **Borrador mágico** | Pintás lo que sobra (un cable, un granito, una persona atrás) y se rellena solo.                                       |
| **Stickers**        | Recorte automático, borde, sombra, texto y descarga en WebP para WhatsApp (512 × 512, menos de 100 KB).                |
| **Collage**         | 21 grillas de 2 a 9 fotos, con espaciado, márgenes y esquinas redondeadas.                                             |
| **Capas**           | Ordenar, ocultar, bloquear, duplicar, alinear y voltear.                                                               |

Además: deshacer y rehacer, guardado automático en el navegador, exportación a PNG, JPG o WebP (hasta 2× el tamaño original) y uso sin conexión una vez instalada.

## Stack

| Parte          | Qué usamos                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------------- |
| Compilación    | [Vite 7](https://vite.dev)                                                                        |
| Interfaz       | [React 19](https://react.dev) + [TypeScript 5.9](https://www.typescriptlang.org) en modo estricto |
| Estado         | [Zustand 5](https://zustand.docs.pmnd.rs)                                                         |
| Estilos        | [Tailwind CSS 4](https://tailwindcss.com)                                                         |
| Lienzo         | [Fabric.js 6.7](https://fabricjs.com)                                                             |
| IA             | [ONNX Runtime Web 1.22](https://onnxruntime.ai) en Web Workers, modelo U²-Net pequeño             |
| App instalable | [vite-plugin-pwa](https://vite-pwa-org.netlify.app) (manifiesto y service worker)                 |
| Calidad        | ESLint 9, Prettier, [Vitest](https://vitest.dev) y [Playwright](https://playwright.dev)           |
| Publicación    | GitHub Actions → GitHub Pages                                                                     |

## Estructura

```
src/
  core/         editor (Fabric, historial, imágenes, exportar), estado de la interfaz, hooks, utilidades
  ui/           componentes reutilizables (botones, deslizadores, mosaicos, íconos)
  layout/       barra superior, barra de herramientas, panel, lienzo y diálogos
  features/     una carpeta por herramienta: index.ts, Panel.tsx, lógica pura y sus tests
  services/     capa de datos: proyectos, imágenes e IA detrás de interfaces (hoy, implementación local)
  lib/          IA (quitar fondo y borrador) y encuadre de fotos en marcos
  workers/      cálculo pesado fuera del hilo principal
public/         logo, íconos de la app, modelo de IA (models/) y motor wasm (ort/, se copia al instalar)
e2e/            pruebas de punta a punta con Playwright
scripts/        utilidades de compilación
```

### Capa de datos y servicios

La app no habla directo con el almacenamiento ni con la IA: todo pasa por `src/services/`, que define tres interfaces.

| Servicio   | Hoy (local, en el navegador)         | A futuro (con backend)               |
| ---------- | ------------------------------------ | ------------------------------------ |
| `projects` | Diseños guardados en IndexedDB       | Base de datos en la nube con cuentas |
| `assets`   | Imágenes dentro del diseño (dataURL) | Almacenamiento de archivos           |
| `ai`       | Modelos en Web Workers               | Modelos más grandes en un servidor   |

Para sumar un backend se escribe otra implementación de esas interfaces (por ejemplo `src/services/supabase/`) y se elige en `src/services/index.ts`. Las herramientas no cambian.

Cada herramienta es independiente: exporta una definición (`id`, etiqueta, ícono, orden y su panel de React) y se registra en `src/features/registry.ts`. [AGENTS.md](AGENTS.md) explica la API del núcleo y cómo sumar una herramienta.

## Cómo correrla

Hace falta Node 20.19 o más nuevo.

```bash
git clone https://github.com/AgustinLuconi/Pixelista.git
cd Pixelista
npm install
npm run dev
```

| Comando                | Qué hace                                                                         |
| ---------------------- | -------------------------------------------------------------------------------- |
| `npm run dev`          | Servidor de desarrollo en http://localhost:5173                                  |
| `npm run check`        | Tipos, lint, formato y pruebas unitarias                                         |
| `npm run test:e2e`     | Pruebas de punta a punta en Chromium (escritorio y celular)                      |
| `npm run build`        | Compila la app en `dist/`                                                        |
| `npm run build:claude` | Variante para ver la app dentro de Claude (modelo en base64, sin service worker) |

## Publicarla gratis en GitHub Pages

El workflow `.github/workflows/ci.yml` revisa y prueba cada cambio, y publica la rama `main` en GitHub Pages.
Para activarlo una sola vez: en el repositorio, **Settings → Pages → Source: GitHub Actions**.
La app queda en `https://agustinluconi.github.io/Pixelista/`.

## Instalarla como app

En Chrome, Edge o Android aparece el botón **Instalar** en la barra superior (o la opción "Instalar app" del navegador). En iPhone: Compartir → **Agregar a inicio**. Una vez instalada funciona sin conexión; el modelo de IA se guarda la primera vez que usás Quitar fondo o Stickers.

## Límites conocidos

- El recorte de fondo puede dejar semitransparentes partes finas, como brazos levantados; el pincel de retoque lo corrige.
- El borrador funciona mejor con objetos chicos y medianos.
- Safari no puede exportar WebP.
- Sin conexión, las plantillas usan una fuente parecida si la original no quedó guardada.

## Hoja de ruta

- **Lumista:** editor de fotos tipo Photoshop (capas avanzadas, selecciones, retoque), en su propio repositorio.
- **Escenia:** editor de video para redes (línea de tiempo, textos, música, exportar MP4), en su propio repositorio.
- **A futuro: backend.** Por ahora Pixelista es solo frontend, como Photopea o Excalidraw. Un backend se justifica si sumamos cuentas y proyectos en la nube, links para compartir o editar entre varios, IA pesada (generar imágenes desde texto) o exportar video largo en servidor. La opción prevista es [Supabase](https://supabase.com) (cuentas, base de datos y archivos, con plan gratuito), conectado a través de la capa de servicios.
- **A futuro: hosting con servidor.** Mientras todo corra en el navegador alcanza con GitHub Pages. Con backend o IA en servidor, conviene Cloudflare Pages o Vercel, que también tienen plan gratuito.

## Licencias

Todavía no se eligió una licencia para el código de Pixelista. Las librerías conservan las suyas: Fabric.js, React, Zustand y ONNX Runtime Web son MIT; el modelo U²-Net (`public/models/u2netp.onnx`) es Apache-2.0 (ver `public/models/LICENSE.txt`).
