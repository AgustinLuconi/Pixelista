// Plantillas: Miniaturas de YouTube (1280 × 720).
import { txt, ctxt, rect, circle, poly, lin, bg, deco, slot, pill, shadow } from './helpers';
import type { TemplateDef } from './types';

export const YOUTUBE: TemplateDef[] = [
  {
    id: 'yt-gamer',
    cat: 'youtube',
    name: 'Gamer neón',
    build() {
      const W = 1280,
        H = 720;
      return {
        width: W,
        height: H,
        background: '#12072b',
        objects: [
          bg(W, H, lin(0, 0, W, H, ['#1a0b3d', '#4b0f8a', '#0b0620'])),
          deco(circle(1000, 360, 330, '#ff2bd6', { opacity: 0.28 })),
          deco(
            poly(
              [
                [640, 720],
                [760, 0],
                [800, 0],
                [680, 720],
              ],
              '#00f0ff',
              { opacity: 0.5 },
            ),
          ),
          slot(720, 60, 500, 600, { r: 32 }),
          ...pill(60, 70, 230, 66, '#ff2e63', 'NUEVO', {
            fontFamily: 'Bangers',
            fontSize: 52,
            fontWeight: 400,
            fill: '#ffffff',
            charSpacing: 60,
          }),
          txt('TU TÍTULO ACÁ', {
            left: 60,
            top: 175,
            width: 620,
            fontFamily: 'Bangers',
            fontSize: 150,
            fontWeight: 400,
            fill: '#ffffff',
            lineHeight: 0.92,
            charSpacing: 20,
            shadow: shadow('#00f0ff', 0, 7, 7),
          }),
          txt('Episodio 1 · Temporada nueva', {
            left: 64,
            top: 540,
            width: 620,
            fontFamily: 'Outfit',
            fontSize: 40,
            fontWeight: 600,
            fill: '#b9f3ff',
          }),
        ],
      };
    },
  },
  {
    id: 'yt-tutorial',
    cat: 'youtube',
    name: 'Tutorial',
    build() {
      const W = 1280,
        H = 720;
      return {
        width: W,
        height: H,
        background: '#ffd60a',
        objects: [
          slot(0, 0, 560, 720, { fill: 'rgba(0,0,0,0.14)' }),
          deco(
            poly(
              [
                [520, 0],
                [610, 0],
                [560, 720],
                [470, 720],
              ],
              '#111111',
            ),
          ),
          txt('CÓMO HACERLO EN 5 PASOS', {
            left: 630,
            top: 95,
            width: 600,
            fontFamily: 'Anton',
            fontSize: 118,
            fontWeight: 400,
            fill: '#111111',
            lineHeight: 0.98,
          }),
          ...pill(630, 560, 400, 84, '#e63946', 'FÁCIL Y RÁPIDO', {
            fontFamily: 'Montserrat',
            fontSize: 38,
            fontWeight: 900,
            fill: '#ffffff',
          }),
        ],
      };
    },
  },
  {
    id: 'yt-vlog',
    cat: 'youtube',
    name: 'Vlog',
    build() {
      const W = 1280,
        H = 720;
      return {
        width: W,
        height: H,
        background: '#23384a',
        objects: [
          slot(0, 0, W, H, { fill: 'rgba(255,255,255,0.08)' }),
          deco(rect(0, 300, W, 420, lin(0, 0, 0, 420, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.78)']))),
          ...pill(60, 50, 290, 64, '#ffffff', 'NUEVO VIDEO', {
            fontFamily: 'Montserrat',
            fontSize: 30,
            fontWeight: 900,
            fill: '#23384a',
          }),
          txt('vlog', {
            left: 66,
            top: 345,
            width: 400,
            fontFamily: 'Pacifico',
            fontSize: 96,
            fontWeight: 400,
            fill: '#ffd166',
            angle: -6,
          }),
          txt('MI DÍA EN LA CIUDAD', {
            left: 66,
            top: 500,
            width: 1150,
            fontFamily: 'Bebas Neue',
            fontSize: 168,
            fontWeight: 400,
            fill: '#ffffff',
            lineHeight: 0.9,
          }),
        ],
      };
    },
  },
  {
    id: 'yt-top10',
    cat: 'youtube',
    name: 'Top 10',
    build() {
      const W = 1280,
        H = 720;
      return {
        width: W,
        height: H,
        background: '#111111',
        objects: [
          deco(
            poly(
              [
                [760, 0],
                [1280, 0],
                [1280, 720],
                [640, 720],
              ],
              '#e10600',
            ),
          ),
          circle(1000, 360, 268, '#ffd60a'),
          slot(750, 110, 500, 500, { r: 250, fill: '#ffeb85' }),
          txt('TOP', {
            left: 60,
            top: 30,
            width: 400,
            fontFamily: 'Anton',
            fontSize: 150,
            fontWeight: 400,
            fill: '#ffffff',
          }),
          txt('10', {
            left: 50,
            top: 195,
            width: 560,
            fontFamily: 'Anton',
            fontSize: 340,
            fontWeight: 400,
            fill: '#ffd60a',
            lineHeight: 0.9,
          }),
          txt('COSAS QUE NO SABÍAS', {
            left: 60,
            top: 560,
            width: 600,
            fontFamily: 'Montserrat',
            fontSize: 50,
            fontWeight: 900,
            fill: '#ffffff',
          }),
        ],
      };
    },
  },
  {
    id: 'yt-podcast',
    cat: 'youtube',
    name: 'Podcast',
    build() {
      const W = 1280,
        H = 720;
      return {
        width: W,
        height: H,
        background: '#0f172a',
        objects: [
          bg(W, H, lin(0, 0, W, H, ['#0f172a', '#1e293b'])),
          circle(230, 360, 172, '#38bdf8'),
          slot(70, 200, 320, 320, { r: 160, fill: '#334155' }),
          circle(1050, 360, 172, '#fbbf24'),
          slot(890, 200, 320, 320, { r: 160, fill: '#334155' }),
          ctxt('EPISODIO 12', W, 170, 440, {
            fontFamily: 'Montserrat',
            fontSize: 32,
            fontWeight: 700,
            fill: '#38bdf8',
            charSpacing: 250,
          }),
          ctxt('LA CHARLA', W, 230, 460, {
            fontFamily: 'Anton',
            fontSize: 120,
            fontWeight: 400,
            fill: '#ffffff',
            lineHeight: 0.95,
          }),
          ctxt('con invitado especial', W, 470, 460, {
            fontFamily: 'Caveat',
            fontSize: 60,
            fontWeight: 700,
            fill: '#fbbf24',
          }),
        ],
      };
    },
  },
];
