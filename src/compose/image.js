// Lectura "intuitiva" de un cuadro sin IA: color, luz, bordes y regiones salientes.
// También sirve de respaldo cuando no hay clave de Claude.

import { NOTE_NAMES } from '../audio/features.js';
import { GENRES, movementForGenre } from './movements.js';

export function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { img.dataset.url = url; resolve(img); }; // quien la reemplace revoca la URL
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo abrir la imagen.')); };
    img.src = url;
  });
}

/** Carga una imagen remota con CORS (necesario para analizarla y grabarla). */
export function loadImageUrl(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo descargar la obra. ¿Hay conexión?'));
    img.src = url;
  });
}

/** Reescala a máx. `max` px y devuelve base64 JPEG (para enviar a Claude). */
export function imageToBase64(img, max = 1568) {
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k);
  c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.88).split(',')[1];
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

const MAJOR_DEG = [[0, ''], [2, 'm'], [4, 'm'], [5, ''], [7, ''], [9, 'm']];
const MINOR_DEG = [[0, 'm'], [5, 'm'], [7, 'm'], [8, ''], [3, ''], [10, '']];
const PROGRESSIONS = [[0, 3, 4, 0], [0, 5, 3, 4], [5, 3, 0, 4], [0, 4, 5, 3], [1, 4, 0, 5], [3, 0, 4, 5]];

const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
// Tonalidades que se escriben con bemoles (mayores: F, Bb, Eb, Ab, Db; menores: D, G, C, F, Bb, Eb)
const useFlats = (tonic, mode) => (mode === 'major' ? [5, 10, 3, 8, 1] : [2, 7, 0, 5, 10, 3]).includes(tonic);
const noteName = (pc, flats) => (flats ? FLATS : NOTE_NAMES)[pc % 12];

function chordName(tonic, [iv, q], seventh, flats) {
  return noteName(tonic + iv, flats) + q + (seventh ? (q === 'm' ? '7' : 'maj7') : '');
}

// ------------------------------------------------------------------ rasgos de imagen → género musical

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const luma = (r, g, b) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

/**
 * Rasgos de una imagen a partir de píxeles RGBA (puro: sirve con ImageData o con arrays de prueba).
 * color: { data, width, height } (≈160×160); edges: idem en gris para Sobel (≈256×256; si falta, se usa color).
 * Todo en 0..1 salvo `colors` (nº de colores efectivos) y `warmth` (−1 frío … 1 cálido).
 */
