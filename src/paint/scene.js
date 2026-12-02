// Construye la "imagen base" (underpainting) de la escena que la IA imaginó, y la geometría
// compartida (ventanas góticas, facetas cubistas, columnas, campos de color…) que el pintor
// usa para que cada movimiento artístico tenga su propio lenguaje.
// El pintor nunca muestra la imagen base tal cual: solo toma sus colores pincelada a pincelada.

import { NOTE_HUE, noteColor } from './notecolor.js';

export const ELEMENTS = [
  'luna', 'sol', 'estrellas', 'agua', 'olas', 'montañas', 'árboles',
  'nubes', 'ciudad', 'figura', 'flores', 'niebla', 'campo', 'aurora',
  // arquitectura y objetos de los movimientos
  'arcos', 'vitral', 'columnas', 'escalera', 'poliedro', 'cipreses', 'esferas', 'fuji',
];

export const MOVEMENTS = [
  'medieval', 'gotico', 'renacimiento', 'barroco', 'rococo', 'neoclasicismo', 'romanticismo',
  'impresionismo', 'postimpresionismo', 'expresionismo', 'cubismo', 'surrealismo', 'abstracto',
  'ukiyoe', 'popart', 'minimalismo',
];

/** Proporción de alto reservada a la "partitura de color" al pie del cuadro. */
export const SCORE_BAND = 0.07;

// Elementos que cada movimiento añade por su cuenta a la escena
const MOVEMENT_ELEMENTS = {
  medieval: ['arcos', 'figura'],
  gotico: ['arcos', 'vitral'],
  renacimiento: ['arcos', 'columnas', 'figura'],
  barroco: ['figura'],
  rococo: ['nubes', 'árboles', 'flores'],
  neoclasicismo: ['columnas', 'escalera'],
  romanticismo: ['nubes', 'montañas', 'figura'],
  impresionismo: [],
  postimpresionismo: ['cipreses', 'estrellas'],
  expresionismo: [],
  cubismo: ['poliedro'],
  surrealismo: ['esferas', 'escalera'],
  abstracto: [],
  ukiyoe: ['olas', 'fuji'],
  popart: [],
  minimalismo: [],
};

const ALIASES = {
  romanico: 'medieval', bizantino: 'medieval', gotica: 'gotico', renacentista: 'renacimiento', renaissance: 'renacimiento',
  barroca: 'barroco', baroque: 'barroco', rococó: 'rococo', neoclasico: 'neoclasicismo', neoclasica: 'neoclasicismo',
  romantico: 'romanticismo', romantica: 'romanticismo', impresionista: 'impresionismo', postimpresionista: 'postimpresionismo',
  expresionista: 'expresionismo', cubista: 'cubismo', surrealista: 'surrealismo', abstraccion: 'abstracto',
  ukiyo: 'ukiyoe', pop: 'popart', minimalista: 'minimalismo',
};
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');

/** Movimiento efectivo de una dirección (dir.movement, o un estilo que sea un movimiento). */
export function movementOf(dir) {
  const m = norm(dir?.movement);
  if (MOVEMENTS.includes(m)) return m;
  if (ALIASES[m]) return ALIASES[m];
  const s = norm(dir?.style);
  // 'abstracto' como estilo clásico se mantiene como estilo; el resto de movimientos sí cuentan
  if (MOVEMENTS.includes(s) && s !== 'abstracto') return s;
  return null;
}

export function hexToRgb(hex) {
  const h = String(hex || '#888888').replace('#', '').padEnd(6, '8');
  return [h.slice(0, 2), h.slice(2, 4), h.slice(4, 6)].map((p) => {
    const v = parseInt(p, 16);
    return Number.isFinite(v) ? v : 128;
  });
}

/** [r,g,b] 0-255 → [h 0-360, s 0-1, l 0-1] */
export function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn;
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h;
  if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (mx === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

/** Tónica (0-11): la de la dirección o, si falta, la nota cuyo color se parece más a la paleta. */
export function tonicOf(dir) {
  if (Number.isFinite(dir?.tonic)) return ((Math.round(dir.tonic) % 12) + 12) % 12;
  const [h, s] = rgbToHsl(...hexToRgb(dir?.palette?.[1] || dir?.palette?.[0] || '#c04040'));
  if (s < 0.08) return 0;
  let best = 0, bd = 1e9;
  NOTE_HUE.forEach((nh, i) => { const d = Math.min(Math.abs(nh - h), 360 - Math.abs(nh - h)); if (d < bd) { bd = d; best = i; } });
  return best;
}

const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a, b, t) => a.map((v, i) => v * (1 - t) + b[i] * t);
const shade = (c, k) => c.map((v) => Math.max(0, Math.min(255, v * k)));
const GOLD = [206, 160, 72];

// Generador determinista para que la misma dirección produzca la misma escena
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
function hash(str) {
  let h = 2166136261;
  for (const ch of String(str)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function centroid(poly) {
  let x = 0, y = 0;
  for (const p of poly) { x += p[0]; y += p[1]; }
  return [x / poly.length, y / poly.length];
}

/** Puntos de un arco (apuntado u ojival / de medio punto) desde el arranque izquierdo al derecho. */
function archPoints(x, w, s, pointed, steps = 14) {
  const pts = [];
  if (pointed) {
    for (let i = 0; i <= steps; i++) { const t = Math.PI - (Math.PI / 3) * (i / steps); pts.push([x + w + w * Math.cos(t), s - w * Math.sin(t)]); }
    for (let i = 1; i <= steps; i++) { const t = Math.PI / 3 - (Math.PI / 3) * (i / steps); pts.push([x + w * Math.cos(t), s - w * Math.sin(t)]); }
  } else {
    for (let i = 0; i <= steps * 2; i++) { const t = Math.PI - Math.PI * (i / (steps * 2)); pts.push([x + w / 2 + (w / 2) * Math.cos(t), s - (w / 2) * Math.sin(t)]); }
  }
  return pts;
}

/** Retícula irregular de puntos compartidos → polígonos (vidrieras y facetas). */
function jitterGrid(R, x0, y0, w, h, cols, rows, jit, split) {
  const P = [];
  for (let j = 0; j <= rows; j++) {
    P.push([]);
    for (let i = 0; i <= cols; i++) {
      const edgeX = i === 0 || i === cols, edgeY = j === 0 || j === rows;
      P[j].push([
        x0 + (w * i) / cols + (edgeX ? 0 : (R() - 0.5) * jit * (w / cols)),
        y0 + (h * j) / rows + (edgeY ? 0 : (R() - 0.5) * jit * (h / rows)),
      ]);
    }
  }
  const out = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = P[j][i], b = P[j][i + 1], c = P[j + 1][i + 1], d = P[j + 1][i];
      if (split && R() < split) {
        if (R() < 0.5) { out.push([a, b, c], [a, c, d]); } else { out.push([a, b, d], [b, c, d]); }
      } else out.push([a, b, c, d]);
    }
  }
  return out;
}

/**
 * Geometría determinista de la escena según el movimiento. El pintor y la imagen base la comparten.
 */
