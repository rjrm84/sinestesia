// Pintor generativo: la música pinta un cuadro.
// - El COLOR sale de las notas que suenan (croma/acorde → mapa de Scriabin de notecolor.js),
//   mezclado con una imagen base (underpainting) según el movimiento artístico.
// - El registro (octava/centroide) decide la luminosidad y la altura en el lienzo;
//   la energía, la saturación y el tamaño; graves = trazos anchos abajo, agudos = finos arriba.
// - El PULSO (beat/BPM) marca el ritmo: en cada pulso un gesto; entre pulsos, trazos suaves.
// - La tonalidad da el degradado de fondo, que se reentona con cada cambio de acorde.
// - Al pie, una "partitura de color" escribe el croma en el tiempo, de izquierda a derecha.

import {
  renderUnderpainting, sceneLayout, movementOf, MOVEMENTS, SCORE_BAND, tonicOf,
  hexToRgb, rgbToHsl, centroid, feathered, greatWave,
} from './scene.js';
import { noteColor, chromaColor, hslToRgb, NOTE_NAMES_ES } from './notecolor.js';
import { GENRES } from '../audio/genre.js';

export { hexToRgb };

const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c, a = 1) => `rgba(${clamp(c[0], 0, 255) | 0},${clamp(c[1], 0, 255) | 0},${clamp(c[2], 0, 255) | 0},${clamp(a, 0, 1).toFixed(3)})`;
const TAU = Math.PI * 2;
const GOLD = [214, 170, 84];
const BLACK_INK = [18, 16, 20];

// Ruido de valor 2D suave para el campo de flujo de las pinceladas
const PERM = Array.from({ length: 256 }, (_, i) => i);
for (let i = 255; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [PERM[i], PERM[j]] = [PERM[j], PERM[i]]; }
function noise2(x, y) {
  const xi = Math.floor(x) & 255, yi = Math.floor(y) & 255;
  const xf = x - Math.floor(x), yf = y - Math.floor(y);
  const h = (i, j) => PERM[(PERM[(xi + i) & 255] + yi + j) & 255] / 255;
  const s = (t) => t * t * (3 - 2 * t);
  const u = s(xf), v = s(yf);
  return (h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - v) + (h(0, 1) * (1 - u) + h(1, 1) * u) * v;
}

/** Transforma un color en HSL. fn(h,s,l) → [h,s,l] */
function hsl(c, fn) {
  const [h, s, l] = rgbToHsl(c[0], c[1], c[2]);
  const [h2, s2, l2] = fn(h, s, l);
  return hslToRgb(h2, clamp(s2, 0, 1), clamp(l2, 0, 1));
}

function polyPath(ctx, poly, dx = 0, dy = 0) {
  ctx.beginPath();
  ctx.moveTo(poly[0][0] + dx, poly[0][1] + dy);
  for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0] + dx, poly[i][1] + dy);
  ctx.closePath();
}

// =============================================================================================
// Marcas (gestos de pincel). Reciben el pintor p y m = {x,y,col,w,len,a,reg,e,poly}
// reg: 0 graves, 1 medios, 2 agudos

