// Plantillas: Historias (1080 × 1920).
import { txt, ctxt, rect, poly, lin, bg, deco, slot, pill, shadow } from './helpers';
import type { TemplateDef } from './types';

export const STORY: TemplateDef[] = [
  {
    id: 'story-nuevo',
    cat: 'story',
    name: 'Nuevo post',
    build() {
      const W = 1080,
        H = 1920;
      return {
        width: W,
        height: H,
        background: '#5b21b6',
        objects: [
          bg(W, H, lin(0, 0, 0, H, ['#8e2de2', '#4a00e0'])),
          ctxt('NUEVO POST', W, 210, 1000, {
            fontFamily: 'Bebas Neue',
            fontSize: 230,
            fontWeight: 400,
            fill: '#ffffff',
          }),
          rect(120, 500, 840, 840, '#ffffff', { rx: 56, ry: 56 }),
          slot(150, 530, 780, 780, { r: 40, fill: '#e9ddff' }),
          ctxt('Tocá el enlace para verlo', W, 1440, 900, {
            fontFamily: 'Outfit',
            fontSize: 60,
            fontWeight: 600,
            fill: '#ffffff',
          }),
          poly(
            [
              [480, 1580],
              [600, 1580],
              [540, 1660],
            ],
            '#ffffff',
          ),
        ],
      };
    },
  },
  {
    id: 'story-preguntas',
    cat: 'story',
    name: 'Preguntas',
    build() {
      const W = 1080,
        H = 1920;
      return {
        width: W,
        height: H,
        background: '#f5576c',
        objects: [
          bg(W, H, lin(0, 0, W, H, ['#f093fb', '#f5576c'])),
          ctxt('¿?', W, 250, 800, {
            fontFamily: 'Bangers',
            fontSize: 300,
            fontWeight: 400,
            fill: '#ffffff',
            shadow: shadow('rgba(0,0,0,0.15)', 0, 10, 10),
          }),
          rect(100, 620, 880, 580, '#ffffff', {
            rx: 50,
            ry: 50,
            shadow: shadow('rgba(80,0,40,0.25)', 50, 0, 20),
          }),
          ctxt('Preguntame lo que quieras', W, 700, 760, {
            fontFamily: 'Poppins',
            fontSize: 80,
            fontWeight: 900,
            fill: '#222222',
            lineHeight: 1.05,
          }),
          rect(160, 980, 760, 170, '#f1f1f4', { rx: 30, ry: 30 }),
          txt('Escribí tu pregunta…', {
            left: 210,
            top: 1040,
            width: 660,
            fontFamily: 'Poppins',
            fontSize: 44,
            fontWeight: 400,
            fill: '#9a9aa5',
          }),
          ctxt('Respondo todas a la noche', W, 1330, 900, {
            fontFamily: 'Caveat',
            fontSize: 80,
            fontWeight: 700,
            fill: '#ffffff',
          }),
        ],
      };
    },
  },
  {
    id: 'story-promo',
    cat: 'story',
    name: 'Promo',
    build() {
      const W = 1080,
        H = 1920;
      return {
        width: W,
        height: H,
        background: '#111111',
        objects: [
          deco(
            poly(
              [
                [0, 0],
                [420, 0],
                [0, 420],
              ],
              '#c6ff00',
            ),
          ),
          deco(
            poly(
              [
                [1080, 1920],
                [660, 1920],
                [1080, 1500],
              ],
              '#c6ff00',
            ),
          ),
          ctxt('HASTA', W, 360, 900, {
            fontFamily: 'Montserrat',
            fontSize: 96,
            fontWeight: 900,
            fill: '#ffffff',
            charSpacing: 200,
          }),
          ctxt('40%', W, 500, 1000, {
            fontFamily: 'Anton',
            fontSize: 420,
            fontWeight: 400,
            fill: '#c6ff00',
            lineHeight: 0.95,
          }),
          ctxt('OFF', W, 930, 900, { fontFamily: 'Anton', fontSize: 230, fontWeight: 400, fill: '#ffffff' }),
          ctxt('En toda la tienda · Solo este finde', W, 1250, 860, {
            fontFamily: 'Inter',
            fontSize: 52,
            fontWeight: 600,
            fill: '#dddddd',
          }),
          ...pill(260, 1420, 560, 128, '#c6ff00', 'COMPRÁ AHORA', {
            fontFamily: 'Montserrat',
            fontSize: 50,
            fontWeight: 900,
            fill: '#111111',
          }),
        ],
      };
    },
  },
  {
    id: 'story-viaje',
    cat: 'story',
    name: 'Viaje',
    build() {
      const W = 1080,
        H = 1920;
      return {
        width: W,
        height: H,
        background: '#33505f',
        objects: [
          slot(0, 0, W, H, { fill: 'rgba(255,255,255,0.08)' }),
          deco(rect(0, 1000, W, 920, lin(0, 0, 0, 920, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.75)']))),
          rect(80, 130, 470, 90, 'rgba(0,0,0,0)', {
            stroke: '#ffffff',
            strokeWidth: 4,
            rx: 45,
            ry: 45,
            evented: false,
            selectable: false,
          }),
          txt('DIARIO DE VIAJE', {
            left: 80,
            top: 155,
            width: 474,
            textAlign: 'center',
            fontFamily: 'Montserrat',
            fontSize: 38,
            fontWeight: 700,
            fill: '#ffffff',
            charSpacing: 150,
          }),
          txt('Escapada\nde finde', {
            left: 80,
            top: 1150,
            width: 920,
            fontFamily: 'Pacifico',
            fontSize: 130,
            fontWeight: 400,
            fill: '#ffffff',
            lineHeight: 1.25,
          }),
          txt('MENDOZA · ARGENTINA', {
            left: 84,
            top: 1640,
            width: 920,
            fontFamily: 'Montserrat',
            fontSize: 48,
            fontWeight: 700,
            fill: '#ffd166',
            charSpacing: 250,
          }),
        ],
      };
    },
  },
];