export function sceneLayout(W, H, dir) {
  const movement = movementOf(dir);
  const seed = hash(JSON.stringify(dir.elements || []) + (dir.title || '') + (movement || dir.style || ''));
  const R = rng(seed);
  const P = Math.round(H * (1 - SCORE_BAND)); // alto pintable (la franja inferior es la partitura)
  const hz = P * Math.max(0.25, Math.min(0.85, dir.horizon ?? (movement === 'surrealismo' ? 0.62 : 0.6)));
  const elements = new Set([...(dir.elements || []), ...(MOVEMENT_ELEMENTS[movement] || [])]);
  const L = {
    movement, seed, W, H, P, hz, elements, tonic: tonicOf(dir),
    vp: [W * (0.5 + (R() - 0.5) * 0.08), hz],
    light: [W * (0.1 + R() * 0.12), P * (0.04 + R() * 0.08)],
    focus: [W * (0.48 + R() * 0.12), P * (0.48 + R() * 0.1)],
    windows: [], cells: [], arches: [], halos: [], facets: [], columns: [], vortices: [], fields: [], spheres: [],
    rose: null,
  };

  if (movement === 'gotico' || (elements.has('vitral') && movement !== 'medieval')) {
    // Cuatro lancetas ojivales bajo un rosetón
    const n = W / H > 1.2 ? 4 : 3;
    const span = W * (n === 4 ? 0.74 : 0.7), ww = span / n * 0.62, gap = (span - ww * n) / (n - 1);
    const x0 = (W - span) / 2, top = P * 0.44, bottom = P * 0.94;
    for (let k = 0; k < n; k++) {
      const x = x0 + k * (ww + gap), s = top + ww * 0.9;
      const arch = archPoints(x, ww, s, true);
      L.windows.push({ x, w: ww, s, bottom, arch, outline: [[x, bottom], ...arch, [x + ww, bottom]] });
      // cuerpo: retícula irregular 2×7
      for (const c of jitterGrid(R, x, s, ww, bottom - s, 2, 7, 0.5, 0.25)) L.cells.push(c);
      // cabeza ojival: abanico de 4 piezas
      const cx = x + ww / 2, per = Math.floor(arch.length / 4);
      for (let q = 0; q < 4; q++) {
        const seg = arch.slice(q * per, q === 3 ? arch.length : (q + 1) * per + 1);
        L.cells.push([[cx, s], ...seg]);
      }
      L.arches.push({ pts: arch, x, w: ww, s, bottom });
    }
    // Rosetón: anillos × sectores
    const rr = Math.min(P * 0.17, W * 0.12), rc = [W / 2, P * 0.22];
    L.rose = { x: rc[0], y: rc[1], r: rr };
    const rings = [0, 0.32, 0.66, 1];
    for (let i = 0; i < 3; i++) {
      const sectors = i === 0 ? 6 : 12;
      for (let k = 0; k < sectors; k++) {
        const a0 = (k / sectors) * Math.PI * 2, a1 = ((k + 1) / sectors) * Math.PI * 2;
        const poly = [];
        for (let t = 0; t <= 4; t++) { const a = a0 + (a1 - a0) * (t / 4); poly.push([rc[0] + Math.cos(a) * rr * rings[i + 1], rc[1] + Math.sin(a) * rr * rings[i + 1]]); }
        for (let t = 4; t >= 0; t--) { const a = a0 + (a1 - a0) * (t / 4); poly.push([rc[0] + Math.cos(a) * rr * rings[i], rc[1] + Math.sin(a) * rr * rings[i]]); }
        L.cells.push(poly);
      }
    }
  }
  if (movement === 'medieval') {
    // Arquería de medio punto con figuras planas y nimbos dorados
    const n = 3, span = W * 0.84, ww = span / n * 0.84, gap = (span - ww * n) / (n - 1), x0 = (W - span) / 2;
    for (let k = 0; k < n; k++) {
      const x = x0 + k * (ww + gap), s = P * 0.36, bottom = P * 0.92;
      const arch = archPoints(x, ww, s, false);
      L.arches.push({ pts: arch, x, w: ww, s, bottom });
      L.halos.push([x + ww / 2, s - ww * 0.12, ww * 0.16]);
      if (elements.has('vitral')) for (const c of jitterGrid(R, x + ww * 0.3, s - ww * 0.3, ww * 0.4, ww * 0.25, 3, 2, 0.4, 0.3)) L.cells.push(c);
    }
  }
  if (movement === 'cubismo' || elements.has('poliedro') && movement === 'cubismo') {
    const cols = W / H > 1.2 ? 13 : 9, rows = 9;
    L.facets = jitterGrid(R, 0, 0, W, P, cols, rows, 0.9, 0.7);
  }
  if (elements.has('columnas')) {
    if (movement === 'renacimiento') {
      L.columns.push({ x: W * 0.08, w: W * 0.045, top: P * 0.1, bottom: P * 0.95 });
      L.columns.push({ x: W * 0.92 - W * 0.045, w: W * 0.045, top: P * 0.1, bottom: P * 0.95 });
    } else {
      const n = W / H > 1.2 ? 6 : 4, span = W * 0.7, cw = span / n * 0.36, gap = (span - cw * n) / (n - 1);
      for (let k = 0; k < n; k++) L.columns.push({ x: (W - span) / 2 + k * (cw + gap), w: cw, top: P * 0.3, bottom: P * 0.8 });
    }
  }
  if (movement === 'postimpresionismo') {
    const n = 3 + Math.floor(R() * 3);
    for (let k = 0; k < n; k++) L.vortices.push({ x: W * (0.1 + R() * 0.8), y: hz * (0.15 + R() * 0.6), r: H * (0.08 + R() * 0.12), spin: R() < 0.5 ? 1 : -1 });
  }
  if (movement === 'minimalismo') {
    const m = W * 0.07, k = R() < 0.55 ? 2 : 3;
    const tops = k === 2 ? [[0.07, 0.55], [0.6, 0.93]] : [[0.06, 0.34], [0.39, 0.62], [0.67, 0.93]];
    for (const [a, b] of tops) L.fields.push({ x: m, y: P * a, w: W - 2 * m, h: P * (b - a) });
  }
  if (elements.has('esferas')) {
    const n = 3 + Math.floor(R() * 3);
    for (let k = 0; k < n; k++) L.spheres.push({ x: W * (0.12 + R() * 0.76), y: hz * (0.25 + R() * 0.6), r: H * (0.025 + R() * 0.05) });
  }
  return L;
}

// ---------------------------------------------------------------------------------------------
// Imagen base

function paletteOf(dir) {
  const pal = (dir.palette || []).map(hexToRgb);
  while (pal.length < 5) pal.push([110, 120, 150]);
  return pal;
}

function polyPath(g, poly) {
  g.beginPath();
  g.moveTo(poly[0][0], poly[0][1]);
  for (let i = 1; i < poly.length; i++) g.lineTo(poly[i][0], poly[i][1]);
  g.closePath();
}