export function imageFeatures(color, edges = color) {
  const { data: d, width: W, height: H } = color;
  const n = W * H;
  let sS = 0, sL = 0, sL2 = 0, sWarm = 0, skin = 0, neon = 0, amber = 0, cx = 0, cy = 0, mass = 0;
  const hist = new Uint32Array(256), bins = new Uint32Array(64);
  const Lc = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const v = mx / 255, s = mx ? (mx - mn) / mx : 0; // saturación tipo HSV
    const l = luma(r, g, b);
    Lc[i] = l;
    sS += s; sL += l; sL2 += l * l;
    hist[Math.min(255, Math.round(l * 255))]++;
    bins[((r >> 6) << 4) | ((g >> 6) << 2) | (b >> 6)]++;
    sWarm += (r - b) / 255;
    // piel (YCbCr): indicio de personas o caras
    const Cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b, Cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    if (Cb >= 77 && Cb <= 127 && Cr >= 137 && Cr <= 173 && r > 95 && g > 40 && b > 20 && r - g > 15 && r > b && mx - mn > 15) skin++;
    if (s > 0.15 && mx !== mn) {
      let h;
      if (mx === r) h = ((g - b) / (mx - mn) + 6) % 6; else if (mx === g) h = (b - r) / (mx - mn) + 2; else h = (r - g) / (mx - mn) + 4;
      h *= 60;
      if (s > 0.6 && v > 0.55 && ((h >= 275 && h <= 340) || (h >= 165 && h <= 200))) neon++; // magenta / cian de neón
      if (s > 0.4 && v > 0.15 && v < 0.6 && h >= 20 && h <= 50) amber++; // ámbar de interior en penumbra
    }
    const x = i % W, y = (i / W) | 0;
    cx += l * x; cy += l * y; mass += l;
  }
  const meanL = sL / n;
  const pct = (q) => { let acc = 0; for (let k = 0; k < 256; k++) { acc += hist[k]; if (acc >= q * n) return k / 255; } return 1; };
  const p5 = pct(0.05), p95 = pct(0.95);
  let colors = 0;
  for (const c of bins) if (c / n > 0.01) colors++;
  // simetría izquierda-derecha y equilibrio (centro de masa de la luz cerca del centro)
  let mad = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W >> 1; x++) mad += Math.abs(Lc[y * W + x] - Lc[y * W + W - 1 - x]);
  mad /= H * (W >> 1);
  const symmetry = clamp01(1 - 2.5 * mad);
  const balance = mass ? clamp01(1 - 2.2 * Math.hypot(cx / mass / Math.max(1, W - 1) - 0.5, cy / mass / Math.max(1, H - 1) - 0.5)) : 1;

  // Bordes (Sobel) y orientaciones sobre la versión de bordes
  const { data: e, width: EW, height: EH } = edges;
  const G = new Float32Array(EW * EH);
  for (let i = 0; i < EW * EH; i++) G[i] = luma(e[i * 4], e[i * 4 + 1], e[i * 4 + 2]);
  let edgeN = 0, diag = 0, horiz = 0, vert = 0, rough = 0, flat = 0, inner = 0;
  for (let y = 1; y < EH - 1; y++) for (let x = 1; x < EW - 1; x++) {
    const i = y * EW + x;
    const a = G[i - EW - 1], b = G[i - EW], c = G[i - EW + 1], dd = G[i - 1], f = G[i + 1], g = G[i + EW - 1], h = G[i + EW], k = G[i + EW + 1];
    const gx = c + 2 * f + k - a - 2 * dd - g, gy = g + 2 * h + k - a - 2 * b - c;
    const mag = Math.hypot(gx, gy) / 4;
    const lap = Math.abs(b + dd + f + h - 4 * G[i]);
    inner++;
    rough += lap;
    if (lap < 0.004) flat++;
    if (mag > 0.1) {
      edgeN++;
      // dirección del borde = gradiente + 90°, en 0..180
      const ang = ((Math.atan2(gy, gx) * 180) / Math.PI + 90 + 360) % 180;
      if ((ang >= 25 && ang <= 65) || (ang >= 115 && ang <= 155)) diag++;
      else if (ang < 20 || ang > 160) horiz++;
      else if (ang > 70 && ang < 110) vert++;
    }
  }
  const E = Math.max(1, edgeN);
  const roughness = inner ? rough / inner : 0;
  const flatness = inner ? flat / inner : 0;
  return {
    saturation: sS / n, luminance: meanL, lumRange: Math.max(0, p95 - p5), p5, p95,
    contrast: Math.sqrt(Math.max(0, sL2 / n - meanL * meanL)),
    edgeDensity: inner ? edgeN / inner : 0, diagonal: diag / E, horizontal: horiz / E, vertical: vert / E,
    colors, symmetry, balance, warmth: Math.max(-1, Math.min(1, sWarm / n)),
    skin: skin / n, neon: neon / n, amber: amber / n, roughness, flatness,
    // foto vs pintura: la foto tiene grano fino y pocas zonas planas; la ilustración digital, muchas planas
    photo: roughness > 0.012 && roughness < 0.06 && flatness < 0.35,
  };
}

const up = (x, a, b) => clamp01((x - a) / (b - a)); // 0 por debajo de a, 1 por encima de b
const down = (x, a, b) => 1 - up(x, a, b); // 1 por debajo de a, 0 por encima de b
const bandF = (x, a, b, c, d) => Math.min(up(x, a, b), down(x, c, d)); // meseta entre b y c

