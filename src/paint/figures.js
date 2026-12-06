// Figuras que nacen del sonido (dictamen de física acústica). Se pintan dentro del lienzo del pintor
// con trazos muy tenues que se acumulan, así el cuadro sigue siendo cuadro y no un osciloscopio:
//  · Chladni: nota afinada y sostenida → modos de una placa cuadrada; la "arena" se junta en las líneas nodales.
//  · Lissajous/armonógrafo: intervalo o acorde (razones justas) → curva cerrada; consonante = simple, disonante = enredo.
//  · Rulos (tortuga melódica): cada salto de la melodía gira el rumbo; una escala dibuja un rizo.
//  · Bouba/kiki (superfórmula de Gielis): golpe brillante y seco = estrella; sonido suave = forma redonda.

import { noteColor, chromaColor, rgbCss } from './notecolor.js';

const RATIOS = [[1, 1], [16, 15], [9, 8], [6, 5], [5, 4], [4, 3], [45, 32], [3, 2], [8, 5], [5, 3], [16, 9], [15, 8]];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Modo (n,m) de una placa cuadrada para una frecuencia: más agudo = más líneas nodales. */
export function chladniMode(hz) {
  const S = (5 * hz) / 55;
  let best = [2, 1], err = Infinity;
  for (let n = 2; n <= 14; n++) for (let m = 1; m < n; m++) {
    const e = Math.abs(n * n + m * m - S);
    if (e < err) { err = e; best = [n, m]; }
  }
  return best;
}
const chladni = (n, m, x, y, sign) => Math.cos(n * Math.PI * x) * Math.cos(m * Math.PI * y) + sign * Math.cos(m * Math.PI * x) * Math.cos(n * Math.PI * y);

/** Superfórmula de Gielis: σ=0 redonda (bouba), σ=1 estrella (kiki). */
export function superformula(theta, m, sigma) {
  // n2 bajo = puntas marcadas (con 1.7 la «estrella» salía casi redonda: relación de radios ~1,35)
  const n1 = 8 + (0.35 - 8) * sigma, n2 = 8 + (0.5 - 8) * sigma;
  const a = Math.abs(Math.cos((m * theta) / 4)) ** n2 + Math.abs(Math.sin((m * theta) / 4)) ** n2;
  return a ** (-1 / n1);
}

export class FigureLayer {
  constructor(W, H) {
    this.W = W; this.H = H;
    const u = Math.min(W, H);
    this.plate = { x: (W - u * 0.7) / 2, y: (H - u * 0.7) / 2, s: u * 0.7 };
    this.sand = Array.from({ length: 3500 }, () => [Math.random(), Math.random()]);
    this.turtle = { x: W / 2, y: H / 2, a: -Math.PI / 2, note: null };
    this.phase = 0;
    this.held = 0; // tiempo con la misma nota (Chladni solo con notas sostenidas)
    this.lastOnset = 0;
    this.frame = 0;
  }

