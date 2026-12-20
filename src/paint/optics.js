// Física de ondas y óptica aplicada a la sinestesia (ideas cruzadas con Grok y Gemini).
//
// Sonido y luz son ondas: f = c/λ. Una nota de La4 (440 Hz) subida 40 octavas da 4,84·10¹⁴ Hz,
// que es luz naranja-roja de 620 nm. La luz visible ocupa justo UNA octava (≈ 384–768 THz), así que
// cada nota tiene exactamente un color: el de su frecuencia multiplicada por la potencia de 2 que
// la hace visible. Esa transposición de octavas es la única licencia; el resto es física:
//   - color espectral exacto con las funciones de igualación del observador CIE 1931 → sRGB,
//   - el "color de un sonido" sumando todo su espectro como si fuera luz (síntesis aditiva de color),
//   - interferencia de ondas circulares (cubeta de ondas): I = |Σ A·e^{i(k·r − ωt)}|²,
//   - figuras de Lissajous: los intervalos consonantes (razones simples 3:2, 4:3) se cierran,
//   - dispersión en un prisma (ley de Snell + índice de Cauchy del vidrio BK7),
//   - y la inversa: el color de una región del cuadro → su longitud de onda dominante → una nota.

export const C = 299792458; // m/s
export const VIS_LO = 384e12; // Hz (≈ 781 nm)
export const VIS_HI = 768e12; // Hz (≈ 390 nm): una octava exacta
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const midiHz = (m) => 440 * 2 ** ((m - 69) / 12);

/** Octavas que hay que subir un sonido de f Hz para que sea luz visible (≈ 40). */
export function octavesToLight(f) {
  return Math.ceil(Math.log2(VIS_LO / f) - 1e-9);
}
/** Frecuencia → longitud de onda de la luz (nm) tras subirla las octavas necesarias. */
export function hzToNm(f) {
  if (!(f > 0)) return 550;
  const fl = f * 2 ** octavesToLight(f);
  return (C / fl) * 1e9;
}
export const midiToNm = (m) => hzToNm(midiHz(m));

/**
 * Inversa: longitud de onda (nm) → frecuencia audible, bajando octavas hasta [lo, 2·lo).
 * Por defecto lo = 384 THz / 2⁴⁰ ≈ 349 Hz (Fa4): la octava visible entera cae en una octava audible y
 * se conserva el orden (rojo = la luz más grave → la nota más grave).
 */
export function nmToHz(nm, lo = VIS_LO / 2 ** 40) {
  let f = C / (nm * 1e-9);
  while (f >= lo * 2 * (1 - 1e-9)) f /= 2;
  return f;
}
export const nmToMidi = (nm, lo) => 69 + 12 * Math.log2(nmToHz(nm, lo) / 440);

// Funciones de igualación CIE 1931 (aproximación analítica de Wyman, Sloan y Shirley, 2013)
const g = (x, mu, s1, s2) => { const t = (x - mu) / (x < mu ? s1 : s2); return Math.exp(-0.5 * t * t); };
export function cie(nm) {
  return [
    1.056 * g(nm, 599.8, 37.9, 31.0) + 0.362 * g(nm, 442.0, 16.0, 26.7) - 0.065 * g(nm, 501.1, 20.4, 26.2),
    0.821 * g(nm, 568.8, 46.9, 40.5) + 0.286 * g(nm, 530.9, 16.3, 31.1),
    1.217 * g(nm, 437.0, 11.8, 36.0) + 0.681 * g(nm, 459.0, 26.0, 13.8),
  ];
}
const gamma = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
/** XYZ → sRGB 0..255, normalizado para que el canal mayor sea 1 (color, no brillo). */
export function xyzToRgb([X, Y, Z], { normalize = true } = {}) {
  let r = 3.2406 * X - 1.5372 * Y - 0.4986 * Z;
  let gg = -0.9689 * X + 1.8758 * Y + 0.0415 * Z;
  let b = 0.0557 * X - 0.2040 * Y + 1.0570 * Z;
  // fuera de gama (los espectrales puros lo están): se recortan los canales negativos; así el color
  // conserva su matiz (620 nm sigue siendo rojo-naranja y no se vuelve rosado al agregarle blanco)
  r = Math.max(0, r); gg = Math.max(0, gg); b = Math.max(0, b);
  if (normalize) { const hi = Math.max(r, gg, b, 1e-9); r /= hi; gg /= hi; b /= hi; }
  return [r, gg, b].map((v) => Math.round(255 * gamma(clamp(v, 0, 1))));
}
/** Color de una luz monocromática de λ nm. */
export const nmToRgb = (nm) => xyzToRgb(cie(nm));
/** Color físico de una nota MIDI. */
export const midiToRgb = (m) => nmToRgb(midiToNm(m));

/**
 * Color de un sonido completo: cada componente de su espectro se vuelve luz (λ de su octava visible)
 * y se suman como luces (XYZ). Un seno puro da un color espectral; un acorde, una mezcla; el ruido, blanco.
 * @param {ArrayLike<number>} mags magnitudes lineales por bin
 * @param {number} binHz ancho de cada bin (sampleRate / fftSize)
 */
export function spectrumToRgb(mags, binHz, { fMin = 40, fMax = 8000 } = {}) {
  let X = 0, Y = 0, Z = 0;
  const i0 = Math.max(1, Math.floor(fMin / binHz)), i1 = Math.min(mags.length - 1, Math.ceil(fMax / binHz));
  for (let i = i0; i <= i1; i++) {
    const p = mags[i] * mags[i];
    if (!(p > 0)) continue;
    const [x, y, z] = cie(hzToNm(i * binHz));
    X += x * p; Y += y * p; Z += z * p;
  }
  return Y + X + Z > 0 ? xyzToRgb([X, Y, Z]) : [128, 128, 128];
}

