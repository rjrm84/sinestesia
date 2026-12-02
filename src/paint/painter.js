// Pintor generativo: la música "pinta" una escena. Una imagen base (underpainting)
// se construye a partir de la dirección de arte; luego cada pincelada muestrea su
// color y su forma depende de la energía, los graves, el brillo y la nota dominante.

import { renderUnderpainting } from './scene.js';

const rand = (a = 0, b = 1) => a + Math.random() * (b - a);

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

export function hexToRgb(hex) {
  const h = String(hex || '#888888').replace('#', '').padEnd(6, '8');
  return [h.slice(0, 2), h.slice(2, 4), h.slice(4, 6)].map((p) => {
    const v = parseInt(p, 16);
    return Number.isFinite(v) ? v : 128;
  });
}

const STYLES = {
  impresionista: { len: 18, width: 7, alpha: 0.75, turb: 0.6, dots: 0 },
  expresionista: { len: 46, width: 12, alpha: 0.85, turb: 1.4, dots: 0 },
  acuarela: { len: 10, width: 26, alpha: 0.12, turb: 0.4, dots: 0 },
  puntillista: { len: 0, width: 5, alpha: 0.9, turb: 0.2, dots: 1 },
  abstracto: { len: 70, width: 16, alpha: 0.6, turb: 1.8, dots: 0 },
  nocturno: { len: 24, width: 8, alpha: 0.6, turb: 0.7, dots: 0 },
};
export const STYLE_NAMES = Object.keys(STYLES);

export class Painter {
  constructor(view, direction) {
    this.view = view;
    this.W = view.width;
    this.H = view.height;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.W;
    this.canvas.height = this.H;
    this.ctx = this.canvas.getContext('2d');
    this.vctx = view.getContext('2d');
    this.setDirection(direction);
  }

  setDirection(direction) {
    this.dir = direction;
    this.style = STYLES[direction.style] || STYLES.impresionista;
    this.palette = (direction.palette || []).map(hexToRgb);
    while (this.palette.length < 5) this.palette.push([128, 128, 160]);
    const under = renderUnderpainting(this.W, this.H, direction);
    this.under = under.getContext('2d').getImageData(0, 0, this.W, this.H).data;
    this.reset();
  }

  /** Cambia el estilo de pincelada sin borrar lo ya pintado. */
  setStyle(name) {
    this.dir.style = name;
    this.style = STYLES[name] || STYLES.impresionista;
  }

  reset() {
    const [r, g, b] = this.palette[0];
    this.ctx.fillStyle = `rgb(${r * 0.35 + 20},${g * 0.35 + 18},${b * 0.35 + 16})`;
    this.ctx.fillRect(0, 0, this.W, this.H);
    // Textura de lienzo
    for (let i = 0; i < 6000; i++) {
      this.ctx.fillStyle = `rgba(255,255,255,${rand(0, 0.03)})`;
      this.ctx.fillRect(rand(0, this.W), rand(0, this.H), 1, rand(1, 3));
    }
    this.t = 0;
    this.caption = '';
    this.captionAlpha = 0;
    this.render();
  }

  sample(x, y) {
    const xi = Math.max(0, Math.min(this.W - 1, x | 0));
    const yi = Math.max(0, Math.min(this.H - 1, y | 0));
    const i = (yi * this.W + xi) * 4;
    return [this.under[i], this.under[i + 1], this.under[i + 2]];
  }