const MARK = {
  flow(p, m) {
    const c = p.ctx;
    c.lineCap = 'round';
    c.strokeStyle = css(m.col, m.a);
    c.lineWidth = m.w;
    c.beginPath();
    let { x, y } = m;
    c.moveTo(x, y);
    const segs = 4;
    for (let k = 0; k < segs; k++) {
      const a = p.angle(x, y);
      x += Math.cos(a) * (m.len / segs);
      y += Math.sin(a) * (m.len / segs) * 0.6;
      c.lineTo(x, y);
    }
    c.stroke();
  },
  dab(p, m) {
    const c = p.ctx, a = p.angle(m.x, m.y) * 0.35, l = Math.max(2, m.len * 0.35);
    c.lineCap = 'round';
    c.strokeStyle = css(m.col, m.a);
    c.lineWidth = m.w;
    c.beginPath();
    c.moveTo(m.x - Math.cos(a) * l, m.y - Math.sin(a) * l);
    c.lineTo(m.x + Math.cos(a) * l, m.y + Math.sin(a) * l);
    c.stroke();
  },
  dot(p, m) {
    const c = p.ctx;
    c.fillStyle = css(m.col, m.a);
    c.beginPath(); c.arc(m.x, m.y, Math.max(1, m.w * 0.5), 0, TAU); c.fill();
  },
  wash(p, m) {
    // sfumato / acuarela: mancha de bordes perdidos
    const c = p.ctx, r = Math.max(4, m.w * 1.6);
    const g = c.createRadialGradient(m.x, m.y, 0, m.x, m.y, r);
    g.addColorStop(0, css(m.col, m.a)); g.addColorStop(0.6, css(m.col, m.a * 0.45)); g.addColorStop(1, css(m.col, 0));
    c.fillStyle = g;
    c.beginPath(); c.ellipse(m.x, m.y, r * 1.4, r, p.angle(m.x, m.y) * 0.2, 0, TAU); c.fill();
  },
  hatch(p, m) {
    // temple medieval: trazos cortos, paralelos y verticales
    const c = p.ctx, n = 3 + (m.reg === 0 ? 2 : 0), gap = Math.max(1.5, m.w * 0.55), l = m.len * 0.7;
    c.lineCap = 'butt';
    c.strokeStyle = css(m.col, m.a);
    c.lineWidth = Math.max(1, m.w * 0.4);
    c.beginPath();
    for (let k = 0; k < n; k++) { const x = m.x + (k - n / 2) * gap; c.moveTo(x, m.y - l / 2); c.lineTo(x + 0.5, m.y + l / 2); }
    c.stroke();
  },
  vertical(p, m) {
    const c = p.ctx;
    c.lineCap = 'round';
    c.strokeStyle = css(m.col, m.a);
    c.lineWidth = Math.max(1, m.w * 0.6);
    c.beginPath(); c.moveTo(m.x, m.y - m.len); c.lineTo(m.x + rand(-1, 1), m.y + m.len); c.stroke();
  },
  cell(p, m) {
    if (!m.poly) return MARK.vertical(p, m);
    const c = p.ctx;
    c.fillStyle = css(m.col, m.a);
    polyPath(c, m.poly); c.fill();
    // brillo interior de vidrio emplomado
    const g = c.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.w * 3);
    g.addColorStop(0, css(mixc(m.col, [255, 255, 255], 0.5), m.a * 0.6)); g.addColorStop(1, css(m.col, 0));
    c.fillStyle = g; c.fill();
  },
  facet(p, m) {
    if (!m.poly) return MARK.dab(p, m);
    const c = p.ctx, f = m.poly, a = f[0], b = f[Math.floor(f.length / 2)];
    const g = c.createLinearGradient(a[0], a[1], b[0], b[1]);
    g.addColorStop(0, css(mixc(m.col, [255, 248, 230], 0.25), m.a));
    g.addColorStop(1, css(mixc(m.col, [20, 16, 12], 0.4), m.a));
    c.fillStyle = g;
    polyPath(c, f, rand(-3, 3), rand(-3, 3)); c.fill();
    if (Math.random() < 0.35) { c.strokeStyle = css([34, 28, 22], 0.5); c.lineWidth = 1.2; c.stroke(); }
  },
  swirl(p, m) {
    // campo de remolinos (Van Gogh): trazo grueso con borde oscuro
    const c = p.ctx;
    const pts = [[m.x, m.y]];
    let { x, y } = m;
    for (let k = 0; k < 6; k++) {
      const a = p.swirlAngle(x, y);
      x += Math.cos(a) * (m.len / 6); y += Math.sin(a) * (m.len / 6);
      pts.push([x, y]);
    }
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (const q of pts) c.lineTo(q[0], q[1]);
    c.strokeStyle = css(mixc(m.col, [10, 14, 30], 0.6), m.a * 0.6); c.lineWidth = m.w + 2.5; c.stroke();
    c.strokeStyle = css(m.col, m.a); c.lineWidth = m.w; c.stroke();
    c.strokeStyle = css(mixc(m.col, [255, 255, 240], 0.45), m.a * 0.6); c.lineWidth = Math.max(1, m.w * 0.25); c.stroke();
  },
  jag(p, m) {
    // trazo violento quebrado
    const c = p.ctx, a0 = p.angle(m.x, m.y) + rand(-0.8, 0.8), n = 5;
    let { x, y } = m;
    c.lineCap = 'square'; c.lineJoin = 'miter';
    c.strokeStyle = css(m.col, m.a); c.lineWidth = m.w;
    c.beginPath(); c.moveTo(x, y);
    for (let k = 0; k < n; k++) {
      const a = a0 + (k % 2 ? 0.7 : -0.7) * rand(0.4, 1.2);
      x += Math.cos(a) * m.len / n; y += Math.sin(a) * m.len / n;
      c.lineTo(x, y);
    }
    c.stroke();
    if (Math.random() < 0.15) { c.strokeStyle = css(BLACK_INK, m.a * 0.7); c.lineWidth = Math.max(1, m.w * 0.25); c.stroke(); }
  },
  diag(p, m) {
    // barroco: diagonales dinámicas, con toque de luz si está en el haz
    const c = p.ctx, a = p.diagAngle + (p.angle(m.x, m.y) - Math.PI) * 0.12;
    const l = m.len;
    c.lineCap = 'round';
    c.strokeStyle = css(m.col, m.a); c.lineWidth = m.w;
    c.beginPath(); c.moveTo(m.x - Math.cos(a) * l / 2, m.y - Math.sin(a) * l / 2);
    c.quadraticCurveTo(m.x + Math.sin(a) * l * 0.12, m.y - Math.cos(a) * l * 0.12, m.x + Math.cos(a) * l / 2, m.y + Math.sin(a) * l / 2);
    c.stroke();
    if (m.lit > 0.6) {
      c.strokeStyle = css(mixc(m.col, [255, 236, 190], 0.6), m.a * 0.7); c.lineWidth = Math.max(1, m.w * 0.3);
      c.beginPath(); c.moveTo(m.x - Math.cos(a) * l * 0.3, m.y - Math.sin(a) * l * 0.3); c.lineTo(m.x + Math.cos(a) * l * 0.3, m.y + Math.sin(a) * l * 0.3); c.stroke();
    }
  },
  curl(p, m) {
    // rococó: espiral ligera en C
    const c = p.ctx, r = Math.max(3, m.len * 0.4), a0 = rand(0, TAU), dir = Math.random() < 0.5 ? 1 : -1;
    c.lineCap = 'round';
    c.strokeStyle = css(m.col, m.a); c.lineWidth = Math.max(1, m.w * 0.6);
    c.beginPath();
    for (let t = 0; t <= 1.001; t += 0.1) {
      const a = a0 + dir * t * Math.PI * 1.5, rr = r * (1 - t * 0.65);
      c.lineTo(m.x + Math.cos(a) * rr, m.y + Math.sin(a) * rr);
    }
    c.stroke();
  },
  line(p, m) {
    // neoclasicismo: líneas limpias, horizontales o verticales
    const c = p.ctx, vertical = m.reg !== 0 && Math.random() < 0.5, l = m.len * 1.4;
    c.lineCap = 'butt';
    c.strokeStyle = css(m.col, m.a); c.lineWidth = Math.max(1, m.w * 0.5);
    c.beginPath();
    if (vertical) { c.moveTo(m.x, m.y - l / 2); c.lineTo(m.x, m.y + l / 2); } else { c.moveTo(m.x - l / 2, m.y); c.lineTo(m.x + l / 2, m.y); }
    c.stroke();
  },
  kand(p, m) {
    // Kandinsky: agudos → círculos; medios → triángulos/arcos; graves → barras
    const c = p.ctx;
    if (m.reg === 2) {
      const r = Math.max(3, m.w * 1.2);
      c.fillStyle = css(m.col, m.a * 0.85);
      c.beginPath(); c.arc(m.x, m.y, r, 0, TAU); c.fill();
      c.strokeStyle = css(BLACK_INK, m.a * 0.6); c.lineWidth = 1; c.stroke();
    } else if (m.reg === 1) {
      const r = Math.max(5, m.w * 1.5), a = rand(0, TAU);
      c.fillStyle = css(m.col, m.a * 0.75);
      c.beginPath();
      for (let k = 0; k < 3; k++) c.lineTo(m.x + Math.cos(a + k * TAU / 3) * r, m.y + Math.sin(a + k * TAU / 3) * r);
      c.closePath(); c.fill();
    } else {
      const a = rand(-0.5, 0.5) + (Math.random() < 0.3 ? Math.PI / 2 : 0), l = m.len * 2;
      c.lineCap = 'butt';
      c.strokeStyle = css(m.col, m.a); c.lineWidth = Math.max(2, m.w * 0.7);
      c.beginPath(); c.moveTo(m.x - Math.cos(a) * l / 2, m.y - Math.sin(a) * l / 2); c.lineTo(m.x + Math.cos(a) * l / 2, m.y + Math.sin(a) * l / 2); c.stroke();
    }
  },
  flat(p, m) {
    // ukiyo-e: tinta plana con contorno fino
    const c = p.ctx, r = Math.max(3, m.w * 0.9), a = p.angle(m.x, m.y) * 0.3, n = 6;
    c.beginPath();
    for (let k = 0; k < n; k++) {
      const t = (k / n) * TAU, rr = r * (k % 2 ? 0.7 : 1);
      c.lineTo(m.x + Math.cos(t + a) * rr * 1.8, m.y + Math.sin(t + a) * rr * 0.8);
    }
    c.closePath();
    c.fillStyle = css(m.col, m.a); c.fill();
    c.strokeStyle = css([30, 36, 60], m.a * 0.8); c.lineWidth = 1; c.stroke();
  },
  benday(p, m) {
    // pop art: parche de puntos Ben-Day o bloque plano con contorno negro
    const c = p.ctx;
    if (Math.random() < 0.3) {
      const w = m.w * 3, h = m.w * 2;
      c.fillStyle = css(m.col, Math.min(1, m.a + 0.2)); c.fillRect(m.x - w / 2, m.y - h / 2, w, h);
      c.strokeStyle = css(BLACK_INK, 0.9); c.lineWidth = 2.5; c.strokeRect(m.x - w / 2, m.y - h / 2, w, h);
      return;
    }
    const step = Math.max(5, p.H / 110), R = Math.max(step * 1.5, m.w * 2);
    c.fillStyle = css(m.col, Math.min(1, m.a + 0.25));
    const gx = Math.round(m.x / step) * step, gy = Math.round(m.y / step) * step;
    c.beginPath();
    for (let y = -R; y <= R; y += step) {
      for (let x = -R; x <= R; x += step) {
        if (x * x + y * y > R * R) continue;
        const off = ((gy + y) / step) % 2 ? step / 2 : 0;
        c.moveTo(gx + x + off + step * 0.32, gy + y);
        c.arc(gx + x + off, gy + y, step * 0.32, 0, TAU);
      }
    }
    c.fill();
  },
  field(p, m) {
    // Rothko: veladura horizontal dentro del campo, de bordes respirados
    const f = m.field;
    if (!f) return MARK.wash(p, m);
    const c = p.ctx, breathe = 4 + m.e * 14;
    const y = clamp(m.y, f.y - breathe, f.y + f.h + breathe);
    const x0 = f.x - breathe * rand(0, 1), x1 = f.x + f.w + breathe * rand(0, 1);
    const h = m.w * 1.4;
    const g = c.createLinearGradient(0, y - h, 0, y + h);
    g.addColorStop(0, css(m.col, 0)); g.addColorStop(0.5, css(m.col, m.a)); g.addColorStop(1, css(m.col, 0));
    c.fillStyle = g;
    const sx = rand(x0, x1 - (x1 - x0) * 0.3);
    c.fillRect(sx, y - h, Math.min(x1 - sx, m.len * 6), h * 2);
  },
};

// =============================================================================================
// Lenguajes: estilos clásicos (compatibles con lo anterior) y movimientos artísticos

const STYLES = {
  impresionista: { mark: 'flow', len: 18, width: 7, alpha: 0.75, turb: 0.6, mix: 0.55 },
  expresionista: { mark: 'flow', len: 46, width: 12, alpha: 0.85, turb: 1.4, mix: 0.65, tone: (p, c) => hsl(c, (h, s, l) => [h, s * 1.2 + 0.1, l]) },
  acuarela: { mark: 'wash', len: 10, width: 22, alpha: 0.12, turb: 0.4, mix: 0.5, noSplash: true },
  puntillista: { mark: 'dot', len: 0, width: 5, alpha: 0.9, turb: 0.2, mix: 0.6, density: 1.4 },
  abstracto: { mark: 'flow', len: 70, width: 16, alpha: 0.6, turb: 1.8, mix: 0.75 },
  nocturno: { mark: 'flow', len: 24, width: 8, alpha: 0.6, turb: 0.7, mix: 0.45, tone: (p, c) => hsl(mixc(c, [30, 40, 90], 0.25), (h, s, l) => [h, s * 0.85, l * 0.7]) },
};
export const STYLE_NAMES = [...Object.keys(STYLES), ...MOVEMENTS.filter((m) => !(m in STYLES))];

