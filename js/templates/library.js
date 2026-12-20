// Plantillas originales de Pixelista. Cada una es una función que devuelve
// { width, height, background, objects } con objetos Fabric nuevos (formas, degradados y texto).
// Los huecos para fotos son rects con erRole 'image-slot' (ver photofit.js).
import { uid } from '../core/util.js';

const F = () => window.fabric;

// ---------- piezas ----------
/** Texto editable. */
const txt = (text, o = {}) => new (F().Textbox)(text, {
  left: 0, top: 0, width: 600, fontFamily: 'Inter', fontSize: 48, fontWeight: 700, fill: '#111111',
  textAlign: 'left', lineHeight: 1.05, ...o,
});
/** Texto centrado horizontalmente en un ancho W. */
const ctxt = (text, W, top, width, o = {}) => txt(text, { left: (W - width) / 2, top, width, textAlign: 'center', ...o });
const rect = (left, top, width, height, fill, o = {}) => new (F().Rect)({ left, top, width, height, fill, strokeWidth: 0, ...o });
const circle = (cx, cy, r, fill, o = {}) => new (F().Circle)({ left: cx - r, top: cy - r, radius: r, fill, strokeWidth: 0, ...o });
const poly = (points, fill, o = {}) => new (F().Polygon)(points.map(([x, y]) => ({ x, y })), { fill, strokeWidth: 0, ...o });
/** Degradado lineal en px relativos a la caja del objeto. */
const lin = (x1, y1, x2, y2, colors) => new (F().Gradient)({
  type: 'linear', gradientUnits: 'pixels', coords: { x1, y1, x2, y2 },
  colorStops: colors.map((c, i) => ({ offset: i / (colors.length - 1), color: c })),
});
/** Fondo bloqueado (para degradados: el color de fondo del lienzo solo admite colores lisos). */
const bg = (W, H, fill) => rect(0, 0, W, H, fill, { selectable: false, evented: false, erRole: 'background' });
/** Decoración que no debe robar clics (por ejemplo, sombras sobre una foto). */
const deco = o => { o.set({ selectable: false, evented: false }); return o; };
/** Hueco para foto. r: radio de las esquinas (para un círculo, la mitad del lado). */
const slot = (left, top, width, height, { r = 0, fill = 'rgba(255,255,255,0.18)' } = {}) =>
  rect(left, top, width, height, fill, { rx: r, ry: r, id: uid('slot'), erRole: 'image-slot', erData: { slot: true } });
/** Píldora con texto centrado. */
function pill(left, top, width, height, fill, text, textOpts) {
  const fs = textOpts.fontSize || 36;
  return [
    rect(left, top, width, height, fill, { rx: height / 2, ry: height / 2 }),
    txt(text, { left, top: top + (height - fs * 1.13) / 2, width, textAlign: 'center', lineHeight: 1, ...textOpts }),
  ];
}
const shadow = (color, blur, x = 0, y = 0) => new (F().Shadow)({ color, blur, offsetX: x, offsetY: y });

// ---------- plantillas ----------
export const CATEGORIES = [
  ['all', 'Todas'], ['youtube', 'YouTube'], ['post', 'Posts'], ['story', 'Historias'],
  ['cover', 'Portadas'], ['invite', 'Invitaciones'], ['promo', 'Ofertas'],
];