export function renderUnderpainting(W, H, dir) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const L = sceneLayout(W, H, dir);
  const R = rng(L.seed ^ 0x9e3779b9);
  const pal = paletteOf(dir);
  const tc = noteColor(L.tonic, { octave: 4, energy: 0.6 });
  const S = { g, c, W, H, P: L.P, hz: L.hz, R, pal, tc, L, has: (e) => L.elements.has(e) };
  const mv = L.movement;

  if (mv === 'gotico') sacred(S, true);
  else if (mv === 'medieval') sacred(S, false);
  else if (mv === 'minimalismo') rothko(S);
  else if (mv === 'abstracto') kandinskyGround(S);
  else if (mv === 'ukiyoe') ukiyoe(S);
  else if (mv === 'surrealismo') surreal(S);
  else landscape(S);

  // Arquitectura y objetos añadidos
  if (mv !== 'gotico' && mv !== 'medieval') {
    if (S.has('escalera')) stairs(S);
    if (S.has('columnas')) columns(S);
    if (S.has('arcos') && mv === 'renacimiento') loggia(S);
    if (S.has('cipreses')) cypresses(S);
    if (S.has('esferas')) spheres(S);
    if (S.has('poliedro')) polyhedron(S);
  }

  // Filtros de movimiento sobre la escena
  if (mv === 'renacimiento') renaissance(S);
  else if (mv === 'barroco') baroque(S);
  else if (mv === 'rococo') rococo(S);
  else if (mv === 'romanticismo') romantic(S);
  else if (mv === 'postimpresionismo') swirls(S);
  else if (mv === 'expresionismo') expressionist(S);
  else if (mv === 'cubismo') cubist(S);
  else if (mv === 'popart') popart(S);
  else if (mv === 'neoclasicismo') neoclassic(S);
  return c;
}

// ---------- paisaje (base de la mayoría de movimientos)

function landscape(S) {
  const { g, c, W, H, P, hz, R, pal, tc, L, has } = S;
  const [skyTop0, skyLow, ground, deep, light] = pal;
  const skyTop = mix(skyTop0, tc, 0.3);
  let gr = g.createLinearGradient(0, 0, 0, hz);
  gr.addColorStop(0, rgb(skyTop));
  gr.addColorStop(1, rgb(skyLow));
  g.fillStyle = gr; g.fillRect(0, 0, W, hz);
  gr = g.createLinearGradient(0, hz, 0, H);
  gr.addColorStop(0, rgb(ground));
  gr.addColorStop(1, rgb(deep));
  g.fillStyle = gr; g.fillRect(0, hz, W, H - hz);

  if (has('aurora')) {
    for (let i = 0; i < 5; i++) {
      g.strokeStyle = rgb(mix(light, [80, 255, 180], 0.5), 0.18);
      g.lineWidth = H * 0.08;
      g.beginPath();
      const y0 = hz * (0.2 + i * 0.08);
      g.moveTo(0, y0);
      g.bezierCurveTo(W * 0.3, y0 - H * 0.15, W * 0.6, y0 + H * 0.1, W, y0 - H * 0.05);
      g.stroke();
    }
  }
  if (has('estrellas')) {
    for (let i = 0; i < 260; i++) {
      g.fillStyle = rgb(mix(light, [255, 255, 255], 0.6), 0.5 + R() * 0.5);
      g.beginPath();
      g.arc(R() * W, R() * hz * 0.9, R() * 2.2 + 0.4, 0, Math.PI * 2);
      g.fill();
    }
  }
  const orb = (color, x, y, r, glow) => {
    const rg = g.createRadialGradient(x, y, r * 0.2, x, y, r * glow);
    rg.addColorStop(0, rgb(color, 0.9));
    rg.addColorStop(0.35, rgb(color, 0.35));
    rg.addColorStop(1, rgb(color, 0));
    g.fillStyle = rg; g.beginPath(); g.arc(x, y, r * glow, 0, Math.PI * 2); g.fill();
    g.fillStyle = rgb(mix(color, [255, 255, 255], 0.5));
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  };
  let orbPos = null;
  if (has('luna')) {
    orbPos = [W * (0.62 + R() * 0.2), hz * 0.3, H * 0.07];
    orb(mix(light, [235, 235, 255], 0.5), ...orbPos, 5);
  }
  if (has('sol')) {
    orbPos = [W * (0.2 + R() * 0.6), hz * 0.55, H * 0.09];
    orb(mix(light, [255, 200, 90], 0.5), ...orbPos, 6);
  }
  L.orb = orbPos;
  if (has('nubes')) {
    for (let i = 0; i < 9; i++) {
      const x = R() * W, y = R() * hz * 0.7, rx = W * (0.08 + R() * 0.12);
      const rg = g.createRadialGradient(x, y, 0, x, y, rx);
      rg.addColorStop(0, rgb(mix(skyLow, [255, 255, 255], 0.5), 0.55));
      rg.addColorStop(1, rgb(skyLow, 0));
      g.fillStyle = rg;
      g.beginPath(); g.ellipse(x, y, rx, rx * 0.35, 0, 0, Math.PI * 2); g.fill();
    }
  }
  if (has('fuji') && L.movement !== 'ukiyoe') fuji(S, W * 0.66, hz, H * 0.22);
  if (has('montañas')) {
    for (let layer = 0; layer < 3; layer++) {
      g.fillStyle = rgb(mix(shade(deep, 0.8), skyLow, 0.55 - layer * 0.2));
      g.beginPath(); g.moveTo(0, hz);
      let y = hz - H * (0.12 + layer * 0.04);
      for (let x = 0; x <= W; x += W / 40) {
        y += (R() - 0.5) * H * 0.05;
        y = Math.min(hz - H * 0.02, Math.max(hz - H * 0.3, y));
        g.lineTo(x, y);
      }
      g.lineTo(W, hz); g.closePath(); g.fill();
    }
  }
  if (has('ciudad')) {
    let x = 0;
    while (x < W) {
      const w = W * (0.03 + R() * 0.05), h = H * (0.08 + R() * 0.25);
      g.fillStyle = rgb(shade(deep, 0.6));
      g.fillRect(x, hz - h, w, h);
      for (let wy = hz - h + 8; wy < hz - 6; wy += 14)
        for (let wx = x + 5; wx < x + w - 5; wx += 11)
          if (R() > 0.55) { g.fillStyle = rgb(mix(light, [255, 220, 140], 0.5), 0.9); g.fillRect(wx, wy, 4, 6); }
      x += w + 2;
    }
  }
  if (has('agua') || has('olas')) {
    g.save(); g.globalAlpha = 0.55;
    g.translate(0, hz * 2); g.scale(1, -1);
    g.drawImage(c, 0, 0, W, hz, 0, 0, W, hz);
    g.restore();
    for (let y = hz; y < H; y += 5) {
      g.fillStyle = rgb(mix(deep, skyLow, R() * 0.4), 0.35);
      g.fillRect(R() * -50, y, W + 100, 2 + R() * 2);
    }
    if (orbPos) {
      for (let y = hz + 4; y < H; y += 7) {
        const spread = (y - hz) * 0.25 + 10;
        g.fillStyle = rgb(mix(light, [255, 255, 255], 0.5), 0.5 * (1 - (y - hz) / (H - hz)));
        g.fillRect(orbPos[0] - spread * R(), y, spread * (0.5 + R()), 3);
      }
    }
    if (has('olas')) {
      g.strokeStyle = rgb(mix(light, [255, 255, 255], 0.6), 0.5);
      g.lineWidth = 3;
      for (let i = 0; i < 30; i++) {
        const y = hz + R() * (H - hz), x = R() * W, w = W * 0.1;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 14, x + w, y); g.stroke();
      }
    }
  }
  if (has('campo')) {
    for (let i = 0; i < 400; i++) {
      g.strokeStyle = rgb(mix(ground, light, R() * 0.4), 0.6);
      g.lineWidth = 2;
      const x = R() * W, y = hz + R() * (H - hz);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 6, y - 10 - R() * 20); g.stroke();
    }
  }
  if (has('árboles')) {
    const n = 3 + Math.floor(R() * 4);
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? W * (0.78 + R() * 0.2) : W * R() * 0.22;
      const base = hz + (P - hz) * R() * 0.6, h = H * (0.25 + R() * 0.25);
      g.fillStyle = rgb(shade(deep, 0.5));
      g.fillRect(side - 6, base - h, 12, h);
      for (let k = 0; k < 7; k++) {
        g.fillStyle = rgb(mix(shade(ground, 0.6), deep, R()), 0.85);
        g.beginPath();
        g.arc(side + (R() - 0.5) * h * 0.5, base - h + (R() - 0.3) * h * 0.4, h * (0.12 + R() * 0.12), 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  if (has('flores')) {
    for (let i = 0; i < 160; i++) {
      g.fillStyle = rgb(pal[Math.floor(R() * 5)], 0.9);
      g.beginPath(); g.arc(R() * W, P - R() * (P - hz) * 0.5, 3 + R() * 6, 0, Math.PI * 2); g.fill();
    }
  }
  if (has('figura') && L.movement !== 'renacimiento') figure(S, W * (0.35 + R() * 0.3), hz + (P - hz) * 0.35, H * 0.16, shade(deep, 0.3));
  if (has('niebla')) {
    gr = g.createLinearGradient(0, hz - H * 0.15, 0, hz + H * 0.15);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.5, rgb(mix(light, [255, 255, 255], 0.7), 0.45));
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, hz - H * 0.15, W, H * 0.3);
  }
}