const MOVES = {
  medieval: {
    label: 'Medieval', mark: 'hatch', len: 16, width: 6, alpha: 0.8, turb: 0.2, mix: 0.55, under: 0.45, density: 1.1,
    tone: (p, c) => hsl(c, (h, s, l) => [h, Math.min(1, s * 1.25), Math.round(l * 4) / 4 * 0.85 + 0.08]),
    beat(p, s) {
      // pan de oro: destellos y nimbos
      const c = p.ctx, halo = p.L.halos[p.beats % Math.max(1, p.L.halos.length)];
      if (halo) {
        c.strokeStyle = css(GOLD, 0.6); c.lineWidth = 2 + s.e * 3;
        c.beginPath(); c.arc(halo[0], halo[1], halo[2] * rand(1.0, 1.25), 0, TAU); c.stroke();
        for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; c.beginPath(); c.moveTo(halo[0] + Math.cos(a) * halo[2], halo[1] + Math.sin(a) * halo[2]); c.lineTo(halo[0] + Math.cos(a) * halo[2] * 1.3, halo[1] + Math.sin(a) * halo[2] * 1.3); c.stroke(); }
      }
      c.fillStyle = css(mixc(GOLD, s.col, 0.25), 0.7);
      for (let k = 0; k < 10 + s.e * 20; k++) { const x = rand(0, p.W), y = rand(0, p.P * 0.4); c.fillRect(x, y, 3, 3); }
    },
    frame(p) { if (p.frame % 150 === 0) archOutlines(p, 0.35); },
    finish(p) { archOutlines(p, 0.85); },
  },
  gotico: {
    label: 'Gótico', mark: 'cell', len: 26, width: 6, alpha: 0.38, turb: 0.15, mix: 0.75, under: 0.5, density: 0.9, near: 'cells',
    tone: (p, c, x, y, m) => (m.poly ? hsl(c, (h, s, l) => [h, Math.min(1, s * 1.35 + 0.1), clamp(l, 0.28, 0.66)]) : mixc(c, [60, 56, 54], 0.65)),
    place(p, reg) {
      if (Math.random() < 0.78 && p.L.cells.length) return polyIn(p.cellBands, reg, p.L.cells);
      return regPlace(p, reg);
    },
    beat(p, s) {
      // la luz atraviesa una vidriera: sus piezas se encienden con el acorde
      const c = p.ctx, cells = p.L.cells, n = Math.min(cells.length, 6 + Math.round(s.e * 14));
      c.save(); c.globalCompositeOperation = 'screen';
      const start = Math.floor(rand(0, cells.length));
      for (let k = 0; k < n; k++) {
        const cell = cells[(start + k) % cells.length], [x, y] = centroid(cell);
        c.fillStyle = css(p.noteRgb(s.pcs[k % s.pcs.length], 4.2, 1), 0.18 + s.e * 0.25);
        polyPath(c, cell); c.fill();
        void x; void y;
      }
      c.restore();
      leadLines(p, 0.9);
    },
    frame(p) { if (p.frame % 40 === 0) leadLines(p, 0.75); },
    finish(p) { leadLines(p, 1); },
  },
  renacimiento: {
    label: 'Renacimiento', mark: 'wash', len: 14, width: 20, alpha: 0.17, turb: 0.25, mix: 0.42, under: 0.35, density: 1.1,
    tone: (p, c) => hsl(mixc(c, [196, 160, 112], 0.12), (h, s, l) => [h, s * 0.75, l]),
    beat(p, s) {
      // líneas de fuga y veladura en el centro de la composición
      const c = p.ctx, [vx, vy] = p.L.vp;
      c.strokeStyle = css([90, 64, 40], 0.08 + s.e * 0.08); c.lineWidth = 1;
      for (let k = 0; k < 4; k++) {
        const ex = rand(-0.2, 1.2) * p.W, ey = p.P;
        c.beginPath(); c.moveTo(vx, vy); c.lineTo(ex, ey); c.stroke();
      }
      MARK.wash(p, { x: p.L.focus[0] + rand(-60, 60), y: p.L.focus[1] + rand(-40, 40), col: s.col, w: 40 + s.e * 40, a: 0.08 + s.e * 0.06 });
    },
  },
  barroco: {
    label: 'Barroco', mark: 'diag', len: 34, width: 9, alpha: 0.75, turb: 0.5, mix: 0.5, under: 0.3,
    ground(p) {
      p.ctx.fillStyle = css(mixc([14, 9, 7], p.tonicRgb, 0.08)); p.ctx.fillRect(0, 0, p.W, p.H);
    },
    tone(p, c, x, y, m) {
      const k = p.lightAt(x, y);
      m.lit = k;
      let out = c.map((v) => v * (0.1 + k * 1.05));
      if (k > 0.7) out = mixc(out, GOLD, 0.25);
      else if (k > 0.25) out = mixc(out, [120, 20, 24], 0.22);
      return out;
    },
    place(p, reg) {
      if (Math.random() < 0.65) {
        const t = rand(-0.1, 1.3), [lx, ly] = p.L.light, [fx, fy] = p.L.focus;
        const spread = p.W * 0.12;
        return { x: lx + (fx - lx) * t + rand(-1, 1) * spread, y: clamp(ly + (fy - ly) * t + rand(-1, 1) * spread * (reg === 0 ? 1.6 : 1), 0, p.P) };
      }
      return regPlace(p, reg);
    },
    beat(p, s) {
      // golpe diagonal: haz de pinceladas paralelas, rojo profundo y oro
      const c = p.ctx, a = p.diagAngle, [fx, fy] = p.L.focus;
      const cx = fx + rand(-0.2, 0.2) * p.W, cy = fy + rand(-0.2, 0.2) * p.P, len = 80 + s.e * 160 * p.lenK;
      c.lineCap = 'round';
      for (let k = 0; k < 6; k++) {
        const off = (k - 3) * 9, col = k % 3 === 0 ? GOLD : mixc(s.col, [110, 16, 20], 0.5);
        c.strokeStyle = css(col, 0.18 + s.e * 0.3); c.lineWidth = 3 + s.e * 6;
        c.beginPath();
        c.moveTo(cx - Math.cos(a) * len / 2 - Math.sin(a) * off, cy - Math.sin(a) * len / 2 + Math.cos(a) * off);
        c.lineTo(cx + Math.cos(a) * len / 2 - Math.sin(a) * off, cy + Math.sin(a) * len / 2 + Math.cos(a) * off);
        c.stroke();
      }
    },
  },
  rococo: {
    label: 'Rococó', mark: 'curl', len: 30, width: 7, alpha: 0.5, turb: 0.6, mix: 0.38, under: 0.45, density: 0.6,
    tone: (p, c) => hsl(mixc(c, [255, 236, 240], 0.22), (h, s, l) => [h, Math.min(0.8, s * 0.9 + 0.1), Math.max(0.5, l)]),
    beat(p, s) {
      // rocalla: voluta en S rematada en espirales, con florecillas
      const c = p.ctx, x = rand(0.1, 0.9) * p.W, y = rand(0.1, 0.85) * p.P, r = 20 + s.e * 40, d = Math.random() < 0.5 ? 1 : -1;
      c.strokeStyle = css(mixc(GOLD, s.col, 0.25), 0.55); c.lineWidth = 2 + s.e * 2; c.lineCap = 'round';
      c.beginPath();
      for (let t = 0; t <= 1.001; t += 0.04) {
        const a = t * Math.PI * 3, rr = r * (1 - Math.abs(t - 0.5));
        c.lineTo(x + d * (t - 0.5) * r * 3 + Math.cos(a) * rr * 0.4, y + Math.sin(a) * rr * 0.5);
      }
      c.stroke();
      for (let k = 0; k < 5; k++) {
        const col = hsl(p.noteRgb(s.pcs[k % s.pcs.length], 5, 0.6), (h, ss, l) => [h, ss * 0.6, 0.78]);
        MARK.dot(p, { x: x + rand(-r * 1.5, r * 1.5), y: y + rand(-r, r), col, w: 5 + s.e * 6, a: 0.8 });
      }
    },
  },
  neoclasicismo: {
    label: 'Neoclasicismo', mark: 'line', len: 30, width: 4, alpha: 0.55, turb: 0.1, mix: 0.4, under: 0.45,
    tone: (p, c) => hsl(mixc(c, [210, 214, 222], 0.15), (h, s, l) => [h, s * 0.5, l]),
    beat(p, s) {
      // línea limpia: perfila un fuste o un entablamento
      const c = p.ctx, cols = p.L.columns;
      c.lineCap = 'butt';
      c.strokeStyle = css(mixc(s.col, [60, 56, 52], 0.6), 0.35 + s.e * 0.3); c.lineWidth = 1.5;
      c.beginPath();
      if (cols.length && Math.random() < 0.7) {
        const col = cols[p.beats % cols.length], x = col.x + (Math.random() < 0.5 ? 0 : col.w);
        c.moveTo(x, col.top); c.lineTo(x, col.bottom);
      } else {
        const y = rand(0.1, 0.9) * p.P; c.moveTo(p.W * 0.08, y); c.lineTo(p.W * 0.92, y);
      }
      c.stroke();
    },
  },
  romanticismo: {
    label: 'Romanticismo', mark: 'flow', len: 44, width: 10, alpha: 0.6, turb: 1.5, mix: 0.45, under: 0.35,
    tone: (p, c, x, y) => {
      const k = y < p.L.hz ? 0.8 : 1;
      return c.map((v) => clamp((v - 128) * 1.35 + 128, 0, 255) * k);
    },
    beat(p, s) {
      // la luz sublime rompe la tormenta
      const c = p.ctx, [lx, ly] = p.L.light, r = p.W * (0.08 + s.e * 0.12);
      c.save(); c.globalCompositeOperation = 'screen';
      const g = c.createRadialGradient(lx, ly, 0, lx, ly, r);
      g.addColorStop(0, css(mixc(s.col, [255, 240, 200], 0.6), 0.12 + s.e * 0.15)); g.addColorStop(1, css(s.col, 0));
      c.fillStyle = g; c.fillRect(lx - r, ly - r, r * 2, r * 2);
      c.restore();
      c.strokeStyle = css(mixc(s.col, [40, 40, 56], 0.6), 0.25); c.lineWidth = 6 + s.e * 8; c.lineCap = 'round';
      const y = rand(0.05, 0.5) * p.L.hz;
      c.beginPath(); c.moveTo(rand(0, 0.3) * p.W, y); c.bezierCurveTo(p.W * 0.4, y - 60, p.W * 0.6, y + 60, rand(0.7, 1) * p.W, y - 20); c.stroke();
    },
  },
  impresionismo: {
    label: 'Impresionismo', mark: 'dab', len: 14, width: 6, alpha: 0.8, turb: 0.5, mix: 0.62, under: 0.25, density: 1.5,
    tone: (p, c) => hsl(c, (h, s, l) => [h, Math.min(1, s * 1.15 + 0.08), l * 0.92 + 0.08]),
    beat(p, s) {
      // color roto: racimo de toques del acorde y su complementario
      const x = rand(0, p.W), y = rand(0, p.P);
      for (let k = 0; k < 14 + s.e * 20; k++) {
        const pc = Math.random() < 0.8 ? s.pcs[k % s.pcs.length] : (s.pcs[0] + 6) % 12;
        MARK.dab(p, { x: x + rand(-40, 40), y: y + rand(-30, 30), col: p.noteRgb(pc, p.oct + 0.5, 1), w: 4 + s.e * 4, len: 12, a: 0.85 });
      }
    },
  },
  postimpresionismo: {
    label: 'Postimpresionismo', mark: 'swirl', len: 34, width: 7, alpha: 0.85, turb: 1, mix: 0.6, under: 0.25,
    tone: (p, c) => hsl(c, (h, s, l) => [h, Math.min(1, s * 1.3 + 0.05), l]),
    beat(p, s) {
      const v = p.L.vortices[p.beats % Math.max(1, p.L.vortices.length)];
      if (!v) return;
      const c = p.ctx;
      c.lineCap = 'round';
      for (let k = 0; k < 3; k++) {
        const r = v.r * rand(0.3, 1);
        c.strokeStyle = css(p.noteRgb(s.pcs[k % s.pcs.length], 5, 1), 0.7); c.lineWidth = 5 + s.e * 5;
        c.beginPath(); c.arc(v.x, v.y, r, rand(0, TAU), rand(0, TAU) + Math.PI * 1.2 * v.spin, v.spin < 0); c.stroke();
      }
    },
  },
  expresionismo: {
    label: 'Expresionismo', mark: 'jag', len: 50, width: 10, alpha: 0.8, turb: 1.6, mix: 0.75, under: 0.25,
    // colores antinaturales: el matiz se desplaza y la saturación se dispara
    tone: (p, c, x, y) => hsl(c, (h, s, l) => [h + 40 * Math.sin(y * 0.01 + p.t * 2), 1, l < 0.5 ? l * 0.8 : l * 1.05]),
    beat(p, s) {
      const c = p.ctx, x = rand(0, p.W), y = rand(0, p.P);
      for (let k = 0; k < 3; k++) MARK.jag(p, { x: x + rand(-50, 50), y: y + rand(-50, 50), col: p.noteRgb(s.pcs[k % s.pcs.length], 4, 1), w: 8 + s.e * 10, len: 120 + s.e * 160 * p.lenK, a: 0.75 });
      c.strokeStyle = css(BLACK_INK, 0.6); c.lineWidth = 3;
      c.beginPath(); c.moveTo(x - 80, y + rand(-60, 60)); c.lineTo(x + 80, y + rand(-60, 60)); c.stroke();
    },
  },
  cubismo: {
    label: 'Cubismo', mark: 'facet', len: 20, width: 8, alpha: 0.4, turb: 0.2, mix: 0.62, under: 0.5, density: 0.5, near: 'facets',
    tone: (p, c) => hsl(mixc(c, [160, 142, 112], 0.18), (h, s, l) => [h, s * 0.85, l]),
    place(p, reg) { return p.L.facets.length ? polyIn(p.facetBands, reg, p.L.facets) : regPlace(p, reg); },
    beat(p, s) {
      // simultaneidad: la misma faceta vista desde otro punto
      const c = p.ctx, f = p.L.facets[Math.floor(rand(0, p.L.facets.length))];
      if (!f) return;
      const dx = rand(-20, 20), dy = rand(-20, 20);
      c.fillStyle = css(s.col, 0.2 + s.e * 0.2); polyPath(c, f, dx, dy); c.fill();
      c.strokeStyle = css([30, 24, 18], 0.8); c.lineWidth = 2; c.stroke();
    },
    frame(p) {
      if (p.frame % 50) return;
      const c = p.ctx;
      c.strokeStyle = css([30, 24, 18], 0.45); c.lineWidth = 1.5;
      for (let k = 0; k < 6; k++) { const f = p.L.facets[Math.floor(rand(0, p.L.facets.length))]; if (f) { polyPath(c, f); c.stroke(); } }
    },
  },
  surrealismo: {
    label: 'Surrealismo', mark: 'dab', len: 10, width: 4, alpha: 0.55, turb: 0.15, mix: 0.42, under: 0.5, density: 1.2,
    tone: (p, c) => hsl(c, (h, s, l) => [h, s, l * 0.95 + 0.04]),
    beat(p, s) {
      // cada dos pulsos aparece un objeto flotante con su sombra larga
      if (p.beats % 2 || p.objects >= 14) return;
      p.objects++;
      const c = p.ctx, hz = p.L.hz, x = rand(0.08, 0.92) * p.W, y = rand(0.15, 0.8) * hz, r = p.H * (0.015 + s.e * 0.04);
      const gy = hz + (p.P - hz) * (0.2 + (y / hz) * 0.6);
      c.fillStyle = css([30, 18, 8], 0.3);
      c.beginPath(); c.ellipse(x + r * 4, gy, r * 5, r * 0.4, 0, 0, TAU); c.fill();
      const g = c.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.1, x, y, r);
      g.addColorStop(0, css(mixc(s.col, [255, 255, 255], 0.6))); g.addColorStop(0.7, css(s.col)); g.addColorStop(1, css(mixc(s.col, [0, 0, 0], 0.6)));
      c.fillStyle = g;
      if (Math.random() < 0.6) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); } else c.fillRect(x - r, y - r, r * 2, r * 2);
    },
  },
  abstracto: {
    label: 'Abstracción', mark: 'kand', len: 34, width: 12, alpha: 0.8, turb: 0.4, mix: 0.88, under: 0.5, density: 0.04, melodyEvery: 8,
    ground(p) { p.ctx.fillStyle = '#ebe2cc'; p.ctx.fillRect(0, 0, p.W, p.H); },
    beat(p, s) {
      const c = p.ctx, x = rand(0.1, 0.9) * p.W, y = rand(0.1, 0.9) * p.P;
      if (p.treble > p.bass) {
        // círculo con halo concéntrico
        for (let k = 3; k >= 1; k--) {
          c.fillStyle = css(p.noteRgb(s.pcs[(k - 1) % s.pcs.length], 4.5, 1), 0.85);
          c.beginPath(); c.arc(x, y, (8 + s.e * 30) * k / 2, 0, TAU); c.fill();
        }
      } else {
        c.strokeStyle = css(BLACK_INK, 0.85); c.lineWidth = 2 + s.e * 8; c.lineCap = 'butt';
        const a = rand(-0.6, 0.6), l = 120 + s.e * 220 * p.lenK;
        c.beginPath(); c.moveTo(x - Math.cos(a) * l / 2, y - Math.sin(a) * l / 2); c.lineTo(x + Math.cos(a) * l / 2, y + Math.sin(a) * l / 2); c.stroke();
      }
      c.strokeStyle = css(BLACK_INK, 0.5); c.lineWidth = 1;
      c.beginPath(); c.moveTo(rand(0, p.W), rand(0, p.P)); c.lineTo(rand(0, p.W), rand(0, p.P)); c.stroke();
    },
  },
  ukiyoe: {
    label: 'Ukiyo-e', mark: 'flat', len: 14, width: 7, alpha: 0.8, turb: 0.3, mix: 0.5, under: 0.6,
    ground(p) { p.ctx.fillStyle = '#ece0c4'; p.ctx.fillRect(0, 0, p.W, p.H); },
    // tintas planas: posterizado y sesgo al azul de Prusia
    tone: (p, c) => hsl(c, (h, s, l) => [Math.round(h / 30) * 30, Math.min(0.75, s), Math.round(l * 5) / 5]),
    beat(p, s) {
      const c = p.ctx;
      if (p.beats % 4 === 0 && p.waves < 6) {
        p.waves++;
        greatWave(c, rand(0.15, 0.85) * p.W, p.L.hz + rand(0.2, 0.7) * (p.P - p.L.hz), p.P * (0.12 + s.e * 0.12), Math.random, css(mixc([30, 56, 108], s.col, 0.25), 0.9));
      } else {
        c.fillStyle = 'rgba(248,244,232,0.9)';
        const x = rand(0, p.W), y = rand(p.L.hz, p.P);
        for (let k = 0; k < 10; k++) { c.beginPath(); c.arc(x + rand(-30, 30), y + rand(-12, 12), rand(1.5, 4), 0, TAU); c.fill(); }
      }
    },
    finish(p) {
      // sello rojo (hanko) junto a la firma
      const c = p.ctx, s = p.H * 0.05, x = p.W - s * 1.6, y = p.P - s * 2.6;
      c.fillStyle = 'rgba(190,40,34,0.9)'; c.fillRect(x, y, s, s * 1.3);
      c.strokeStyle = 'rgba(250,236,220,0.9)'; c.lineWidth = 2;
      c.strokeRect(x + 4, y + 4, s - 8, s * 1.3 - 8);
      c.beginPath(); c.moveTo(x + s / 2, y + 8); c.lineTo(x + s / 2, y + s * 1.3 - 8); c.moveTo(x + 8, y + s * 0.65); c.lineTo(x + s - 8, y + s * 0.65); c.stroke();
    },
  },
  popart: {
    label: 'Pop art', mark: 'benday', len: 10, width: 9, alpha: 0.75, turb: 0.2, mix: 0.8, under: 0.45, density: 0.35,
    tone: (p, c) => hsl(c, (h, s, l) => [Math.round(h / 60) * 60, 1, l > 0.62 ? 0.88 : l < 0.3 ? 0.1 : 0.52]),
    beat(p, s) {
      // estallido de cómic
      const c = p.ctx, x = rand(0.1, 0.9) * p.W, y = rand(0.1, 0.85) * p.P, r = 30 + s.e * 60, n = 12;
      c.beginPath();
      for (let k = 0; k < n * 2; k++) { const a = k / (n * 2) * TAU, rr = k % 2 ? r * 0.55 : r * rand(0.9, 1.2); c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
      c.closePath();
      c.fillStyle = css(hsl(s.col, (h) => [h, 1, 0.55]), 0.95); c.fill();
      c.strokeStyle = css(BLACK_INK, 1); c.lineWidth = 3; c.stroke();
    },
  },
  minimalismo: {
    label: 'Minimalismo', mark: 'field', len: 40, width: 18, alpha: 0.07, turb: 0.1, mix: 0.75, under: 0.7, density: 0.6,
    place(p, reg) {
      const F = p.L.fields;
      if (!F.length) return regPlace(p, reg);
      // agudos al campo de arriba, graves al de abajo
      const f = F[clamp(Math.round((2 - reg) / 2 * (F.length - 1) + rand(-0.4, 0.4)), 0, F.length - 1)];
      return { x: rand(f.x, f.x + f.w), y: rand(f.y, f.y + f.h), field: f };
    },
    beat(p, s) {
      // el campo entero respira con el pulso
      const F = p.L.fields;
      if (!F.length) return;
      const f = F[p.beats % F.length];
      const b = 2 + s.e * 10;
      feathered(p.ctx, { x: f.x - b, y: f.y - b, w: f.w + 2 * b, h: f.h + 2 * b }, s.col, 0.06 + s.e * 0.06);
    },
  },
};

