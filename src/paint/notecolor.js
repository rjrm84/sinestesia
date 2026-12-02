// Mapa sinestésico nota → color, compartido por el pintor, el micrófono y la interfaz.
// Inspirado en el "teclado de luz" de Scriabin (Prometeo, 1910): el círculo de quintas recorre
// el arco iris (Do rojo → Sol naranja → Re amarillo → La verde → Mi azul cielo → Si azul…).

export const NOTE_NAMES_ES = ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];
export const NOTE_NAMES_EN = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// Matiz (0-360) por clase de altura: cada quinta avanza 30° en el círculo cromático
export const NOTE_HUE = [0, 210, 60, 270, 120, 330, 180, 30, 240, 90, 300, 150];

/** HSL → [r,g,b] 0-255 */
export function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}

/**
 * Color de una nota.
 * @param {number} pc clase de altura 0-11
 * @param {object} o  octave: registro (graves más oscuros, agudos más claros); energy 0..1 (saturación)
 */
export function noteColor(pc, { octave = 4, energy = 0.7 } = {}) {
  const l = Math.max(0.22, Math.min(0.78, 0.34 + (octave - 2) * 0.07));
  const s = 0.45 + 0.5 * Math.max(0, Math.min(1, energy));
  return hslToRgb(NOTE_HUE[((pc % 12) + 12) % 12], s, l);
}
export const rgbCss = ([r, g, b], a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;
export const rgbHex = ([r, g, b]) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

/** Mezcla de colores ponderada por un vector de croma (12 valores 0..1): el "color del acorde". */
export function chromaColor(chroma, { octave = 4, energy = 0.7, top = 3 } = {}) {
  const idx = Array.from(chroma, (v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, top).filter(([v]) => v > 0.05);
  if (!idx.length) return noteColor(0, { octave, energy: 0 });
  let r = 0, g = 0, b = 0, w = 0;
  for (const [v, i] of idx) {
    const [cr, cg, cb] = noteColor(i, { octave, energy });
    const ww = v * v;
    r += cr * ww; g += cg * ww; b += cb * ww; w += ww;
  }
  return [r / w, g / w, b / w];
}

/** midi → { pc, octave, name } */
export function midiInfo(midi) {
  const m = Math.round(midi);
  return { pc: ((m % 12) + 12) % 12, octave: Math.floor(m / 12) - 1, name: NOTE_NAMES_ES[((m % 12) + 12) % 12] };
}
