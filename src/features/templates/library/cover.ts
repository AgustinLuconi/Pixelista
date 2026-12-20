// Plantillas: Portadas y banners.
import { txt, ctxt, circle, poly, lin, bg, deco, slot, shadow } from './helpers';
import type { TemplateDef } from './types';

export const COVER: TemplateDef[] = [
  {
    id: 'cover-fb',
    cat: 'cover',
    name: 'Portada de Facebook',
    build() {
      const W = 851,
        H = 315;
      return {
        width: W,
        height: H,
        background: '#1b3a4b',
        objects: [
          bg(W, H, lin(0, 0, W, H, ['#0f2027', '#203a43', '#2c5364'])),
          deco(circle(760, 60, 150, '#4fd1c5', { opacity: 0.25 })),
          deco(circle(820, 280, 90, '#f6ad55', { opacity: 0.35 })),
          txt('TU MARCA', {
            left: 300,
            top: 88,
            width: 480,
            fontFamily: 'Montserrat',
            fontSize: 70,
            fontWeight: 900,
            fill: '#ffffff',
            charSpacing: 60,
          }),
          txt('Diseño · Fotografía · Contenido', {
            left: 302,
            top: 178,
            width: 480,
            fontFamily: 'Inter',
            fontSize: 26,
            fontWeight: 500,
            fill: '#9ad1d4',
          }),
        ],
      };
    },
  },
  {
    id: 'cover-yt',
    cat: 'cover',
    name: 'Banner de YouTube',
    build() {
      const W = 2560,
        H = 1440;
      return {
        width: W,
        height: H,
        background: '#e8364f',
        objects: [
          bg(W, H, lin(0, 0, W, H, ['#ff512f', '#dd2476'])),
          deco(circle(260, 240, 420, '#ffffff', { opacity: 0.1 })),
          deco(circle(2340, 1240, 520, '#ffffff', { opacity: 0.1 })),
          deco(circle(2240, 260, 140, '#ffd166', { opacity: 0.8 })),
          deco(circle(330, 1200, 100, '#ffd166', { opacity: 0.8 })),
          ctxt('NOMBRE DEL CANAL', W, 545, 1500, {
            fontFamily: 'Bebas Neue',
            fontSize: 240,
            fontWeight: 400,
            fill: '#ffffff',
            shadow: shadow('rgba(80,0,30,0.3)', 30, 0, 10),
          }),
          ctxt('Videos nuevos todos los jueves', W, 800, 1400, {
            fontFamily: 'Outfit',
            fontSize: 76,
            fontWeight: 600,
            fill: '#ffffff',
          }),
        ],
      };
    },
  },
  {
    id: 'cover-x',
    cat: 'cover',
    name: 'Encabezado de X',
    build() {
      const W = 1500,
        H = 500;
      return {
        width: W,
        height: H,
        background: '#fdf0d5',
        objects: [
          slot(1000, 0, 500, 500, { fill: '#ead7b5' }),
          deco(
            poly(
              [
                [940, 0],
                [1040, 0],
                [980, 500],
                [880, 500],
              ],
              '#c1121f',
            ),
          ),
          txt('Hola, soy\nTu Nombre', {
            left: 80,
            top: 70,
            width: 800,
            fontFamily: 'Playfair Display',
            fontSize: 84,
            fontWeight: 900,
            fill: '#003049',
            lineHeight: 1.05,
          }),
          txt('Ilustradora · Buenos Aires', {
            left: 82,
            top: 300,
            width: 760,
            fontFamily: 'Inter',
            fontSize: 38,
            fontWeight: 600,
            fill: '#c1121f',
          }),
        ],
      };
    },
  },
];