function archOutlines(p, a) {
  const c = p.ctx;
  for (const ar of p.L.arches) {
    c.strokeStyle = css(GOLD, a); c.lineWidth = 3;
    c.beginPath(); c.moveTo(ar.x, ar.bottom);
    for (const q of ar.pts) c.lineTo(q[0], q[1]);
    c.lineTo(ar.x + ar.w, ar.bottom); c.stroke();
  }
}
function leadLines(p, a) {
  const c = p.ctx;
  c.lineJoin = 'round';
  c.strokeStyle = css([12, 10, 10], a); c.lineWidth = 2.5;
  for (const cell of p.L.cells) { polyPath(c, cell); c.stroke(); }
  c.strokeStyle = css([150, 140, 128], a * 0.9); c.lineWidth = 8;
  for (const ar of p.L.arches) { c.beginPath(); c.moveTo(ar.x, ar.bottom); for (const q of ar.pts) c.lineTo(q[0], q[1]); c.lineTo(ar.x + ar.w, ar.bottom); c.stroke(); }
  if (p.L.rose) { c.beginPath(); c.arc(p.L.rose.x, p.L.rose.y, p.L.rose.r, 0, TAU); c.stroke(); }
}

/** Posición según registro: graves abajo, medios en el centro, agudos arriba. */
function regPlace(p, reg) {
  const P = p.P;
  const [a, b] = reg === 0 ? [0.6, 1] : reg === 1 ? [0.28, 0.78] : [0, 0.42];
  return { x: rand(0, p.W), y: rand(a, b) * P };
}
function polyIn(bands, reg, all) {
  const list = bands[reg].length ? bands[reg] : all;
  const poly = list[Math.floor(Math.random() * list.length)];
  const [x, y] = centroid(poly);
  return { x, y, poly };
}
function bandsOf(polys, P) {
  const b = [[], [], []];
  for (const q of polys) { const y = centroid(q)[1] / P; b[y > 0.62 ? 0 : y > 0.36 ? 1 : 2].push(q); }
  return b;
}
function nearestPoly(polys, x, y) {
  let best = null, bd = Infinity;
  for (const q of polys) { const [cx, cy] = centroid(q); const d = (cx - x) ** 2 + (cy - y) ** 2; if (d < bd) { bd = d; best = q; } }
  return best;
}