// Cada género suma rasgos con pesos (lógica difusa, sin if/else rígidos); se normaliza por el peso total.
const GENRE_RULES = {
  // alta saturación + alto contraste + luz
  kpop: (f) => [[1.3, up(f.saturation, 0.5, 0.7)], [1.1, up(f.contrast, 0.2, 0.3)], [0.5, up(f.luminance, 0.35, 0.55)], [0.4, up(f.colors, 6, 14)], [0.3, down(f.flatness, 0.9, 1)]],
  // bordes altos y diagonales (movimiento, tensión)
  rock: (f) => [[1.2, up(f.edgeDensity, 0.12, 0.24)], [1.1, up(f.diagonal, 0.3, 0.5)], [0.5, up(f.contrast, 0.18, 0.28)], [0.4, bandF(f.saturation, 0.15, 0.3, 0.6, 0.75)], [0.3, bandF(f.luminance, 0.2, 0.3, 0.55, 0.7)]],
  // muy oscuro + bordes y rugosidad altos
  metal: (f) => [[1.4, down(f.luminance, 0.2, 0.32)], [1.0, up(f.edgeDensity, 0.12, 0.24)], [0.8, up(f.roughness, 0.03, 0.08)], [0.4, down(f.saturation, 0.3, 0.55)]],
  // oscuro + pocos colores + contraste
  hiphop: (f) => [[1.1, down(f.luminance, 0.3, 0.42)], [1.0, down(f.colors, 6, 11)], [1.0, up(f.contrast, 0.18, 0.28)], [0.4, up(f.vertical, 0.25, 0.45)], [0.3, up(f.saturation, 0.2, 0.4)]],
  // cálido + saturación media-alta + simetría
  reggaeton: (f) => [[1.1, up(f.warmth, 0.04, 0.2)], [1.0, bandF(f.saturation, 0.4, 0.5, 0.78, 0.88)], [1.0, up(f.symmetry, 0.55, 0.72)], [0.4, up(f.luminance, 0.35, 0.55)]],
  // oscuro + saturado + simétrico, o neón magenta/cian
  electronica: (f) => [[1.3, Math.max(up(f.neon, 0.03, 0.12) * down(f.luminance, 0.35, 0.55), Math.min(down(f.luminance, 0.3, 0.45), up(f.saturation, 0.45, 0.65), up(f.symmetry, 0.55, 0.75)))], [0.6, up(f.neon, 0.04, 0.15)], [0.5, down(f.warmth, 0.02, -0.12)], [0.4, down(f.luminance, 0.3, 0.45)]],
  // asimetría + muchos colores + contraste medio; o ámbar oscuro de interior
  jazz: (f) => [[1.0, down(f.symmetry, 0.45, 0.65)], [0.9, up(f.colors, 11, 18)], [0.7, bandF(f.contrast, 0.12, 0.17, 0.26, 0.32)], [0.9, up(f.amber, 0.12, 0.3) * down(f.luminance, 0.35, 0.5)]],
  // poca saturación + gran rango tonal + equilibrio
  clasica: (f) => [[1.2, down(f.saturation, 0.3, 0.42)], [1.1, up(f.lumRange, 0.5, 0.75)], [0.7, f.balance], [0.4, down(f.edgeDensity, 0.18, 0.3)]],
  // poca saturación + luz media-alta + bordes suaves
  lofi: (f) => [[1.0, down(f.saturation, 0.3, 0.42)], [1.0, up(f.luminance, 0.5, 0.65)], [1.0, down(f.edgeDensity, 0.1, 0.16)], [0.6, down(f.contrast, 0.14, 0.24)], [0.3, down(f.lumRange, 0.45, 0.65)]],
  // cálido/terroso + saturación moderada + horizontal/orgánico
  folk: (f) => [[1.0, up(f.warmth, 0.02, 0.14)], [0.8, bandF(f.saturation, 0.18, 0.28, 0.5, 0.62)], [0.8, up(f.horizontal, 0.3, 0.5)], [0.5, bandF(f.luminance, 0.28, 0.38, 0.6, 0.72)], [0.3, up(f.roughness, 0.015, 0.04)]],
};