function figure(S, x, base, h, col) {
  const { g } = S;
  g.fillStyle = rgb(col);
  g.beginPath(); g.ellipse(x, base - h * 0.45, h * 0.12, h * 0.4, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(x, base - h * 0.95, h * 0.09, 0, Math.PI * 2); g.fill();
}

function fuji(S, x, base, h) {
  const { g, pal } = S;
  const w = h * 1.9;
  g.fillStyle = rgb(mix(pal[3], [40, 60, 110], 0.5));
  g.beginPath(); g.moveTo(x - w, base); g.lineTo(x - w * 0.12, base - h); g.lineTo(x + w * 0.12, base - h); g.lineTo(x + w, base); g.closePath(); g.fill();
  g.fillStyle = 'rgba(250,248,240,0.95)';
  g.beginPath(); g.moveTo(x - w * 0.12, base - h); g.lineTo(x + w * 0.12, base - h); g.lineTo(x + w * 0.34, base - h * 0.62);
  for (let k = 0; k < 6; k++) g.lineTo(x + w * (0.34 - (k + 1) * 0.113), base - h * (k % 2 ? 0.62 : 0.52));
  g.closePath(); g.fill();
}

// ---------- gótico / medieval

function sacred(S, gothic) {
  const { g, W, H, P, R, pal, tc, L } = S;
  const scale = [0, 2, 4, 5, 7, 9, 11].map((d) => (L.tonic + d) % 12);
  if (gothic) {
    // Piedra oscura con un velo del color de la tónica
    let gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, rgb(mix([28, 26, 30], tc, 0.12)));
    gr.addColorStop(0.7, rgb(mix([48, 44, 44], tc, 0.08)));
    gr.addColorStop(1, rgb([30, 26, 24]));
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // Nervaduras verticales: la verticalidad del gótico
    for (let x = W * 0.03; x < W; x += W / 22) {
      g.fillStyle = 'rgba(120,112,104,0.22)'; g.fillRect(x, 0, 3, P);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 3, 0, 2, P);
    }
    // Haces de luz que caen de las ventanas
    for (const wdw of L.windows) {
      const lg = g.createLinearGradient(wdw.x, wdw.s, wdw.x - W * 0.1, H);
      lg.addColorStop(0, rgb(mix(GOLD, tc, 0.4), 0.18)); lg.addColorStop(1, rgb(GOLD, 0));
      g.fillStyle = lg;
      g.beginPath(); g.moveTo(wdw.x, wdw.bottom); g.lineTo(wdw.x + wdw.w, wdw.bottom); g.lineTo(wdw.x + wdw.w - W * 0.12, H); g.lineTo(wdw.x - W * 0.14, H); g.closePath(); g.fill();
    }
  } else {
    // Pan de oro con punzonado
    let gr = g.createLinearGradient(0, 0, W, P);
    gr.addColorStop(0, rgb([214, 172, 82])); gr.addColorStop(0.5, rgb([188, 146, 60])); gr.addColorStop(1, rgb([150, 108, 40]));
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(90,60,10,0.25)';
    for (let i = 0; i < 1400; i++) { g.beginPath(); g.arc(R() * W, R() * P, 1.2, 0, Math.PI * 2); g.fill(); }
    // Suelo plano y sin perspectiva
    g.fillStyle = rgb(mix(pal[2], [60, 70, 40], 0.5)); g.fillRect(0, P * 0.92, W, H - P * 0.92);
  }
  // Ventanas / arcos
  for (const a of L.arches) {
    const outline = [[a.x, a.bottom], ...a.pts, [a.x + a.w, a.bottom]];
    if (!gothic) {
      // Interior del arco: fondo de color plano (azul lapislázuli o rojo) y figura hierática
      g.fillStyle = rgb(mix(R() < 0.5 ? [30, 50, 120] : [130, 30, 30], tc, 0.25));
      polyPath(g, outline); g.fill();
    }
    // Marco
    g.strokeStyle = gothic ? 'rgba(150,140,128,0.9)' : rgb(shade(GOLD, 0.7));
    g.lineWidth = gothic ? 10 : 8;
    polyPath(g, outline); g.stroke();
  }
  if (!gothic) {
    L.arches.forEach((a, k) => {
      const cx = a.x + a.w / 2, h = a.bottom - a.s + a.w * 0.3;
      const robe = noteColor(scale[(k * 2) % 7], { octave: 3.5, energy: 0.7 });
      // Túnica plana y alargada
      g.fillStyle = rgb(robe);
      g.beginPath(); g.moveTo(cx - a.w * 0.22, a.bottom); g.lineTo(cx - a.w * 0.12, a.s - a.w * 0.02); g.lineTo(cx + a.w * 0.12, a.s - a.w * 0.02); g.lineTo(cx + a.w * 0.22, a.bottom); g.closePath(); g.fill();
      g.strokeStyle = rgb(shade(robe, 0.5)); g.lineWidth = 2;
      for (let k2 = -1; k2 <= 1; k2++) { g.beginPath(); g.moveTo(cx + k2 * a.w * 0.05, a.s + h * 0.05); g.lineTo(cx + k2 * a.w * 0.09, a.bottom); g.stroke(); }
      const [hx, hy, hr] = L.halos[k];
      g.fillStyle = rgb([236, 196, 104]); g.beginPath(); g.arc(hx, hy, hr, 0, Math.PI * 2); g.fill();
      g.strokeStyle = rgb([120, 80, 20]); g.lineWidth = 2; g.stroke();
      g.fillStyle = rgb([224, 186, 150]); g.beginPath(); g.ellipse(hx, hy, hr * 0.48, hr * 0.62, 0, 0, Math.PI * 2); g.fill();
    });
  }
  // Vidrieras: piezas de color de la escala de la tonalidad, emplomadas en negro
  L.cells.forEach((cell, i) => {
    const pc = scale[Math.floor(R() * 7)];
    const col = noteColor(pc, { octave: 3.4 + R() * 1.4, energy: 0.9 });
    g.fillStyle = rgb(col);
    polyPath(g, cell); g.fill();
    const [cx, cy] = centroid(cell);
    const rg = g.createRadialGradient(cx, cy, 0, cx, cy, 30);
    rg.addColorStop(0, 'rgba(255,255,255,0.25)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg; g.fill();
    g.strokeStyle = 'rgba(12,10,10,0.95)'; g.lineWidth = i % 7 ? 2.5 : 3.5; g.stroke();
  });
  if (L.rose) {
    g.strokeStyle = 'rgba(150,140,128,0.95)'; g.lineWidth = 9;
    g.beginPath(); g.arc(L.rose.x, L.rose.y, L.rose.r, 0, Math.PI * 2); g.stroke();
  }
}

