// Capa "Física de la luz" del pintor: lo que suena se pinta con las leyes de las ondas.
//   · cada nota tiene el color de su longitud de onda (f·2⁴⁰ → λ → CIE 1931),
//   · un acorde es la suma de esas luces (mezcla aditiva, no de pigmentos),
//   · al cambiar de acorde, su intervalo se dibuja como figura de Lissajous (3:2 cerrada, 16:15 enmarañada),
//   · en el pulso: la luz atraviesa un prisma (Snell + Cauchy) y se abre en los colores de las notas,
//     y los intervalos consonantes dejan una pompa iridiscente (interferencia de película delgada),
//   · encima, en vivo, la cubeta de ondas: cada nota es una fuente circular con su λ ∝ 1/f.
import { midiToRgb, midiToNm, cie, xyzToRgb, nmToRgb, lissajous, prismDeviation, thinFilmRgb, interference, midiHz } from './optics.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
const css = (c, a = 1) => `rgba(${clamp(c[0], 0, 255) | 0},${clamp(c[1], 0, 255) | 0},${clamp(c[2], 0, 255) | 0},${clamp(a, 0, 1).toFixed(3)})`;
const CONSONANT = new Set([0, 3, 4, 5, 7, 8, 9]);

/** Color físico de una clase de altura (octava-invariante por la transposición) con brillo por registro. */
export function physNoteColor(pc, { octave = 4, energy = 0.7 } = {}) {
  const c = midiToRgb(((pc % 12) + 12) % 12 + 60);
  const light = clamp(0.45 + (octave - 2) * 0.09, 0.3, 1.05); // graves más oscuros: menos energía luminosa
  const sat = 0.4 + 0.35 * clamp(energy, 0, 1); // luz espectral pura es neón: se mezcla con gris como un pigmento
  const gray = (c[0] + c[1] + c[2]) / 3;
  return c.map((v) => clamp((gray + (v - gray) * sat) * light, 0, 255));
}
/** Color de un acorde: suma de las luces de sus notas (XYZ), pesadas por el croma². */
export function physChromaColor(chroma, { octave = 4, energy = 0.7 } = {}) {
  let X = 0, Y = 0, Z = 0;
  for (let i = 0; i < 12; i++) {
    const w = (chroma[i] || 0) ** 2;
    if (w < 0.002) continue;
    const [x, y, z] = cie(midiToNm(60 + i));
    X += x * w; Y += y * w; Z += z * w;
  }
  if (X + Y + Z <= 0) return physNoteColor(0, { octave, energy: 0 });
  const c = xyzToRgb([X, Y, Z]);
  const light = clamp(0.45 + (octave - 2) * 0.09, 0.3, 1.05);
  const sat = 0.45 + 0.35 * clamp(energy, 0, 1);
  const gray = (c[0] + c[1] + c[2]) / 3;
  return c.map((v) => (gray + (v - gray) * sat) * light);
}

export class PhysicsLayer {
  constructor(W, P) {
    this.W = W; this.P = P;
    this.gw = 96; this.gh = Math.max(24, Math.round((96 * P) / W));
    this.grid = new Float32Array(this.gw * this.gh);
    this.c = document.createElement('canvas');
    this.c.width = this.gw; this.c.height = this.gh;
    this.g = this.c.getContext('2d');
    this.img = this.g.createImageData(this.gw, this.gh);
    this.t = 0; this.acc = 0; this.alpha = 0; this.beats = 0;
  }
  noteColor(pc, o) { return physNoteColor(pc, o); }
  chromaColor(ch, o) { return physChromaColor(ch, o); }

  /** Cambio de acorde: el intervalo de las dos notas principales como figura de Lissajous. */
  chord(p, pcs) {
    if (pcs.length < 2) return;
    const semis = ((pcs[1] - pcs[0]) % 12 + 12) % 12;
    const L = lissajous(semis, { n: 500, phase: rand(0, Math.PI) });
    const r = p.P * rand(0.08, 0.16) * (0.7 + L.consonance);
    const cx = rand(r, p.W - r), cy = rand(r, p.P - r);
    const c = p.ctx;
    const ca = midiToRgb(60 + pcs[0]), cb = midiToRgb(60 + pcs[1]);
    const grd = c.createLinearGradient(cx - r, cy, cx + r, cy);
    grd.addColorStop(0, css(ca, 0.55)); grd.addColorStop(1, css(cb, 0.55));
    c.save();
    c.globalCompositeOperation = 'screen';
    c.strokeStyle = grd; c.lineWidth = 1.1 + L.consonance * 1.4;
    c.beginPath();
    L.pts.forEach(([x, y], i) => (i ? c.lineTo(cx + x * r, cy + y * r) : c.moveTo(cx + x * r, cy + y * r)));
    c.stroke();
    c.restore();
  }