/** Color de una película delgada (pompa de jabón) de espesor d nm: interferencia 2·n·d·cosθ. */
export function thinFilmRgb(d, n = 1.33) {
  let X = 0, Y = 0, Z = 0;
  for (let nm = 390; nm <= 780; nm += 5) {
    // dos reflexiones con salto de fase π en la primera: R ∝ sin²(2π n d / λ)
    const R = Math.sin((2 * Math.PI * n * d) / nm) ** 2;
    const [x, y, z] = cie(nm);
    X += x * R; Y += y * R; Z += z * R;
  }
  return xyzToRgb([X, Y, Z]);
}

// Razones justas de cada intervalo (semitonos → p:q): las de números chicos suenan consonantes
export const JUST = { 0: [1, 1], 1: [16, 15], 2: [9, 8], 3: [6, 5], 4: [5, 4], 5: [4, 3], 6: [45, 32], 7: [3, 2], 8: [8, 5], 9: [5, 3], 10: [16, 9], 11: [15, 8] };
/** Figura de Lissajous de un intervalo: x = sin(p·t + φ), y = sin(q·t). Devuelve puntos en [-1, 1]. */
export function lissajous(semis, { n = 600, phase = Math.PI / 2 } = {}) {
  const [p, q] = JUST[((semis % 12) + 12) % 12];
  const T = 2 * Math.PI; // con p y q enteros la curva se cierra en un período
  const pts = [];
  for (let i = 0; i <= n; i++) { const t = (i / n) * T; pts.push([Math.sin(p * t + phase), Math.sin(q * t)]); }
  return { pts, p, q, consonance: 1 / Math.log2(p * q + 1) };
}

/** Índice de refracción del vidrio BK7 (Cauchy: n = A + B/λ², λ en nm). */
export const cauchy = (nm, A = 1.5046, B = 4200) => A + B / (nm * nm);
/** Desviación total (rad) de un rayo en un prisma de ápice `apex` que entra con ángulo `th1` (Snell dos veces). */
export function prismDeviation(nm, { apex = Math.PI / 3, th1 = 0.85 } = {}) {
  const n = cauchy(nm);
  const r1 = Math.asin(Math.sin(th1) / n);
  const r2 = apex - r1;
  const s = n * Math.sin(r2);
  if (s >= 1) return null; // reflexión total interna
  return th1 + Math.asin(s) - apex;
}

/**
 * Interferencia de ondas circulares en una grilla w×h (intensidad 0..1).
 * @param {{x:number,y:number,lambda:number,amp?:number,phase?:number,omega?:number}[]} sources en píxeles de la grilla
 * @param {number} t tiempo
 */
export function interference(sources, w, h, t = 0, out = new Float32Array(w * h)) {
  let max = 1e-9;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let re = 0, im = 0;
      for (const s of sources) {
        const r = Math.hypot(x - s.x, y - s.y);
        const ph = (2 * Math.PI * r) / s.lambda - (s.phase || 0) - t * (s.omega || 1);
        const a = (s.amp ?? 1) / Math.sqrt(1 + r * 0.15); // la onda circular se debilita con la distancia
        re += a * Math.cos(ph); im += a * Math.sin(ph);
      }
      const I = re * re + im * im;
      out[y * w + x] = I;
      if (I > max) max = I;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= max;
  return out;
}

// ---------------------------------------------------------------- luz → sonido (para el cuadro)
const D65 = [0.3127, 0.3290];
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
/** sRGB → cromaticidad xy (CIE 1931). */
export function rgbToXy([r, gg, b]) {
  const R = lin(r), G = lin(gg), B = lin(b);
  const X = 0.4124 * R + 0.3576 * G + 0.1805 * B, Y = 0.2126 * R + 0.7152 * G + 0.0722 * B, Z = 0.0193 * R + 0.1192 * G + 0.9505 * B;
  const s = X + Y + Z || 1;
  return [X / s, Y / s];
}
let locus = null;
/**
 * Longitud de onda dominante de un color (la luz pura que, mezclada con blanco, lo da).
 * Los púrpuras no son espectrales: se usa su complementaria y se marca `purple`.
 * Devuelve también la pureza (0 = gris, 1 = espectral).
 */
export function dominantNm(rgb) {
  if (!locus) {
    locus = [];
    for (let nm = 400; nm <= 700; nm += 1) { const [X, Y, Z] = cie(nm); const s = X + Y + Z; locus.push([nm, X / s, Y / s]); }
  }
  const [x, y] = rgbToXy(rgb);
  const dx = x - D65[0], dy = y - D65[1];
  const dist = Math.hypot(dx, dy);
  if (dist < 0.01) return { nm: 555, purity: 0, purple: false };
  const ang = Math.atan2(dy, dx);
  const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  let best = null, bestD = Infinity, opp = null, oppD = Infinity;
  for (const [nm, lx, ly] of locus) {
    const a = Math.atan2(ly - D65[1], lx - D65[0]);
    const d1 = angDiff(a, ang), d2 = angDiff(a, ang + Math.PI);
    if (d1 < bestD) { bestD = d1; best = [nm, lx, ly]; }
    if (d2 < oppD) { oppD = d2; opp = [nm, lx, ly]; }
  }
  const purple = bestD > 0.12; // ninguna luz espectral en esa dirección: zona de los púrpuras
  const ref = purple ? opp : best;
  const purity = clamp(dist / Math.hypot(ref[1] - D65[0], ref[2] - D65[1]), 0, 1);
  return { nm: ref[0], purity, purple };
}
