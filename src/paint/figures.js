// Figuras que nacen del sonido (dictamen de física acústica). Se pintan dentro del lienzo del pintor
// con trazos muy tenues que se acumulan, así el cuadro sigue siendo cuadro y no un osciloscopio:
//  · Chladni: nota afinada y sostenida → modos de una placa cuadrada; la "arena" se junta en las líneas nodales.
//  · Lissajous/armonógrafo: intervalo o acorde (razones justas) → curva cerrada; consonante = simple, disonante = enredo.
//  · Rulos (tortuga melódica): cada salto de la melodía gira el rumbo; una escala dibuja un rizo.
//  · Bouba/kiki (superfórmula de Gielis): golpe brillante y seco = estrella; sonido suave = forma redonda.
// Con f.genre (id de src/audio/genre.js) cambia el repertorio según GENRES[id].shapes y el pincel:
//  facetas (K-pop) · kiki (rock) · espinas (metal) · bloques (hip-hop) · bouba (reguetón) · chladni (EDM)
//  rulos (jazz) · veladuras (clásica) · grano (lo-fi) · vetas (folk).
// Todo se mide en segundos reales (dt), así se ve igual a 60 que a 120 Hz.

import { noteColor, chromaColor, rgbCss } from './notecolor.js';
import { GENRES } from '../audio/genre.js';

const RATIOS = [[1, 1], [16, 15], [9, 8], [6, 5], [5, 4], [4, 3], [45, 32], [3, 2], [8, 5], [5, 3], [16, 9], [15, 8]];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TAU = Math.PI * 2;
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const hex = (h) => { const s = String(h).replace('#', ''); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) || 0); };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const NEUTRAL_BRUSH = { speed: 1, length: 1, jitter: 0.4, pulse: 0.7 };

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

/** Qué figuras base se mantienen con cada familia (el resto lo aporta el motivo del género). */
const BASE = {
  facetas: { lissajous: false, bouba: false },
  kiki: { lissajous: false, bouba: true, sigma: 1 },
  espinas: { lissajous: false, bouba: false },
  bloques: { lissajous: false, bouba: false },
  bouba: { lissajous: false, bouba: true, sigma: 0 },
  chladni: { lissajous: false, bouba: false },
  rulos: { lissajous: true, bouba: false },
  veladuras: { lissajous: true, bouba: false },
  grano: { lissajous: false, bouba: false },
  vetas: { lissajous: false, bouba: true, sigma: 0, open: true },
};

export class FigureLayer {
  /** @param {number} W ancho @param {number} H alto @param {number} [P] alto del cuadro (sin la partitura) */
  constructor(W, H, P = H) {
    this.W = W; this.H = H; this.P = P || H;
    const u = Math.min(W, this.P);
    this.u = u;
    this.plate = { x: (W - u * 0.7) / 2, y: (this.P - u * 0.7) / 2, s: u * 0.7 };
    this.sand = Array.from({ length: 3500 }, () => [Math.random(), Math.random()]);
    this.turtle = { x: W / 2, y: this.P / 2, a: -Math.PI / 2, note: null };
    this.phase = 0;
    this.held = 0; // tiempo con la misma nota (Chladni solo con notas sostenidas)
    this.time = 0; // reloj propio en segundos (dt acumulado)
    this.lastOnset = -Infinity;
    this.lastBeat = -Infinity;
    this.lastMotif = -Infinity;
    this.lastSlow = 0;
    this.lissAcc = 0;
    this.beats = 0;
    this.rings = [];
    this.swingPh = 0;
    this.splat = null;
    this.genre = null;
    this.palette = null;
  }

  _setGenre(id) {
    const g = GENRES[id] || null;
    if (g === this.genre) return;
    this.genre = g;
    this.palette = g ? g.palette.map(hex) : null;
    this.rings = [];
  }

  /** Color de la paleta del género (i cíclico), apenas teñido por lo que suena. */
  _pal(i, ch, energy, tint = 0.25) {
    const base = this.palette[((i % 5) + 5) % 5];
    if (!ch) return base;
    return mix(base, chromaColor(ch, { energy }), tint);
  }