// ---------- minimalismo (campos de color à la Rothko)

function rothko(S) {
  const { g, W, H, L, R } = S;
  const t = L.tonic;
  g.fillStyle = rgb(noteColor(t, { octave: 2.2, energy: 0.6 })); g.fillRect(0, 0, W, H);
  const degrees = [t, (t + 7) % 12, (t + 5) % 12];
  L.fields.forEach((f, i) => {
    const col = noteColor(degrees[i % 3], { octave: 3 + R() * 2, energy: 0.75 });
    feathered(g, f, col, 1);
  });
}
export function feathered(g, f, col, alpha) {
  const steps = 10;
  for (let k = 0; k < steps; k++) {
    const inset = (k - 3) * 4;
    g.fillStyle = rgb(col, (alpha * 0.16));
    g.fillRect(f.x + inset, f.y + inset, f.w - inset * 2, f.h - inset * 2);
  }
}

// ---------- abstracto (Kandinsky)

function kandinskyGround(S) {
  const { g, W, H, R, L } = S;
  const gr = g.createLinearGradient(0, 0, W, H);
  gr.addColorStop(0, '#efe6d2'); gr.addColorStop(1, '#ddd0b4');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // Fantasmas de formas: el pintor las completará con las notas
  for (let i = 0; i < 5; i++) {
    const col = noteColor((L.tonic + i * 7) % 12, { octave: 4, energy: 0.6 });
    g.fillStyle = rgb(col, 0.25);
    g.beginPath(); g.arc(W * (0.15 + R() * 0.7), S.P * (0.15 + R() * 0.5), H * (0.04 + R() * 0.1), 0, Math.PI * 2); g.fill();
  }
  g.strokeStyle = 'rgba(30,25,20,0.3)'; g.lineWidth = 3;
  for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(R() * W, R() * S.P); g.lineTo(R() * W, R() * S.P); g.stroke(); }
}

// ---------- ukiyo-e

function ukiyoe(S) {
  const { g, W, H, P, hz, R } = S;
  g.fillStyle = '#ece0c4'; g.fillRect(0, 0, W, H);
  // bokashi: degradado de azul de Prusia arriba
  let gr = g.createLinearGradient(0, 0, 0, hz * 0.6);
  gr.addColorStop(0, 'rgba(36,62,112,0.9)'); gr.addColorStop(1, 'rgba(36,62,112,0)');
  g.fillStyle = gr; g.fillRect(0, 0, W, hz * 0.6);
  // Fibras del papel
  for (let i = 0; i < 900; i++) { g.strokeStyle = `rgba(120,100,70,${0.05 + R() * 0.06})`; g.lineWidth = 1; const x = R() * W, y = R() * H; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 18, y + (R() - 0.5) * 6); g.stroke(); }
  if (S.has('fuji') || true) fuji(S, W * 0.68, hz, P * 0.16);
  // mar plano
  g.fillStyle = 'rgba(52,86,140,0.95)'; g.fillRect(0, hz, W, H - hz);
  g.strokeStyle = 'rgba(236,224,196,0.7)'; g.lineWidth = 2;
  for (let y = hz + 12; y < H; y += 16) { g.beginPath(); for (let x = 0; x <= W; x += 24) g.lineTo(x, y + Math.sin(x * 0.05 + y) * 4); g.stroke(); }
  if (S.has('olas')) greatWave(g, W * 0.3, hz + (P - hz) * 0.15, P * 0.62, R);
  if (S.has('sol') || S.has('luna')) { g.fillStyle = S.has('sol') ? '#c8402e' : '#f2ead2'; g.beginPath(); g.arc(W * 0.82, hz * 0.32, P * 0.07, 0, Math.PI * 2); g.fill(); }
}

/** Ola estilizada (gran ola con garras de espuma), contorneada en índigo. */
export function greatWave(g, x, base, size, R = Math.random, col = 'rgba(30,56,108,0.96)') {
  const s = size;
  g.save();
  g.lineJoin = 'round';
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(x - s * 0.55, base + s * 0.3);
  g.bezierCurveTo(x - s * 0.5, base - s * 0.3, x - s * 0.1, base - s * 0.75, x + s * 0.35, base - s * 0.62);
  g.bezierCurveTo(x + s * 0.55, base - s * 0.55, x + s * 0.5, base - s * 0.35, x + s * 0.3, base - s * 0.32);
  g.bezierCurveTo(x + s * 0.12, base - s * 0.3, x + s * 0.05, base - s * 0.05, x + s * 0.25, base + s * 0.3);
  g.closePath(); g.fill();
  g.strokeStyle = 'rgba(20,24,40,0.9)'; g.lineWidth = 2.5; g.stroke();
  // franjas interiores
  g.strokeStyle = 'rgba(160,190,220,0.6)'; g.lineWidth = 2;
  for (let k = 1; k < 5; k++) {
    g.beginPath(); g.moveTo(x - s * 0.5 + k * s * 0.08, base + s * 0.3);
    g.bezierCurveTo(x - s * 0.45 + k * s * 0.08, base - s * 0.2, x - s * 0.05, base - s * (0.65 - k * 0.07), x + s * 0.3, base - s * (0.55 - k * 0.05));
    g.stroke();
  }
  // garras de espuma en la cresta
  g.fillStyle = 'rgba(248,244,232,0.97)';
  for (let k = 0; k < 9; k++) {
    const t = k / 8, cx = x - s * 0.05 + t * s * 0.5, cy = base - s * (0.62 + Math.sin(t * Math.PI) * 0.06);
    g.beginPath(); g.arc(cx, cy, s * 0.035, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + s * 0.05, cy + s * (0.06 + R() * 0.03)); g.lineTo(cx + s * 0.02, cy + s * 0.02); g.fill();
  }
  g.restore();
}

