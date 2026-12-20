// Plantillas: Ofertas y promociones.
import { txt, ctxt, circle, poly, lin, bg, deco, slot, pill, shadow } from './helpers';
import type { TemplateDef } from './types';

export const PROMO: TemplateDef[] = [
  {
    id: 'promo-50',
    cat: 'promo',
    name: 'Oferta 50% OFF',
    build() {
      const W = 1080,
        H = 1080;
      return {
        width: W,
        height: H,
        background: '#e63946',
        objects: [
          deco(circle(540, 480, 360, '#ffd166')),
          deco(
            circle(540, 480, 390, 'rgba(0,0,0,0)', {
              stroke: '#ffd166',
              strokeWidth: 6,
              strokeDashArray: [18, 14],
            }),
          ),
          ctxt('50%', W, 270, 800, {
            fontFamily: 'Anton',
            fontSize: 260,
            fontWeight: 400,
            fill: '#e63946',
            lineHeight: 0.95,
          }),
          ctxt('OFF', W, 560, 600, {
            fontFamily: 'Anton',
            fontSize: 150,
            fontWeight: 400,
            fill: '#1d3557',
            charSpacing: 100,
          }),
          ctxt('En toda la tienda hasta el domingo', W, 925, 940, {
            fontFamily: 'Montserrat',
            fontSize: 46,
            fontWeight: 800,
            fill: '#ffffff',
          }),
        ],
      };
    },
  },
  {
    id: 'promo-flash',
    cat: 'promo',
    name: 'Venta flash',
    build() {
      const W = 1080,
        H = 1080;
      const stripes = (y: number) =>
        Array.from({ length: 12 }, (_, i) =>
          deco(
            poly(
              [
                [i * 120 - 60, y],
                [i * 120, y],
                [i * 120 - 60, y + 60],
                [i * 120 - 120, y + 60],
              ],
              '#ffd60a',
            ),
          ),
        );
      return {
        width: W,
        height: H,
        background: '#111111',
        objects: [
          ...stripes(60),
          ...stripes(960),
          deco(
            poly(
              [
                [600, 170],
                [470, 330],
                [545, 330],
                [490, 450],
                [630, 280],
                [550, 280],
              ],
              '#ffd60a',
            ),
          ),
          ctxt('VENTA FLASH', W, 480, 1000, {
            fontFamily: 'Bangers',
            fontSize: 180,
            fontWeight: 400,
            fill: '#ffd60a',
            charSpacing: 40,
          }),
          ctxt('Solo por 24 horas', W, 690, 900, {
            fontFamily: 'Montserrat',
            fontSize: 64,
            fontWeight: 800,
            fill: '#ffffff',
          }),
          ctxt('Descuentos de hasta 70%', W, 790, 900, {
            fontFamily: 'Inter',
            fontSize: 46,
            fontWeight: 500,
            fill: '#cccccc',
          }),
        ],
      };
    },
  },
  {
    id: 'promo-producto',
    cat: 'promo',
    name: 'Producto con precio',
    build() {
      const W = 1080,
        H = 1080;
      return {
        width: W,
        height: H,
        background: '#eef2ff',
        objects: [
          slot(60, 60, 600, 960, { r: 40, fill: '#dbe1fb' }),
          txt('NUEVO', {
            left: 710,
            top: 110,
            width: 320,
            fontFamily: 'Montserrat',
            fontSize: 40,
            fontWeight: 900,
            fill: '#4338ca',
            charSpacing: 200,
          }),
          txt('Zapatillas Urbanas', {
            left: 710,
            top: 175,
            width: 330,
            fontFamily: 'Poppins',
            fontSize: 56,
            fontWeight: 900,
            fill: '#111111',
            lineHeight: 1.05,
          }),
          txt('Cómodas, livianas y en 6 colores.', {
            left: 710,
            top: 340,
            width: 320,
            fontFamily: 'Inter',
            fontSize: 34,
            fontWeight: 400,
            fill: '#4b5563',
            lineHeight: 1.25,
          }),
          circle(870, 760, 150, '#4338ca'),
          txt('$49.999', {
            left: 730,
            top: 730,
            width: 280,
            textAlign: 'center',
            fontFamily: 'Poppins',
            fontSize: 54,
            fontWeight: 900,
            fill: '#ffffff',
            lineHeight: 1,
          }),
          txt('Envío gratis', {
            left: 710,
            top: 950,
            width: 320,
            textAlign: 'center',
            fontFamily: 'Inter',
            fontSize: 34,
            fontWeight: 700,
            fill: '#4338ca',
          }),
        ],
      };
    },
  },
  {
    id: 'promo-2x1',
    cat: 'promo',
    name: '2x1',
    build() {
      const W = 1080,
        H = 1080;
      return {
        width: W,
        height: H,
        background: '#1fb47a',
        objects: [
          bg(W, H, lin(0, 0, W, H, ['#11998e', '#38ef7d'])),
          deco(circle(540, 470, 330, '#ffffff', { opacity: 0.15 })),
          ctxt('2x1', W, 190, 900, {
            fontFamily: 'Anton',
            fontSize: 400,
            fontWeight: 400,
            fill: '#ffffff',
            lineHeight: 1,
            shadow: shadow('rgba(0,60,40,0.3)', 30, 0, 12),
          }),
          ctxt('en todos los helados', W, 660, 900, {
            fontFamily: 'Pacifico',
            fontSize: 76,
            fontWeight: 400,
            fill: '#ffffff',
          }),
          ...pill(290, 860, 500, 100, '#ffffff', 'Martes y jueves', {
            fontFamily: 'Montserrat',
            fontSize: 44,
            fontWeight: 800,
            fill: '#0b6e4f',
          }),
        ],
      };
    },
  },
];