/**
 * Qué hay en la imagen, a grandes rasgos y sin IA: cielo, mar, vegetación, arena, nieve, atardecer, noche de
 * ciudad, personas. Se mira el color por franjas (arriba = cielo, abajo = suelo o agua).
 * → { tags: [{ id, label, w }], bias: { [genero]: +puntos } } — el sesgo empuja el género hacia lo que la foto muestra.
 */
export function readScene(color, f = {}) {
  const { data: d, width: W, height: H } = color;
  let sky = 0, top = 0, water = 0, bottom = 0, green = 0, sand = 0, snow = 0, sunset = 0, lights = 0, dark = 0;
  const n = W * H;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), v = mx / 255, s = mx ? (mx - mn) / mx : 0;
    let h = 0;
    if (mx !== mn) { h = mx === r ? ((g - b) / (mx - mn) + 6) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4; h *= 60; }
    const blue = s > 0.18 && h >= 190 && h <= 250 && v > 0.35;
    const upper = y < H / 3, lower = y > H / 2;
    if (upper) { top++; if (blue || (s < 0.12 && v > 0.8)) sky++; if (s > 0.35 && v > 0.45 && (h <= 45 || h >= 330)) sunset++; }
    if (lower) { bottom++; if (blue || (s > 0.2 && h > 170 && h < 200 && v > 0.3)) water++; if (s > 0.15 && s < 0.5 && v > 0.6 && h >= 25 && h <= 55) sand++; }
    if (s > 0.2 && h >= 70 && h <= 160 && v > 0.15) green++;
    if (s < 0.1 && v > 0.82) snow++;
    if (v < 0.18) dark++;
    else if (v > 0.7 && s > 0.25) lights++;
  }
  const fr = { sky: sky / Math.max(1, top), sunset: sunset / Math.max(1, top), water: water / Math.max(1, bottom), sand: sand / Math.max(1, bottom), green: green / n, snow: snow / n, dark: dark / n, lights: lights / n };
  const tags = [];
  const add = (id, label, w) => { if (w > 0) tags.push({ id, label, w: +w.toFixed(2) }); };
  add('playa', 'playa o costa', Math.min(fr.water, Math.max(fr.sand, fr.sky)) > 0.12 ? fr.water : 0);
  add('verde', 'naturaleza verde', fr.green > 0.22 ? fr.green : 0);
  add('nieve', 'nieve o niebla', fr.snow > 0.3 ? fr.snow : 0);
  add('atardecer', 'atardecer', fr.sunset > 0.3 ? fr.sunset : 0);
  add('noche', 'noche con luces', fr.dark > 0.45 && (fr.lights > 0.004 || (f.neon || 0) > 0.008) ? fr.dark : 0);
  add('cielo', 'cielo abierto', fr.sky > 0.45 ? fr.sky : 0);
  // la arena y la madera tienen color de piel: con mucha arena abajo no se cuentan personas
  add('gente', 'personas', (f.skin || 0) > 0.04 && (f.skin || 0) < 0.45 && fr.sand < 0.25 ? f.skin * 4 : 0);
  tags.sort((a, b) => b.w - a.w);
  const B = { playa: { reggaeton: 0.22, kpop: 0.06 }, verde: { folk: 0.2 }, nieve: { lofi: 0.16, electronica: 0.08 },
    atardecer: { lofi: 0.14, jazz: 0.06 }, noche: { electronica: 0.18, hiphop: 0.1 }, cielo: { folk: 0.06, rock: 0.06 }, gente: { rock: 0.08, kpop: 0.06 } };
  const bias = {};
  for (const t of tags) for (const [g, k] of Object.entries(B[t.id])) bias[g] = (bias[g] || 0) + k * Math.min(1, 0.5 + t.w);
  // una foto (grano fino) rara vez es "clásica": la orquesta queda para cuadros y fotos antiguas en blanco y negro
  if (f.photo && (f.saturation ?? 0.3) > 0.12) bias.clasica = (bias.clasica || 0) - 0.12;
  return { tags, bias, fractions: fr };
}