export const TEMPLATES = [
  // ===== Miniaturas de YouTube (1280 × 720) =====
  { id: 'yt-gamer', cat: 'youtube', name: 'Gamer neón', build() {
    const W = 1280, H = 720;
    return { width: W, height: H, background: '#12072b', objects: [
      bg(W, H, lin(0, 0, W, H, ['#1a0b3d', '#4b0f8a', '#0b0620'])),
      deco(circle(1000, 360, 330, '#ff2bd6', { opacity: 0.28 })),
      deco(poly([[640, 720], [760, 0], [800, 0], [680, 720]], '#00f0ff', { opacity: 0.5 })),
      slot(720, 60, 500, 600, { r: 32 }),
      ...pill(60, 70, 230, 66, '#ff2e63', 'NUEVO', { fontFamily: 'Bangers', fontSize: 52, fontWeight: 400, fill: '#ffffff', charSpacing: 60 }),
      txt('TU TÍTULO ACÁ', { left: 60, top: 175, width: 620, fontFamily: 'Bangers', fontSize: 150, fontWeight: 400, fill: '#ffffff', lineHeight: 0.92, charSpacing: 20, shadow: shadow('#00f0ff', 0, 7, 7) }),
      txt('Episodio 1 · Temporada nueva', { left: 64, top: 540, width: 620, fontFamily: 'Outfit', fontSize: 40, fontWeight: 600, fill: '#b9f3ff' }),
    ] };
  } },
  { id: 'yt-tutorial', cat: 'youtube', name: 'Tutorial', build() {
    const W = 1280, H = 720;
    return { width: W, height: H, background: '#ffd60a', objects: [
      slot(0, 0, 560, 720, { fill: 'rgba(0,0,0,0.14)' }),
      deco(poly([[520, 0], [610, 0], [560, 720], [470, 720]], '#111111')),
      txt('CÓMO HACERLO EN 5 PASOS', { left: 630, top: 95, width: 600, fontFamily: 'Anton', fontSize: 118, fontWeight: 400, fill: '#111111', lineHeight: 0.98 }),
      ...pill(630, 560, 400, 84, '#e63946', 'FÁCIL Y RÁPIDO', { fontFamily: 'Montserrat', fontSize: 38, fontWeight: 900, fill: '#ffffff' }),
    ] };
  } },
  { id: 'yt-vlog', cat: 'youtube', name: 'Vlog', build() {
    const W = 1280, H = 720;
    return { width: W, height: H, background: '#23384a', objects: [
      slot(0, 0, W, H, { fill: 'rgba(255,255,255,0.08)' }),
      deco(rect(0, 300, W, 420, lin(0, 0, 0, 420, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.78)']))),
      ...pill(60, 50, 290, 64, '#ffffff', 'NUEVO VIDEO', { fontFamily: 'Montserrat', fontSize: 30, fontWeight: 900, fill: '#23384a' }),
      txt('vlog', { left: 66, top: 345, width: 400, fontFamily: 'Pacifico', fontSize: 96, fontWeight: 400, fill: '#ffd166', angle: -6 }),
      txt('MI DÍA EN LA CIUDAD', { left: 66, top: 500, width: 1150, fontFamily: 'Bebas Neue', fontSize: 168, fontWeight: 400, fill: '#ffffff', lineHeight: 0.9 }),
    ] };
  } },
  { id: 'yt-top10', cat: 'youtube', name: 'Top 10', build() {
    const W = 1280, H = 720;
    return { width: W, height: H, background: '#111111', objects: [
      deco(poly([[760, 0], [1280, 0], [1280, 720], [640, 720]], '#e10600')),
      circle(1000, 360, 268, '#ffd60a'),
      slot(750, 110, 500, 500, { r: 250, fill: '#ffeb85' }),
      txt('TOP', { left: 60, top: 30, width: 400, fontFamily: 'Anton', fontSize: 150, fontWeight: 400, fill: '#ffffff' }),
      txt('10', { left: 50, top: 195, width: 560, fontFamily: 'Anton', fontSize: 340, fontWeight: 400, fill: '#ffd60a', lineHeight: 0.9 }),
      txt('COSAS QUE NO SABÍAS', { left: 60, top: 560, width: 600, fontFamily: 'Montserrat', fontSize: 50, fontWeight: 900, fill: '#ffffff' }),
    ] };
  } },
  { id: 'yt-podcast', cat: 'youtube', name: 'Podcast', build() {
    const W = 1280, H = 720;
    return { width: W, height: H, background: '#0f172a', objects: [
      bg(W, H, lin(0, 0, W, H, ['#0f172a', '#1e293b'])),
      circle(230, 360, 172, '#38bdf8'),
      slot(70, 200, 320, 320, { r: 160, fill: '#334155' }),
      circle(1050, 360, 172, '#fbbf24'),
      slot(890, 200, 320, 320, { r: 160, fill: '#334155' }),
      ctxt('EPISODIO 12', W, 170, 440, { fontFamily: 'Montserrat', fontSize: 32, fontWeight: 700, fill: '#38bdf8', charSpacing: 250 }),
      ctxt('LA CHARLA', W, 230, 460, { fontFamily: 'Anton', fontSize: 120, fontWeight: 400, fill: '#ffffff', lineHeight: 0.95 }),
      ctxt('con invitado especial', W, 470, 460, { fontFamily: 'Caveat', fontSize: 60, fontWeight: 700, fill: '#fbbf24' }),
    ] };
  } },

  // ===== Posts cuadrados (1080 × 1080) =====
  { id: 'post-frase', cat: 'post', name: 'Frase', build() {
    const W = 1080, H = 1080;
    return { width: W, height: H, background: '#f6efe6', objects: [
      deco(circle(1010, 1010, 230, '#f2cc8f')),
      txt('“', { left: 90, top: 30, width: 300, fontFamily: 'Playfair Display', fontSize: 320, fontWeight: 900, fill: '#e07a5f', lineHeight: 1 }),
      txt('La creatividad es la inteligencia divirtiéndose.', { left: 100, top: 330, width: 860, fontFamily: 'Playfair Display', fontSize: 80, fontWeight: 700, fill: '#2d2a32', lineHeight: 1.15 }),
      rect(100, 780, 120, 8, '#e07a5f'),
      txt('Tu nombre', { left: 100, top: 815, width: 600, fontFamily: 'Inter', fontSize: 40, fontWeight: 500, fill: '#6b6570' }),
    ] };
  } },
  { id: 'post-anuncio', cat: 'post', name: 'Anuncio con foto', build() {
    const W = 1080, H = 1080;
    return { width: W, height: H, background: '#ffffff', objects: [
      slot(0, 0, W, 680, { fill: '#d9dde3' }),
      rect(0, 680, W, 400, '#1d3557'),
      ...pill(80, 640, 270, 80, '#e63946', 'NOVEDAD', { fontFamily: 'Montserrat', fontSize: 38, fontWeight: 900, fill: '#ffffff' }),
      txt('Gran apertura este sábado', { left: 80, top: 760, width: 920, fontFamily: 'Montserrat', fontSize: 74, fontWeight: 900, fill: '#ffffff', lineHeight: 1.02 }),
      txt('Te esperamos desde las 10 h · Av. Siempreviva 742', { left: 80, top: 950, width: 920, fontFamily: 'Inter', fontSize: 34, fontWeight: 500, fill: '#a8dadc' }),
    ] };
  } },
  { id: 'post-lanzamiento', cat: 'post', name: 'Lanzamiento', build() {
    const W = 1080, H = 1080;
    return { width: W, height: H, background: '#ff8a65', objects: [
      bg(W, H, lin(0, 0, W, H, ['#ff5f6d', '#ffc371'])),
      deco(circle(120, 140, 220, '#ffffff', { opacity: 0.14 })),
      deco(circle(960, 940, 300, '#ffffff', { opacity: 0.14 })),
      deco(circle(900, 160, 70, '#ffffff', { opacity: 0.22 })),
      ctxt('¡YA DISPONIBLE!', W, 280, 960, { fontFamily: 'Poppins', fontSize: 120, fontWeight: 900, fill: '#ffffff', lineHeight: 1, shadow: shadow('rgba(120,20,40,0.35)', 24, 0, 8) }),
      ctxt('Nuestro nuevo producto llegó para quedarse', W, 600, 820, { fontFamily: 'Poppins', fontSize: 44, fontWeight: 400, fill: '#ffffff', lineHeight: 1.2 }),
      ...pill(330, 810, 420, 104, '#ffffff', 'Conocelo', { fontFamily: 'Poppins', fontSize: 46, fontWeight: 700, fill: '#ff5f6d' }),
    ] };
  } },
  { id: 'post-tips', cat: 'post', name: 'Tips', build() {
    const W = 1080, H = 1080;
    const items = [['Planificá el domingo', 'Anotá tus 3 prioridades'], ['Agrupá tareas', 'Mails y llamadas, en bloque'], ['Dejá espacios libres', 'Lo imprevisto siempre llega']];
    const objs = [
      txt('3 TIPS PARA', { left: 80, top: 80, width: 900, fontFamily: 'Montserrat', fontSize: 52, fontWeight: 900, fill: '#0b6e4f', charSpacing: 80 }),
      txt('Ordenar tu semana', { left: 80, top: 145, width: 920, fontFamily: 'Playfair Display', fontSize: 92, fontWeight: 900, fill: '#073b4c' }),
    ];
    items.forEach(([a, b], i) => {
      const y = 340 + i * 230;
      objs.push(
        rect(80, y, 920, 190, '#ffffff', { rx: 30, ry: 30, shadow: shadow('rgba(7,59,76,0.12)', 30, 0, 10) }),
        circle(180, y + 95, 56, '#0b6e4f'),
        txt(String(i + 1), { left: 124, top: y + 58, width: 112, textAlign: 'center', fontFamily: 'Montserrat', fontSize: 64, fontWeight: 900, fill: '#ffffff', lineHeight: 1 }),
        txt(a, { left: 280, top: y + 42, width: 680, fontFamily: 'Inter', fontSize: 46, fontWeight: 800, fill: '#073b4c' }),
        txt(b, { left: 280, top: y + 108, width: 680, fontFamily: 'Inter', fontSize: 34, fontWeight: 400, fill: '#4a6670' }),
      );
    });
    return { width: W, height: H, background: '#e3f2ee', objects: objs };
  } },
  { id: 'post-polaroid', cat: 'post', name: 'Recuerdo', build() {
    const W = 1080, H = 1080;
    return { width: W, height: H, background: '#cfe8ef', objects: [
      deco(circle(140, 960, 200, '#a9d6e5', { opacity: 0.7 })),
      deco(circle(960, 120, 160, '#f7d6e0', { opacity: 0.9 })),
      rect(150, 100, 780, 880, '#ffffff', { shadow: shadow('rgba(0,0,0,0.18)', 40, 0, 16) }),
      slot(190, 140, 700, 640, { fill: '#e7eef0' }),
      ctxt('Recuerdos del verano', W, 810, 700, { fontFamily: 'Caveat', fontSize: 96, fontWeight: 700, fill: '#2b2d42' }),
    ] };
  } },

  // ===== Historias (1080 × 1920) =====
  { id: 'story-nuevo', cat: 'story', name: 'Nuevo post', build() {
    const W = 1080, H = 1920;
    return { width: W, height: H, background: '#5b21b6', objects: [
      bg(W, H, lin(0, 0, 0, H, ['#8e2de2', '#4a00e0'])),
      ctxt('NUEVO POST', W, 210, 1000, { fontFamily: 'Bebas Neue', fontSize: 230, fontWeight: 400, fill: '#ffffff' }),
      rect(120, 500, 840, 840, '#ffffff', { rx: 56, ry: 56 }),
      slot(150, 530, 780, 780, { r: 40, fill: '#e9ddff' }),
      ctxt('Tocá el enlace para verlo', W, 1440, 900, { fontFamily: 'Outfit', fontSize: 60, fontWeight: 600, fill: '#ffffff' }),
      poly([[480, 1580], [600, 1580], [540, 1660]], '#ffffff'),
    ] };
  } },
  { id: 'story-preguntas', cat: 'story', name: 'Preguntas', build() {
    const W = 1080, H = 1920;
    return { width: W, height: H, background: '#f5576c', objects: [
      bg(W, H, lin(0, 0, W, H, ['#f093fb', '#f5576c'])),
      ctxt('¿?', W, 250, 800, { fontFamily: 'Bangers', fontSize: 300, fontWeight: 400, fill: '#ffffff', shadow: shadow('rgba(0,0,0,0.15)', 0, 10, 10) }),
      rect(100, 620, 880, 580, '#ffffff', { rx: 50, ry: 50, shadow: shadow('rgba(80,0,40,0.25)', 50, 0, 20) }),
      ctxt('Preguntame lo que quieras', W, 700, 760, { fontFamily: 'Poppins', fontSize: 80, fontWeight: 900, fill: '#222222', lineHeight: 1.05 }),
      rect(160, 980, 760, 170, '#f1f1f4', { rx: 30, ry: 30 }),
      txt('Escribí tu pregunta…', { left: 210, top: 1040, width: 660, fontFamily: 'Poppins', fontSize: 44, fontWeight: 400, fill: '#9a9aa5' }),
      ctxt('Respondo todas a la noche', W, 1330, 900, { fontFamily: 'Caveat', fontSize: 80, fontWeight: 700, fill: '#ffffff' }),
    ] };
  } },
  { id: 'story-promo', cat: 'story', name: 'Promo', build() {
    const W = 1080, H = 1920;
    return { width: W, height: H, background: '#111111', objects: [
      deco(poly([[0, 0], [420, 0], [0, 420]], '#c6ff00')),
      deco(poly([[1080, 1920], [660, 1920], [1080, 1500]], '#c6ff00')),
      ctxt('HASTA', W, 360, 900, { fontFamily: 'Montserrat', fontSize: 96, fontWeight: 900, fill: '#ffffff', charSpacing: 200 }),
      ctxt('40%', W, 500, 1000, { fontFamily: 'Anton', fontSize: 420, fontWeight: 400, fill: '#c6ff00', lineHeight: 0.95 }),
      ctxt('OFF', W, 930, 900, { fontFamily: 'Anton', fontSize: 230, fontWeight: 400, fill: '#ffffff' }),
      ctxt('En toda la tienda · Solo este finde', W, 1250, 860, { fontFamily: 'Inter', fontSize: 52, fontWeight: 600, fill: '#dddddd' }),
      ...pill(260, 1420, 560, 128, '#c6ff00', 'COMPRÁ AHORA', { fontFamily: 'Montserrat', fontSize: 50, fontWeight: 900, fill: '#111111' }),
    ] };
  } },
  { id: 'story-viaje', cat: 'story', name: 'Viaje', build() {
    const W = 1080, H = 1920;
    return { width: W, height: H, background: '#33505f', objects: [
      slot(0, 0, W, H, { fill: 'rgba(255,255,255,0.08)' }),
      deco(rect(0, 1000, W, 920, lin(0, 0, 0, 920, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.75)']))),
      rect(80, 130, 470, 90, 'rgba(0,0,0,0)', { stroke: '#ffffff', strokeWidth: 4, rx: 45, ry: 45, evented: false, selectable: false }),
      txt('DIARIO DE VIAJE', { left: 80, top: 155, width: 474, textAlign: 'center', fontFamily: 'Montserrat', fontSize: 38, fontWeight: 700, fill: '#ffffff', charSpacing: 150 }),
      txt('Escapada\nde finde', { left: 80, top: 1150, width: 920, fontFamily: 'Pacifico', fontSize: 130, fontWeight: 400, fill: '#ffffff', lineHeight: 1.25 }),
      txt('MENDOZA · ARGENTINA', { left: 84, top: 1640, width: 920, fontFamily: 'Montserrat', fontSize: 48, fontWeight: 700, fill: '#ffd166', charSpacing: 250 }),
    ] };
  } },

  // ===== Portadas y banners =====
  { id: 'cover-fb', cat: 'cover', name: 'Portada de Facebook', build() {
    const W = 851, H = 315;
    return { width: W, height: H, background: '#1b3a4b', objects: [
      bg(W, H, lin(0, 0, W, H, ['#0f2027', '#203a43', '#2c5364'])),
      deco(circle(760, 60, 150, '#4fd1c5', { opacity: 0.25 })),
      deco(circle(820, 280, 90, '#f6ad55', { opacity: 0.35 })),
      txt('TU MARCA', { left: 300, top: 88, width: 480, fontFamily: 'Montserrat', fontSize: 70, fontWeight: 900, fill: '#ffffff', charSpacing: 60 }),
      txt('Diseño · Fotografía · Contenido', { left: 302, top: 178, width: 480, fontFamily: 'Inter', fontSize: 26, fontWeight: 500, fill: '#9ad1d4' }),
    ] };
  } },
  { id: 'cover-yt', cat: 'cover', name: 'Banner de YouTube', build() {
    const W = 2560, H = 1440;
    return { width: W, height: H, background: '#e8364f', objects: [
      bg(W, H, lin(0, 0, W, H, ['#ff512f', '#dd2476'])),
      deco(circle(260, 240, 420, '#ffffff', { opacity: 0.1 })),
      deco(circle(2340, 1240, 520, '#ffffff', { opacity: 0.1 })),
      deco(circle(2240, 260, 140, '#ffd166', { opacity: 0.8 })),
      deco(circle(330, 1200, 100, '#ffd166', { opacity: 0.8 })),
      ctxt('NOMBRE DEL CANAL', W, 545, 1500, { fontFamily: 'Bebas Neue', fontSize: 240, fontWeight: 400, fill: '#ffffff', shadow: shadow('rgba(80,0,30,0.3)', 30, 0, 10) }),
      ctxt('Videos nuevos todos los jueves', W, 800, 1400, { fontFamily: 'Outfit', fontSize: 76, fontWeight: 600, fill: '#ffffff' }),
    ] };
  } },
  { id: 'cover-x', cat: 'cover', name: 'Encabezado de X', build() {
    const W = 1500, H = 500;
    return { width: W, height: H, background: '#fdf0d5', objects: [
      slot(1000, 0, 500, 500, { fill: '#ead7b5' }),
      deco(poly([[940, 0], [1040, 0], [980, 500], [880, 500]], '#c1121f')),
      txt('Hola, soy\nTu Nombre', { left: 80, top: 70, width: 800, fontFamily: 'Playfair Display', fontSize: 84, fontWeight: 900, fill: '#003049', lineHeight: 1.05 }),
      txt('Ilustradora · Buenos Aires', { left: 82, top: 300, width: 760, fontFamily: 'Inter', fontSize: 38, fontWeight: 600, fill: '#c1121f' }),
    ] };
  } },

  // ===== Invitaciones (1080 × 1350) =====
  { id: 'inv-cumple', cat: 'invite', name: 'Cumpleaños', build() {
    const W = 1080, H = 1350;
    const colors = ['#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff'];
    const dots = [[90, 90, 26], [220, 60, 14], [980, 110, 30], [860, 50, 16], [60, 420, 18], [1020, 460, 22], [70, 900, 24], [1010, 880, 16], [150, 1270, 30], [950, 1260, 26], [540, 1300, 14], [320, 140, 12], [760, 130, 12]];
    return { width: W, height: H, background: '#fff4e6', objects: [
      ...dots.map(([x, y, r], i) => deco(circle(x, y, r, colors[i % 4]))),
      deco(poly([[300, 1200], [340, 1260], [270, 1250]], '#4d96ff')),
      deco(poly([[800, 1180], [850, 1220], [790, 1240]], '#ff6b6b')),
      ctxt('¡Feliz cumple!', W, 170, 980, { fontFamily: 'Lobster', fontSize: 150, fontWeight: 400, fill: '#ff6b6b' }),
      ctxt('Te invito a festejar mis', W, 400, 900, { fontFamily: 'Poppins', fontSize: 46, fontWeight: 400, fill: '#444444' }),
      ctxt('30', W, 450, 600, { fontFamily: 'Bangers', fontSize: 340, fontWeight: 400, fill: '#4d96ff', lineHeight: 1 }),
      ctxt('Sábado 14 de marzo · 21 h', W, 860, 940, { fontFamily: 'Poppins', fontSize: 50, fontWeight: 700, fill: '#222222' }),
      ctxt('Salón Las Palmas, Av. Corrientes 1234', W, 935, 900, { fontFamily: 'Poppins', fontSize: 38, fontWeight: 400, fill: '#555555' }),
      ctxt('¡Confirmá tu asistencia!', W, 1080, 900, { fontFamily: 'Caveat', fontSize: 66, fontWeight: 700, fill: '#ff6b6b' }),
    ] };
  } },
  { id: 'inv-boda', cat: 'invite', name: 'Guardá la fecha', build() {
    const W = 1080, H = 1350;
    return { width: W, height: H, background: '#f7f3ee', objects: [
      deco(rect(50, 50, 980, 1250, 'rgba(0,0,0,0)', { stroke: '#b08d57', strokeWidth: 4 })),
      deco(rect(70, 70, 940, 1210, 'rgba(0,0,0,0)', { stroke: '#d8c3a0', strokeWidth: 2 })),
      circle(540, 340, 212, '#d8c3a0'),
      slot(340, 140, 400, 400, { r: 200, fill: '#ebe2d6' }),
      ctxt('Guardá la fecha', W, 600, 900, { fontFamily: 'Playfair Display', fontSize: 74, fontWeight: 400, fontStyle: 'italic', fill: '#b08d57' }),
      ctxt('Ana & Martín', W, 710, 960, { fontFamily: 'Playfair Display', fontSize: 120, fontWeight: 900, fill: '#3a3a3a' }),
      ctxt('12 · 10 · 2027', W, 890, 900, { fontFamily: 'Montserrat', fontSize: 56, fontWeight: 400, fill: '#3a3a3a', charSpacing: 200 }),
      ctxt('Estancia La Candelaria · Lobos', W, 990, 900, { fontFamily: 'Inter', fontSize: 38, fontWeight: 400, fill: '#777777' }),
      ctxt('Invitación formal a continuación', W, 1110, 900, { fontFamily: 'Caveat', fontSize: 50, fontWeight: 700, fill: '#b08d57' }),
    ] };
  } },
  { id: 'inv-infantil', cat: 'invite', name: 'Fiesta infantil', build() {
    const W = 1080, H = 1350;
    const cloud = (x, y, s) => [deco(circle(x, y, 60 * s, '#ffffff')), deco(circle(x + 70 * s, y - 25 * s, 75 * s, '#ffffff')), deco(circle(x + 150 * s, y, 60 * s, '#ffffff')), deco(rect(x, y, 150 * s, 60 * s, '#ffffff'))];
    return { width: W, height: H, background: '#b3d7fd', objects: [
      bg(W, H, lin(0, 0, 0, H, ['#a1c4fd', '#c2e9fb'])),
      ...cloud(80, 140, 1), ...cloud(800, 110, 0.8), ...cloud(860, 1180, 0.9), ...cloud(60, 1220, 0.7),
      ctxt('¡Vení a mi fiesta!', W, 210, 1000, { fontFamily: 'Bangers', fontSize: 130, fontWeight: 400, fill: '#ff7b00', stroke: '#ffffff', strokeWidth: 14, strokeLineJoin: 'round', paintFirst: 'stroke', charSpacing: 30 }),
      circle(540, 610, 192, '#ff7b00'),
      slot(365, 435, 350, 350, { r: 175, fill: '#ffe1c2' }),
      ctxt('Juli cumple 6', W, 830, 960, { fontFamily: 'Righteous', fontSize: 104, fontWeight: 400, fill: '#3a0ca3' }),
      ctxt('Domingo 8 de junio · 16 h\nPelotero Saltarín', W, 970, 820, { fontFamily: 'Poppins', fontSize: 44, fontWeight: 600, fill: '#3a0ca3', lineHeight: 1.25 }),
    ] };
  } },

  // ===== Ofertas y promociones =====
  { id: 'promo-50', cat: 'promo', name: 'Oferta 50% OFF', build() {
    const W = 1080, H = 1080;
    return { width: W, height: H, background: '#e63946', objects: [
      deco(circle(540, 480, 360, '#ffd166')),
      deco(circle(540, 480, 390, 'rgba(0,0,0,0)', { stroke: '#ffd166', strokeWidth: 6, strokeDashArray: [18, 14] })),
      ctxt('50%', W, 270, 800, { fontFamily: 'Anton', fontSize: 260, fontWeight: 400, fill: '#e63946', lineHeight: 0.95 }),
      ctxt('OFF', W, 560, 600, { fontFamily: 'Anton', fontSize: 150, fontWeight: 400, fill: '#1d3557', charSpacing: 100 }),
      ctxt('En toda la tienda hasta el domingo', W, 925, 940, { fontFamily: 'Montserrat', fontSize: 46, fontWeight: 800, fill: '#ffffff' }),
    ] };
  } },
  { id: 'promo-flash', cat: 'promo', name: 'Venta flash', build() {
    const W = 1080, H = 1080;
    const stripes = y => Array.from({ length: 12 }, (_, i) => deco(poly([[i * 120 - 60, y], [i * 120, y], [i * 120 - 60, y + 60], [i * 120 - 120, y + 60]], '#ffd60a')));
    return { width: W, height: H, background: '#111111', objects: [
      ...stripes(60), ...stripes(960),
      deco(poly([[600, 170], [470, 330], [545, 330], [490, 450], [630, 280], [550, 280]], '#ffd60a')),
      ctxt('VENTA FLASH', W, 480, 1000, { fontFamily: 'Bangers', fontSize: 180, fontWeight: 400, fill: '#ffd60a', charSpacing: 40 }),
      ctxt('Solo por 24 horas', W, 690, 900, { fontFamily: 'Montserrat', fontSize: 64, fontWeight: 800, fill: '#ffffff' }),
      ctxt('Descuentos de hasta 70%', W, 790, 900, { fontFamily: 'Inter', fontSize: 46, fontWeight: 500, fill: '#cccccc' }),
    ] };
  } },
  { id: 'promo-producto', cat: 'promo', name: 'Producto con precio', build() {
    const W = 1080, H = 1080;
    return { width: W, height: H, background: '#eef2ff', objects: [
      slot(60, 60, 600, 960, { r: 40, fill: '#dbe1fb' }),
      txt('NUEVO', { left: 710, top: 110, width: 320, fontFamily: 'Montserrat', fontSize: 40, fontWeight: 900, fill: '#4338ca', charSpacing: 200 }),
      txt('Zapatillas Urbanas', { left: 710, top: 175, width: 330, fontFamily: 'Poppins', fontSize: 56, fontWeight: 900, fill: '#111111', lineHeight: 1.05 }),
      txt('Cómodas, livianas y en 6 colores.', { left: 710, top: 340, width: 320, fontFamily: 'Inter', fontSize: 34, fontWeight: 400, fill: '#4b5563', lineHeight: 1.25 }),
      circle(870, 760, 150, '#4338ca'),
      txt('$49.999', { left: 730, top: 730, width: 280, textAlign: 'center', fontFamily: 'Poppins', fontSize: 54, fontWeight: 900, fill: '#ffffff', lineHeight: 1 }),
      txt('Envío gratis', { left: 710, top: 950, width: 320, textAlign: 'center', fontFamily: 'Inter', fontSize: 34, fontWeight: 700, fill: '#4338ca' }),
    ] };
  } },
  { id: 'promo-2x1', cat: 'promo', name: '2x1', build() {
    const W = 1080, H = 1080;
    return { width: W, height: H, background: '#1fb47a', objects: [
      bg(W, H, lin(0, 0, W, H, ['#11998e', '#38ef7d'])),
      deco(circle(540, 470, 330, '#ffffff', { opacity: 0.15 })),
      ctxt('2x1', W, 190, 900, { fontFamily: 'Anton', fontSize: 400, fontWeight: 400, fill: '#ffffff', lineHeight: 1, shadow: shadow('rgba(0,60,40,0.3)', 30, 0, 12) }),
      ctxt('en todos los helados', W, 660, 900, { fontFamily: 'Pacifico', fontSize: 76, fontWeight: 400, fill: '#ffffff' }),
      ...pill(290, 860, 500, 100, '#ffffff', 'Martes y jueves', { fontFamily: 'Montserrat', fontSize: 44, fontWeight: 800, fill: '#0b6e4f' }),
    ] };
  } },
];

/** Tamaños extra (además de SIZE_PRESETS del núcleo). */
export const EXTRA_SIZES = [
  { id: 'fb-cover', group: 'Portadas', name: 'Portada de Facebook', w: 851, h: 315 },
  { id: 'yt-banner', group: 'Portadas', name: 'Banner de YouTube', w: 2560, h: 1440 },
  { id: 'x-header', group: 'Portadas', name: 'Encabezado de X', w: 1500, h: 500 },
  { id: 'x-post', group: 'Redes', name: 'Post de X', w: 1600, h: 900 },
  { id: 'playlist', group: 'Portadas', name: 'Portada de playlist', w: 1000, h: 1000 },
  { id: 'pinterest', group: 'Redes', name: 'Pin vertical', w: 1000, h: 1500 },
  { id: 'flyer', group: 'Impresión', name: 'Flyer (A5, 150 ppp)', w: 874, h: 1240 },
  { id: 'card', group: 'Impresión', name: 'Tarjeta personal', w: 1050, h: 600 },
  { id: 'slide', group: 'Presentaciones', name: 'Presentación 16:9', w: 1920, h: 1080 },
];