  /** Dibuja la contribución de este fotograma en el contexto del cuadro. */
  draw(g, f, dt = 1 / 60) {
    if (!f) return;
    const energy = clamp(f.energy ?? 0, 0, 1);
    const p = f.pitch && f.pitch.clarity > 0.75 ? f.pitch : null;
    const midi = p ? (p.note ?? Math.round(p.midi)) : null;
    if (midi != null && midi === this.turtle.note) this.held += dt; else this.held = 0;

    this.frame++;
    g.save();
    // 1) Chladni: nota afinada sostenida > 150 ms
    if (p && this.held > 0.15 && energy > 0.08) {
      const [n, m] = chladniMode(p.hz);
      const sign = midi % 2 ? 1 : -1;
      const { x: px, y: py, s } = this.plate;
      g.fillStyle = rgbCss(noteColor(((midi % 12) + 12) % 12, { octave: Math.floor(midi / 12) - 1, energy }), 0.09);
      const k = 0.02 + energy * 0.03;
      for (const q of this.sand) {
        const z = Math.abs(chladni(n, m, q[0], q[1], sign));
        q[0] = clamp(q[0] + (Math.random() - 0.5) * k * z, 0, 1);
        q[1] = clamp(q[1] + (Math.random() - 0.5) * k * z, 0, 1);
        if (z < 0.12) g.fillRect(px + q[0] * s, py + q[1] * s, 1.4, 1.4); // la arena quieta se ve en los nodos
      }
    }

    // 2) Lissajous: acorde/intervalo sin una nota única clara
    const ch = f.chroma;
    if (!p && ch && energy > 0.15 && this.frame % 6 === 0) {
      const idx = Array.from(ch, (v, i) => [v, i]).sort((a, b) => b[0] - a[0]);
      if (idx[1][0] > 0.45) {
        const semis = (((idx[1][1] - idx[0][1]) % 12) + 12) % 12;
        const [pp, qq] = RATIOS[semis];
        // disonancia = la figura gira y se enreda; consonancia = casi quieta (curva legible)
        this.phase += dt * 6 * (semis === 6 || semis === 1 || semis === 11 ? 0.5 : 0.04);
        const A = Math.min(this.W, this.H) * (0.18 + energy * 0.2);
        const orbit = this.frame * 0.004; // el centro orbita despacio: capas, no un bloque
        const cx = this.W * (0.5 + 0.18 * Math.cos(orbit + semis)), cy = this.H * (0.42 + 0.1 * Math.sin(orbit * 1.3));
        g.strokeStyle = rgbCss(chromaColor(ch, { energy }), 0.05 + energy * 0.05);
        g.lineWidth = 0.8 + energy * 0.8;
        g.beginPath();
        const N = 360;
        for (let i = 0; i <= N; i++) {
          const t = (i / N) * Math.PI * 2 * Math.max(pp, qq);
          const decay = Math.exp(-(i / N) * 0.6);
          const x = cx + A * decay * Math.sin(pp * t + this.phase);
          const y = cy + A * decay * Math.sin(qq * t);
          if (i) g.lineTo(x, y); else g.moveTo(x, y);
        }
        g.stroke();
      }
    }

    // 3) Rulos: la melodía como tortuga (cada salto gira el rumbo)
    if (p) {
      const tt = this.turtle;
      if (tt.note != null && midi !== tt.note) tt.a += 0.38 * (midi - tt.note);
      else tt.a += dt * (1.6 + energy * 2.4) * (midi % 2 ? 1 : -1); // nota sostenida = rizo (el sentido cambia con la nota)
      tt.note = midi;
      const v = 1.2 + energy * 3.5;
      const nx = tt.x + Math.cos(tt.a) * v, ny = tt.y + Math.sin(tt.a) * v;
      g.strokeStyle = rgbCss(noteColor(((midi % 12) + 12) % 12, { octave: Math.floor(midi / 12) - 1, energy }), 0.35);
      g.lineWidth = 1 + energy * 3;
      g.lineCap = 'round';
      g.beginPath(); g.moveTo(tt.x, tt.y); g.lineTo(nx, ny); g.stroke();
      tt.x = nx; tt.y = ny;
      if (tt.x < 0 || tt.x > this.W) { tt.a = Math.PI - tt.a; tt.x = clamp(tt.x, 0, this.W); }
      if (tt.y < 0 || tt.y > this.H) { tt.a = -tt.a; tt.y = clamp(tt.y, 0, this.H); }
    } else {
      this.turtle.a += dt * 0.6; // sin melodía, la tortuga gira despacio sobre sí misma
    }

    // 4) Bouba/kiki en cada golpe
    const now = performance.now();
    if (f.onset && energy > 0.4 && now - this.lastOnset > 180) {
      this.lastOnset = now;
      const sigma = clamp(0.55 * clamp((f.centroid || 0) / 4000, 0, 1) + 0.45 * clamp(f.treble ?? 0, 0, 1) * 1.5, 0, 1);
      const m = 4 + 2 * Math.round(4 * sigma);
      const grave = clamp(f.bass ?? 0.3, 0, 1);
      const R = Math.min(this.W, this.H) * (0.04 + grave * 0.12);
      const thirds = [[1 / 3, 1 / 3], [2 / 3, 1 / 3], [1 / 3, 2 / 3], [2 / 3, 2 / 3]];
      const [tx, ty] = thirds[Math.floor(Math.random() * 4)];
      const cx = this.W * tx + (Math.random() - 0.5) * this.W * 0.18;
      const cy = this.H * (grave > 0.5 ? Math.max(ty, 0.6) : ty) + (Math.random() - 0.5) * this.H * 0.18;
      const col = ch ? chromaColor(ch, { energy }) : noteColor(f.pitchClass || 0, { energy });
      g.beginPath();
      for (let i = 0; i <= 120; i++) {
        const th = (i / 120) * Math.PI * 2;
        const r = R * superformula(th, m, sigma);
        const x = cx + r * Math.cos(th), y = cy + r * Math.sin(th);
        if (i) g.lineTo(x, y); else g.moveTo(x, y);
      }
      g.closePath();
      g.fillStyle = rgbCss(col, 0.1);
      g.fill();
      g.strokeStyle = rgbCss(col, 0.45);
      g.lineWidth = 1.5;
      g.stroke();
    }
    g.restore();
  }
}

/** Pinta las figuras del fotograma dentro del lienzo del pintor y refresca la vista. */
export function paintFigures(painter, f, dt) {
  if (!painter?.ctx) return;
  painter._figures ||= new FigureLayer(painter.W || painter.canvas.width, painter.H || painter.canvas.height);
  painter._figures.draw(painter.ctx, f, dt);
  painter.render();
}