// =============================================================================================

const NEUTRAL_BRUSH = { speed: 1, length: 1, jitter: 0.5, pulse: 0.8 };
const GENRE_FADE = 2.5; // s que tarda en asentarse la paleta/pincel de un género nuevo
const lerpBrush = (a, b, t) => ({ speed: a.speed + (b.speed - a.speed) * t, length: a.length + (b.length - a.length) * t, jitter: a.jitter + (b.jitter - a.jitter) * t, pulse: a.pulse + (b.pulse - a.pulse) * t });

export class Painter {
  constructor(view, direction) {
    this.view = view;
    this.W = view.width;
    this.H = view.height;
    this.P = Math.round(this.H * (1 - SCORE_BAND)); // alto del cuadro; debajo va la partitura
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.W;
    this.canvas.height = this.H;
    this.ctx = this.canvas.getContext('2d');
    this.band = document.createElement('canvas');
    this.band.width = this.W;
    this.band.height = this.H - this.P;
    this.bctx = this.band.getContext('2d');
    this.vctx = view.getContext('2d');
    this.setDirection(direction);
  }

  setDirection(direction) {
    this.dir = direction;
    // direction.genre (id de genre.js): su paleta, su pincel y su movimiento pictórico
    this.genre = GENRES[direction.genre] || null;
    if (this.genre) {
      direction.palette = this.genre.palette.slice();
      direction.movement ||= this.genre.paint;
    }
    this.palette = (direction.palette || []).map(hexToRgb);
    while (this.palette.length < 5) this.palette.push([128, 128, 160]);
    this.brush = { ...(this.genre?.brush || NEUTRAL_BRUSH) };
    this.palFrom = this.palette.map((c) => c.slice());
    this.brushFrom = { ...this.brush };
    this.gT = 1;
    this.underPrev = null;
    this.tonic = tonicOf(direction);
    this.tonicRgb = noteColor(this.tonic, { octave: 3.5, energy: 0.6 });
    this._build();
    this.reset();
  }