  /** Dibuja la contribución de este fotograma en el contexto del cuadro. dt en segundos reales. */
  draw(g, f, dt = 1 / 60) {
    if (!f) return;
    dt = clamp(Number(dt) || 0, 0, 0.1);
    this.time += dt;
    this._setGenre(f.genre);
    const G = this.genre, shapes = G?.shapes, base = shapes ? BASE[shapes] : { lissajous: true, bouba: true };
    const brush = G?.brush || NEUTRAL_BRUSH;
    const energy = clamp(f.energy ?? 0, 0, 1);
    const p = f.pitch && f.pitch.clarity > 0.75 ? f.pitch : null;
    const midi = p ? (p.note ?? Math.round(p.midi)) : null;
    if (midi != null && midi === this.turtle.note) this.held += dt; else this.held = 0;
    const ch = f.chroma;
    // Pulso: el del analizador; si no hay, un onset fuerte separado al menos 250 ms
    const beat = !!f.beat || (!('beat' in f) && !!f.onset && energy > 0.35 && this.time - this.lastBeat > 0.25);
    if (beat) { this.lastBeat = this.time; this.beats++; }

    g.save();
    // 1) Chladni: nota afinada sostenida > 150 ms (con el EDM, el metal y la clásica también sin nota)
    let plateHz = null, plateSign = 1;
    if (p && this.held > 0.15 && energy > 0.08) { plateHz = p.hz; plateSign = midi % 2 ? 1 : -1; }
    if (shapes === 'chladni' && energy > 0.08) { plateHz = plateHz ?? 90 + (f.centroid || 1500) * 0.35; plateSign = 1; }
    if (shapes === 'espinas' && energy > 0.2) { plateHz = Math.max(plateHz ?? 0, 600 + (f.centroid || 3000) * 0.5); plateSign = -1; }
    if (shapes === 'veladuras' && energy > 0.06) plateHz = Math.min(plateHz ?? 120, 160);
    if (plateHz) {
      const [n, m] = chladniMode(plateHz);
      const { x: px, y: py, s } = this.plate;
      const col = this.palette ? this._pal(n + m, ch, energy, 0.2) : noteColor(((midi % 12) + 12) % 12, { octave: Math.floor(midi / 12) - 1, energy });
      g.fillStyle = rgbCss(col, shapes === 'veladuras' ? 0.05 : 0.09);
      const k = (0.02 + energy * 0.03) * clamp(dt * 60, 0.25, 3);
      const dot = shapes === 'espinas' ? 1 : 1.4;
      for (const q of this.sand) {
        const z = Math.abs(chladni(n, m, q[0], q[1], plateSign));
        q[0] = clamp(q[0] + (Math.random() - 0.5) * k * z, 0, 1);
        q[1] = clamp(q[1] + (Math.random() - 0.5) * k * z, 0, 1);
        if (z < 0.12) g.fillRect(px + q[0] * s, py + q[1] * s, dot, dot); // la arena quieta se ve en los nodos
      }
    }

    // 2) Lissajous: acorde/intervalo sin una nota única clara (≈10 por segundo)
    this.lissAcc += dt;
    if (base.lissajous && ch && energy > 0.15 && this.lissAcc >= 0.1 && (!p || shapes === 'rulos')) {
      this.lissAcc = 0;
      const idx = Array.from(ch, (v, i) => [v, i]).sort((a, b) => b[0] - a[0]);
      if (idx[1][0] > 0.45) {
        const semis = (((idx[1][1] - idx[0][1]) % 12) + 12) % 12;
        const [pp, qq] = RATIOS[semis];
        // disonancia = la figura gira y se enreda; consonancia = casi quieta (curva legible)
        const harsh = semis === 6 || semis === 1 || semis === 11;
        const rough = clamp(f.roughness ?? 0, 0, 1);
        this.phase += 0.1 * 6 * (harsh ? 0.5 : 0.04) * (shapes === 'rulos' ? 1 + rough * 3 : 1);
        const A = Math.min(this.W, this.P) * (0.18 + energy * 0.2);
        const orbit = this.time * 0.24; // el centro orbita despacio: capas, no un bloque
        const cx = this.W * (0.5 + 0.18 * Math.cos(orbit + semis)), cy = this.P * (0.42 + 0.1 * Math.sin(orbit * 1.3));
        const col = this.palette ? this._pal(semis, ch, energy, 0.35) : chromaColor(ch, { energy });
        g.strokeStyle = rgbCss(col, 0.05 + energy * 0.05);
        g.lineWidth = 0.8 + energy * 0.8;
        g.beginPath();
        const N = 360;
        for (let i = 0; i <= N; i++) {
          const t = (i / N) * TAU * Math.max(pp, qq);
          const decay = Math.exp(-(i / N) * 0.6);
          const x = cx + A * decay * Math.sin(pp * t + this.phase);
          const y = cy + A * decay * Math.sin(qq * t);
          if (i) g.lineTo(x, y); else g.moveTo(x, y);
        }
        g.stroke();
      }
    }

    // 3) Rulos: la melodía como tortuga (cada salto gira el rumbo)
    const tt = this.turtle;
    const freeTurtle = !p && (shapes === 'rulos' || shapes === 'grano') && energy > 0.05;
    if (p || freeTurtle) {
      if (p) {
        if (tt.note != null && midi !== tt.note) tt.a += 0.38 * (midi - tt.note);
        else tt.a += dt * (1.6 + energy * 2.4) * (midi % 2 ? 1 : -1); // nota sostenida = rizo (el sentido cambia con la nota)
        tt.note = midi;
      } else {
        // sin melodía: el jazz se enrosca con la aspereza; el lo-fi tiembla despacio
        const wob = shapes === 'grano' ? Math.sin(this.time * 7) * 0.8 : Math.sin(this.time * 0.9) * (2 + (f.roughness ?? 0.3) * 6);
        tt.a += dt * wob;
      }
      const v = (1.2 + energy * 3.5) * clamp(dt * 60, 0.25, 3) * (shapes === 'grano' ? 0.5 : brush.speed);
      const nx = tt.x + Math.cos(tt.a) * v, ny = tt.y + Math.sin(tt.a) * v;
      const col = this.palette ? this._pal(p ? midi : this.beats, ch, energy, 0.3)
        : noteColor(((midi % 12) + 12) % 12, { octave: Math.floor(midi / 12) - 1, energy });
      g.strokeStyle = rgbCss(col, shapes === 'grano' ? 0.22 : 0.35);
      g.lineWidth = (1 + energy * 3) * (shapes === 'grano' ? 1.6 : 1);
      g.lineCap = 'round';
      g.beginPath(); g.moveTo(tt.x, tt.y);
      if (shapes === 'grano') g.lineTo(nx + rnd(-0.8, 0.8), ny + rnd(-0.8, 0.8)); else g.lineTo(nx, ny);
      g.stroke();
      tt.x = nx; tt.y = ny;
      if (tt.x < 0 || tt.x > this.W) { tt.a = Math.PI - tt.a; tt.x = clamp(tt.x, 0, this.W); }
      if (tt.y < 0 || tt.y > this.P) { tt.a = -tt.a; tt.y = clamp(tt.y, 0, this.P); }
    } else {
      tt.a += dt * 0.6; // sin melodía, la tortuga gira despacio sobre sí misma
    }

    // 4) Bouba/kiki en cada golpe
    const onsetOk = f.onset && energy > 0.4 && this.time - this.lastOnset > 0.18;
    if (onsetOk) this.lastOnset = this.time;
    if (base.bouba && onsetOk) {
      const sigma = base.sigma ?? clamp(0.55 * clamp((f.centroid || 0) / 4000, 0, 1) + 0.45 * clamp(f.treble ?? 0, 0, 1) * 1.5, 0, 1);
      const m = 4 + 2 * Math.round(4 * (base.sigma != null ? rnd(0.2, 1) : sigma));
      const grave = clamp(f.subBass ?? f.bass ?? 0.3, 0, 1);
      const R = Math.min(this.W, this.P) * (0.04 + grave * 0.12) * brush.length;
      const thirds = [[1 / 3, 1 / 3], [2 / 3, 1 / 3], [1 / 3, 2 / 3], [2 / 3, 2 / 3]];
      const [tx, ty] = thirds[Math.floor(Math.random() * 4)];
      const cx = this.W * tx + (Math.random() - 0.5) * this.W * 0.18;
      const cy = this.P * (grave > 0.5 ? Math.max(ty, 0.6) : ty) + (Math.random() - 0.5) * this.P * 0.18;
      const col = this.palette ? this._pal(this.beats + 1, ch, energy) : ch ? chromaColor(ch, { energy }) : noteColor(f.pitchClass || 0, { energy });
      const span = base.open ? TAU * rnd(0.55, 0.8) : TAU, a0 = rnd(0, TAU);
      g.beginPath();
      for (let i = 0; i <= 120; i++) {
        const th = a0 + (i / 120) * span;
        const r = R * superformula(th, m, sigma);
        const x = cx + r * Math.cos(th), y = cy + r * Math.sin(th);
        if (i) g.lineTo(x, y); else g.moveTo(x, y);
      }
      if (!base.open) {
        g.closePath();
        g.fillStyle = rgbCss(col, 0.1);
        g.fill();
      }
      g.strokeStyle = rgbCss(col, 0.45);
      g.lineWidth = base.open ? 2.5 : 1.5;
      g.lineCap = 'round';
      g.stroke();
    }

    // 5) Motivo propio del género
    if (G) this._motif(g, f, dt, { shapes, brush, energy, beat, onset: onsetOk, ch, p });
    g.restore();
  }

