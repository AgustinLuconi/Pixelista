// Plantillas: Posts cuadrados (1080 × 1080).
import { txt, ctxt, rect, circle, lin, bg, deco, slot, pill, shadow } from './helpers';
import type { FabricObject } from 'fabric';
import type { TemplateDef } from './types';

export const POST: TemplateDef[] = [
  {
    id: 'post-frase',
    cat: 'post',
    name: 'Frase',
    build() {
      const W = 1080,
        H = 1080;
      return {
        width: W,
        height: H,
        background: '#f6efe6',
        objects: [
          deco(circle(1010, 1010, 230, '#f2cc8f')),
          txt('“', {
            left: 90,
            top: 30,
            width: 300,
            fontFamily: 'Playfair Display',
            fontSize: 320,
            fontWeight: 900,
            fill: '#e07a5f',
            lineHeight: 1,
          }),
          txt('La creatividad es la inteligencia divirtiéndose.', {
            left: 100,
            top: 330,
            width: 860,
            fontFamily: 'Playfair Display',
            fontSize: 80,
            fontWeight: 700,
            fill: '#2d2a32',
            lineHeight: 1.15,
          }),
          rect(100, 780, 120, 8, '#e07a5f'),
          txt('Tu nombre', {
            left: 100,
            top: 815,
            width: 600,
            fontFamily: 'Inter',
            fontSize: 40,
            fontWeight: 500,
            fill: '#6b6570',
          }),
        ],
      };
    },
  },
  {
    id: 'post-anuncio',
    cat: 'post',
    name: 'Anuncio con foto',
    build() {
      const W = 1080,
        H = 1080;
      return {
        width: W,
        height: H,
        background: '#ffffff',
        objects: [
          slot(0, 0, W, 680, { fill: '#d9dde3' }),
          rect(0, 680, W, 400, '#1d3557'),
          ...pill(80, 640, 270, 80, '#e63946', 'NOVEDAD', {
            fontFamily: 'Montserrat',
            fontSize: 38,
            fontWeight: 900,
            fill: '#ffffff',
          }),
          txt('Gran apertura este sábado', {
            left: 80,
            top: 760,
            width: 920,
            fontFamily: 'Montserrat',
            fontSize: 74,
            fontWeight: 900,
            fill: '#ffffff',
            lineHeight: 1.02,
          }),
          txt('Te esperamos desde las 10 h · Av. Siempreviva 742', {
            left: 80,
            top: 950,
            width: 920,
            fontFamily: 'Inter',
            fontSize: 34,
            fontWeight: 500,
            fill: '#a8dadc',
          }),
        ],
      };
    },
  },
  {
    id: 'post-lanzamiento',
    cat: 'post',
    name: 'Lanzamiento',
    build() {
      const W = 1080,
        H = 1080;
      return {
        width: W,
        height: H,
        background: '#ff8a65',
        objects: [
          bg(W, H, lin(0, 0, W, H, ['#ff5f6d', '#ffc371'])),
          deco(circle(120, 140, 220, '#ffffff', { opacity: 0.14 })),
          deco(circle(960, 940, 300, '#ffffff', { opacity: 0.14 })),
          deco(circle(900, 160, 70, '#ffffff', { opacity: 0.22 })),
          ctxt('¡YA DISPONIBLE!', W, 280, 960, {
            fontFamily: 'Poppins',
            fontSize: 120,
            fontWeight: 900,
            fill: '#ffffff',
            lineHeight: 1,
            shadow: shadow('rgba(120,20,40,0.35)', 24, 0, 8),
          }),
          ctxt('Nuestro nuevo producto llegó para quedarse', W, 600, 820, {
            fontFamily: 'Poppins',
            fontSize: 44,
            fontWeight: 400,
            fill: '#ffffff',
            lineHeight: 1.2,
          }),
          ...pill(330, 810, 420, 104, '#ffffff', 'Conocelo', {
            fontFamily: 'Poppins',
            fontSize: 46,
            fontWeight: 700,
            fill: '#ff5f6d',
          }),
        ],
      };
    },
  },
  {
    id: 'post-tips',
    cat: 'post',
    name: 'Tips',
    build() {
      const W = 1080,
        H = 1080;
      const items: [string, string][] = [
        ['Planificá el domingo', 'Anotá tus 3 prioridades'],
        ['Agrupá tareas', 'Mails y llamadas, en bloque'],
        ['Dejá espacios libres', 'Lo imprevisto siempre llega'],
      ];
      const objs: FabricObject[] = [
        txt('3 TIPS PARA', {
          left: 80,
          top: 80,
          width: 900,
          fontFamily: 'Montserrat',
          fontSize: 52,
          fontWeight: 900,
          fill: '#0b6e4f',
          charSpacing: 80,
        }),
        txt('Ordenar tu semana', {
          left: 80,
          top: 145,
          width: 920,
          fontFamily: 'Playfair Display',
          fontSize: 92,
          fontWeight: 900,
          fill: '#073b4c',
        }),
      ];
      items.forEach(([a, b], i) => {
        const y = 340 + i * 230;
        objs.push(
          rect(80, y, 920, 190, '#ffffff', {
            rx: 30,
            ry: 30,
            shadow: shadow('rgba(7,59,76,0.12)', 30, 0, 10),
          }),
          circle(180, y + 95, 56, '#0b6e4f'),
          txt(String(i + 1), {
            left: 124,
            top: y + 58,
            width: 112,
            textAlign: 'center',
            fontFamily: 'Montserrat',
            fontSize: 64,
            fontWeight: 900,
            fill: '#ffffff',
            lineHeight: 1,
          }),
          txt(a, {
            left: 280,
            top: y + 42,
            width: 680,
            fontFamily: 'Inter',
            fontSize: 46,
            fontWeight: 800,
            fill: '#073b4c',
          }),
          txt(b, {
            left: 280,
            top: y + 108,
            width: 680,
            fontFamily: 'Inter',
            fontSize: 34,
            fontWeight: 400,
            fill: '#4a6670',
          }),
        );
      });
      return { width: W, height: H, background: '#e3f2ee', objects: objs };
    },
  },
  {
    id: 'post-polaroid',
    cat: 'post',
    name: 'Recuerdo',
    build() {
      const W = 1080,
        H = 1080;
      return {
        width: W,
        height: H,
        background: '#cfe8ef',
        objects: [
          deco(circle(140, 960, 200, '#a9d6e5', { opacity: 0.7 })),
          deco(circle(960, 120, 160, '#f7d6e0', { opacity: 0.9 })),
          rect(150, 100, 780, 880, '#ffffff', { shadow: shadow('rgba(0,0,0,0.18)', 40, 0, 16) }),
          slot(190, 140, 700, 640, { fill: '#e7eef0' }),
          ctxt('Recuerdos del verano', W, 810, 700, {
            fontFamily: 'Caveat',
            fontSize: 96,
            fontWeight: 700,
            fill: '#2b2d42',
          }),
        ],
      };
    },
  },
];