  _build() {
    const d = this.dir;
    this.movement = movementOf(d);
    this.lang = (this.movement && MOVES[this.movement]) || STYLES[d.style] || STYLES.impresionista;
    this.L = sceneLayout(this.W, this.H, d);
    this.cellBands = bandsOf(this.L.cells, this.P);
    this.facetBands = bandsOf(this.L.facets, this.P);
    this.underCanvas = renderUnderpainting(this.W, this.H, d);
    this.under = this.underCanvas.getContext('2d').getImageData(0, 0, this.W, this.H).data;
    const [lx, ly] = this.L.light, [fx, fy] = this.L.focus;
    this.diagAngle = Math.atan2(fy - ly, fx - lx);
  }

  /**
   * Cambia al género `id` (de genre.js) sin borrar lo pintado: la paleta y el pincel se funden
   * en ≈2,5 s, el movimiento pictórico pasa al del género y una veladura tenue anuncia el cambio.
   * @returns {boolean} true si cambió
   */
  setGenre(id) {
    const g = GENRES[id];
    if (!g || this.genre?.id === id) return false;
    const t = this.gT;
    this.palFrom = this.palette.map((c, i) => mixc(this.palFrom[i] || c, c, t));
    this.brushFrom = lerpBrush(this.brushFrom, this.brush, t);
    this.palette = g.palette.map(hexToRgb);
    this.brush = { ...g.brush };
    this.gT = 0;
    this.genre = g;
    Object.assign(this.dir, { genre: id, movement: g.paint, style: g.paint, palette: g.palette.slice() });
    this.underPrev = this.under;
    this._build();
    // veladura del nuevo color: no tapa, entona
    const c = this.ctx, col = this.palette[Math.floor(rand(0, 4))];
    const x = rand(0.2, 0.8) * this.W, y = rand(0.2, 0.8) * this.P, r = this.W * 0.7;
    c.save(); c.globalCompositeOperation = 'soft-light';
    const gr = c.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, css(col, 0.28)); gr.addColorStop(1, css(col, 0));
    c.fillStyle = gr; c.fillRect(0, 0, this.W, this.P);
    c.restore();
    return true;
  }

  /** Paleta en transición (del género anterior al actual). */
  _pal(i) {
    const k = ((i % 5) + 5) % 5;
    return this.gT >= 1 ? this.palette[k] : mixc(this.palFrom[k] || this.palette[k], this.palette[k], this.gT);
  }
  _brush() { return this.gT >= 1 ? this.brush : lerpBrush(this.brushFrom, this.brush, this.gT); }

  /** Cambia el estilo (o el movimiento) de pincelada sin borrar lo ya pintado. */
  setStyle(name) {
    this.dir.style = name;
    if (MOVEMENTS.includes(name) && !(name in STYLES)) this.dir.movement = name;
    else delete this.dir.movement;
    this._build();
  }

  reset() {
    const c = this.ctx, W = this.W, H = this.H;
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    // Fondo: degradado de la tonalidad (tónica arriba → dominante abajo), entonado con la paleta
    const top = mixc(noteColor(this.tonic, { octave: 3, energy: 0.5 }), this.palette[0], 0.3).map((v) => v * 0.55);
    const bottom = mixc(noteColor((this.tonic + 7) % 12, { octave: 2.4, energy: 0.45 }), this.palette[3], 0.3).map((v) => v * 0.5);
    const g = c.createLinearGradient(0, 0, W * 0.25, H);
    g.addColorStop(0, css(top)); g.addColorStop(1, css(bottom));
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // con género manda su paleta (p. ej. el fondo claro de la abstracción no va con el EDM oscuro)
    if (!this.genre) this.lang.ground?.(this);
    // Imprimatura: la composición del movimiento, apenas insinuada
    c.globalAlpha = this.lang.under ?? 0.15;
    c.drawImage(this.underCanvas, 0, 0);
    c.globalAlpha = 1;
    // Textura de lienzo
    for (let i = 0; i < 6000; i++) {
      c.fillStyle = `rgba(255,255,255,${rand(0, 0.03)})`;
      c.fillRect(rand(0, W), rand(0, H), 1, rand(1, 3));
    }
    // Estado musical
    this.t = 0;
    this.frame = 0;
    this.tick = 0;      // fracción de fotograma a 60 Hz acumulada (independiente del refresco)
    this.melAcc = 0;
    this.lastStepAt = null;
    this.beats = 0;
    this.objects = 0;
    this.waves = 0;
    this.lastBeat = performance.now() / 1000;
    this.cs = new Float32Array(12);   // croma rápido (lo que suena ahora)
    this.cl = new Float32Array(12);   // croma lento (armonía de fondo)
    this.cs[this.tonic] = this.cl[this.tonic] = 0.5;
    this.es = 0;
    this.oct = 4;
    this.bass = 0.33; this.treble = 0.33;
    this.tempo = Number(this.dir.tempo) > 0 ? Number(this.dir.tempo) : 0;
    this.lenK = 1;
    this.chordKey = '';
    this.lastChord = 0;
    this.melX = this.W * 0.05;
    this.signed = false;
    this._resetBand();
    this.caption = '';
    this.captionAlpha = 0;
    this.render();
  }

  // ---------- partitura de color
  _resetBand() {
    const b = this.bctx, W = this.W, h = this.band.height;
    const g = b.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#15110d'); g.addColorStop(1, '#0a0807');
    b.fillStyle = g; b.fillRect(0, 0, W, h);
    b.fillStyle = 'rgba(214,180,120,0.55)'; b.fillRect(0, 0, W, 1);
    this.bx0 = Math.round(W * 0.02); this.bx1 = Math.round(W * 0.98);
    this.by0 = Math.round(h * 0.2); this.by1 = Math.round(h * 0.84);
    b.fillStyle = '#060505'; b.fillRect(this.bx0, this.by0, this.bx1 - this.bx0, this.by1 - this.by0);
    b.strokeStyle = 'rgba(232,212,170,0.5)'; b.lineWidth = 1;
    b.strokeRect(this.bx0 - 1.5, this.by0 - 1.5, this.bx1 - this.bx0 + 3, this.by1 - this.by0 + 3);
    this.bcol = this.bx0;
    this.acc = new Float32Array(12);
    this.accE = 0; this.accN = 0; this.accBeat = false;
  }

  _writeBand(progress, chroma, energy, beat) {
    for (let i = 0; i < 12; i++) this.acc[i] += chroma[i];
    this.accE += energy; this.accN++; this.accBeat ||= beat;
    const x = Math.floor(this.bx0 + clamp(progress, 0, 1) * (this.bx1 - this.bx0));
    if (x <= this.bcol) { if (x < this.bcol - 4) this.bcol = x; return; }
    const b = this.bctx, n = this.accN, e = this.accE / n, w = x - this.bcol, y0 = this.by0, hh = this.by1 - this.by0;
    const avg = Array.from(this.acc, (v) => v / n);
    // fondo de la columna: el color del acorde (degradado RGB en el tiempo)
    const chord = chromaColor(avg, { octave: 3 + this.oct * 0.3, energy: e });
    const g = b.createLinearGradient(0, y0, 0, y0 + hh);
    g.addColorStop(0, css(mixc(chord, [255, 255, 255], 0.25), 0.35 + e * 0.5));
    g.addColorStop(1, css(mixc(chord, [0, 0, 0], 0.5), 0.35 + e * 0.5));
    b.fillStyle = '#060505'; b.fillRect(this.bcol, y0, w, hh);
    b.fillStyle = g; b.fillRect(this.bcol, y0, w, hh);
    // filas por círculo de quintas desde la tónica: un espectrograma de color
    const rh = hh / 12;
    for (let k = 0; k < 12; k++) {
      const pc = (this.tonic + k * 7) % 12, v = Math.pow(clamp(avg[pc], 0, 1), 1.6) * (0.3 + 0.9 * e);
      if (v < 0.03) continue;
      b.fillStyle = css(noteColor(pc, { octave: 4.2, energy: 0.95 }), Math.min(1, v));
      b.fillRect(this.bcol, y0 + hh - (k + 1) * rh, w, Math.ceil(rh));
    }
    if (this.accBeat) { b.fillStyle = 'rgba(255,244,220,0.85)'; b.fillRect(this.bcol, y0 - 4, 1, 3); }
    this.bcol = x;
    this.acc.fill(0); this.accE = 0; this.accN = 0; this.accBeat = false;
  }

  // ---------- utilidades para las marcas
  sample(x, y) {
    const xi = Math.max(0, Math.min(this.W - 1, x | 0));
    const yi = Math.max(0, Math.min(this.H - 1, y | 0));
    const i = (yi * this.W + xi) * 4;
    const u = this.under, c = [u[i], u[i + 1], u[i + 2]];
    // al cambiar de género, la imprimatura anterior se funde con la nueva
    if (this.underPrev && this.gT < 1) return mixc([this.underPrev[i], this.underPrev[i + 1], this.underPrev[i + 2]], c, this.gT);
    return c;
  }
  angle(x, y) {
    const jit = this.genre ? 0.6 + this._brush().jitter * 0.8 : 1;
    const turb = (this.dir.turbulence ?? 0.5) * (this.lang.turb ?? 0.6) * jit;
    return noise2(x * 0.004, y * 0.004 + this.t) * TAU * turb;
  }
  swirlAngle(x, y) {
    let best = null, bd = Infinity;
    for (const v of this.L.vortices) { const d = (v.x - x) ** 2 + (v.y - y) ** 2; if (d < bd) { bd = d; best = v; } }
    const n = (noise2(x * 0.006, y * 0.006 + this.t) - 0.5) * 1.6;
    if (!best || bd > (best.r * 2.2) ** 2) return n * 1.5 + (y > this.L.hz ? 0 : Math.sin(y * 0.02) * 0.6);
    return Math.atan2(y - best.y, x - best.x) + (Math.PI / 2) * best.spin + n * 0.4;
  }
  lightAt(x, y) {
    const [lx, ly] = this.L.light, [fx, fy] = this.L.focus;
    const dx = fx - lx, dy = fy - ly, L2 = dx * dx + dy * dy;
    const t = ((x - lx) * dx + (y - ly) * dy) / L2;
    const px = lx + dx * t, py = ly + dy * t;
    const d = Math.hypot(x - px, y - py);
    const along = t < -0.1 ? 0 : t > 1.6 ? 0.2 : 1 - Math.max(0, t - 1) * 1.3;
    return clamp(Math.exp(-((d / (this.W * 0.22)) ** 2)) * along + 0.07, 0, 1);
  }
  noteRgb(pc, octave, energy) { return noteColor(pc, { octave, energy }); }

  _pickPc() {
    const c = this.cs;
    let tot = 0;
    for (let i = 0; i < 12; i++) tot += c[i] * c[i];
    if (tot < 1e-4) return this.tonic;
    let r = Math.random() * tot;
    for (let i = 0; i < 12; i++) { r -= c[i] * c[i]; if (r <= 0) return i; }
    return 11;
  }
  _topPcs(n = 3) {
    return Array.from(this.cs, (v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, n).filter(([v]) => v > 0.05).map(([, i]) => i).concat(this.tonic).slice(0, n);
  }

  /**
   * Avanza un fotograma. Todo se escala con el tiempo real transcurrido (dt), así el cuadro
   * evoluciona igual a 30, 60 o 120 Hz.
   * @param {object} f rasgos de LiveAnalyzer.read()
   * @param {number} progress 0..1 posición en la canción (o en la sesión)
   * @param {{ dt?: number, figures?: (ctx: CanvasRenderingContext2D, dt: number) => void }} [opts]
   *   dt: segundos desde el fotograma anterior (si no, se mide); figures: pinta figuras en el lienzo
   *   justo antes del único render() del fotograma.
   */
  step(f, progress, opts = {}) {
    f = f || {};
    progress = clamp(Number(progress) || 0, 0, 1);
    const now = performance.now() / 1000;
    let dt = Number(opts?.dt);
    if (!(dt >= 0)) dt = this.lastStepAt == null ? 1 / 60 : now - this.lastStepAt;
    this.lastStepAt = now;
    dt = clamp(dt, 0, 0.1);
    const k60 = dt * 60; // fotogramas de 60 Hz que equivale este paso
    const ema = (a) => 1 - Math.pow(1 - a, k60); // coeficiente por fotograma de 60 Hz → por dt
    const lang = this.lang, ctx = this.ctx;
    const energy = clamp(Number(f.energy) || 0, 0, 1);
    if (this.gT < 1) { this.gT = Math.min(1, this.gT + dt / GENRE_FADE); if (this.gT >= 1) this.underPrev = null; }
    const brush = this.genre ? this._brush() : NEUTRAL_BRUSH;

    // --- análisis musical suavizado
    const pc0 = Number.isFinite(f.pitchClass) ? ((f.pitchClass % 12) + 12) % 12 : this.tonic;
    const ch = f.chroma && f.chroma.length === 12 ? f.chroma : null;
    const aS = ema(0.3), aL = ema(0.03);
    for (let i = 0; i < 12; i++) {
      const v = ch ? clamp(ch[i] || 0, 0, 1) : (i === pc0 ? 1 : 0);
      this.cs[i] += (v - this.cs[i]) * aS;
      this.cl[i] += (v - this.cl[i]) * aL;
    }
    this.es += (energy - this.es) * ema(0.2);
    const a1 = ema(0.1);
    this.bass += ((f.bass ?? 0.33) - this.bass) * a1;
    this.treble += ((f.treble ?? 0.33) - this.treble) * a1;
    const pitch = f.pitch && f.pitch.clarity >= 0.55 && Number.isFinite(f.pitch.midi) ? f.pitch : null;
    const octTarget = pitch ? pitch.midi / 12 - 1 : clamp(1 + Math.log2(Math.max(60, f.centroid || 600) / 55), 2, 7);
    this.oct += (octTarget - this.oct) * a1;
    if (f.bpm > 0) this.tempo = this.tempo ? this.tempo + (f.bpm - this.tempo) * ema(0.05) : f.bpm;

    // --- pulso
    const period = this.tempo ? 60 / this.tempo : 0.5;
    let beat;
    if (f.bpm > 0 && 'beat' in f) beat = !!f.beat;
    else beat = !!f.onset && now - this.lastBeat > (this.tempo ? period * 0.45 : 0.18);
    if (!beat && this.tempo && !('beat' in f) && energy > 0.15 && now - this.lastBeat > period) beat = true;
    if (beat) { this.lastBeat = now; this.beats++; }
    const env = Math.exp(-(now - this.lastBeat) / (period * 0.45)); // 1 justo en el pulso, decae entre pulsos
    this.lenK = this.tempo ? clamp(this.tempo / 100, 0.55, 1.9) : 0.8 + this.es * 0.6;
    this.t += (0.002 + this.es * 0.006) * this.lenK * k60 * brush.speed;

    // --- cambio de acorde: el fondo se reentona (veladura soft-light del nuevo acorde)
    const top = this._topPcs(2);
    const key = top.slice().sort((a, b) => a - b).join('-');
    if (key !== this.chordKey && now - this.lastChord > Math.max(0.6, period * 2) && energy > 0.08) {
      this.chordKey = key;
      this.lastChord = now;
      const col = (this.physics ? this.physics.chromaColor : chromaColor)(this.cs, { octave: this.oct, energy: this.es });
      this.physics?.chord(this, this._topPcs(2), now);
      const x = rand(0, this.W), y = rand(0, this.P), r = this.W * rand(0.4, 0.8);
      ctx.save(); ctx.globalCompositeOperation = 'soft-light';
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, css(col, 0.22)); g.addColorStop(1, css(col, 0));
      ctx.fillStyle = g; ctx.fillRect(0, 0, this.W, this.P);
      ctx.restore();
    }

    // --- pinceladas
    const coarse = 1.7 - progress * 1.2; // de lo grueso a lo fino, como un pintor que detalla
    const silent = energy < 0.03;
    // con género, el pulso del pincel decide cuánto depende la densidad del golpe
    const density = this.genre ? Math.max(0.3, lang.density ?? 1) : (lang.density ?? 1);
    const pulseK = 0.55 * (this.genre ? brush.pulse / 0.8 : 1);
    const perFrame = silent ? 2 : (8 + this.es * 55) * density * (1 - pulseK + pulseK * env);
    let count = perFrame * k60;
    count = Math.floor(count) + (Math.random() < count % 1 ? 1 : 0);
    if (beat && !silent) count += Math.round(25 * density * (this.genre ? brush.pulse : 1));
    const regW = [1.8, 1, 0.45], regOct = [-1.3, 0, 1.4];
    const bP = this.bass, tP = this.treble, mP = Math.max(0.05, 1 - bP - tP);
    const mix = lang.mix ?? 0.55;
    const jit = 10 * (1 - progress * 0.6) * (this.genre ? 0.5 + brush.jitter : 1);
    const lenB = this.genre ? brush.length : 1;
    const gMix = this.genre ? 0.42 : 0; // cuánto tira la paleta del género
    for (let i = 0; i < count; i++) {
      const r = Math.random() * (bP + mP + tP);
      const reg = r < bP ? 0 : r < bP + mP ? 1 : 2;
      const pos = lang.place ? lang.place(this, reg) : regPlace(this, reg);
      const pc = this._pickPc();
      const note = (this.physics ? this.physics.noteColor : noteColor)(pc, { octave: this.oct + regOct[reg] + rand(-0.3, 0.3), energy: this.es });
      const m = {
        x: pos.x, y: pos.y, poly: pos.poly, field: pos.field, reg, pc, e: this.es,
        w: Math.max(1, (lang.width ?? 7) * coarse * (0.55 + this.es * 0.9) * regW[reg] * rand(0.6, 1.3)),
        len: (lang.len ?? 18) * coarse * this.lenK * (0.6 + this.es) * rand(0.7, 1.3) * lenB,
        a: (lang.alpha ?? 0.7) * (0.55 + 0.45 * env) * rand(0.7, 1),
      };
      let col = mixc(this.sample(m.x, m.y), note, mix);
      if (lang.tone) col = lang.tone(this, col, m.x, m.y, m);
      // la paleta del género va después del tono del movimiento: así dos géneros con el mismo
      // movimiento (p. ej. K-pop y hip-hop, ambos pop art) no se pintan iguales
      if (gMix) col = mixc(col, this._pal(pc + reg), gMix);
      m.col = [col[0] + rand(-jit, jit), col[1] + rand(-jit, jit), col[2] + rand(-jit, jit)];
      (MARK[lang.mark] || MARK.flow)(this, m);
    }

    // --- melodía: un hilo que cruza el cuadro a la altura de la nota
    const every = lang.melodyEvery ?? 3;
    this.melAcc += k60; // un hilo cada `every` fotogramas de 60 Hz, a cualquier refresco
    const melDue = this.melAcc >= every;
    if (melDue) this.melAcc = Math.min(this.melAcc - every, every);
    if (pitch && energy > 0.05 && melDue) {
      this.melX += (this.W / ((this.tempo ? period * 16 : 8) * 60)) * (0.6 + this.es) * (lang.melodyEvery ?? 3);
      if (this.melX > this.W * 0.97) this.melX = this.W * 0.03;
      let x = this.melX + rand(-6, 6), y = clamp(this.P * (1 - (pitch.midi - 36) / 60), this.P * 0.04, this.P * 0.96);
      let poly;
      if (lang.near === 'cells' && this.L.cells.length) { poly = nearestPoly(this.L.cells, x, y); [x, y] = centroid(poly); }
      else if (lang.near === 'facets' && this.L.facets.length) { poly = nearestPoly(this.L.facets, x, y); [x, y] = centroid(poly); }
      const pcm = ((Math.round(pitch.midi) % 12) + 12) % 12;
      const m = { x, y, poly, reg: pitch.midi > 72 ? 2 : pitch.midi < 52 ? 0 : 1, pc: pcm, e: this.es, w: Math.max(2, (lang.width ?? 7) * 0.7), len: (lang.len ?? 18) * this.lenK, a: Math.min(1, (lang.alpha ?? 0.7) * 1.1) };
      if (lang.place === MOVES.minimalismo.place) m.field = this.L.fields.find((fl) => y >= fl.y && y <= fl.y + fl.h);
      let col = mixc(this.sample(x, y), (this.physics ? this.physics.noteColor : noteColor)(pcm, { octave: pitch.midi / 12 - 1, energy: this.es }), Math.max(0.7, mix));
      if (lang.tone) col = lang.tone(this, col, x, y, m);
      m.col = col;
      (MARK[lang.mark] || MARK.flow)(this, m);
    }

    // --- gesto en el pulso
    if (beat && !silent) {
      const pcs = this._topPcs(3);
      let bcol = (this.physics ? this.physics.chromaColor : chromaColor)(this.cs, { octave: this.oct, energy: Math.max(0.5, this.es) });
      this.physics?.beat(this, this._topPcs(4), this.es, this.treble);
      if (gMix) bcol = mixc(bcol, this._pal(this.beats), 0.4);
      const s = { e: this.es, pcs, col: bcol };
      if (lang.beat) lang.beat(this, s);
      else if (!lang.noSplash && this.es > 0.4) {
        const cx = rand(0, this.W), cy = rand(0, this.P);
        for (let k = 0; k < 14; k++) MARK.dot(this, { x: cx + rand(-40, 40), y: cy + rand(-40, 40), col: noteColor(pcs[k % pcs.length], { octave: this.oct, energy: 1 }), w: rand(2, 9), a: 0.4 });
      }
    }
    // ganchos por fotograma de 60 Hz (p.frame % N): se llaman tantas veces como fotogramas equivalga dt
    this.tick += k60;
    while (this.tick >= 1) { this.tick -= 1; this.frame++; lang.frame?.(this, f); }

    this._writeBand(progress, this.cs, energy, beat);

    // Subtítulos: lo que "siente" la IA en cada sección
    let current = '';
    for (const c of this.dir.captions || []) if (progress >= c.at) current = c.text;
    if (current !== this.caption) { this.caption = current; this.captionAlpha = 0; }
    this.captionAlpha = Math.min(1, this.captionAlpha + 0.02 * k60);
    if (typeof opts?.figures === 'function') opts.figures(ctx, dt);
    this.physics?.frame(this, dt, pitch);
    this.render();
  }

  /** Física de ondas y óptica: colores por longitud de onda, interferencia, Lissajous, prisma, pompas. */
  // (se carga aparte, sólo si se prende: no pesa en la carga inicial)
  setPhysics(on) {
    this.physicsOn = !!on;
    if (!on) { this.physics = null; return Promise.resolve(); }
    return import('./physics-layer.js').then((m) => { if (this.physicsOn) this.physics = new m.PhysicsLayer(this.W, this.P); });
  }

  render(showCaption = true) {
    const v = this.vctx;
    v.drawImage(this.canvas, 0, 0);
    if (!this.signed) {
      v.drawImage(this.band, 0, this.P);
      if (this.bcol > this.bx0) {
        v.fillStyle = 'rgba(255,240,210,0.75)';
        v.fillRect(this.bcol, this.P + this.by0 - 2, 1, this.by1 - this.by0 + 4);
      }
    }
    if (this.physics && !this.signed) this.physics.overlay(v, this.W, this.P);
    if (showCaption && this.caption) drawCaption(v, this.W, this.H, this.caption, this.captionAlpha, this.H - this.P);
  }

  /** Firma final del cuadro (queda pintada en el lienzo, sobre la partitura de color). */
  sign() {
    this.caption = '';
    const c = this.ctx, W = this.W, P = this.P;
    c.globalCompositeOperation = 'source-over';
    this.lang.finish?.(this);
    // barniz: viñeta suave
    if (!['popart', 'minimalismo', 'abstracto'].includes(this.movement)) {
      const g = c.createRadialGradient(W / 2, P / 2, Math.min(W, P) * 0.35, W / 2, P / 2, Math.hypot(W, P) * 0.6);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.32)');
      c.fillStyle = g; c.fillRect(0, 0, W, P);
    }
    // la partitura queda fijada al pie
    c.drawImage(this.band, 0, P);
    this.signed = true;
    const fs = Math.round(this.H * 0.026);
    c.font = `italic ${fs}px "Cormorant Garamond", Georgia, serif`;
    c.textAlign = 'right';
    const text = `${this.dir.title || 'Sin título'} — Sinestesia`;
    const y = P - fs * 0.7;
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillText(text, W - fs + 1, y + 1);
    c.fillStyle = 'rgba(255,248,235,0.9)'; c.fillText(text, W - fs, y);
    // cartela del museo en la propia franja
    const label = [this.lang.label || (this.dir.style ? this.dir.style[0].toUpperCase() + this.dir.style.slice(1) : ''), `${NOTE_NAMES_ES[this.tonic]}`, this.tempo ? `${Math.round(this.tempo)} BPM` : ''].filter(Boolean).join(' · ');
    const ls = Math.max(9, Math.round(this.H * 0.016));
    c.font = `${ls}px "Cormorant Garamond", Georgia, serif`;
    c.textAlign = 'left';
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillText(label, fs + 1, y + 1);
    c.fillStyle = 'rgba(255,248,235,0.75)'; c.fillText(label, fs, y);
    this.render(false);
  }
}

/** Subtítulo centrado. `bottom` reserva espacio al pie (p. ej. la partitura de color). */
export function drawCaption(v, W, H, text, alpha = 1, bottom = 0) {
  const fs = Math.round(H * 0.032);
  v.font = `italic ${fs}px "Cormorant Garamond", Georgia, serif`;
  v.textAlign = 'center';
  const y = bottom ? H - bottom - fs * 0.9 : H - fs * 1.6;
  const w = Math.min(W - 20, v.measureText(text).width + fs * 1.6);
  v.fillStyle = `rgba(0,0,0,${0.45 * alpha})`;
  v.fillRect(W / 2 - w / 2, y - fs * 1.1, w, fs * 1.6);
  v.fillStyle = `rgba(255,248,235,${alpha})`;
  v.fillText(text, W / 2, y, W - 40);
}