// ---------- surrealismo

function surreal(S) {
  const { g, W, H, P, hz, R, tc } = S;
  let gr = g.createLinearGradient(0, 0, 0, hz);
  gr.addColorStop(0, rgb(mix([24, 46, 96], tc, 0.2))); gr.addColorStop(0.75, rgb([120, 150, 190])); gr.addColorStop(1, rgb([236, 214, 160]));
  g.fillStyle = gr; g.fillRect(0, 0, W, hz);
  // llanura infinita
  gr = g.createLinearGradient(0, hz, 0, H);
  gr.addColorStop(0, rgb([196, 160, 104])); gr.addColorStop(1, rgb(mix([120, 80, 46], tc, 0.15)));
  g.fillStyle = gr; g.fillRect(0, hz, W, H - hz);
  g.strokeStyle = 'rgba(80,50,20,0.25)'; g.lineWidth = 1;
  for (let k = 1; k < 16; k++) { const y = hz + (P - hz) * Math.pow(k / 16, 2.2); g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  // un árbol seco y una sombra larga
  const tx = W * (0.1 + R() * 0.2), ty = hz + (P - hz) * 0.55;
  g.strokeStyle = 'rgba(50,34,20,0.9)'; g.lineWidth = 6;
  g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + 6, ty - P * 0.22); g.lineTo(tx + 40, ty - P * 0.28); g.stroke();
  g.fillStyle = 'rgba(40,22,10,0.35)';
  g.beginPath(); g.moveTo(tx - 4, ty); g.lineTo(tx + W * 0.4, ty + 18); g.lineTo(tx + W * 0.4, ty + 24); g.lineTo(tx + 4, ty + 3); g.fill();
}

function spheres(S) {
  const { g, L, hz, P, pal } = S;
  const lx = -1, ly = -0.5;
  L.spheres.forEach((s, i) => {
    const col = noteColor((L.tonic + [0, 4, 7, 11, 2][i % 5]) % 12, { octave: 4, energy: 0.7 });
    // sombra larga sobre la llanura
    const gy = hz + (P - hz) * (0.25 + (s.y / hz) * 0.5);
    g.fillStyle = 'rgba(30,18,8,0.3)';
    g.beginPath(); g.ellipse(s.x + s.r * 2.5, gy, s.r * 3.5, s.r * 0.35, 0, 0, Math.PI * 2); g.fill();
    const rg = g.createRadialGradient(s.x + lx * s.r * 0.4, s.y + ly * s.r * 0.4, s.r * 0.1, s.x, s.y, s.r);
    rg.addColorStop(0, rgb(mix(col, [255, 255, 255], 0.6))); rg.addColorStop(0.7, rgb(col)); rg.addColorStop(1, rgb(shade(col, 0.4)));
    g.fillStyle = rg; g.beginPath(); g.arc(s.x, s.y, s.r, 0, Math.PI * 2); g.fill();
  });
  void pal;
}

function stairs(S) {
  const { g, W, P, hz, R, pal } = S;
  const x0 = W * (0.55 + R() * 0.2), n = 9;
  for (let k = 0; k < n; k++) {
    const t = k / n, w = W * 0.16 * (1 - t * 0.7), h = (P - hz) * 0.07 * (1 - t * 0.6);
    const y = P - (P - hz) * 0.1 - k * h * 1.05 - (P - hz) * 0.1;
    g.fillStyle = rgb(mix([226, 214, 196], pal[2], 0.2)); g.fillRect(x0 - w / 2 + k * 6, y - h, w, h * 0.4);
    g.fillStyle = rgb(mix([150, 136, 120], pal[3], 0.3)); g.fillRect(x0 - w / 2 + k * 6, y - h * 0.6, w, h * 0.6);
  }
}

// ---------- arquitectura clásica

function columns(S) {
  const { g, L, W, P, pal } = S;
  const marble = mix([232, 226, 214], pal[4], 0.08), shadow = mix([150, 146, 140], pal[3], 0.2);
  for (const c of L.columns) {
    const gr = g.createLinearGradient(c.x, 0, c.x + c.w, 0);
    gr.addColorStop(0, rgb(shadow)); gr.addColorStop(0.35, rgb(marble)); gr.addColorStop(1, rgb(shade(shadow, 0.8)));
    g.fillStyle = gr; g.fillRect(c.x, c.top, c.w, c.bottom - c.top);
    g.strokeStyle = 'rgba(90,84,78,0.35)'; g.lineWidth = 1;
    for (let k = 1; k < 6; k++) { const x = c.x + (c.w * k) / 6; g.beginPath(); g.moveTo(x, c.top + 8); g.lineTo(x, c.bottom - 8); g.stroke(); }
    g.fillStyle = rgb(marble); g.fillRect(c.x - c.w * 0.18, c.top - c.w * 0.25, c.w * 1.36, c.w * 0.25);
    g.fillRect(c.x - c.w * 0.15, c.bottom, c.w * 1.3, c.w * 0.2);
  }
  if (L.movement !== 'renacimiento' && L.columns.length) {
    const a = L.columns[0], b = L.columns[L.columns.length - 1];
    const x0 = a.x - a.w * 0.4, x1 = b.x + b.w * 1.4, y = a.top - a.w * 0.25;
    g.fillStyle = rgb(marble); g.fillRect(x0, y - P * 0.07, x1 - x0, P * 0.07);
    g.fillStyle = rgb(shade(marble, 0.85)); g.fillRect(x0, y - P * 0.045, x1 - x0, P * 0.012);
    // frontón
    g.fillStyle = rgb(shade(marble, 0.95));
    g.beginPath(); g.moveTo(x0, y - P * 0.07); g.lineTo((x0 + x1) / 2, y - P * 0.07 - (x1 - x0) * 0.12); g.lineTo(x1, y - P * 0.07); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(90,84,78,0.5)'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = rgb(marble); g.fillRect(x0, a.bottom + a.w * 0.2, x1 - x0, P * 0.03);
  }
  void W;
}

function loggia(S) {
  const { g, W, P, H, pal } = S;
  // Marco de piedra con un gran arco de medio punto que encuadra el paisaje
  const x = W * 0.16, w = W * 0.68, s = P * 0.5;
  const arch = archPoints(x, w, s, false, 24);
  g.save();
  g.beginPath(); g.rect(0, 0, W, H);
  g.moveTo(x, P); for (const p of arch) g.lineTo(p[0], p[1]); g.lineTo(x + w, P); g.closePath();
  g.fillStyle = rgb(mix([150, 132, 110], pal[3], 0.25));
  g.fill('evenodd');
  g.strokeStyle = 'rgba(70,56,40,0.6)'; g.lineWidth = 6;
  g.beginPath(); for (const p of arch) g.lineTo(p[0], p[1]); g.stroke();
  g.restore();
}