  _motif(g, f, dt, s) {
    const { brush, energy, beat, onset, ch } = s;
    const W = this.W, P = this.P, u = this.u;
    const sub = clamp(f.subBass ?? f.bass ?? 0.3, 0, 1);
    const bright = clamp((f.centroid || 1500) / 5000, 0, 1);
    const quiet = energy < 0.04;
    const pal = (i, t) => this._pal(i, ch, energy, t);
    switch (s.shapes) {
      case 'facetas': { // K-pop: polígonos facetados en el pulso + destellos en los agudos
        if (beat && !quiet) {
          const cx = rnd(0.15, 0.85) * W, cy = rnd(0.12, 0.8) * P;
          const n = 2 + Math.round(energy * 3);
          for (let k = 0; k < n; k++) {
            const r = u * rnd(0.05, 0.14) * brush.length, a = rnd(0, TAU), sides = Math.random() < 0.5 ? 3 : 4;
            const ox = cx + rnd(-1, 1) * u * 0.08, oy = cy + rnd(-1, 1) * u * 0.08;
            const pts = Array.from({ length: sides }, (_, i) => {
              const th = a + (i / sides) * TAU + rnd(-0.4, 0.4), rr = r * rnd(0.6, 1.2);
              return [ox + Math.cos(th) * rr, oy + Math.sin(th) * rr];
            });
            const gr = g.createLinearGradient(pts[0][0], pts[0][1], pts[1][0], pts[1][1]);
            gr.addColorStop(0, rgbCss(pal(k + this.beats), 0.18 + energy * 0.22));
            gr.addColorStop(1, rgbCss(pal(k + this.beats + 1), 0.08 + energy * 0.12));
            g.fillStyle = gr;
            g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill();
            g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1; g.stroke();
          }
        }
        if (!quiet && Math.random() < dt * (2 + bright * 14) * brush.speed) {
          sparkle(g, rnd(0, W), rnd(0, P * 0.7), u * rnd(0.008, 0.025) * (0.6 + energy), pal(2, 0.1), 0.75);
        }
        break;
      }
      case 'kiki': { // rock: grietas diagonales en los golpes y ondas de choque en el pulso
        if (onset) {
          const x = rnd(0.05, 0.95) * W, y = rnd(0.05, 0.9) * P;
          const a = (Math.random() < 0.5 ? 1 : -1) * Math.PI / 4 + rnd(-0.3, 0.3) + (Math.random() < 0.5 ? 0 : Math.PI);
          crack(g, x, y, a, u * rnd(0.15, 0.35) * brush.length, 7, rgbCss(pal(2, 0.05), 0.55), 1.2 + energy * 1.8, 2);
          crack(g, x + 1, y + 1, a, u * 0.12, 4, rgbCss(pal(0), 0.4), 0.8, 0);
        }
        if (beat && !quiet) {
          const x = rnd(0.1, 0.9) * W, y = rnd(0.15, 0.85) * P, R = u * (0.05 + energy * 0.12);
          for (let k = 0; k < 3; k++) {
            g.strokeStyle = rgbCss(pal(k ? 3 : 1), (0.3 - k * 0.08) * (0.5 + energy));
            g.lineWidth = 3 - k;
            g.beginPath(); g.arc(x, y, R * (1 + k * 0.45), 0, TAU); g.stroke();
          }
        }
        break;
      }
      case 'espinas': { // metal: espinas en los golpes, fracturas en el pulso, micro-salpicaduras siempre
        if (onset) {
          const x = rnd(0.08, 0.92) * W, y = rnd(0.08, 0.9) * P, n = 10 + Math.round(energy * 10);
          for (let k = 0; k < n; k++) {
            const a = (k / n) * TAU + rnd(-0.15, 0.15), L = u * rnd(0.04, 0.16) * brush.length, w = u * 0.006;
            g.fillStyle = rgbCss(pal(k % 2 ? 1 : 3, 0.1), 0.35);
            g.beginPath();
            g.moveTo(x + Math.cos(a + Math.PI / 2) * w, y + Math.sin(a + Math.PI / 2) * w);
            g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L);
            g.lineTo(x + Math.cos(a - Math.PI / 2) * w, y + Math.sin(a - Math.PI / 2) * w);
            g.closePath(); g.fill();
          }
          this.splat = [x, y];
        }
        if (beat && !quiet) crack(g, rnd(0, W), rnd(0, P), rnd(0, TAU), u * rnd(0.3, 0.6), 10, rgbCss(pal(2), 0.45), 1, 3);
        if (!quiet && this.splat) {
          const n = Math.round(dt * 60 * energy * 6 * brush.jitter);
          g.fillStyle = rgbCss(pal(Math.random() < 0.5 ? 2 : 3), 0.5);
          for (let k = 0; k < n; k++) {
            const r = u * 0.15 * Math.random() ** 2, a = rnd(0, TAU);
            g.fillRect(this.splat[0] + Math.cos(a) * r, this.splat[1] + Math.sin(a) * r, rnd(1, 3), rnd(1, 3));
          }
        }
        break;
      }
      case 'bloques': { // hip-hop: bloques pesados, onda expansiva en el subgrave, chispas en los hi-hats
        if (beat && !quiet) {
          const cell = u / 12;
          const bw = cell * (1 + Math.floor(rnd(0, 4))) * brush.length, bh = cell * (1 + Math.floor(rnd(0, 2)));
          const x = Math.round(rnd(0, W - bw) / cell) * cell, y = Math.round(rnd(P * 0.35, P - bh) / cell) * cell;
          g.fillStyle = rgbCss(pal(this.beats % 2 ? 0 : 2, 0.15), 0.22 + energy * 0.22);
          g.fillRect(x, y, bw, bh);
          g.strokeStyle = rgbCss(pal(1, 0.05), 0.5); g.lineWidth = 2;
          g.strokeRect(x, y, bw, bh);
          if (sub > 0.4) this.rings.push({ x: W / 2, y: P * 0.92, r: u * 0.02, v: u * 0.35 * brush.speed, a: 0.07 + sub * 0.05, col: pal(0, 0.1), life: 2.2 });
        }
        if (onset && bright > 0.5) {
          const x = rnd(0, W), y = rnd(0, P * 0.6);
          g.strokeStyle = rgbCss(pal(1, 0.05), 0.75); g.lineWidth = 1;
          g.beginPath();
          for (let k = 0; k < 5; k++) { const a = rnd(0, TAU), L = u * rnd(0.01, 0.03); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); }
          g.stroke();
        }
        break;
      }
      case 'bouba': { // reguetón: óvalos pendulares con rebote en el dembow, espirales cada dos pulsos
        const bpm = f.bpm > 0 ? f.bpm : 95;
        this.swingPh += dt * (bpm / 60) * Math.PI; // un vaivén completo cada dos pulsos
        const since = this.time - this.lastBeat, bounce = Math.exp(-since * 6);
        if (!quiet) {
          const x = W / 2 + Math.sin(this.swingPh) * W * 0.3, y = P * 0.55 - Math.abs(Math.cos(this.swingPh)) * P * 0.08 - bounce * P * 0.05;
          const rx = u * (0.05 + energy * 0.06) * (1 + bounce * 0.35) * brush.length, ry = rx * (0.6 + bounce * 0.25);
          g.strokeStyle = rgbCss(pal(Math.floor(this.swingPh / Math.PI)), 0.05 + bounce * 0.12);
          g.lineWidth = 1.5 + energy * 2;
          g.beginPath(); g.ellipse(x, y, rx, ry, Math.sin(this.swingPh) * 0.5, 0, TAU); g.stroke();
          if (beat) { g.fillStyle = rgbCss(pal(this.beats, 0.15), 0.16); g.fill(); }
        }
        if (beat && !quiet && this.beats % 2 === 0) {
          spiral(g, rnd(0.15, 0.85) * W, rnd(0.15, 0.8) * P, u * rnd(0.04, 0.1) * brush.length, rgbCss(pal(2), 0.4), 1.5 + energy * 1.5);
        }
        break;
      }
      case 'chladni': { // EDM: anillos que se expanden con el bombo + rejilla láser
        if (beat && !quiet) {
          this.rings.push({ x: this.plate.x + this.plate.s / 2, y: this.plate.y + this.plate.s / 2, r: u * 0.03, v: u * 0.6 * brush.speed, a: 0.1 + energy * 0.08, col: pal(this.beats % 2 ? 0 : 3, 0.1), life: 1.4 });
          if (this.beats % 2 === 0) {
            const step = u / 8, off = (this.beats % 8) * step / 8;
            g.lineWidth = 1;
            g.strokeStyle = rgbCss(pal(1, 0.05), 0.1 + energy * 0.08);
            g.beginPath();
            for (let x = off; x < W; x += step) { g.moveTo(x, 0); g.lineTo(x, P); }
            g.stroke();
            g.strokeStyle = rgbCss(pal(2, 0), 0.06 + energy * 0.06);
            g.beginPath();
            for (let y = off; y < P; y += step) { g.moveTo(0, y); g.lineTo(W, y); }
            g.stroke();
          }
        }
        break;
      }
      case 'rulos': { // jazz: manchas en los golpes (los rulos y Lissajous ya están arriba)
        if (onset && this.time - this.lastMotif > 0.3) {
          this.lastMotif = this.time;
          blot(g, rnd(0.08, 0.92) * W, rnd(0.08, 0.9) * P, u * rnd(0.03, 0.08) * brush.length, pal(Math.random() < 0.5 ? 1 : 2), 0.16);
        }
        break;
      }
      case 'veladuras': { // clásica: arcos armónicos lentos y veladuras amplias
        if (!quiet && (beat || this.time - this.lastSlow > 1.6) && this.time - this.lastMotif > 0.8) {
          this.lastMotif = this.time; this.lastSlow = this.time;
          const cx = rnd(0.2, 0.8) * W, cy = P * rnd(0.55, 0.85), R = W * rnd(0.18, 0.45) * brush.length / 1.6;
          g.strokeStyle = rgbCss(pal(Math.random() < 0.5 ? 1 : 3, 0.2), 0.08 + energy * 0.1);
          g.lineWidth = 1 + energy * 3;
          g.beginPath(); g.ellipse(cx, cy, R, R * rnd(0.4, 0.8), 0, Math.PI, TAU); g.stroke();
          if (Math.random() < 0.5) blot(g, rnd(0, W), rnd(0, P), u * rnd(0.15, 0.35), pal(Math.random() < 0.5 ? 0 : 2), 0.05);
        }
        break;
      }
      case 'grano': { // lo-fi: grano de cinta siempre, rectángulos redondeados en el pulso
        const n = Math.round(dt * 900 * (0.3 + energy));
        for (let k = 0; k < n; k++) {
          g.fillStyle = rgbCss(pal(Math.floor(rnd(0, 5)), 0), rnd(0.04, 0.14));
          g.fillRect(rnd(0, W), rnd(0, P), 1, 1);
        }
        if (beat && !quiet) {
          const w = u * rnd(0.06, 0.16) * brush.length / 0.8, h = w * rnd(0.5, 0.9), x = rnd(0, W - w), y = rnd(0.1, 0.9) * (P - h);
          g.beginPath();
          if (g.roundRect) g.roundRect(x, y, w, h, h * 0.3); else g.rect(x, y, w, h);
          g.fillStyle = rgbCss(pal(this.beats % 2 ? 1 : 2, 0.1), 0.12);
          g.fill();
          g.strokeStyle = rgbCss(pal(4, 0), 0.3); g.lineWidth = 1.2; g.stroke();
        }
        break;
      }
      case 'vetas': { // folk: vetas de madera que van y vuelven como el rasgueo
        if (beat && !quiet) {
          const dir = this.beats % 2 ? 1 : -1, y0 = rnd(0.15, 0.85) * P, n = 5 + Math.round(energy * 4);
          const amp = u * 0.02 * (1 + energy), k = rnd(2, 4) * TAU / W, ph = rnd(0, TAU);
          for (let i = 0; i < n; i++) {
            g.strokeStyle = rgbCss(pal(i % 3 ? 1 : i % 2 ? 0 : 2, 0.1), 0.1 + energy * 0.08);
            g.lineWidth = 1 + (i % 3 === 0 ? 1.5 : 0);
            g.beginPath();
            const yy = y0 + (i - n / 2) * u * 0.012;
            for (let s2 = 0; s2 <= 40; s2++) {
              const t = s2 / 40, x = dir > 0 ? t * W : (1 - t) * W;
              const y = yy + Math.sin(x * k + ph + i * 0.25) * amp * (1 + 0.4 * Math.sin(i + t * 3)) + dir * t * u * 0.03;
              if (s2) g.lineTo(x, y); else g.moveTo(x, y);
            }
            g.stroke();
          }
        }
        break;
      }
      default:
    }
    // Anillos que se expanden (EDM, onda del subgrave del hip-hop): se dibujan cada fotograma y se desvanecen
    if (this.rings.length) {
      for (const r of this.rings) {
        r.r += r.v * dt; r.life -= dt;
        g.strokeStyle = rgbCss(r.col, Math.max(0, r.a * Math.min(1, r.life)));
        g.lineWidth = 1.5;
        g.beginPath(); g.arc(r.x, r.y, r.r, 0, TAU); g.stroke();
      }
      this.rings = this.rings.filter((r) => r.life > 0);
      if (this.rings.length > 24) this.rings.splice(0, this.rings.length - 24);
    }
  }
}

