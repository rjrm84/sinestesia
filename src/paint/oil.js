// Pintor al óleo: la emoción (y la música que suena) pintan un cuadro con claroscuro.
// 1) Boceto de valores: una composición por emoción (horizonte, masa focal, formas) con
//    ~60% del cuadro en sombra y la luz cayendo desde UN foco (direccion-arte.json).
// 2) Imprimatura tonal + bloqueo de masas con pinceles grandes.
// 3) Cientos de pinceladas largas y afinadas, con cerdas, que siguen un campo de flujo suave;
//    el color sale del mapa de valores (las formas se leen) y se mezcla en húmedo con lo pintado.
// 4) Detalle fino cerca del foco; el acento (único color saturado) solo ahí.
// 5) Empaste con luz rasante, barniz, tela en las sombras, viñeta y grano (WebGL2; si no hay,
//    un camino Canvas2D más simple).
// La música no pinta "papelitos": la dinámica cambia el tamaño y la carga de las pinceladas,
// la armonía entibia o enfría la paleta y el tempo marca la velocidad del pincel.

import { oilPreset, OIL_IDS } from './oil-presets.js';
import { SCENES, makeNoise, interiorShaft, INTERIOR } from './oil-scenes.js';
import { getOilGL, FLOATS_PER_VERTEX } from './oil-gl.js';
import { Painter, drawCaption } from './painter.js';
import { SCORE_BAND } from './scene.js';
import { NOTE_NAMES_ES } from './notecolor.js';

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lum = (c) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
const TAU = Math.PI * 2;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Emoción a partir de la dirección (id explícito o el sentimiento en texto). */
function emotionIdOf(d = {}) {
  if (d.emotion && OIL_IDS.includes(d.emotion)) return d.emotion;
  const t = String(d.feeling || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return OIL_IDS.find((id) => t.includes(id)) || 'tristeza';
}

export class OilPainter {
  constructor(view, direction, opts = {}) {
    this.view = view;
    this.vctx = view.getContext('2d');
    this.W = view.width;
    this.H = view.height;
    this.P = Math.round(this.H * (1 - SCORE_BAND));
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.W; this.canvas.height = this.H;
    this.ctx = this.canvas.getContext('2d');
    this.band = document.createElement('canvas');
    this.band.width = this.W; this.band.height = this.H - this.P;
    this.bctx = this.band.getContext('2d');
    this.opts = opts;
    this.lang = { label: '' };
    this.setDirection(direction);
  }

  setDirection(direction) {
    this.dir = direction || {};
    this.id = emotionIdOf(this.dir);
    this.pre = oilPreset(this.id);
    this.lang = { label: this.pre.styleLabel };
    this.tonic = Number.isFinite(this.dir.tonic) ? ((this.dir.tonic % 12) + 12) % 12 : 0;
    this.seed = this.opts.seed ?? ((Math.random() * 2 ** 31) | 0);
    this.rand = mulberry32(this.seed);
    this.N = makeNoise(this.rand);
    this._buildMaps();
    this._initRenderer();
    this.reset();
  }

  // ------------------------------------------------------------------ mapas
  _buildMaps() {
    const W = this.W, P = this.P, pre = this.pre;
    const ds = 4;
    const gw = this.gw = Math.max(32, Math.round(W / ds));
    const gh = this.gh = Math.max(32, Math.round(P / ds));
    this.sx = W / gw; this.sy = P / gh;
    const s = Math.min(W, P);
    const k = { ax: W / s, ay: P / s };
    this.k = k;
    const scene = SCENES[pre.scene];
    const n = gw * gh;
    const raw = new Float32Array(n), cm = new Float32Array(n), foc = new Float32Array(n);
    const ovR = new Float32Array(n), ovG = new Float32Array(n), ovB = new Float32Array(n), ovW = new Float32Array(n);
    const [fx, fy] = pre.focus;
    for (let j = 0; j < gh; j++) {
      const y = (j + 0.5) / gh;
      for (let i = 0; i < gw; i++) {
        const x = (i + 0.5) / gw;
        const r = scene(x, y, k, this.N, pre);
        const idx = j * gw + i;
        raw[idx] = r.v; cm[idx] = r.c || 0;
        foc[idx] = Math.exp(-((Math.hypot((x - fx) * k.ax, (y - fy) * k.ay) / (pre.radius * 1.1)) ** 2));
        if (r.col && r.w > 0) {
          ovR[idx] = r.col[0]; ovG[idx] = r.col[1]; ovB[idx] = r.col[2]; ovW[idx] = r.w;
        }
      }
    }
    // curva de claroscuro por rangos: fracción `shadow` por debajo de 0.38, acento ≤ ~6%
    const sorted = Float32Array.from(raw).sort();
    const shadow = pre.shadow, acc = pre.accentFrac ?? 0.05, con = pre.contrast;
    const gs = 0.75 + con * 0.9, gl = pre.lightGamma ?? (0.9 + con * 0.5);
    const floor = (1 - con) * 0.22;
    const V = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      // rango por búsqueda binaria
      let lo = 0, hi = n - 1; const x = raw[i];
      while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < x) lo = m + 1; else hi = m; }
      const r = lo / (n - 1);
      let v;
      if (r < shadow) v = 0.38 * Math.pow(r / shadow, gs);
      else if (r < 1 - acc) v = 0.38 + 0.55 * Math.pow((r - shadow) / (1 - acc - shadow), gl);
      else v = 0.93 + 0.07 * (r - (1 - acc)) / acc;
      V[i] = floor + v * (1 - floor);
    }
    // suavizado leve para que las masas no tengan escalones
    const Vs = new Float32Array(n);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      let t = 0, c = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const ii = i + a, jj = j + b;
        if (ii < 0 || jj < 0 || ii >= gw || jj >= gh) continue;
        t += V[jj * gw + ii] * (a || b ? 1 : 2); c += a || b ? 1 : 2;
      }
      Vs[j * gw + i] = t / c;
    }
    // Miedo: la curva de claroscuro arma un disco con borde; lo reemplazamos
    // por una caída suave (1 − r/R)^2.2, conservando vela y mesa.
    if (pre.scene === 'vela') {
      const haloR = Math.max(0.32, pre.radius * 3);
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
        const id = j * gw + i;
        const d = Math.hypot(((i + 0.5) / gw - fx) * k.ax, ((j + 0.5) / gh - fy) * k.ay);
        const h = d < haloR ? (1 - d / haloR) ** 2.2 : 0;
        const soft = 0.025 + 0.44 * h;
        const keep = sstep(0.52, 0.78, Vs[id]);
        Vs[id] = soft * (1 - keep) + Vs[id] * keep;
      }
    }
    this.V = Vs; this.focusMap = foc;
    // gradiente (para seguir las formas y ubicar el detalle)
    const gx = new Float32Array(n), gy = new Float32Array(n), gm = new Float32Array(n);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const a = Vs[j * gw + Math.min(gw - 1, i + 1)] - Vs[j * gw + Math.max(0, i - 1)];
      const b = Vs[Math.min(gh - 1, j + 1) * gw + i] - Vs[Math.max(0, j - 1) * gw + i];
      const id = j * gw + i;
      gx[id] = a; gy[id] = b; gm[id] = Math.hypot(a, b);
    }
    let gmax = 1e-6; for (let i = 0; i < n; i++) if (gm[i] > gmax) gmax = gm[i];
    for (let i = 0; i < n; i++) gm[i] /= gmax;
    this.gx = gx; this.gy = gy; this.gm = gm;
    // color objetivo
    const T = this.target = new Float32Array(n * 3);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const id = j * gw + i;
      const c = this.rampColor(Vs[id], foc[id]);
      // contracolor (cielo azul, verde frío) con la luminancia del lugar
      if (pre.counter && cm[id] > 0) {
        const lc = lum(c) / Math.max(0.05, lum(pre.counter));
        const w = Math.min(0.8, cm[id] * 0.75);
        for (let q = 0; q < 3; q++) c[q] = c[q] * (1 - w) + clamp(pre.counter[q] * lc, 0, 255) * w;
      }
      // luz cálida alrededor del foco (atardecer): mezcla hacia el acento conservando el valor
      if (pre.glowWarm) {
        const jj = (id / gw) | 0, ii = id - jj * gw;
        const wide = Math.exp(-((((ii + 0.5) / gw - pre.focus[0]) * k.ax / 0.8) ** 2 + (((jj + 0.5) / gh - pre.focus[1]) * k.ay / 0.14) ** 2));
        const w = pre.glowWarm * Math.max(Math.pow(foc[id], 1.3), wide) * sstep(0.3, 0.6, Vs[id]);
        const k2 = lum(c) / Math.max(0.05, lum(pre.accent));
        for (let q = 0; q < 3; q++) c[q] = c[q] * (1 - w) + clamp(pre.accent[q] * k2, 0, 255) * w;
      }
      // color explícito del diseñador (vela, sol, trapecio, anillo, silla…)
      if (ovW[id] > 0) {
        const w = ovW[id];
        c[0] = c[0] * (1 - w) + ovR[id] * w;
        c[1] = c[1] * (1 - w) + ovG[id] * w;
        c[2] = c[2] * (1 - w) + ovB[id] * w;
      }
      // variación de valor muy leve: que no sea un degradé de computadora
      const nv = 1 + 0.07 * (this.N.fbm(i * 0.09, j * 0.09, 3) - 0.5);
      T[id * 3] = clamp(c[0] * nv, 0, 255); T[id * 3 + 1] = clamp(c[1] * nv, 0, 255); T[id * 3 + 2] = clamp(c[2] * nv, 0, 255);
    }
    this._stampDust(T, gw, gh);
    if (pre.impastoTop) {
      const vs = Float32Array.from(Vs).sort();
      this.vImpasto = vs[Math.max(0, Math.min(n - 1, Math.floor(n * (1 - pre.impastoTop))))];
    } else {
      this.vImpasto = null;
    }
  }

  /** Polvo en el haz (nostalgia): 20–40 puntitos #E8C79A al 30%. */
  _stampDust(T, gw, gh) {
    const pre = this.pre, d = pre.dust;
    if (!d) return;
    const col = typeof d.color === 'string'
      ? [parseInt(d.color.slice(1, 3), 16), parseInt(d.color.slice(3, 5), 16), parseInt(d.color.slice(5, 7), 16)]
      : d.color;
    const a = d.alpha ?? 0.3;
    const [n0, n1] = d.n || [20, 40];
    const count = n0 + Math.floor(this.rand() * (n1 - n0 + 1));
    const g = INTERIOR, k = this.k;
    const stamp = (i, j) => {
      if (i < 0 || j < 0 || i >= gw || j >= gh) return;
      const id = j * gw + i;
      for (let q = 0; q < 3; q++) T[id * 3 + q] = T[id * 3 + q] * (1 - a) + col[q] * a;
    };
    let placed = 0, guard = 0;
    while (placed < count && guard++ < count * 40) {
      const x0 = g.wx + (this.rand() * 2 - 1) * g.hw * 0.9;
      const y0 = g.wy + (this.rand() * 2 - 1) * g.hh * 0.9;
      const tMax = (g.floorY - y0) / g.dY;
      if (tMax < 0.2) continue;
      const t = 0.1 + this.rand() * (tMax - 0.18);
      const X = x0 + g.dX * t, Y = y0 + g.dY * t;
      const x = X / k.ax, y = Y / k.ay;
      if (x <= 0.02 || x >= 0.98 || y <= 0.02 || y >= 0.98) continue;
      if (interiorShaft(x, y, k, true) <= 0) continue;
      const i = clamp((x * gw) | 0, 0, gw - 1), j = clamp((y * gh) | 0, 0, gh - 1);
      stamp(i, j);
      placed++;
    }
  }

  /** Rampa de la paleta (sombra → luz); el acento solo cerca del foco. */
  rampColor(v, focus) {
    const r = this.pre.ramp, m = r.length;
    const top = 0.93;
    if (v >= top && focus > 0.3) {
      const t = clamp((v - top) / (1 - top)) * clamp((focus - 0.3) / 0.4);
      const a = r[m - 1], b = this.pre.accent;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    }
    const stops = this.pre.rampStops;
    const x01 = clamp(v / top);
    if (stops && stops.length === m) {
      let i = 0;
      while (i < m - 2 && x01 > stops[i + 1]) i++;
      const t = (x01 - stops[i]) / Math.max(1e-6, stops[i + 1] - stops[i]);
      const a = r[i], b = r[i + 1];
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    }
    const x = x01 * (m - 1);
    const i = Math.min(m - 2, Math.floor(x)), t = x - i;
    const a = r[i], b = r[i + 1];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }

  _cell(x, y) {
    const i = clamp((x / this.sx) | 0, 0, this.gw - 1), j = clamp((y / this.sy) | 0, 0, this.gh - 1);
    return j * this.gw + i;
  }

  // ------------------------------------------------------------------ render
  _imprimatura() {
    const W = this.W, P = this.P, gw = this.gw, gh = this.gh, pre = this.pre;
    // brunaille: el boceto en tierra, apenas entonado, borroso (como el dibujo de base)
    const sw = Math.max(8, gw >> 2), sh = Math.max(8, gh >> 2);
    const small = document.createElement('canvas'); small.width = sw; small.height = sh;
    const sc = small.getContext('2d');
    const img = sc.createImageData(sw, sh);
    const umber = [92, 62, 38];
    const g0 = pre.ramp[1];
    for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) {
      const id = Math.min(gh - 1, j * 4 + 2) * gw + Math.min(gw - 1, i * 4 + 2);
      const t = [this.target[id * 3], this.target[id * 3 + 1], this.target[id * 3 + 2]];
      const l = lum(t);
      const o = (j * sw + i) * 4;
      for (let q = 0; q < 3; q++) {
        const ground = (g0[q] * 0.5 + umber[q] * 0.5) * 0.55;
        const mono = umber[q] * (0.25 + l * 1.6);
        img.data[o + q] = clamp(ground * 0.35 + (mono * 0.45 + t[q] * 0.55) * 0.75, 0, 255);
      }
      img.data[o + 3] = 255;
    }
    sc.putImageData(img, 0, 0);
    const c = document.createElement('canvas'); c.width = W; c.height = P;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    // escalar en dos pasos para un desenfoque suave
    const mid = document.createElement('canvas'); mid.width = sw * 2; mid.height = sh * 2;
    mid.getContext('2d').drawImage(small, 0, 0, sw * 2, sh * 2);
    x.drawImage(mid, 0, 0, W, P);
    // frotado de la imprimatura
    for (let i = 0; i < 900; i++) {
      x.fillStyle = `rgba(${this.rand() < 0.5 ? '255,240,220' : '20,12,8'},${0.02 + this.rand() * 0.03})`;
      const ww = 20 + this.rand() * 80;
      x.fillRect(this.rand() * W, this.rand() * P, ww, 1 + this.rand() * 2);
    }
    return c;
  }

  _initRenderer() {
    const W = this.W, P = this.P;
    // calidad adaptativa: en equipos chicos, la pintura se guarda a 3/4 y se escala al componer
    const mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
    this.quality = this.opts.quality ?? (mem <= 2 || cores <= 4 ? 0.75 : 1);
    const imp = this._imprimatura();
    this.gl = this.opts.forceCanvas ? null : getOilGL();
    if (this.gl) {
      try { this.gl.reset(W, P, this.quality, imp, this.gw, this.gh); }
      catch { this.gl = null; }
    }
    if (!this.gl) {
      // Canvas2D: pintura + altura en canvases propios; la luz rasante se recalcula a ratos
      this.pc = document.createElement('canvas'); this.pc.width = W; this.pc.height = P;
      this.px = this.pc.getContext('2d');
      this.px.drawImage(imp, 0, 0);
      this.hc = document.createElement('canvas'); this.hc.width = W >> 1; this.hc.height = P >> 1;
      this.hx = this.hc.getContext('2d', { willReadFrequently: true });
      this.hx.fillStyle = '#000'; this.hx.fillRect(0, 0, this.hc.width, this.hc.height);
      this.sc = document.createElement('canvas'); this.sc.width = this.gw; this.sc.height = this.gh;
      this.scx = this.sc.getContext('2d', { willReadFrequently: true });
      this.shade = document.createElement('canvas'); this.shade.width = W >> 1; this.shade.height = P >> 1;
      this.overlay = this._overlay2D();
    }
    this.verts = new Float32Array(FLOATS_PER_VERTEX * 6 * 8192);
  }

  /** Tela + viñeta + grano precalculados para el camino Canvas2D. */
  _overlay2D() {
    const W = this.W, P = this.P, c = document.createElement('canvas');
    c.width = W; c.height = P;
    const x = c.getContext('2d');
    const img = x.createImageData(W, P), d = img.data;
    for (let y = 0; y < P; y++) for (let i = 0; i < W; i++) {
      const o = (y * W + i) * 4;
      const over = ((i / 3 | 0) + (y / 3 | 0)) & 1;
      const t = over ? Math.sin((i % 3) / 3 * Math.PI) : Math.sin((y % 3) / 3 * Math.PI);
      const g = 128 + (t - 0.6) * 60 * this.pre.weave * 4 + (Math.random() - 0.5) * 22;
      d[o] = d[o + 1] = d[o + 2] = clamp(g, 0, 255); d[o + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    return c;
  }

  reset() {
    this.frame = 0;
    this.spawned = [0, 0, 0];
    this.nSparks = 0;
    this.nCandle = 0;
    this.nDust = 0;
    this.nSun = 0;
    this.sunLayer = null;
    this.active = [];
    this.es = 0.3; this.warm = 0;
    this.cs = new Float32Array(12); this.cs[this.tonic] = 0.5;
    this.oct = 4; this.bass = 0.33; this.treble = 0.33;
    this.tempo = Number(this.dir.tempo) > 0 ? Number(this.dir.tempo) : 90;
    this.beats = 0;
    this.signed = false;
    this.caption = ''; this.captionAlpha = 0;
    this.budget = 1; this.cost = 8; this.compEvery = 1; this.lastStep = 0; this.fk = 1; this.elapsed = 0;
    this.glaze = 0;
    const n = this.gw * this.gh;
    this.err = new Float32Array(n).fill(1);
    this.touched = new Uint8Array(n);
    this.snap = new Float32Array(n * 3);
    this._snapshot(true);
    const area = this.W * this.P, s = Math.min(this.W, this.P), b = this.pre.brush;
    this.R = [s * 0.05 * b.size, s * 0.021 * b.size, s * 0.0085 * b.size];
    // presupuesto en área cubierta (múltiplos del cuadro): bloqueo, cuerpo y detalle
    this.totals = [area * 1.15, area * 2.6, area * 0.3];
    this.covered = [0, 0, 0];
    this._resetBand();
    this._compose();
    this.render();
  }

  _snapshot(initial = false) {
    const n = this.gw * this.gh, S = this.snap, T = this.target, E = this.err;
    if (initial) {
      // al principio, la imprimatura (apagada) es lo que hay
      for (let i = 0; i < n * 3; i++) S[i] = T[i] * 0.6;
    } else if (this.gl) {
      const { data } = this.gl.snapshot();
      const gw = this.gw, gh = this.gh;
      for (let j = 0; j < gh; j++) {
        const row = (gh - 1 - j) * gw;
        for (let i = 0; i < gw; i++) { const o = (row + i) * 4, id = (j * gw + i) * 3; S[id] = data[o]; S[id + 1] = data[o + 1]; S[id + 2] = data[o + 2]; }
      }
    } else {
      this.scx.drawImage(this.pc, 0, 0, this.gw, this.gh);
      const d = this.scx.getImageData(0, 0, this.gw, this.gh).data;
      for (let i = 0; i < n; i++) { S[i * 3] = d[i * 4]; S[i * 3 + 1] = d[i * 4 + 1]; S[i * 3 + 2] = d[i * 4 + 2]; }
    }
    for (let i = 0; i < n; i++) {
      const a = Math.abs(S[i * 3] - T[i * 3]) + Math.abs(S[i * 3 + 1] - T[i * 3 + 1]) + Math.abs(S[i * 3 + 2] - T[i * 3 + 2]);
      E[i] = a / 255 + 0.04;
    }
  }

  // ------------------------------------------------------------------ flujo
  /** Ángulo del campo de pinceladas en (x, y) píxeles. */
  angle(x, y, prev) {
    const pre = this.pre, W = this.W, P = this.P;
    const fx = pre.focus[0] * W, fy = pre.focus[1] * P;
    const N = this.N;
    const nz = (N.n2(x * 0.006, y * 0.006 + this.seed % 97) - 0.5);
    const toF = Math.atan2(y - fy, x - fx);
    let a;
    switch (pre.flow) {
      case 'radial': a = toF + nz * 0.9; break;
      case 'vertical': a = Math.PI / 2 + nz * 0.3; break;
      case 'remolino': {
        const cx = (0.3 + 0.4 * N.n2(x * 0.002, 5)) * W, cy = (0.35 + 0.3 * N.n2(7, y * 0.002)) * P;
        a = Math.atan2(y - cy, x - cx) + Math.PI / 2 * 0.7 + nz * 3.2; break;
      }
      case 'espiral-in': a = toF + Math.PI + 1.15 + nz * 1.1; break;
      case 'diagonales': a = (N.n2(x * 0.004 + 3, y * 0.004) > 0.5 ? -0.8 : -2.35) + nz * 0.4; break;
      case 'horizontal': a = nz * 0.12; break;
      case 'envolvente': a = toF + Math.PI / 2 + nz * 0.6; break;
      case 'luz-diagonal': {
        // a lo largo de los rayos que bajan desde la ventana; horizontal en el piso
        a = Math.atan2(0.866, -0.5) + nz * 0.5;
        if (y > P * 0.74) a = a * 0.45 + nz * 0.4;
        break;
      }
      case 'espiral-out': a = toF + 0.65 + nz * 0.6; break;
      case 'remolino-amplio': a = toF + Math.PI / 2 + nz * 1.1; break;
      case 'convergen': a = toF + Math.PI + (x < fx ? 0.55 : -0.55) + nz * 0.5; break;
      default: a = nz * TAU;
    }
    // form lock: que la vela y la silla no las deshaga el flujo
    if (pre.scene === 'vela') {
      const dx = (x / W - pre.focus[0]) * this.k.ax, dy = (y / P - pre.focus[1]) * this.k.ay;
      const top = 0.012, h = 0.10, w = 0.034, ty = top + h;
      if (Math.abs(dx) < w + 0.02 && dy > top - 0.008 && dy < ty + 0.008) a = Math.PI / 2 + nz * 0.12;
      else if (dy > ty - 0.008 && Math.hypot(dx / 0.175, (dy - ty) / 0.0525) < 1.15) a = nz * 0.18;
      else if (dy < top && dy > -0.05 && Math.abs(dx) < 0.02) a = Math.PI / 2 + nz * 0.08;
    }
    // seguir las formas: tangente a las curvas de nivel del boceto
    const id = this._cell(x, y);
    const gm = this.gm[id];
    const w = pre.contour * clamp(gm * 3);
    if (w > 0.01) {
      const ta = Math.atan2(this.gx[id], -this.gy[id]);
      // promedio axial (ángulo doble)
      const c = Math.cos(2 * a) * (1 - w) + Math.cos(2 * ta) * w, s = Math.sin(2 * a) * (1 - w) + Math.sin(2 * ta) * w;
      const axial = Math.atan2(s, c) / 2;
      a = Math.cos(axial - a) >= 0 ? axial : axial + Math.PI;
    }
    if (prev != null && Math.cos(a - prev) < 0) a += Math.PI;
    return a;
  }

  // ------------------------------------------------------------------ pinceladas
  _pick(level) {
    const gw = this.gw, gh = this.gh, E = this.err, V = this.V, F = this.focusMap, G = this.gm;
    const tries = level === 0 ? 4 : 7;
    const reg = (this.treble - this.bass) * 1.4; // agudos → luces; graves → sombras
    let best = -1, bs = -1;
    for (let t = 0; t < tries; t++) {
      let id;
      if (level === 2 && this.rand() < 0.7) {
        // detalle: alrededor del foco
        const r = this.pre.radius * Math.sqrt(this.rand()) * 1.2, a = this.rand() * TAU;
        const x = this.pre.focus[0] + Math.cos(a) * r / this.k.ax, y = this.pre.focus[1] + Math.sin(a) * r / this.k.ay;
        id = clamp(Math.floor(y * gh), 0, gh - 1) * gw + clamp(Math.floor(x * gw), 0, gw - 1);
      } else id = (this.rand() * gw * gh) | 0;
      let s = (E[id] + (level < 2 && !this.touched[id] ? 0.6 : 0)) * (1 + reg * (V[id] - 0.45));
      if (level === 1) s *= 1 + G[id] * 1.5 + F[id] * 0.5;
      if (level === 2) s *= 0.3 + G[id] * 2 + F[id] * 2;
      // negros lisos: poca pincelada fina en la sombra profunda
      if (level > 0 && V[id] < 0.12) s *= 0.35;
      if (s > bs) { bs = s; best = id; }
    }
    const i = best % gw, j = (best / gw) | 0;
    return [(i + this.rand()) * this.sx, (j + this.rand()) * this.sy, best];
  }

  _strokeColor(x, y, level) {
    const id = this._cell(x, y), T = this.target, S = this.snap, b = this.pre.brush;
    let c = [T[id * 3], T[id * 3 + 1], T[id * 3 + 2]];
    // armonía: mayor entibia, menor enfría (sutil, para no romper la paleta)
    const w = this.warm * 0.09;
    if (w > 0) c = [c[0] * (1 + w), c[1] * (1 + w * 0.25), c[2] * (1 - w * 0.6)];
    else if (w < 0) c = [c[0] * (1 + w * 0.6), c[1] * (1 + w * 0.15), c[2] * (1 - w)];
    // mezcla húmeda con lo que ya está en la tela
    const wet = level === 0 ? Math.max(0.35, b.wet) : b.wet;
    for (let q = 0; q < 3; q++) c[q] = c[q] * (1 - wet) + S[id * 3 + q] * wet;
    // variación por carga de pincel
    const j = 1 + (this.rand() - 0.5) * (level === 2 ? 0.12 : 0.08);
    return [clamp(c[0] * j, 0, 255), clamp(c[1] * j, 0, 255), clamp(c[2] * j, 0, 255)];
  }

  _spawn(level, at) {
    const pre = this.pre, b = pre.brush, W = this.W, P = this.P;
    let x, y, cell;
    if (at) [x, y] = at; else [x, y, cell] = this._pick(level);
    const e = this.es;
    let R = this.R[level] * (0.6 + this.rand() * 0.8) * (0.82 + 0.45 * e);
    if (pre.brushNear) {
      const dd = Math.hypot((x / W - pre.focus[0]) * this.k.ax, (y / P - pre.focus[1]) * this.k.ay);
      const near = dd < pre.radius * (pre.brushNear.within ?? 0.5);
      const sz = near ? pre.brushNear.size : pre.brushNear.far;
      R *= sz / (pre.brush.size || 1);
    }
    if (pre.radial) {
      // el pincel crece hacia afuera: fino en el núcleo, ancho en la periferia
      const dd = Math.hypot((x / W - pre.focus[0]) * this.k.ax, (y / P - pre.focus[1]) * this.k.ay);
      R *= pre.radial[0] + (pre.radial[1] - pre.radial[0]) * sstep(0.04, 0.6, dd);
    }
    let col = this._strokeColor(x, y, level);
    const tempoK = Math.pow(clamp(this.tempo / 90, 0.5, 1.8), 0.35);
    let maxLen = R * (level === 0 ? 5 : level === 1 ? 9 : 7) * b.len * tempoK * (0.85 + 0.3 * e);
    if (b.comma) maxLen *= 0.75;
    if (b.lenVar) maxLen *= b.lenVar[0] + this.rand() * (b.lenVar[1] - b.lenVar[0]);
    const rot = b.rot ? (this.rand() * 2 - 1) * b.rot * Math.PI / 180 : 0;
    if (b.dots && this.rand() < b.dots * (level === 2 ? 1 : 0.4)) { maxLen = R * (0.6 + this.rand()); R *= 0.8; }
    if (b.splash && level > 0 && this.rand() < b.splash * 0.25) { maxLen = R * 0.5; R *= 0.6 + this.rand() * 0.6; }
    const tol = (level === 0 ? 70 : level === 1 ? 46 : 34) * (1 + b.wet);
    const step = Math.max(2, R * 0.55);
    const pts = [x, y];
    let a = this.angle(x, y, null) + rot;
    if (b.drip && this.rand() < b.drip * 0.3 && level > 0) { a = Math.PI / 2; maxLen *= 1.8; R *= 0.55; }
    let len = 0, px = x, py = y;
    const jit = b.jitter;
    while (len < maxLen) {
      a = this.angle(px, py, a - rot) + rot + (this.rand() - 0.5) * jit * 1.6;
      const nx = px + Math.cos(a) * step, ny = py + Math.sin(a) * step;
      if (nx < -R || ny < -R || nx > W + R || ny > P + R) break;
      if (len > R * 1.2) {
        const id = this._cell(nx, ny), T = this.target;
        const d = Math.abs(T[id * 3] - col[0]) + Math.abs(T[id * 3 + 1] - col[1]) + Math.abs(T[id * 3 + 2] - col[2]);
        if (d > tol) break;
      }
      pts.push(nx, ny); px = nx; py = ny; len += step;
    }
    // largo mínimo: que ningún trazo quede como una mancha poligonal
    const minLen = Math.min(maxLen, R * 1.6);
    while (len < minLen) {
      a = this.angle(px, py, a - rot) + rot;
      px += Math.cos(a) * step; py += Math.sin(a) * step;
      pts.push(px, py); len += step;
    }
    // densificar: tramos de ~R/3 para que las curvas y el afinado queden suaves
    if (step > R * 0.34) {
      const k = Math.ceil(step / (R * 0.34)), dense = [pts[0], pts[1]];
      for (let i = 2; i < pts.length; i += 2) for (let q = 1; q <= k; q++) {
        const t = q / k; dense.push(pts[i - 2] + (pts[i] - pts[i - 2]) * t, pts[i - 1] + (pts[i + 1] - pts[i - 1]) * t);
      }
      pts.length = 0; pts.push(...dense);
    }
    // menos error donde se pintó (hasta la próxima foto del lienzo)
    for (let i = 0; i < pts.length; i += 2) {
      const id = this._cell(pts[i], pts[i + 1]); this.err[id] *= 0.35; this.touched[id] = 1;
    }
    void cell;
    const L = lum(col);
    const vId = this._cell(x, y);
    // impasto fuerte solo en el percentil más claro (alegría: 5%); el resto, casi plano
    const top = pre.impastoTop
      ? (this.V[vId] >= (this.vImpasto ?? 0.93) ? 1 : 0.06)
      : (0.15 + 0.85 * Math.pow(L, 1.4));
    const imp = pre.impasto * top * (level === 0 ? 0.35 : level === 1 ? 0.75 : 1) * (0.7 + 0.6 * e);
    const alpha = b.alpha * (level === 0 ? 0.62 : 1);
    this.active.push({
      pts, len, R, col, alpha, done: 0,
      seed: this.rand() * 100, freq: Math.max(3, R * 0.55) * (0.6 + b.bristle * 0.8), dry: b.dry * (level === 0 ? 0.6 : 1),
      h: clamp(imp, 0, 1), knife: b.knife && level > 0 ? 1 : 0, bristle: b.bristle, round: !!(b.comma || b.round),
    });
    this.spawned[level]++;
    this.covered[level] += len * R * 1.6;
  }

  /** Chispa: toque puntual cargado de color #FFE08A que sube sobre el fuego. */
  _spark() {
    const pre = this.pre, W = this.W, P = this.P, s = Math.min(W, P);
    const x = (pre.focus[0] + (this.rand() - 0.5) * 0.8) * W;
    const y = (pre.focus[1] - 0.08 - Math.pow(this.rand(), 1.5) * 0.5) * P;
    const R = s * (0.0022 + this.rand() * 0.003), a = -Math.PI / 2 + (this.rand() - 0.5) * 1.2, l = R * (2 + this.rand() * 3);
    const col = [255, 224, 138].map((v) => v * (0.9 + this.rand() * 0.1));
    const pts = [x, y, x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l];
    this.active.push({ pts, len: l, R, col, alpha: 1, done: 0, seed: this.rand() * 100, freq: 3, dry: 0, h: 0.9, knife: 0, bristle: 0, round: true });
    this.nSparks++;
  }

  /** Llama con núcleo #FFF1C9 y rim light #FFF1C9 en el borde de la cera (2–3 px). */
  _candleMarks() {
    const pre = this.pre, W = this.W, P = this.P, s = Math.min(W, P);
    const fx = pre.focus[0] * W, fy = pre.focus[1] * P;
    const push = (pts, R, col, h) => {
      let len = 0;
      for (let i = 2; i < pts.length; i += 2) len += Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]);
      this.active.push({
        pts, len: Math.max(len, R), R, col, alpha: 1, done: 0, seed: this.rand() * 100,
        freq: 2, dry: 0, h, knife: 0, bristle: 0.2, round: true,
      });
    };
    const coreY = fy - 0.022 * s, core = [255, 241, 201];
    push([fx, coreY + 0.004 * s, fx, coreY - 0.006 * s], s * 0.0036, core, 0.7);
    const rimY = fy + 0.012 * s, rim = [255, 241, 201], rw = 0.032 * s;
    push([fx - rw, rimY, fx + rw, rimY], s * 0.0032, rim, 0.45);
    this.nCandle = 1;
  }

  /** Polvo del haz: 20–40 puntitos de 2–3 px, #E8C79A al 45%. */
  _dustMarks() {
    const d = this.pre.dust;
    if (!d) { this.nDust = 1; return; }
    const col = [232, 199, 154];
    const a = d.alpha ?? 0.45;
    const [n0, n1] = d.n || [20, 40];
    const count = n0 + Math.floor(this.rand() * (n1 - n0 + 1));
    const g = INTERIOR, k = this.k, W = this.W, P = this.P;
    const R = 2.5; // 2–3 px
    let placed = 0, guard = 0;
    while (placed < count && guard++ < count * 40) {
      const x0 = g.wx + (this.rand() * 2 - 1) * g.hw * 0.9;
      const y0 = g.wy + (this.rand() * 2 - 1) * g.hh * 0.9;
      const tMax = (g.floorY - y0) / g.dY;
      if (tMax < 0.2) continue;
      const t = 0.1 + this.rand() * (tMax - 0.18);
      const X = x0 + g.dX * t, Y = y0 + g.dY * t;
      const x = (X / k.ax) * W, y = (Y / k.ay) * P;
      if (x < 8 || x > W - 8 || y < 8 || y > P - 8) continue;
      if (interiorShaft(X / k.ax, Y / k.ay, k, true) <= 0) continue;
      const pts = [x, y, x + 0.6, y - 0.4];
      this.active.push({
        pts, len: R, R, col, alpha: a, done: 0, seed: this.rand() * 100,
        freq: 2, dry: 0, h: 0.2, knife: 0, bristle: 0, round: true,
      });
      placed++;
    }
    this.nDust = 1;
  }

  /** Disco del sol de calma, después de los barridos del cielo; 2–3 trazos horizontales al 25%. */
  _sunDisc() {
    const pre = this.pre, W = this.W, P = this.P, s = Math.min(W, P);
    const fx = pre.focus[0] * W, fy = pre.focus[1] * P;
    const rad = 0.05 * s, hz = 0.685 * P;
    const layer = document.createElement('canvas');
    layer.width = W; layer.height = P;
    const x = layer.getContext('2d');
    x.save();
    x.beginPath();
    x.rect(0, 0, W, hz + 1);
    x.clip();
    const g = x.createRadialGradient(fx, fy, 0, fx, fy, rad);
    g.addColorStop(0, 'rgba(243,230,196,1)');
    g.addColorStop(0.82, 'rgba(243,230,196,1)');
    g.addColorStop(1, 'rgba(243,230,196,0)');
    x.fillStyle = g;
    x.beginPath();
    x.arc(fx, fy, rad, 0, Math.PI * 2);
    x.fill();
    x.restore();
    // 2–3 trazos horizontales finos al 25% sobre el disco, para que siga siendo óleo
    x.strokeStyle = 'rgba(210,185,140,0.25)';
    x.lineWidth = 1.4;
    x.lineCap = 'round';
    const n = 3;
    for (let i = 0; i < n; i++) {
      const yy = fy - rad * 0.45 + (i / (n - 1)) * rad * 0.9;
      const half = Math.sqrt(Math.max(0, 1 - ((yy - fy) / rad) ** 2)) * rad * 0.78;
      x.beginPath();
      x.moveTo(fx - half, yy);
      x.lineTo(fx + half, yy);
      x.stroke();
    }
    this.sunLayer = layer;
    this.nSun = 1;
  }

  _blitSun(c) {
    if (this.sunLayer) c.drawImage(this.sunLayer, 0, 0);
  }

  /** Ancho relativo a lo largo del trazo (u 0..1): carga al principio, cola seca. */
  _taper(u, s) {
    if (s.knife) return 0.9 + 0.1 * Math.sin(u * Math.PI);
    const head = s.round ? 0.5 + 0.5 * Math.sin(Math.min(1, u / 0.22) * Math.PI / 2) : 0.45 + 0.55 * sstep(0, 0.14, u);
    return head * (1 - 0.72 * Math.pow(u, 1.6));
  }

  /** Avanza los trazos activos y arma la geometría de los tramos nuevos. */
  _advance() {
    const speed = (18 + this.es * 26) * clamp(this.tempo / 90, 0.6, 1.8) * (this.fk || 1);
    let nv = 0;
    const out = this.verts;
    const keep = [];
    const draw2D = !this.gl;
    for (const s of this.active) {
      const n = s.pts.length / 2;
      const from = s.done;
      const segLen = s.len / Math.max(1, n - 1);
      const target = Math.min(n - 1, from + Math.max(1, Math.round((speed + s.R) / Math.max(1, segLen))));
      if (draw2D) this._stroke2D(s, from, target);
      else {
        for (let i = from; i < target; i++) {
          if ((nv + 6) * FLOATS_PER_VERTEX > out.length) break;
          nv = this._segment(s, i, out, nv);
        }
      }
      s.done = target;
      if (s.done < n - 1) keep.push(s);
    }
    this.active = keep;
    if (nv && this.gl) this.gl.draw(out, nv);
  }

  _segment(s, i, out, nv) {
    const p = s.pts, n = p.length / 2;
    const pt = (k) => [p[k * 2], p[k * 2 + 1]];
    const nrm = (k) => {
      const a = pt(Math.max(0, k - 1)), b = pt(Math.min(n - 1, k + 1));
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      return [-dy / l, dx / l];
    };
    const u0 = i / (n - 1), u1 = (i + 1) / (n - 1);
    const a = pt(i), b = pt(i + 1), na = nrm(i), nb = nrm(i + 1);
    const wa = s.R * this._taper(u0, s), wb = s.R * this._taper(u1, s);
    const v = [
      [a[0] + na[0] * wa, a[1] + na[1] * wa, u0, 1], [a[0] - na[0] * wa, a[1] - na[1] * wa, u0, -1],
      [b[0] + nb[0] * wb, b[1] + nb[1] * wb, u1, 1], [b[0] - nb[0] * wb, b[1] - nb[1] * wb, u1, -1],
    ];
    const c = s.col;
    for (const k of [0, 1, 2, 2, 1, 3]) {
      const q = v[k], o = nv * FLOATS_PER_VERTEX;
      out[o] = q[0]; out[o + 1] = q[1]; out[o + 2] = q[2]; out[o + 3] = q[3];
      out[o + 4] = c[0] / 255; out[o + 5] = c[1] / 255; out[o + 6] = c[2] / 255; out[o + 7] = s.alpha;
      out[o + 8] = s.seed; out[o + 9] = s.freq; out[o + 10] = s.dry; out[o + 11] = s.h;
      out[o + 12] = s.len; out[o + 13] = s.knife; out[o + 14] = s.bristle;
      nv++;
    }
    return nv;
  }

  /** Camino Canvas2D: cada trazo como un manojo de cerdas (polilíneas paralelas). */
  _stroke2D(s, from, to) {
    const c = this.px, h = this.hx, p = s.pts, n = p.length / 2;
    const K = s.knife ? 2 : clamp(Math.round(s.R / 5), 2, 4);
    c.lineCap = 'butt'; h.lineCap = 'butt'; c.lineJoin = 'round';
    for (let k = 0; k < K; k++) {
      const off = (k / (K - 1) - 0.5) * 1.5;
      const j = 0.86 + 0.28 * (((Math.sin(s.seed * 13.7 + k * 7.1) * 43758.5) % 1 + 1) % 1);
      const col = s.col.map((v) => clamp(v * j, 0, 255) | 0);
      c.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},${(s.alpha * 0.8).toFixed(3)})`;
      c.lineWidth = (s.R * 2 / K) * 1.25;
      h.strokeStyle = `rgba(${(s.h * 255) | 0},${(s.h * 255) | 0},${(s.h * 255) | 0},${(s.alpha * 0.7).toFixed(3)})`;
      h.lineWidth = Math.max(1, s.R / K * 0.9);
      c.beginPath(); h.beginPath();
      for (let i = from; i <= to; i++) {
        const u = i / (n - 1);
        if (s.dry && u > 0.4 && ((k * 31 + i) % 5) < s.dry * 4 * (u - 0.4)) break;
        const a = [p[Math.max(0, i - 1) * 2], p[Math.max(0, i - 1) * 2 + 1]], b = [p[Math.min(n - 1, i + 1) * 2], p[Math.min(n - 1, i + 1) * 2 + 1]];
        const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
        const w = s.R * this._taper(u, s) * off;
        const x = p[i * 2] - dy / l * w, y = p[i * 2 + 1] + dx / l * w;
        if (i === from) { c.moveTo(x, y); h.moveTo(x / 2, y / 2); } else { c.lineTo(x, y); h.lineTo(x / 2, y / 2); }
      }
      c.stroke(); h.stroke();
    }
  }

  /** Luz rasante del empaste en Canvas2D (a media resolución). */
  _shade2D() {
    const w = this.hc.width, hh = this.hc.height;
    const src = this.hx.getImageData(0, 0, w, hh).data;
    const sx = this.shade.getContext('2d');
    const img = sx.createImageData(w, hh), d = img.data;
    const [lx, ly] = this.pre.light, k = 3.2;
    for (let y = 1; y < hh - 1; y++) for (let x = 1; x < w - 1; x++) {
      const o = (y * w + x) * 4;
      const dx = (src[o - 4] - src[o + 4]) / 255, dy = (src[o - w * 4] - src[o + w * 4]) / 255;
      const v = 128 + (dx * lx + dy * ly) * k * 128;
      d[o] = d[o + 1] = d[o + 2] = clamp(v, 0, 255); d[o + 3] = 255;
    }
    sx.putImageData(img, 0, 0);
  }

  // ------------------------------------------------------------------ cuadro
  _compose() {
    const pre = this.pre, c = this.ctx;
    const o = {
      focus: pre.focus, light: pre.light, imp: 1.3 + pre.impasto * 1.9, weave: pre.weave, vig: pre.vignette,
      grain: 0.04, varnish: 0.15, crack: pre.crack || 0, yellow: pre.yellow || 0, seed: this.seed % 1000,
      shadowTint: pre.grade.shadow, lightTint: pre.grade.light, accent: pre.accent.map((v) => v / 255), glaze: this.glaze,
    };
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    if (this.gl && !this.gl.lost) {
      c.drawImage(this.gl.composite(o), 0, 0);
      this._blitSun(c);
      return;
    }
    if (this.gl && this.gl.lost) { this.gl = null; this._initRenderer(); }
    const W = this.W, P = this.P;
    c.drawImage(this.pc, 0, 0);
    if (this.frame % 12 === 0) this._shade2D();
    c.globalCompositeOperation = 'overlay'; c.drawImage(this.shade, 0, 0, W, P);
    c.globalAlpha = 0.5; c.drawImage(this.overlay, 0, 0);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    const [fx, fy] = pre.focus;
    const g = c.createRadialGradient(W / 2, P * 0.45, Math.min(W, P) * 0.25, W / 2, P * 0.52, Math.hypot(W, P) * 0.62);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${(pre.vignette * 0.85).toFixed(3)})`);
    c.fillStyle = g; c.fillRect(0, 0, W, P);
    void fx; void fy;
    this._blitSun(c);
  }

  /**
   * Avanza un fotograma.
   * @param {object} f rasgos de LiveAnalyzer.read()
   * @param {number} progress 0..1
   */
  step(f, progress) {
    const t0 = performance.now();
    // pasos por tiempo real: si el equipo va lento, cada fotograma avanza más (no se atrasa la obra)
    const dt = this.lastStep ? clamp(t0 - this.lastStep, 8, 150) : 33;
    this.lastStep = t0;
    this.fk = this.opts.offline ? 1 : dt / 33;
    this.elapsed = (this.elapsed || 0) + (this.opts.offline ? 33 : dt);
    f = f || {};
    progress = clamp(Number(progress) || 0, 0, 1);
    this.frame++;
    const energy = clamp(Number(f.energy) || 0, 0, 1);
    this.es = this.es * 0.9 + energy * 0.1;
    const ch = f.chroma && f.chroma.length === 12 ? f.chroma : null;
    if (ch) for (let i = 0; i < 12; i++) this.cs[i] = this.cs[i] * 0.85 + clamp(ch[i] || 0, 0, 1) * 0.15;
    // armonía: ¿la tercera del acorde que suena es mayor o menor?
    let root = 0; for (let i = 1; i < 12; i++) if (this.cs[i] > this.cs[root]) root = i;
    const M = this.cs[(root + 4) % 12], m = this.cs[(root + 3) % 12];
    this.warm = this.warm * 0.97 + ((M - m) / (M + m + 0.05)) * 0.03;
    if (Number.isFinite(f.bass)) this.bass = this.bass * 0.9 + f.bass * 0.1;
    if (Number.isFinite(f.treble)) this.treble = this.treble * 0.9 + f.treble * 0.1;
    if (Number(f.bpm) > 30) this.tempo = this.tempo * 0.98 + Number(f.bpm) * 0.02;
    if (f.centroid) this.oct = clamp(Math.log2(Math.max(60, f.centroid) / 16.35), 2, 7);

    // ¿cuántas pinceladas tocan ahora? (bloqueo rápido al principio, después según la obra)
    const T = this.totals, fr = this.frame;
    const want = [
      T[0] * Math.min(1, Math.max(this.elapsed / 1700, progress / 0.08)),
      T[1] * Math.max(sstep(0.03, 0.72, progress), clamp((this.elapsed - 1300) / 47000) * 0.3),
      T[2] * sstep(0.42, 0.96, progress),
    ];
    const C0 = this.covered;
    const behind = (C0[0] < want[0] * 0.8) || (C0[1] < want[1] * 0.8) || (C0[2] < want[2] * 0.8);
    const cap = Math.max(2, Math.round((fr < 60 ? 10 : 14 + this.es * 10) * this.budget * this.fk * (behind ? 2.2 : 1)));
    let made = 0;
    while (made < cap && this.active.length < 140) {
      const C = this.covered;
      const lv = C[0] < want[0] ? 0 : C[1] < want[1] ? 1 : C[2] < want[2] ? 2 : -1;
      if (lv < 0) break;
      this._spawn(lv); made++;
    }
    // en cada pulso, unos toques cargados cerca del foco (con los colores del cuadro)
    if (f.beat && progress > 0.05 && this.active.length < 72) {
      this.beats++;
      const n = 2 + Math.round(this.es * 4);
      for (let k = 0; k < n; k++) {
        const r = this.pre.radius * Math.sqrt(this.rand()) * 0.9, a = this.rand() * TAU;
        this._spawn(2, [(this.pre.focus[0] + Math.cos(a) * r / this.k.ax) * this.W, (this.pre.focus[1] + Math.sin(a) * r / this.k.ay) * this.P]);
      }
    }
    if (this.pre.brush.sparks && progress > 0.55 && this.nSparks < this.pre.brush.sparks && fr % 3 === 0) this._spark();
    if (this.pre.scene === 'vela' && progress > 0.72 && !this.nCandle) this._candleMarks();
    if (this.pre.dust && progress > 0.7 && !this.nDust) this._dustMarks();
    if (this.pre.scene === 'marina' && progress > 0.82 && !this.nSun) this._sunDisc();
    this._advance();
    if (fr % 10 === 0) this._snapshot();
    if (this.opts.offline ? fr % 200 === 0 : (fr % this.compEvery === 0 || fr < 3)) this._compose();

    this._writeBand(progress, this.cs, energy, !!f.beat);
    let current = '';
    for (const c of this.dir.captions || []) if (progress >= c.at) current = c.text;
    if (current !== this.caption) { this.caption = current; this.captionAlpha = 0; }
    this.captionAlpha = Math.min(1, this.captionAlpha + 0.02);
    if (!this.opts.offline) this.render();

    // calidad adaptativa: si un fotograma cuesta mucho, menos pinceladas y componer día por medio
    const took = performance.now() - t0;
    this.cost = this.cost * 0.92 + took * 0.08;
    if (this.cost > 16) { this.budget = Math.max(0.6, this.budget * 0.98); this.compEvery = this.cost > 40 ? 3 : 2; }
    else if (this.cost < 9) { this.budget = Math.min(1, this.budget * 1.02); this.compEvery = 1; }
  }

  /** Termina de pintar todo lo que falta, sin animación (movimiento reducido, pruebas). */
  finishAll(f = {}) {
    const offline = this.opts.offline;
    this.opts.offline = true;
    let guard = 0;
    while (guard++ < 4000) {
      const before = this.spawned.reduce((a, b) => a + b, 0);
      this.step({ energy: 0.45, ...f }, 0.985);
      if (!this.active.length && this.spawned.reduce((a, b) => a + b, 0) === before) break;
    }
    this.opts.offline = offline;
    this._compose();
    this.render();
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
    if (showCaption && this.caption) drawCaption(v, this.W, this.H, this.caption, this.captionAlpha, this.H - this.P);
  }

  /** Firma: termina los trazos en curso, veladura final y la partitura con el título. */
  sign() {
    this.caption = '';
    let guard = 0;
    while (this.active.length && guard++ < 60) this._advance();
    this.glaze = 1;
    this._compose();
    const c = this.ctx, W = this.W, P = this.P;
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    c.drawImage(this.band, 0, P);
    this.signed = true;
    const fs = Math.round(this.H * 0.026);
    c.font = `italic ${fs}px "Cormorant Garamond", Georgia, serif`;
    c.textAlign = 'right';
    const text = `${this.dir.title || 'Sin título'} — Sinestesia`;
    const y = P - fs * 0.7;
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillText(text, W - fs + 1, y + 1, W - fs * 2);
    c.fillStyle = 'rgba(255,248,235,0.9)'; c.fillText(text, W - fs, y, W - fs * 2);
    const label = [this.pre.styleLabel, NOTE_NAMES_ES[this.tonic], this.tempo ? `${Math.round(this.tempo)} BPM` : ''].filter(Boolean).join(' · ');
    const ls = Math.max(9, Math.round(this.H * 0.016));
    c.font = `${ls}px "Cormorant Garamond", Georgia, serif`;
    const ly = y - fs * 1.15;
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillText(label, W - fs + 1, ly + 1, W - fs * 2);
    c.fillStyle = 'rgba(255,248,235,0.75)'; c.fillText(label, W - fs, ly, W - fs * 2);
    this.render(false);
  }

  /** Por compatibilidad con Painter (el óleo no cambia de estilo a mitad de camino). */
  setStyle() {}
}