  /** Pulso: prisma que dispersa la luz de las notas; si el acorde es consonante, una pompa iridiscente. */
  beat(p, pcs, energy, treble) {
    this.beats++;
    const c = p.ctx;
    if (energy > 0.3 && this.beats % 4 === 0) {
      // rayo blanco que entra al prisma y sale abierto: cada nota sale con la desviación de SU λ
      const x0 = rand(0, p.W * 0.4), y0 = rand(p.P * 0.2, p.P * 0.8);
      const px = x0 + p.W * rand(0.15, 0.3), py = y0 + rand(-40, 40);
      const len = p.W * rand(0.25, 0.45) * (0.6 + treble);
      c.save();
      c.globalCompositeOperation = 'screen';
      c.strokeStyle = 'rgba(255,250,240,0.35)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(px, py); c.stroke();
      const base = Math.atan2(py - y0, px - x0);
      for (const pc of pcs) {
        const nm = midiToNm(60 + pc);
        const d = prismDeviation(nm);
        if (d == null) continue;
        const a = base + (d - 0.6) * 2.2; // la dispersión real (~1–2°) se exagera para verla
        c.strokeStyle = css(nmToRgb(nm), 0.5); c.lineWidth = 2.5 + energy * 3;
        c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len); c.stroke();
      }
      c.restore();
    }
    if (pcs.length >= 2 && CONSONANT.has(((pcs[1] - pcs[0]) % 12 + 12) % 12) && energy > 0.2 && Math.random() < 0.5) {
      // pompa de jabón: el espesor crece hacia abajo y cada anillo toma el color de su interferencia
      const r = rand(14, 38) * (0.7 + energy), cx = rand(r, p.W - r), cy = rand(r, p.P - r);
      const d0 = rand(250, 500);
      c.save();
      c.globalCompositeOperation = 'screen';
      for (let k = 0; k < 7; k++) {
        c.strokeStyle = css(thinFilmRgb(d0 + k * 45), 0.32);
        c.lineWidth = r / 7;
        c.beginPath(); c.arc(cx, cy, r * (1 - k / 8), 0, Math.PI * 2); c.stroke();
      }
      c.restore();
    }
  }

  /** Cada fotograma: la cubeta de ondas con las notas que suenan (se ve encima, no se acumula). */
  frame(p, dt, pitch) {
    this.t += dt;
    const top = p._topPcs(3);
    const srcs = top.map((pc) => ({ midi: 60 + pc, w: p.cs[pc] || 0 })).filter((s) => s.w > 0.08);
    if (pitch && Number.isFinite(pitch.midi)) srcs.unshift({ midi: pitch.midi, w: 1 });
    this.alpha += ((srcs.length ? 0.22 + 0.4 * p.es : 0) - this.alpha) * Math.min(1, dt * 3);
    this.acc += dt;
    if (this.acc < 1 / 20 || !srcs.length) return; // 20 cuadros por segundo alcanzan
    this.acc = 0;
    const gw = this.gw, gh = this.gh;
    const sources = srcs.slice(0, 4).map((s) => {
      const f = midiHz(s.midi);
      const pc = ((Math.round(s.midi) % 12) + 12) % 12;
      return {
        // cada nota vibra en su lugar (las notas se reparten en el cuadro como en un teclado)
        x: gw * (0.12 + 0.76 * (pc / 11)), y: gh * clamp(1 - (s.midi - 36) / 60, 0.15, 0.85),
        lambda: clamp(1800 / f, 2.5, 22), // λ ∝ 1/f: los graves hacen ondas largas
        omega: 2 * Math.PI * 0.9 * (f / 440) ** 0.5,
        amp: s.w, col: midiToRgb(s.midi),
      };
    });
    interference(sources, gw, gh, this.t, this.grid);
    // color: mezcla de las luces de las fuentes
    let r = 0, g = 0, b = 0, w = 0;
    for (const s of sources) { r += s.col[0] * s.amp; g += s.col[1] * s.amp; b += s.col[2] * s.amp; w += s.amp; }
    r /= w; g /= w; b /= w;
    const d = this.img.data;
    for (let i = 0; i < this.grid.length; i++) {
      const I = this.grid[i] ** 1.6;
      d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = I * 255;
    }
    this.g.putImageData(this.img, 0, 0);
  }

  overlay(v, W, P) {
    if (this.alpha < 0.02) return;
    v.save();
    v.globalCompositeOperation = 'screen';
    v.globalAlpha = this.alpha;
    v.imageSmoothingEnabled = true;
    v.drawImage(this.c, 0, 0, W, P);
    v.restore();
  }
}