  /**
   * Avanza un fotograma.
   * @param {object} f rasgos de LiveAnalyzer.read()
   * @param {number} progress 0..1 posición en la canción (o en la sesión)
   */
  step(f, progress) {
    const s = this.style;
    const ctx = this.ctx;
    this.t += 0.004 + f.energy * 0.01;
    const turbulence = (this.dir.turbulence ?? 0.5) * s.turb;
    // De pinceladas gruesas a finas, como un pintor que va detallando
    const coarse = 1.7 - Math.min(1, progress) * 1.2;
    const count = Math.floor(30 + f.energy * 140 + (f.onset ? 80 : 0));
    const accent = this.palette[f.pitchClass % 5];
    const bright = Math.min(1, f.centroid / 3500);
    ctx.lineCap = 'round';

    for (let i = 0; i < count; i++) {
      let x = rand(0, this.W), y = rand(0, this.H);
      let [r, g, b] = this.sample(x, y);
      // Mezcla con el color de la nota dominante (sinestesia)
      const mix = this.dir.style === 'abstracto' ? 0.45 : 0.12 + f.treble * 0.2;
      r = r * (1 - mix) + accent[0] * mix;
      g = g * (1 - mix) + accent[1] * mix;
      b = b * (1 - mix) + accent[2] * mix;
      const light = (bright - 0.3) * 40;
      const jit = 14 * (1 - progress * 0.6);
      r = Math.max(0, Math.min(255, r + light + rand(-jit, jit)));
      g = Math.max(0, Math.min(255, g + light + rand(-jit, jit)));
      b = Math.max(0, Math.min(255, b + light + rand(-jit, jit)));
      const width = Math.max(1, s.width * coarse * (0.6 + f.bass * 1.6) * rand(0.6, 1.3));
      ctx.fillStyle = ctx.strokeStyle = `rgba(${r | 0},${g | 0},${b | 0},${s.alpha * rand(0.6, 1)})`;

      if (s.dots) {
        ctx.beginPath();
        ctx.arc(x, y, width * 0.5, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x, y);
      const len = s.len * coarse * (0.6 + f.energy) * rand(0.7, 1.3);
      const segs = 4;
      for (let k = 0; k < segs; k++) {
        const a = noise2(x * 0.004, y * 0.004 + this.t) * Math.PI * 2 * turbulence;
        x += Math.cos(a) * (len / segs);
        y += Math.sin(a) * (len / segs) * 0.6;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Golpe rítmico: salpicadura con el color acento
    if (f.onset && f.energy > 0.55 && this.dir.style !== 'acuarela') {
      const cx = rand(0, this.W), cy = rand(0, this.H);
      ctx.fillStyle = `rgba(${accent[0]},${accent[1]},${accent[2]},0.35)`;
      for (let k = 0; k < 14; k++) {
        ctx.beginPath();
        ctx.arc(cx + rand(-40, 40), cy + rand(-40, 40), rand(1, 5), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Subtítulos: lo que "siente" la IA en cada sección
    let current = '';
    for (const c of this.dir.captions || []) if (progress >= c.at) current = c.text;
    if (current !== this.caption) { this.caption = current; this.captionAlpha = 0; }
    this.captionAlpha = Math.min(1, this.captionAlpha + 0.02);
    this.render();
  }

  render(showCaption = true) {
    const v = this.vctx;
    v.drawImage(this.canvas, 0, 0);
    if (showCaption && this.caption) drawCaption(v, this.W, this.H, this.caption, this.captionAlpha);
  }

  /** Firma final del cuadro (queda pintada en el lienzo). */
  sign() {
    this.caption = '';
    const fs = Math.round(this.H * 0.026);
    const c = this.ctx;
    c.font = `italic ${fs}px "Cormorant Garamond", Georgia, serif`;
    c.textAlign = 'right';
    c.fillStyle = 'rgba(255,248,235,0.85)';
    c.fillText(`${this.dir.title || 'Sin título'} — Sinestesia`, this.W - fs, this.H - fs);
    this.render(false);
  }
}

export function drawCaption(v, W, H, text, alpha = 1) {
  const fs = Math.round(H * 0.032);
  v.font = `italic ${fs}px "Cormorant Garamond", Georgia, serif`;
  v.textAlign = 'center';
  const y = H - fs * 1.6;
  const w = Math.min(W - 20, v.measureText(text).width + fs * 1.6);
  v.fillStyle = `rgba(0,0,0,${0.45 * alpha})`;
  v.fillRect(W / 2 - w / 2, y - fs * 1.1, w, fs * 1.6);
  v.fillStyle = `rgba(255,248,235,${alpha})`;
  v.fillText(text, W / 2, y, W - 40);
}
