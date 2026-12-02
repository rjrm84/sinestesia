// Lectura "intuitiva" de un cuadro sin IA: color, luz, bordes y regiones salientes.
// También sirve de respaldo cuando no hay clave de Claude.

import { NOTE_NAMES } from '../audio/features.js';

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

  // Movimiento probable: luz, color, contraste y densidad de líneas
  const meanContrast = cells.reduce((a, c) => a + c.contrast, 0) / cells.length;
  let movement;
  if (mono) movement = edgeDensity > 0.35 ? 'renacimiento' : 'minimalismo';
  else if (meanL < 0.32 && meanContrast > 0.16) movement = 'barroco';
  else if (meanS > 0.5 && edgeDensity < 0.18) movement = 'popart';
  else if (meanS > 0.45 && edgeDensity > 0.35) movement = 'expresionismo';
  else if (meanL > 0.55 && meanContrast < 0.14) movement = 'impresionismo';
  else if (edgeDensity > 0.4) movement = 'postimpresionismo';
  else movement = meanL < 0.45 ? 'romanticismo' : 'neoclasicismo';

  return {
    title: 'Lectura intuitiva',
    heuristic: true,
    movement,
    reading: `Predomina un matiz de ${Math.round(hue)}°, luz media ${(meanL * 100).toFixed(0)}% y saturación ${(meanS * 100).toFixed(0)}%. ` +
      `Eso sugiere ${keyName} a ${tempo} BPM.`,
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
