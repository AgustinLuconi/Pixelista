<p align="center"><img src="assets/logo.svg" width="96" alt="Logo de Pixelista"></p>

<h1 align="center">Pixelista</h1>

<p align="center">Editor de diseño gratuito que funciona en el navegador: stickers, portadas, collages, filtros, quitar fondo y borrar objetos.</p>

Pixelista es la primera app de una suite libre pensada para reemplazar herramientas pagas de diseño. Todo se procesa en tu equipo: las fotos no se suben a ningún servidor y no hace falta crear una cuenta.

## Qué podés hacer

| Herramienta | Para qué sirve |
| --- | --- |
| **Diseños** | 24 plantillas (miniaturas de YouTube, posts, historias, portadas, invitaciones, ofertas) y 15 tamaños listos para redes. |
| **Texto** | 15 fuentes libres, 9 estilos (neón, contorno, cómic, a mano…), borde, sombra, espaciado y alineación. |
| **Imágenes** | Subir, arrastrar o pegar fotos; ajustarlas al diseño o usarlas de fondo. |
| **Formas** | 12 formas, colores rápidos, fondos sólidos, transparentes o con degradé. |
| **Ajustes** | 22 filtros con vista previa, 11 ajustes (brillo, contraste, temperatura, viñeta…), recortar y girar. |
| **Quitar fondo** | Recorta el sujeto con IA, con pincel para retocar y fondo de color o desenfocado. |
| **Borrador mágico** | Pintás lo que sobra (un cable, un granito, una persona atrás) y se rellena solo. |
| **Stickers** | Recorte automático, borde blanco, sombra, texto y descarga en WebP para WhatsApp (512 × 512, menos de 100 KB). |
| **Collage** | 21 grillas de 2 a 9 fotos, con espaciado, márgenes y esquinas redondeadas. |
| **Capas** | Ordenar, ocultar, bloquear, duplicar, alinear y voltear. |

Además: deshacer y rehacer, guardado automático en el navegador y exportación a PNG, JPG o WebP (hasta 2× el tamaño original).

## Cómo usarla

Pixelista es una página web estática, sin compilación. Los módulos de JavaScript no cargan desde `file://`, así que hace falta un servidor local:

```bash
git clone https://github.com/AgustinLuconi/Pixelista.git
cd Pixelista
python3 -m http.server 8080
```

Después abrí <http://localhost:8080> en el navegador.

Para tenerla online gratis, se puede publicar con GitHub Pages desde la rama `main` (carpeta raíz).

## Cómo está hecha

- **Lienzo:** [Fabric.js](https://github.com/fabricjs/fabric.js) 6.7.1 (MIT), en `vendor/`.
- **Quitar fondo:** modelo U²-Net pequeño (`u2netp`, Apache-2.0) con [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 1.22 (MIT). El modelo está guardado en base64 en `models/u2netp.onnx.b64.txt`.
- **Borrador mágico:** relleno por parches (PatchMatch multiescala) en un Web Worker, sin modelo de IA.
- **Fuentes:** Google Fonts con licencia libre.

```
index.html          página principal
css/app.css         estilos
js/app.js           arranque, barra superior, exportar
js/core/            núcleo: editor, historial, interfaz, guardado
js/tools/           una herramienta por archivo
js/ai/              quitar fondo (segment.js) y borrador (inpaint.js)
js/templates/       plantillas y marcos de fotos
assets/logo.svg     logo
vendor/, models/    librerías y modelo de IA
```

`AGENTS.md` explica cómo agregar una herramienta nueva y la API del núcleo.

## Límites conocidos

- El recorte de fondo puede dejar semitransparentes partes finas, como brazos levantados; el pincel de retoque lo corrige.
- El borrador funciona mejor con objetos chicos y medianos.
- Safari no puede exportar WebP.

## Lo que viene

- **Lumista:** editor de fotos tipo Photoshop (capas avanzadas, selecciones, retoque).
- **Escenia:** editor de video para redes (línea de tiempo, textos, música, exportar MP4).

## Licencia

Todavía no se eligió una licencia para el código de Pixelista. Las librerías incluidas conservan sus licencias (ver `vendor/` y `models/LICENSE.txt`).