function cypresses(S) {
  const { g, W, P, hz, R } = S;
  const n = 1 + Math.floor(R() * 2);
  for (let k = 0; k < n; k++) {
    const x = W * (0.08 + k * 0.12 + R() * 0.05), base = P * 0.98, h = (P - hz) + hz * (0.55 + R() * 0.3), w = W * 0.04;
    g.fillStyle = 'rgba(22,40,30,0.95)';
    g.beginPath(); g.moveTo(x - w, base);
    g.bezierCurveTo(x - w * 1.2, base - h * 0.5, x - w * 0.4, base - h * 0.8, x, base - h);
    g.bezierCurveTo(x + w * 0.4, base - h * 0.8, x + w * 1.2, base - h * 0.5, x + w, base);
    g.closePath(); g.fill();
  }
}

function polyhedron(S) {
  const { g, W, hz, H, L } = S;
  // Cubo girado (como el sólido de la «Melancolía»): tres caras visibles con sombreado plano
  const cx = W * 0.72, cy = hz - H * 0.02, r = H * 0.11;
  const pts = [];
  const ay = 0.6, ax = 0.45;
  for (const [x, y, z] of [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]) {
    const x1 = x * Math.cos(ay) + z * Math.sin(ay), z1 = -x * Math.sin(ay) + z * Math.cos(ay);
    const y1 = y * Math.cos(ax) - z1 * Math.sin(ax);
    pts.push([cx + x1 * r, cy + y1 * r]);
  }
  const base = noteColor(L.tonic, { octave: 3.5, energy: 0.4 });
  const faces = [[[0, 1, 2, 3], 0.55], [[0, 1, 5, 4], 1.05], [[1, 2, 6, 5], 0.8]];
  for (const [f, k] of faces) {
    g.fillStyle = rgb(shade(mix(base, [180, 170, 150], 0.5), k));
    polyPath(g, f.map((i) => pts[i])); g.fill();
    g.strokeStyle = 'rgba(30,24,18,0.8)'; g.lineWidth = 2; g.stroke();
  }
}

// ---------- filtros de movimiento

function renaissance(S) {
  const { g, W, H, P, hz, L, pal } = S;
  // Perspectiva aérea: velo azulado hacia el horizonte (sfumato)
  let gr = g.createLinearGradient(0, hz - P * 0.25, 0, hz + P * 0.05);
  gr.addColorStop(0, 'rgba(170,190,210,0)'); gr.addColorStop(0.8, 'rgba(170,190,210,0.45)'); gr.addColorStop(1, 'rgba(170,190,210,0)');
  g.fillStyle = gr; g.fillRect(0, hz - P * 0.25, W, P * 0.3);
  // Pavimento en damero con punto de fuga
  const [vx, vy] = L.vp, y0 = hz + (P - hz) * 0.25;
  const tileA = mix([210, 196, 170], pal[2], 0.2), tileB = mix([120, 70, 50], pal[3], 0.3);
  const rows = 9, cols = 16;
  const yAt = (k) => y0 + (P - y0) * Math.pow(k / rows, 1.6);
  for (let j = 0; j < rows; j++) {
    for (let i = -cols / 2; i < cols / 2; i++) {
      const xa = (y) => vx + (i * W / cols * 2) * ((y - vy) / (P - vy));
      const xb = (y) => vx + ((i + 1) * W / cols * 2) * ((y - vy) / (P - vy));
      const ya = yAt(j), yb = yAt(j + 1);
      g.fillStyle = rgb((i + j) & 1 ? tileA : tileB, 0.92);
      g.beginPath(); g.moveTo(xa(ya), ya); g.lineTo(xb(ya), ya); g.lineTo(xb(yb), yb); g.lineTo(xa(yb), yb); g.closePath(); g.fill();
    }
  }
  // Figura central en composición piramidal
  const x = W * 0.5, base = P * 0.86, h = P * 0.46;
  const robe = noteColor(L.tonic, { octave: 3, energy: 0.6 }), mantle = noteColor((L.tonic + 7) % 12, { octave: 2.8, energy: 0.6 });
  g.fillStyle = rgb(robe);
  g.beginPath(); g.moveTo(x - h * 0.42, base); g.quadraticCurveTo(x - h * 0.2, base - h * 0.5, x, base - h * 0.78); g.quadraticCurveTo(x + h * 0.2, base - h * 0.5, x + h * 0.42, base); g.closePath(); g.fill();
  g.fillStyle = rgb(mantle, 0.85);
  g.beginPath(); g.moveTo(x - h * 0.42, base); g.quadraticCurveTo(x - h * 0.05, base - h * 0.35, x + h * 0.12, base - h * 0.7); g.lineTo(x + h * 0.25, base); g.closePath(); g.fill();
  const rg = g.createRadialGradient(x - h * 0.02, base - h * 0.88, 2, x, base - h * 0.86, h * 0.1);
  rg.addColorStop(0, 'rgb(236,206,176)'); rg.addColorStop(1, 'rgb(150,104,76)');
  g.fillStyle = rg; g.beginPath(); g.ellipse(x, base - h * 0.86, h * 0.075, h * 0.095, 0, 0, Math.PI * 2); g.fill();
  void H;
}

function baroque(S) {
  const { g, W, H, P, L } = S;
  // Cortinaje rojo profundo
  g.fillStyle = 'rgba(112,16,22,0.85)';
  g.beginPath(); g.moveTo(W, 0); g.lineTo(W * 0.62, 0);
  g.bezierCurveTo(W * 0.7, P * 0.2, W * 0.82, P * 0.3, W, P * 0.55); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(60,6,10,0.6)'; g.lineWidth = 6;
  for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(W * (0.66 + k * 0.07), 0); g.quadraticCurveTo(W * (0.75 + k * 0.05), P * 0.2, W, P * (0.15 + k * 0.09)); g.stroke(); }
  // Claroscuro: todo se hunde en la sombra salvo el haz diagonal
  const [fx, fy] = L.focus;
  const rg = g.createRadialGradient(fx, fy, H * 0.05, fx, fy, W * 0.62);
  rg.addColorStop(0, 'rgba(10,6,4,0)'); rg.addColorStop(0.45, 'rgba(10,6,4,0.55)'); rg.addColorStop(1, 'rgba(8,5,3,0.94)');
  g.fillStyle = rg; g.fillRect(0, 0, W, H);
  // haz de luz cálida en diagonal desde la fuente
  const [lx, ly] = L.light;
  g.save(); g.globalCompositeOperation = 'lighter';
  const lg = g.createLinearGradient(lx, ly, fx, fy);
  lg.addColorStop(0, 'rgba(120,80,30,0.25)'); lg.addColorStop(1, 'rgba(120,80,30,0)');
  g.fillStyle = lg;
  g.beginPath(); g.moveTo(lx, ly); g.lineTo(fx - W * 0.12, fy + P * 0.1); g.lineTo(fx + W * 0.1, fy - P * 0.05); g.closePath(); g.fill();
  g.restore();
  // figura iluminada
  const x = fx, base = fy + P * 0.35, h = P * 0.42;
  g.fillStyle = 'rgb(214,176,120)';
  g.beginPath(); g.moveTo(x - h * 0.25, base); g.quadraticCurveTo(x - h * 0.3, base - h * 0.6, x - h * 0.05, base - h * 0.82);
  g.quadraticCurveTo(x + h * 0.25, base - h * 0.5, x + h * 0.3, base); g.closePath(); g.fill();
  g.fillStyle = 'rgba(150,20,24,0.9)';
  g.beginPath(); g.moveTo(x - h * 0.28, base); g.quadraticCurveTo(x, base - h * 0.4, x + h * 0.28, base - h * 0.62); g.lineTo(x + h * 0.32, base); g.closePath(); g.fill();
  g.fillStyle = 'rgb(232,200,160)'; g.beginPath(); g.arc(x - h * 0.06, base - h * 0.9, h * 0.08, 0, Math.PI * 2); g.fill();
}