/**
 * Género musical de un cuadro por puntuación difusa de sus rasgos (función pura).
 * features: el objeto de imageFeatures(); faltantes cuentan como neutros.
 * → { id, label, confidence 0..1, scores: { [genero]: 0..1 }, people: bool }
 */
export function genreFromImageFeatures(features = {}, bias = {}) {
  const f = {
    saturation: 0.3, luminance: 0.5, lumRange: 0.5, contrast: 0.2, edgeDensity: 0.12, diagonal: 0.25, horizontal: 0.25, vertical: 0.25,
    colors: 10, symmetry: 0.5, balance: 0.5, warmth: 0, skin: 0, neon: 0, amber: 0, roughness: 0.02, flatness: 0.3, ...features,
  };
  const scores = {};
  for (const [id, rule] of Object.entries(GENRE_RULES)) {
    const terms = rule(f);
    const w = terms.reduce((a, [k]) => a + k, 0);
    scores[id] = +(terms.reduce((a, [k, x]) => a + k * (Number.isFinite(x) ? x : 0), 0) / w + (bias[id] || 0)).toFixed(3);
  }
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const [id, top] = ranked[0];
  const second = ranked[1]?.[1] ?? 0;
  return {
    id, label: GENRES[id].label, scores,
    confidence: +clamp01(0.5 * top + 2 * (top - second)).toFixed(2),
    // con personas o caras: melodía más cantable (si casi todo es "piel", es un terreno ocre, no gente)
    people: f.skin > 0.04 && f.skin < 0.45,
  };
}

/** Píxeles RGBA de la imagen reescalada (lado mayor `max`, o exactamente size×size si square). */
function pixels(img, max, square) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const k = max / Math.max(iw, ih);
  const W = square ? max : Math.max(8, Math.round(iw * k)), H = square ? max : Math.max(8, Math.round(ih * k));
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, W, H);
  return g.getImageData(0, 0, W, H);
}