function sparkle(g, x, y, r, col, a) {
  g.strokeStyle = rgbCss(col, a); g.lineWidth = Math.max(1, r * 0.12); g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x - r, y); g.lineTo(x + r, y); g.moveTo(x, y - r); g.lineTo(x, y + r);
  g.moveTo(x - r * 0.4, y - r * 0.4); g.lineTo(x + r * 0.4, y + r * 0.4); g.moveTo(x - r * 0.4, y + r * 0.4); g.lineTo(x + r * 0.4, y - r * 0.4);
  g.stroke();
}

/** Grieta: línea quebrada en una dirección, con ramas. */
function crack(g, x, y, a, len, segs, css, w, branches) {
  g.strokeStyle = css; g.lineWidth = w; g.lineJoin = 'miter'; g.lineCap = 'butt';
  g.beginPath(); g.moveTo(x, y);
  const pts = [];
  for (let k = 0; k < segs; k++) {
    a += rnd(-0.6, 0.6);
    x += Math.cos(a) * len / segs; y += Math.sin(a) * len / segs;
    g.lineTo(x, y); pts.push([x, y, a]);
  }
  g.stroke();
  for (let b = 0; b < branches && pts.length > 2; b++) {
    const [bx, by, ba] = pts[1 + Math.floor(Math.random() * (pts.length - 2))];
    crack(g, bx, by, ba + (Math.random() < 0.5 ? 0.9 : -0.9), len * 0.35, Math.max(2, segs >> 1), css, Math.max(0.6, w * 0.6), 0);
  }
}

