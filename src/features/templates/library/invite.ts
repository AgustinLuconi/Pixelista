// Plantillas: Invitaciones (1080 × 1350).
import { ctxt, rect, circle, poly, lin, bg, deco, slot } from './helpers';
import type { TemplateDef } from './types';

export const INVITE: TemplateDef[] = [
  {
    id: 'inv-cumple',
    cat: 'invite',
    name: 'Cumpleaños',
    build() {
      const W = 1080,
        H = 1350;
      const colors = ['#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff'];
      const dots: [number, number, number][] = [
        [90, 90, 26],
        [220, 60, 14],
        [980, 110, 30],
        [860, 50, 16],
        [60, 420, 18],
        [1020, 460, 22],
        [70, 900, 24],
        [1010, 880, 16],
        [150, 1270, 30],
        [950, 1260, 26],
        [540, 1300, 14],
        [320, 140, 12],
        [760, 130, 12],
      ];
      return {
        width: W,
        height: H,
        background: '#fff4e6',
        objects: [
          ...dots.map(([x, y, r], i) => deco(circle(x, y, r, colors[i % 4] ?? '#ff6b6b'))),
          deco(
            poly(
              [
                [300, 1200],
                [340, 1260],
                [270, 1250],
              ],
              '#4d96ff',
            ),
          ),
          deco(
            poly(
              [
                [800, 1180],
                [850, 1220],
                [790, 1240],
              ],
              '#ff6b6b',
            ),
          ),
          ctxt('¡Feliz cumple!', W, 170, 980, {
            fontFamily: 'Lobster',
            fontSize: 150,
            fontWeight: 400,
            fill: '#ff6b6b',
          }),
          ctxt('Te invito a festejar mis', W, 400, 900, {
            fontFamily: 'Poppins',
            fontSize: 46,
            fontWeight: 400,
            fill: '#444444',
          }),
          ctxt('30', W, 450, 600, {
            fontFamily: 'Bangers',
            fontSize: 340,
            fontWeight: 400,
            fill: '#4d96ff',
            lineHeight: 1,
          }),
          ctxt('Sábado 14 de marzo · 21 h', W, 860, 940, {
            fontFamily: 'Poppins',
            fontSize: 50,
            fontWeight: 700,
            fill: '#222222',
          }),
          ctxt('Salón Las Palmas, Av. Corrientes 1234', W, 935, 900, {
            fontFamily: 'Poppins',
            fontSize: 38,
            fontWeight: 400,
            fill: '#555555',
          }),
          ctxt('¡Confirmá tu asistencia!', W, 1080, 900, {
            fontFamily: 'Caveat',
            fontSize: 66,
            fontWeight: 700,
            fill: '#ff6b6b',
          }),
        ],
      };
    },
  },
  {
    id: 'inv-boda',
    cat: 'invite',
    name: 'Guardá la fecha',
    build() {
      const W = 1080,
        H = 1350;
      return {
        width: W,
        height: H,
        background: '#f7f3ee',
        objects: [
          deco(rect(50, 50, 980, 1250, 'rgba(0,0,0,0)', { stroke: '#b08d57', strokeWidth: 4 })),
          deco(rect(70, 70, 940, 1210, 'rgba(0,0,0,0)', { stroke: '#d8c3a0', strokeWidth: 2 })),
          circle(540, 340, 212, '#d8c3a0'),
          slot(340, 140, 400, 400, { r: 200, fill: '#ebe2d6' }),
          ctxt('Guardá la fecha', W, 600, 900, {
            fontFamily: 'Playfair Display',
            fontSize: 74,
            fontWeight: 400,
            fontStyle: 'italic',
            fill: '#b08d57',
          }),
          ctxt('Ana & Martín', W, 710, 960, {
            fontFamily: 'Playfair Display',
            fontSize: 120,
            fontWeight: 900,
            fill: '#3a3a3a',
          }),
          ctxt('12 · 10 · 2027', W, 890, 900, {
            fontFamily: 'Montserrat',
            fontSize: 56,
            fontWeight: 400,
            fill: '#3a3a3a',
            charSpacing: 200,
          }),
          ctxt('Estancia La Candelaria · Lobos', W, 990, 900, {
            fontFamily: 'Inter',
            fontSize: 38,
            fontWeight: 400,
            fill: '#777777',
          }),
          ctxt('Invitación formal a continuación', W, 1110, 900, {
            fontFamily: 'Caveat',
            fontSize: 50,
            fontWeight: 700,
            fill: '#b08d57',
          }),
        ],
      };
    },
  },
  {
    id: 'inv-infantil',
    cat: 'invite',
    name: 'Fiesta infantil',
    build() {
      const W = 1080,
        H = 1350;
      const cloud = (x: number, y: number, s: number) => [
        deco(circle(x, y, 60 * s, '#ffffff')),
        deco(circle(x + 70 * s, y - 25 * s, 75 * s, '#ffffff')),
        deco(circle(x + 150 * s, y, 60 * s, '#ffffff')),
        deco(rect(x, y, 150 * s, 60 * s, '#ffffff')),
      ];
      return {
        width: W,
        height: H,
        background: '#b3d7fd',
        objects: [
          bg(W, H, lin(0, 0, 0, H, ['#a1c4fd', '#c2e9fb'])),
          ...cloud(80, 140, 1),
          ...cloud(800, 110, 0.8),
          ...cloud(860, 1180, 0.9),
          ...cloud(60, 1220, 0.7),
          ctxt('¡Vení a mi fiesta!', W, 210, 1000, {
            fontFamily: 'Bangers',
            fontSize: 130,
            fontWeight: 400,
            fill: '#ff7b00',
            stroke: '#ffffff',
            strokeWidth: 14,
            strokeLineJoin: 'round',
            paintFirst: 'stroke',
            charSpacing: 30,
          }),
          circle(540, 610, 192, '#ff7b00'),
          slot(365, 435, 350, 350, { r: 175, fill: '#ffe1c2' }),
          ctxt('Juli cumple 6', W, 830, 960, {
            fontFamily: 'Righteous',
            fontSize: 104,
            fontWeight: 400,
            fill: '#3a0ca3',
          }),
          ctxt('Domingo 8 de junio · 16 h\nPelotero Saltarín', W, 970, 820, {
            fontFamily: 'Poppins',
            fontSize: 44,
            fontWeight: 600,
            fill: '#3a0ca3',
            lineHeight: 1.25,
          }),
        ],
      };
    },
  },
];