// La partitura de color al pie: misma geometría que la del pintor clásico, pero con los colores
// de la paleta de la emoción (desaturados), no con el mapa de notas.
OilPainter.prototype._resetBand = Painter.prototype._resetBand;
OilPainter.prototype._writeBand = function (progress, chroma, energy, beat) {
  for (let i = 0; i < 12; i++) this.acc[i] += chroma[i];
  this.accE += energy; this.accN++; this.accBeat ||= beat;
  const x = Math.floor(this.bx0 + clamp(progress, 0, 1) * (this.bx1 - this.bx0));
  if (x <= this.bcol) { if (x < this.bcol - 4) this.bcol = x; return; }
  const b = this.bctx, n = this.accN, e = this.accE / n, w = x - this.bcol, y0 = this.by0, hh = this.by1 - this.by0;
  const ramp = this.pre.ramp, m = ramp.length;
  const at = (v) => { const q = clamp(v) * (m - 1), i = Math.min(m - 2, Math.floor(q)), t = q - i; return ramp[i].map((c, k) => c + (ramp[i + 1][k] - c) * t); };
  const desat = (c, k = 0.45) => { const g = lum(c) * 255; return [c[0] + (g - c[0]) * k, c[1] + (g - c[1]) * k, c[2] + (g - c[2]) * k]; };
  const css = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  b.fillStyle = '#060505'; b.fillRect(this.bcol, y0, w, hh);
  const g = b.createLinearGradient(0, y0, 0, y0 + hh);
  g.addColorStop(0, css(desat(at(0.35 + e * 0.5)), 0.5)); g.addColorStop(1, css(desat(at(0.05 + e * 0.2)), 0.7));
  b.fillStyle = g; b.fillRect(this.bcol, y0, w, hh);
  // filas por círculo de quintas desde la tónica; cada fila un valor de la rampa de la emoción
  const rh = hh / 12;
  for (let k = 0; k < 12; k++) {
    const pc = (this.tonic + k * 7) % 12, v = Math.pow(clamp(this.acc[pc] / n, 0, 1), 1.6) * (0.3 + 0.9 * e);
    if (v < 0.03) continue;
    b.fillStyle = css(desat(at(0.3 + (k / 11) * 0.65)), Math.min(1, v));
    b.fillRect(this.bcol, y0 + hh - (k + 1) * rh, w, Math.ceil(rh));
  }
  if (this.accBeat) { b.fillStyle = 'rgba(255,244,220,0.85)'; b.fillRect(this.bcol, y0 - 4, 1, 3); }
  this.bcol = x;
  this.acc.fill(0); this.accE = 0; this.accN = 0; this.accBeat = false;
};

export { OIL_IDS };