function rococo(S) {
  const { g, W, H, P, R } = S;
  g.save(); g.globalCompositeOperation = 'screen';
  g.fillStyle = 'rgba(250,214,224,0.35)'; g.fillRect(0, 0, W, H);
  g.restore();
  // rocalla dorada en las esquinas
  g.strokeStyle = 'rgba(214,180,110,0.85)'; g.lineWidth = 3; g.lineCap = 'round';
  for (const [x, y, sx, sy] of [[0, 0, 1, 1], [W, 0, -1, 1], [0, P, 1, -1], [W, P, -1, -1]]) {
    for (let k = 0; k < 3; k++) {
      const r = H * (0.06 + k * 0.035);
      g.beginPath();
      for (let t = 0; t <= 1.001; t += 0.05) {
        const a = t * Math.PI * 1.6, rr = r * (1 - t * 0.6);
        g.lineTo(x + sx * (r * 1.4 + Math.cos(a) * rr), y + sy * (r * 1.2 + Math.sin(a) * rr));
      }
      g.stroke();
    }
  }
  void R;
}

function romantic(S) {
  const { g, W, P, hz, R, L } = S;
  // Nubarrones de tormenta y un claro de luz sublime
  for (let i = 0; i < 26; i++) {
    const x = R() * W, y = R() * hz * 0.8, r = W * (0.06 + R() * 0.14);
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, `rgba(${30 + R() * 30},${32 + R() * 30},${46 + R() * 30},0.55)`); rg.addColorStop(1, 'rgba(30,30,40,0)');
    g.fillStyle = rg; g.beginPath(); g.ellipse(x, y, r, r * 0.5, R() * 0.4, 0, Math.PI * 2); g.fill();
  }
  const bx = W * (0.55 + R() * 0.3), by = hz * 0.35;
  const rg = g.createRadialGradient(bx, by, 0, bx, by, W * 0.25);
  rg.addColorStop(0, 'rgba(255,236,190,0.75)'); rg.addColorStop(1, 'rgba(255,236,190,0)');
  g.fillStyle = rg; g.fillRect(0, 0, W, hz);
  L.light = [bx, by];
  // roca en primer plano y caminante de espaldas
  g.fillStyle = 'rgba(28,24,22,0.96)';
  g.beginPath(); g.moveTo(W * 0.28, P); g.lineTo(W * 0.38, P * 0.8); g.lineTo(W * 0.46, P * 0.76); g.lineTo(W * 0.56, P * 0.84); g.lineTo(W * 0.66, P); g.closePath(); g.fill();
  figure(S, W * 0.46, P * 0.77, P * 0.2, [18, 16, 16]);
}

function swirls(S) {
  const { g, L } = S;
  g.lineCap = 'round';
  for (const v of L.vortices) {
    for (let k = 1; k <= 5; k++) {
      g.strokeStyle = k % 2 ? 'rgba(240,226,140,0.45)' : 'rgba(120,160,220,0.45)';
      g.lineWidth = 6;
      g.beginPath(); g.arc(v.x, v.y, v.r * k / 5, 0, Math.PI * 1.7); g.stroke();
    }
  }
}

function expressionist(S) {
  const { g, W, H, L } = S;
  // Color antinatural: el cielo y la tierra se tiñen con el complementario de la tónica
  const comp = noteColor((L.tonic + 6) % 12, { octave: 4, energy: 1 });
  const hot = noteColor((L.tonic + 3) % 12, { octave: 4, energy: 1 });
  g.save(); g.globalCompositeOperation = 'color';
  const gr = g.createLinearGradient(0, 0, W * 0.3, H);
  gr.addColorStop(0, rgb(hot, 0.6)); gr.addColorStop(0.5, rgb(comp, 0.55)); gr.addColorStop(1, rgb(hot, 0.5));
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.restore();
}

function cubist(S) {
  const { g, c, W, H, L } = S;
  const data = g.getImageData(0, 0, W, H).data;
  const ochre = [168, 146, 108];
  L.facets.forEach((f, i) => {
    const [cx, cy] = centroid(f);
    const k = ((Math.min(H - 1, cy | 0) * W + Math.min(W - 1, cx | 0)) * 4);
    const base = mix([data[k], data[k + 1], data[k + 2]], ochre, 0.45);
    const a = f[0], b = f[Math.floor(f.length / 2)];
    const gr = g.createLinearGradient(a[0], a[1], b[0], b[1]);
    gr.addColorStop(0, rgb(shade(base, 1.25))); gr.addColorStop(1, rgb(shade(base, 0.6)));
    g.fillStyle = gr; polyPath(g, f); g.fill();
    g.strokeStyle = `rgba(30,24,18,${i % 3 ? 0.35 : 0.75})`; g.lineWidth = i % 3 ? 1 : 2.2; g.stroke();
  });
  void c;
}

function popart(S) {
  const { g, W, H } = S;
  // Posterizado de color plano y saturado + trama de puntos Ben-Day
  const img = g.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    for (let ch = 0; ch < 3; ch++) d[i + ch] = Math.min(255, Math.round(d[i + ch] / 85) * 85 * 1.05);
  }
  g.putImageData(img, 0, 0);
  g.fillStyle = 'rgba(20,20,30,0.2)';
  const step = Math.max(6, Math.round(H / 90));
  for (let y = 0; y < H; y += step) for (let x = (y / step) % 2 ? step / 2 : 0; x < W; x += step) { g.beginPath(); g.arc(x, y, step * 0.22, 0, Math.PI * 2); g.fill(); }
}

function neoclassic(S) {
  const { g, W, H } = S;
  // Calma: luz fría y uniforme, menos saturación
  g.save(); g.globalCompositeOperation = 'saturation';
  g.fillStyle = 'rgba(128,128,128,0.4)'; g.fillRect(0, 0, W, H);
  g.restore();
}