function spiral(g, x, y, r, css, w) {
  g.strokeStyle = css; g.lineWidth = w; g.lineCap = 'round';
  g.beginPath();
  const a0 = rnd(0, TAU), dir = Math.random() < 0.5 ? 1 : -1;
  for (let i = 0; i <= 80; i++) {
    const t = i / 80, a = a0 + dir * t * TAU * 2.5, rr = r * t;
    if (i) g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else g.moveTo(x, y);
  }
  g.stroke();
}

function blot(g, x, y, r, col, a) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, rgbCss(col, a)); gr.addColorStop(0.7, rgbCss(col, a * 0.5)); gr.addColorStop(1, rgbCss(col, 0));
  g.fillStyle = gr;
  g.beginPath(); g.ellipse(x, y, r * rnd(1, 1.5), r, rnd(0, Math.PI), 0, TAU); g.fill();
}

/**
 * Pinta las figuras del fotograma dentro del lienzo del pintor. No vuelve a renderizar la vista:
 * el pintor ya lo hizo en step() y lo pintado aquí aparece en el próximo render (o usa
 * painter.step(f, p, { figures: (g, dt) => layer.draw(g, f, dt) }) para que salga en el mismo).
 * Sin dt se mide el tiempo real entre llamadas.
 */
export function paintFigures(painter, f, dt) {
  if (!painter?.ctx) return;
  const now = performance.now() / 1000;
  if (!(dt > 0)) dt = painter._figAt ? Math.min(0.1, Math.max(0, now - painter._figAt)) : 1 / 60;
  painter._figAt = now;
  painter._figures ||= new FigureLayer(painter.W || painter.canvas.width, painter.H || painter.canvas.height, painter.P);
  painter._figures.draw(painter.ctx, f, dt);
}