/** Analiza el cuadro y propone una composición completa (sin IA). */
export function analyzePainting(img) {
  const W = 120, H = Math.max(40, Math.round((120 * img.naturalHeight) / img.naturalWidth));
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data;
  const L = new Float32Array(W * H);
  let sx = 0, sy = 0, sSat = 0, sL = 0;
  const hsl = [];
  for (let i = 0; i < W * H; i++) {
    const [h, s, l] = rgbToHsl(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
    L[i] = l; hsl.push([h, s, l]);
    sx += Math.cos((h * Math.PI) / 180) * s; sy += Math.sin((h * Math.PI) / 180) * s;
    sSat += s; sL += l;
  }
  const n = W * H;
  const meanL = sL / n, meanS = sSat / n;
  const hue = ((Math.atan2(sy, sx) * 180) / Math.PI + 360) % 360;
  // Bordes (Sobel simplificado)
  const edge = new Float32Array(n);
  let sE = 0;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    const gx = L[i + 1] - L[i - 1], gy = L[i + W] - L[i - W];
    edge[i] = Math.hypot(gx, gy); sE += edge[i];
  }
  const edgeDensity = Math.min(1, (sE / n) * 8);

  // Rejilla 4×3 de regiones candidatas
  const cols = 4, rows = 3, cells = [];
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
    let e = 0, l = 0, s = 0, l2 = 0, cnt = 0;
    for (let y = Math.floor((r * H) / rows); y < ((r + 1) * H) / rows; y++)
      for (let x = Math.floor((q * W) / cols); x < ((q + 1) * W) / cols; x++) {
        const i = y * W + x; e += edge[i]; l += L[i]; l2 += L[i] * L[i]; s += hsl[i][1]; cnt++;
      }
    const ml = l / cnt;
    const contrast = Math.sqrt(Math.max(0, l2 / cnt - ml * ml));
    cells.push({ r, q, edge: e / cnt, light: ml, sat: s / cnt, contrast, score: (e / cnt) * 6 + contrast * 2 + (s / cnt) * 0.5 });
  }
  const top = [...cells].sort((a, b) => b.score - a.score).slice(0, 5)
    .sort((a, b) => a.r - b.r || a.q - b.q); // orden de lectura

  // En imágenes casi sin color (grabados, fotos en blanco y negro) el matiz no significa nada:
  // se leen como sobrias (modo menor, Re) y el detalle de línea no acelera tanto el pulso.
  const mono = meanS < 0.12;
  const mode = mono ? (meanL > 0.75 ? 'major' : 'minor') : meanL < 0.45 ? 'minor' : 'major';
  const tonic = mono ? 2 : (Math.round(hue / 30) * 7) % 12; // matiz → círculo de quintas
  const tempo = Math.round(mono ? 54 + edgeDensity * 30 : 56 + edgeDensity * 60 + meanS * 25);
  const deg = mode === 'major' ? MAJOR_DEG : MINOR_DEG;
  const flats = useFlats(tonic, mode);
  const keyName = `${noteName(tonic, flats)} ${mode === 'major' ? 'mayor' : 'menor'}`;
  const sceneName = (cell, intensity) =>
    cell.light > 0.55 ? 'La luz' : intensity > 0.55 ? 'El movimiento' : cell.sat > 0.35 ? 'El color' : cell.light < 0.25 ? 'La sombra' : 'El silencio';

  const scenes = top.map((cell, i) => {
    const prog = PROGRESSIONS[(cell.r * 4 + cell.q + i) % PROGRESSIONS.length];
    const intensity = Math.min(1, cell.edge * 10 + cell.contrast);
    const bw = 1 / cols, bh = 1 / rows;
    return {
      name: `${i + 1}. ${sceneName(cell, intensity)}`,
      description: `Región ${cell.light > 0.5 ? 'luminosa' : 'en penumbra'}, ${cell.sat > 0.35 ? 'de color intenso' : 'de color apagado'}, ${intensity > 0.5 ? 'con mucho movimiento' : 'quieta'}.`,
      bbox: {
        x: Math.max(0, cell.q * bw - bw * 0.3), y: Math.max(0, cell.r * bh - bh * 0.3),
        w: Math.min(1, bw * 1.6), h: Math.min(1, bh * 1.6),
      },
      mood: cell.light > 0.5 ? 'esperanza' : 'introspección',
      // Emoción de la región: luz × color × movimiento
      emotion: cell.light < 0.3
        ? (intensity > 0.55 ? 'miedo' : mono ? 'tristeza' : 'misterio')
        : cell.light > 0.6
          ? (cell.sat > 0.35 ? (intensity > 0.6 ? 'euforia' : 'alegria') : 'calma')
          : (intensity > 0.6 ? (mode === 'minor' ? 'incertidumbre' : 'amor') : mode === 'minor' ? 'nostalgia' : 'calma'),
      chords: prog.map((p) => chordName(tonic, deg[p], cell.sat < 0.3, flats)),
      beats: 16,
      intensity: +intensity.toFixed(2),
      brightness: +cell.light.toFixed(2),
    };
  });

  // Época pictórica probable: luz, color, contraste y densidad de líneas
  const meanContrast = cells.reduce((a, c) => a + c.contrast, 0) / cells.length;
  let era;
  if (mono) era = edgeDensity > 0.35 ? 'renacimiento' : 'minimalismo';
  else if (meanL < 0.32 && meanContrast > 0.16) era = 'barroco';
  else if (meanS > 0.5 && edgeDensity < 0.18) era = 'popart';
  else if (meanS > 0.45 && edgeDensity > 0.35) era = 'expresionismo';
  else if (meanL > 0.55 && meanContrast < 0.14) era = 'impresionismo';
  else if (edgeDensity > 0.4) era = 'postimpresionismo';
  else era = meanL < 0.45 ? 'romanticismo' : 'neoclasicismo';

  // Género musical: rasgos de la imagen (160 px en color, 256×256 para bordes) y puntuación difusa
  const small = pixels(img, 160);
  const features = imageFeatures(small, pixels(img, 256, true));
  const scene = readScene(small, features);
  const genre = genreFromImageFeatures(features, scene.bias);
  const seen = scene.tags.slice(0, 3).map((t) => t.label);
  const movement = movementForGenre(genre.id, era);

  return {
    title: 'Lectura intuitiva',
    heuristic: true,
    movement, era,
    genre: { id: genre.id, label: genre.label, confidence: genre.confidence, scores: genre.scores },
    people: genre.people,
    features, scene: scene.tags,
    reading: `${seen.length ? `Veo ${seen.length > 1 ? `${seen.slice(0, -1).join(', ')} y ${seen.at(-1)}` : seen[0]}. ` : ''}Predomina un matiz de ${Math.round(hue)}°, luz media ${(meanL * 100).toFixed(0)}% y saturación ${(meanS * 100).toFixed(0)}%. ` +
      `Eso sugiere ${keyName} a ${tempo} BPM. Por su color, contraste y líneas suena a ${genre.label.toLowerCase()}` +
      `${genre.id === 'clasica' ? `, en el lenguaje de su época (${era})` : ''}${genre.people ? ', con una melodía para cantar (hay figuras humanas)' : ''}.`,
    tempo, key: keyName, mode,
    instrument: meanS > 0.4 ? 'piano' : 'pad',
    scenes,
  };
}

/** Brillo medio de una franja vertical (para la melodía que "lee" la luz). */
export function lightProfile(img, bbox, steps = 16) {
  const c = document.createElement('canvas');
  c.width = steps; c.height = 8;
  const g = c.getContext('2d', { willReadFrequently: true });
  const sx = bbox.x * img.naturalWidth, sy = bbox.y * img.naturalHeight;
  g.drawImage(img, sx, sy, bbox.w * img.naturalWidth, bbox.h * img.naturalHeight, 0, 0, steps, 8);
  const d = g.getImageData(0, 0, steps, 8).data;
  const out = [];
  for (let x = 0; x < steps; x++) {
    let s = 0;
    for (let y = 0; y < 8; y++) { const i = (y * steps + x) * 4; s += (d[i] + d[i + 1] + d[i + 2]) / 765; }
    out.push(s / 8);
  }
  return out;
}

/**
 * La luz del cuadro, para que suene con la física inversa:
 *  - grid: luminancia en filas × columnas (la imagen leída como espectrograma: arriba agudo, columnas = tiempo),
 *  - scenes: color medio de cada escena → longitud de onda dominante (CIE) → pureza.
 */
export function readLight(img, scenes = [], { cols = 32, rows = 12 } = {}) {
  const c = document.createElement('canvas');
  c.width = cols; c.height = rows;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, cols, rows);
  const d = g.getImageData(0, 0, cols, rows).data;
  const grid = [];
  for (let y = 0; y < rows; y++) {
    const row = [];
    for (let x = 0; x < cols; x++) { const i = (y * cols + x) * 4; row.push(+((0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255).toFixed(3)); }
    grid.push(row);
  }
  const s = document.createElement('canvas');
  s.width = s.height = 8;
  const sg = s.getContext('2d', { willReadFrequently: true });
  const colors = scenes.map((sc) => {
    const b = sc.bbox || { x: 0, y: 0, w: 1, h: 1 };
    sg.clearRect(0, 0, 8, 8);
    sg.drawImage(img, b.x * img.naturalWidth, b.y * img.naturalHeight, Math.max(1, b.w * img.naturalWidth), Math.max(1, b.h * img.naturalHeight), 0, 0, 8, 8);
    const px = sg.getImageData(0, 0, 8, 8).data;
    let r = 0, gg = 0, bb = 0;
    for (let i = 0; i < px.length; i += 4) { r += px[i]; gg += px[i + 1]; bb += px[i + 2]; }
    return [r / 64, gg / 64, bb / 64].map(Math.round);
  });
  return { grid, colors };
}
