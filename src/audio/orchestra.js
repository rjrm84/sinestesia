// Orquesta sintetizada para Sinestesia: síntesis + ruido + filtros + convolución, sin samples.
// Funciona en AudioContext y OfflineAudioContext. Los filtros lineales "de cuerpo" (formantes,
// resonancias) se comparten por instrumento para ahorrar nodos; cada nota sólo crea su fuente,
// su filtro de brillo y su envolvente.

import { hallFor } from './hall.js';
import { MODERN_INSTRUMENTS, MODERN_PERC, MODERN_SEND, MODERN_FAMILY, MODERN_LV, MODERN_PLV, MODERN_PAN, MODERN_PPAN, MODERN_PCHAN, installModern } from './modern.js';

export const INSTRUMENTS = [
  'piano', 'strings', 'violin', 'cello', 'contrabass', 'pizzicato',
  'brass', 'horn', 'choir', 'flute', 'harp', 'harpsichord', 'celesta', 'organ',
  'synthpad', 'synthlead', 'subbass', 'guitar', 'epiano',
  ...MODERN_INSTRUMENTS,
];

export const PERCUSSION = [
  'kick', 'snare', 'hat', 'openhat', 'clap', 'rim', 'cymbal', 'crash', 'gong',
  'taiko', 'timpani', 'tom', 'shaker', 'riser',
  ...MODERN_PERC,
];

const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, k) => a + (b - a) * k;
const rnd = (s) => (Math.random() * 2 - 1) * s;
// Curva de velocidad: rango dinámico de ~22 dB
const vcurve = (v) => 0.08 + 0.92 * Math.pow(clamp(v, 0, 1), 1.7);

// Familia (bus) de cada instrumento
const FAMILY = {
  piano: 'keys', strings: 'strings', violin: 'strings', cello: 'strings', contrabass: 'strings',
  pizzicato: 'strings', brass: 'brass', horn: 'brass', choir: 'voices', flute: 'winds',
  harp: 'keys', harpsichord: 'keys', celesta: 'keys', organ: 'keys', synthpad: 'synth',
  synthlead: 'synth', subbass: 'bass', guitar: 'keys', epiano: 'keys',
  perc: 'perc', orchperc: 'orchperc',
  ...MODERN_FAMILY,
};
// Envío a reverb por familia
const SEND = {
  strings: 1, brass: 0.8, winds: 0.95, voices: 1.15, keys: 0.7, synth: 0.85,
  bass: 0.1, perc: 0.3, orchperc: 0.95,
  ...MODERN_SEND,
};
// Nivel de pico por nota (vel = 1)
const LV = {
  piano: 0.3, strings: 0.075, violin: 0.15, cello: 0.16, contrabass: 0.2, pizzicato: 0.34,
  brass: 0.085, horn: 0.13, choir: 0.085, flute: 0.2, harp: 0.3, harpsichord: 0.2,
  celesta: 0.22, organ: 0.11, synthpad: 0.055, synthlead: 0.08, subbass: 0.3, guitar: 0.3,
  epiano: 0.22,
  ...MODERN_LV,
};
const PLV = {
  kick: 0.9, snare: 0.45, hat: 0.16, openhat: 0.14, clap: 0.4, rim: 0.3, cymbal: 0.2,
  crash: 0.28, gong: 0.4, taiko: 0.85, timpani: 0.55, tom: 0.55, shaker: 0.14, riser: 0.22,
  ...MODERN_PLV,
};
// Disposición orquestal (vista desde el público)
const PAN = {
  piano: 0, violin: -0.45, cello: 0.4, contrabass: 0.55, pizzicato: -0.25, brass: 0.2,
  horn: 0.3, choir: 0, flute: -0.12, harp: -0.55, harpsichord: -0.1, celesta: 0.35, organ: 0,
  synthpad: 0, synthlead: 0.08, subbass: 0, guitar: -0.3, epiano: 0.12,
  ...MODERN_PAN,
};
const PPAN = {
  kick: 0, snare: 0.05, hat: 0.3, openhat: 0.3, clap: -0.05, rim: 0.15, cymbal: -0.3,
  crash: 0.35, gong: 0.2, taiko: -0.1, timpani: 0.25, tom: -0.2, shaker: -0.35, riser: 0,
  ...MODERN_PPAN,
};
// EQ por familia (hp: paso alto Hz; mud: dB en 300 Hz; pres: dB de presencia): cada sección en su lugar
const BUS_EQ = {
  strings: { hp: 35, mud: -1.5, pres: 1, presF: 2500 }, brass: { hp: 45, pres: 1, presF: 2000 },
  winds: { hp: 110, pres: 1.5, presF: 3200 }, voices: { hp: 90, mud: -2, pres: 1.5, presF: 3500 },
  keys: { hp: 35, mud: -1.5 }, synth: { hp: 30, mud: -2 }, orchperc: { hp: 25 },
};
// Curva de saturación suave (≈ cinta): tanh(k·x)/k tiene ganancia 1 a nivel bajo y sólo redondea los picos
const SAT_CURVE = (() => {
  const n = 2048, c = new Float32Array(n), k = 0.9;
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(k * x) / k; }
  return c;
})();
const ORCH_PERC = new Set(['cymbal', 'crash', 'gong', 'timpani', 'taiko', 'riser']);

function defaultPan(inst, midi) {
  if (inst === 'strings') return lerp(0.4, -0.45, clamp((midi - 36) / 48, 0, 1)); // agudos a la izquierda
  if (inst === 'piano') return (midi - 60) / 120;
  if (inst === 'choir') return (60 - midi) / 100;
  return PAN[inst] || 0;
}

// Impulso de reverb estéreo: reflexiones tempranas + cola que se oscurece con el tiempo
function makeImpulse(ctx, seconds) {
  const sr = ctx.sampleRate;
  const len = Math.max(1, Math.floor(sr * seconds));
  const buf = ctx.createBuffer(2, len, sr);
  const decay = 6.9 / seconds; // -60 dB al final
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const tt = i / sr;
      const k = 0.2 + 0.75 * Math.min(1, (tt / seconds) * 1.6); // más oscuro con el tiempo
      lp += (1 - k) * (Math.random() * 2 - 1 - lp);
      const fade = tt < 0.01 ? tt / 0.01 : 1;
      d[i] = lp * Math.exp(-decay * tt) * fade * (1 + k);
    }
    for (let r = 0; r < 9; r++) {
      const idx = Math.floor(sr * (0.006 + Math.random() * 0.075));
      if (idx < len) d[idx] += (Math.random() < 0.5 ? -1 : 1) * 0.6 * (1 - r / 10);
    }
  }
  return buf;
}

// Espectro de cuerda pulsada: a_n ∝ sin(nπp)/n^e (p = punto de pulsación)
function pluckSpectrum(n, p, e) {
  const re = new Float32Array(n + 1), im = new Float32Array(n + 1);
  for (let k = 1; k <= n; k++) im[k] = Math.abs(Math.sin(k * Math.PI * p)) / Math.pow(k, e);
  return [re, im];
}
function partialSpectrum(pairs, n) {
  const re = new Float32Array(n + 1), im = new Float32Array(n + 1);
  for (const [k, a] of pairs) if (k <= n) im[k] = a;
  return [re, im];
}
const WAVES = {
  pizz: () => pluckSpectrum(24, 0.22, 1.6),
  harp: () => pluckSpectrum(20, 0.3, 1.9),
  guitar: () => pluckSpectrum(30, 0.17, 1.75),
  harpsichord: () => pluckSpectrum(40, 0.08, 1.05),
  bass: () => pluckSpectrum(16, 0.25, 2),
  pianoHi: () => partialSpectrum([[4, 0.5], [5, 0.38], [6, 0.3], [7, 0.16], [8, 0.18], [9, 0.12], [10, 0.09], [11, 0.06], [12, 0.05], [13, 0.03], [14, 0.025]], 14),
  // Órgano a f/2: armónico 1 = 16', 2 = 8', 4 = 4', 6 = 2 2/3', 8 = 2'...
  organSoft: () => partialSpectrum([[1, 0.3], [2, 1], [4, 0.55], [8, 0.12]], 8),
  organFull: () => partialSpectrum([[1, 0.45], [2, 1], [3, 0.25], [4, 0.8], [6, 0.5], [8, 0.6], [10, 0.22], [12, 0.22], [16, 0.3]], 16),
};

export class Orchestra {
  constructor(ctx, { reverb = 0.35, roomSeconds = 3.4 } = {}) {
    this.ctx = ctx;
    this.nyq = ctx.sampleRate / 2;
    this.voices = new Set();
    this.chans = new Map();
    this.lfos = new Map();
    this.waves = new Map();
    this._lead = null;

    // Salida: compresor de "pegamento" (2:1, ataque lento: une la orquesta sin aplastarla)
    // -> limitador de picos -> kill (para stopAll) -> out
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 8; comp.ratio.value = 2;
    comp.attack.value = 0.03; comp.release.value = 0.3;
    const makeup = this._gain(1.3);
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -1.5; lim.knee.value = 0; lim.ratio.value = 20;
    lim.attack.value = 0.001; lim.release.value = 0.08;
    this.kill = this._gain(1);
    this.out = this._gain(0.9);
    comp.connect(makeup); makeup.connect(lim); lim.connect(this.kill);
    this.kill.connect(this.out);
    this.out.connect(ctx.destination);
    if (typeof ctx.createMediaStreamDestination === 'function') {
      this.stream = ctx.createMediaStreamDestination();
      this.out.connect(this.stream);
    } else {
      this.stream = null;
    }

    // Reverb: pre-delay -> convolución -> EQ -> wet. Con la sala real (Usina del Arte, OpenAIR) si ya
    // se descargó; si no, el impulso sintético de siempre.
    this.revIn = this._gain(1);
    const real = hallFor(ctx.sampleRate);
    this.realHall = !!real;
    const pre = ctx.createDelay(0.2);
    pre.delayTime.value = real ? 0.014 : 0.024;
    const conv = ctx.createConvolver();
    if (real) conv.normalize = false;
    conv.buffer = real || makeImpulse(ctx, Math.max(0.3, roomSeconds));
    const hp = this._filter('highpass', real ? 110 : 150, 0.6);
    const lp = this._filter('lowpass', this._cap(real ? 11000 : 5200), 0.5);
    // El IR real se exporta con energía unitaria x0,5 (scripts/build-samples.py) y el convolver va sin normalize;
    // 0,55 es un ajuste a oído para que la cantidad de sala se parezca a la reverb sintética normalizada
    this.wet = this._gain(reverb * 1.3 * (real ? 0.55 : 1));
    this.revIn.connect(pre); pre.connect(conv); conv.connect(hp); hp.connect(lp);
    lp.connect(this.wet); this.wet.connect(comp);

    // Saturación de cinta muy suave antes del pegamento: armónicos pares/impares que "unen" la mezcla
    // (entra a ¼ y sale ×4: la curva cubre hasta 4 veces el nivel pleno sin recortar en seco)
    const sat = this._gain(0.25);
    const shaper = ctx.createWaveShaper();
    shaper.curve = SAT_CURVE;
    shaper.oversample = '2x';
    const satOut = this._gain(4);
    sat.connect(shaper); shaper.connect(satOut); satOut.connect(comp);

    // Buses por familia: EQ propia (sin barro, con presencia) → saturación + envío a la reverb
    this.buses = {};
    for (const fam of Object.keys(SEND)) {
      const b = this._gain(1);
      let tail = b;
      const eq = BUS_EQ[fam];
      if (eq) {
        if (eq.hp) { const f = this._filter('highpass', eq.hp, 0.7); tail.connect(f); tail = f; }
        if (eq.mud) { const f = this._filter('peaking', 300, 1, eq.mud); tail.connect(f); tail = f; }
        if (eq.pres) { const f = this._filter('peaking', eq.presF || 3000, 0.9, eq.pres); tail.connect(f); tail = f; }
      }
      const s = this._gain(SEND[fam]);
      tail.connect(sat); tail.connect(s); s.connect(this.revIn);
      this.buses[fam] = b;
    }
  }

  // ---------- utilidades ----------
  _cap(f) { return Math.min(Math.max(f, 20), this.nyq * 0.9); }
  _gain(v = 0) { const g = this.ctx.createGain(); g.gain.value = v; return g; }
  _filter(type, f, Q = 0.7, gainDb = 0) {
    const b = this.ctx.createBiquadFilter();
    b.type = type; b.frequency.value = this._cap(f); b.Q.value = Q;
    if (gainDb) b.gain.value = gainDb;
    return b;
  }
  _wave(name) {
    let w = this.waves.get(name);
    if (!w) {
      const [re, im] = WAVES[name]();
      w = this.ctx.createPeriodicWave(re, im);
      this.waves.set(name, w);
    }
    return w;
  }
  // Registra una fuente: start/stop programados, Set para stopAll, limpieza en onended
  _run(src, t, end) {
    src.start(t);
    src.stop(Math.max(end, t + 0.01));
    this.voices.add(src);
    src.onended = () => { this.voices.delete(src); this._clean(src); };
    return src;
  }
  _clean(src) { const c = src._cleanup; src._cleanup = null; if (c) c(); }
  _addCleanup(src, fn) {
    const prev = src._cleanup;
    src._cleanup = prev ? () => { prev(); fn(); } : fn;
  }
  _osc(type, f, t, end, detune = 0) {
    const o = this.ctx.createOscillator();
    if (typeof type === 'string') o.type = type; else o.setPeriodicWave(type);
    o.frequency.value = f;
    if (detune) o.detune.value = detune;
    return this._run(o, t, end);
  }
  _noiseBuf() {
    if (!this._nb) {
      const len = Math.floor(this.ctx.sampleRate * 2);
      this._nb = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this._nb.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    return this._nb;
  }
  _noise(t, end) {
    const s = this.ctx.createBufferSource();
    s.buffer = this._noiseBuf();
    s.loop = true;
    s.start(t, Math.random() * 1.9);
    s.stop(Math.max(end, t + 0.01));
    this.voices.add(s);
    s.onended = () => { this.voices.delete(s); this._clean(s); };
    return s;
  }
  // LFO compartido por frecuencia (no se registra en voices: vive con el contexto)
  _lfo(rate, type = 'sine') {
    const key = type + rate.toFixed(2);
    let o = this.lfos.get(key);
    if (!o) {
      o = this.ctx.createOscillator();
      o.type = type; o.frequency.value = rate;
      o.start(this.ctx.currentTime);
      this.lfos.set(key, o);
    }
    return o;
  }
  // Vibrato con retardo: LFO compartido -> ganancia por nota (cents) -> detune
  _vib(oscs, rate, depth, t, delay, dur) {
    if (dur < delay + 0.2) return;
    const lfo = this._lfo(rate);
    const vg = this._gain(0);
    vg.gain.setValueAtTime(0, t + delay);
    vg.gain.linearRampToValueAtTime(depth, t + delay + Math.min(0.7, dur * 0.4));
    lfo.connect(vg);
    for (const o of oscs) vg.connect(o.detune);
    this._addCleanup(oscs[0], () => { try { lfo.disconnect(vg); } catch (e) { /* ya desconectado */ } });
  }
  _pan(dest, p) {
    const ctx = this.ctx;
    if (typeof ctx.createStereoPanner === 'function') {
      const n = ctx.createStereoPanner();
      n.pan.value = clamp(p, -1, 1);
      n.connect(dest);
      return n;
    }
    const g = this._gain(1); g.connect(dest); return g;
  }
  // ADSR sin clics; devuelve el instante en que ya es inaudible
  _env(p, t, dur, a, peak, sus, dTau, rTau) {
    a = clamp(a, 0.002, dur * 0.85);
    p.setValueAtTime(0, t);
    p.linearRampToValueAtTime(peak, t + a);
    if (sus < 1) p.setTargetAtTime(peak * sus, t + a, dTau);
    p.setTargetAtTime(0, t + dur, rTau);
    return t + dur + rTau * 6;
  }

  // ---------- canales por instrumento (filtros de cuerpo compartidos) ----------
  _chan(name) {
    let ch = this.chans.get(name);
    if (ch) return ch;
    const bus = this.buses[FAMILY[name]] || this.buses.keys;
    ch = this._gain(1);
    const F = (type, f, Q, db) => this._filter(type, f, Q, db);
    const chain = (nodes, last = bus) => {
      let prev = ch;
      for (const n of nodes) { prev.connect(n); prev = n; }
      prev.connect(last);
    };
    // Banco paralelo de resonancias (cuerpo de instrumento / formantes vocales)
    const bank = (list, dry, makeup, tone) => {
      const sum = this._gain(makeup);
      for (const [f, Q, g] of list) {
        const bp = F('bandpass', f, Q);
        const gg = this._gain(g);
        ch.connect(bp); bp.connect(gg); gg.connect(sum);
      }
      if (dry) { const dg = this._gain(dry); ch.connect(dg); dg.connect(sum); }
      if (tone) { sum.connect(tone); tone.connect(bus); } else sum.connect(bus);
    };
    switch (name) {
      case 'strings': chain([F('peaking', 320, 0.8, 2), F('highshelf', 4500, 0.7, -7)]); break;
      case 'violin': bank([[290, 2.2, 0.9], [1050, 1.6, 0.6], [2900, 1.8, 0.55]], 0.45, 1.35, F('highshelf', 6000, 0.7, -6)); break;
      case 'cello': bank([[210, 2, 1], [620, 1.6, 0.6], [1500, 1.5, 0.4]], 0.45, 1.35, F('lowpass', 4500, 0.6)); break;
      case 'contrabass': chain([F('peaking', 110, 1.2, 3), F('lowpass', 2400, 0.6)]); break;
      case 'choir': bank([[700, 5, 1], [1150, 7, 0.55], [2600, 9, 0.3], [3300, 10, 0.12]], 0.18, 2.4, F('lowpass', 6000, 0.6)); break;
      case 'brass': chain([F('peaking', 1300, 1, 2.5), F('highshelf', 5500, 0.7, -5)]); break;
      case 'horn': chain([F('peaking', 420, 1, 2), F('lowpass', 2600, 0.6)]); break;
      case 'guitar': chain([F('peaking', 105, 2, 4), F('peaking', 2400, 1.2, 2)]); break;
      case 'harpsichord': chain([F('peaking', 1600, 1.4, 5), F('highpass', 90, 0.7)]); break;
      case 'subbass': {
        const ws = this.ctx.createWaveShaper();
        const n = 1024, curve = new Float32Array(n), k = 2.2, nk = Math.tanh(k);
        for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; curve[i] = Math.tanh(k * x) / nk; }
        ws.curve = curve; ws.oversample = '2x';
        chain([ws, F('lowpass', 420, 0.7)]);
        break;
      }
      case 'epiano': {
        // Trémolo compartido
        const trem = this._gain(0.88);
        const depth = this._gain(0.12);
        this._lfo(4.6).connect(depth); depth.connect(trem.gain);
        chain([trem, F('lowpass', 6500, 0.5)]);
        break;
      }
      default: ch.connect(bus);
    }
    this.chans.set(name, ch);
    return ch;
  }

  // ---------- API ----------
  play(instrument, midi, t, dur, { vel = 0.7, pan = 0, accent = false, pump = 0 } = {}) {
    if (!Number.isFinite(midi) || !Number.isFinite(t)) return t;
    const inst = INSTRUMENTS.includes(instrument) ? instrument : 'piano';
    t = Math.max(t, this.ctx.currentTime);
    dur = Math.max(0.05, Number.isFinite(dur) ? dur : 0.5);
    vel = clamp(Number.isFinite(vel) ? vel : 0.7, 0, 1);
    const out = this._pan(this._chan(inst), defaultPan(inst, midi) + (pan || 0));
    const n = {
      inst, midi, f: hz(midi), t, dur, vel, accent: !!accent, out,
      reg: clamp((midi - 21) / 87, 0, 1), // 0 = grave, 1 = agudo
      peak: LV[inst] * vcurve(vel) * (accent ? 1.25 : 1),
      pump: Number.isFinite(pump) && pump > 0 ? pump : 0, // pulso (s) para el sidechain y el eco de la electrónica
    };
    return this['_' + inst](n);
  }

  hit(kind, t, { vel = 0.8, pan = 0, midi } = {}) {
    if (!Number.isFinite(t) || !PLV[kind]) return t;
    t = Math.max(t, this.ctx.currentTime);
    vel = clamp(Number.isFinite(vel) ? vel : 0.8, 0, 1);
    const out = this._pan(this._chan(MODERN_PCHAN[kind] || (ORCH_PERC.has(kind) ? 'orchperc' : 'perc')), (PPAN[kind] || 0) + (pan || 0));
    const peak = PLV[kind] * vcurve(vel);
    return this['_p_' + kind](t, peak, vel, out, midi);
  }

  roll(kind, t, dur, { from = 0.1, to = 0.9, midi } = {}) {
    if (!Number.isFinite(t)) return t;
    t = Math.max(t, this.ctx.currentTime);
    dur = Math.max(0.2, Number.isFinite(dur) ? dur : 2);
    if (kind === 'timpani') return this._rollTimpani(t, dur, from, to, midi);
    if (kind === 'cymbal') return this._rollCymbal(t, dur, from, to);
    // Genérico: golpes repetidos con crescendo
    const step = 1 / 14;
    const n = Math.max(1, Math.floor(dur / step));
    for (let i = 0; i < n; i++) {
      const k = n > 1 ? i / (n - 1) : 1;
      this.hit(kind, t + i * step + rnd(0.004) + 0.004, { vel: lerp(from, to, k), pan: rnd(0.05), midi });
    }
    return t + dur;
  }

  stopAll() {
    const now = this.ctx.currentTime;
    const g = this.kill.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.setTargetAtTime(0, now, 0.012);
    g.setTargetAtTime(1, now + 0.3, 0.03);
    for (const s of this.voices) {
      try { s.stop(now + 0.06); } catch (e) { /* ya parado */ }
      this._clean(s);
    }
    this.voices.clear();
    this._lead = null;
  }

  // ---------- teclados y pulsados ----------
  _piano({ f, midi, t, dur, vel, reg, peak, out }) {
    const B = 0.00025 + 0.0007 * clamp((midi - 60) / 36, 0, 1); // inharmonicidad
    const pn = (k) => k * Math.sqrt(1 + B * k * k);
    const tau1 = lerp(0.4, 0.08, reg);
    const tau2 = lerp(4.5, 0.6, reg);
    const pedal = clamp(0.2 + dur * 0.08, 0.2, 0.8); // pedal implícito
    const end = Math.min(t + 0.01 + tau1 * 2 + tau2 * 5, t + dur + pedal * 6);
    const c0 = this._cap(f * lerp(3, 12, vel) + 900 * vel + 300 * (1 - reg));
    const lp = this._filter('lowpass', c0, 0.5);
    lp.frequency.setValueAtTime(c0, t);
    lp.frequency.setTargetAtTime(this._cap(Math.max(f * 2, c0 * 0.3)), t + 0.005, lerp(0.9, 0.25, reg));
    const amp = this._gain(0);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(peak, t + 0.003);
    amp.gain.setTargetAtTime(0, t + dur, pedal);
    // Parciales con caída en dos fases (los agudos caen antes)
    const part = (type, freq, lvl, k1, k2) => {
      const o = this._osc(type, freq, t, end, rnd(1.4));
      const g = this._gain(0);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(lvl, t + 0.003);
      g.gain.setTargetAtTime(lvl * 0.4, t + 0.003, tau1 * k1);
      g.gain.setTargetAtTime(0, t + 0.003 + tau1 * 2 * k1, tau2 * k2);
      o.connect(g); g.connect(lp);
      return o;
    };
    part('sine', f * pn(1), 1, 1, 1);
    if (f * pn(2) < this.nyq * 0.9) part('sine', f * pn(2), 0.55, 0.8, 0.6);
    if (f * pn(3) < this.nyq * 0.9) part('sine', f * pn(3), 0.15 + 0.25 * vel, 0.6, 0.35);
    if (f * 4 < this.nyq * 0.9) part(this._wave('pianoHi'), f, 0.25 + 0.45 * vel, 0.4, 0.2);
    // Martillo: ruido corto filtrado
    const ns = this._noise(t, t + 0.12);
    const bp = this._filter('bandpass', f * 3 + 1200, 0.9);
    const gn = this._gain(0);
    gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(0.35 * vel, t + 0.001);
    gn.gain.setTargetAtTime(0, t + 0.002, 0.012);
    ns.connect(bp); bp.connect(gn); gn.connect(amp);
    lp.connect(amp); amp.connect(out);
    return end;
  }

  // Cuerda pulsada genérica (forma de onda de pulsación + filtro que se cierra)
  _pluck({ f, t, dur, peak, out }, c) {
    const natural = t + 0.003 + c.atau * 6;
    const end = Math.min(natural, t + dur + c.rel * 6);
    const o = this._osc(this._wave(c.wave), f, t, end, rnd(2));
    const lp = this._filter('lowpass', f * c.bright, c.q || 0.8);
    lp.frequency.setValueAtTime(this._cap(f * c.bright), t);
    lp.frequency.setTargetAtTime(this._cap(f * c.dark), t + 0.003, c.ftau);
    const amp = this._gain(0);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(peak, t + 0.0025);
    amp.gain.setTargetAtTime(0, t + 0.003, c.atau);
    if (t + dur + 0.01 < natural && c.rel < c.atau) amp.gain.setTargetAtTime(0, t + dur, c.rel);
    o.connect(lp); lp.connect(amp); amp.connect(out);
    if (c.click) {
      const ns = this._noise(t, t + 0.06);
      const hp = this._filter('highpass', c.clickF || 2500, 0.7);
      const gn = this._gain(0);
      gn.gain.setValueAtTime(0, t);
      gn.gain.linearRampToValueAtTime(peak * c.click, t + 0.001);
      gn.gain.setTargetAtTime(0, t + 0.0015, 0.006);
      ns.connect(hp); hp.connect(gn); gn.connect(out);
    }
    return end;
  }

  _pizzicato(n) {
    return this._pluck(n, { wave: 'pizz', bright: lerp(5, 12, n.vel), dark: 1.8, ftau: 0.06, atau: lerp(0.5, 0.16, n.reg), rel: 0.12 });
  }
  _harp(n) {
    const atau = lerp(2.6, 0.7, n.reg);
    return this._pluck(n, { wave: 'harp', bright: lerp(5, 12, n.vel), dark: 2.5, ftau: 0.5, atau, rel: atau });
  }
  _harpsichord(n) {
    n.peak = LV.harpsichord * (0.6 + 0.4 * n.vel); // casi sin dinámica
    return this._pluck(n, { wave: 'harpsichord', bright: 20, dark: 9, ftau: 0.8, atau: lerp(1.4, 0.5, n.reg), rel: 0.05, q: 0.6, click: 0.25, clickF: 3500 });
  }
  _guitar(n) {
    return this._pluck(n, { wave: 'guitar', bright: lerp(5, 14, n.vel), dark: 2.2, ftau: 0.25, atau: lerp(1.5, 0.5, n.reg), rel: 0.12, click: 0.08, clickF: 1800 });
  }

  _celesta({ f, t, dur, vel, reg, peak, out }) {
    const atau = lerp(1.6, 0.5, reg);
    const end = Math.min(t + atau * 6, t + dur + 0.5 * 6);
    const car = this._osc('sine', f, t, end);
    const mod = this._osc('sine', f * 4, t, end);
    const mg = this._gain(0);
    mg.gain.setValueAtTime(f * lerp(0.8, 2.6, vel), t);
    mg.gain.setTargetAtTime(0, t + 0.002, 0.12);
    mod.connect(mg); mg.connect(car.frequency);
    const amp = this._gain(0);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(peak, t + 0.002);
    amp.gain.setTargetAtTime(0, t + 0.003, atau);
    if (t + dur < end) amp.gain.setTargetAtTime(0, t + dur, 0.5);
    car.connect(amp); amp.connect(out);
    return end;
  }

  _epiano({ f, t, dur, vel, reg, peak, out }) {
    const atau = lerp(2.2, 0.7, reg);
    const end = Math.min(t + atau * 6, t + dur + 0.2 * 6);
    const car = this._osc('sine', f, t, end);
    const mod = this._osc('sine', f, t, end, 1.5);
    const mg = this._gain(0);
    mg.gain.setValueAtTime(f * (0.8 + 2.2 * vel), t);
    mg.gain.setTargetAtTime(f * 0.15, t + 0.002, 0.25);
    mod.connect(mg); mg.connect(car.frequency);
    // "Tine": campanita aguda muy breve
    const tine = this._osc('sine', this._cap(f * 7.1), t, Math.min(end, t + 0.5));
    const tg = this._gain(0);
    tg.gain.setValueAtTime(0, t);
    tg.gain.linearRampToValueAtTime(0.18 * vel, t + 0.001);
    tg.gain.setTargetAtTime(0, t + 0.002, 0.04);
    tine.connect(tg);
    const amp = this._gain(0);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(peak, t + 0.003);
    amp.gain.setTargetAtTime(peak * 0.35, t + 0.004, atau * 0.4);
    amp.gain.setTargetAtTime(0, t + dur, 0.2);
    car.connect(amp); tg.connect(amp); amp.connect(out);
    return end;
  }

  _organ({ f, t, dur, vel, peak, out }) {
    const wave = this._wave(vel >= 0.55 ? 'organFull' : 'organSoft');
    const amp = this._gain(0);
    const end = this._env(amp.gain, t, dur, 0.015, peak, 1, 0, 0.05);
    const o1 = this._osc(wave, f / 2, t, end);
    const o2 = this._osc(wave, f / 2, t, end, 4 + rnd(1)); // coro leve
    o1.connect(amp); o2.connect(amp); amp.connect(out);
    return end;
  }

  // ---------- cuerdas frotadas ----------
  _strings({ f, t, dur, vel, accent, peak, out }) {
    const a = accent ? 0.05 : lerp(0.6, 0.15, vel);
    const rel = 0.35;
    const end = t + dur + rel * 6;
    const lp = this._filter('lowpass', f * 1.2 + 200, 0.6);
    const cut = this._cap(f * lerp(2.5, 6, vel) + 400 * vel + 300);
    lp.frequency.setValueAtTime(this._cap(f * 1.2 + 200), t);
    lp.frequency.setTargetAtTime(cut, t, Math.max(0.03, a * 0.5));
    const amp = this._gain(0);
    if (accent) {
      const at = Math.min(0.03, dur * 0.5);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(peak * 1.5, t + at);
      amp.gain.setTargetAtTime(peak, t + at, 0.15);
      amp.gain.setTargetAtTime(0, t + dur, rel);
    } else {
      this._env(amp.gain, t, dur, a, peak, 1, 0, rel);
    }
    const oscs = [-10, 1, 11].map((d) => {
      const o = this._osc('sawtooth', f, t, end, d + rnd(2));
      o.frequency.setValueAtTime(f * (0.995 - Math.random() * 0.004), t); // entrada ligeramente baja
      o.frequency.setTargetAtTime(f, t, 0.06);
      o.connect(lp);
      return o;
    });
    this._vib(oscs, 5.5, 9, t, 0.35, dur);
    lp.connect(amp); amp.connect(out);
    return end;
  }

  // Solista frotado con expresión (crescendo interno en notas largas)
  _bowed({ f, t, dur, vel, accent, peak, out }, c) {
    const a = accent ? 0.035 : lerp(c.aSlow, c.aFast, vel);
    const rel = c.rel;
    const end = t + dur + rel * 6;
    const cut = this._cap(f * lerp(c.cutLo, c.cutHi, vel) + 300);
    const lp = this._filter('lowpass', cut, 0.7);
    const amp = this._gain(0);
    const g = amp.gain, lf = lp.frequency;
    if (dur > 0.8 && !accent) {
      const aa = Math.min(a, dur * 0.3);
      const mid = t + aa + (dur - aa) * 0.55;
      g.setValueAtTime(0, t);
      g.linearRampToValueAtTime(peak * 0.7, t + aa);
      g.linearRampToValueAtTime(peak, mid);
      lf.setValueAtTime(this._cap(f * 1.3 + 150), t);
      lf.linearRampToValueAtTime(cut * 0.75, t + aa);
      lf.linearRampToValueAtTime(this._cap(cut * 1.15), mid);
      g.setTargetAtTime(0, t + dur, rel);
    } else if (accent) {
      const at = Math.min(0.03, dur * 0.5);
      g.setValueAtTime(0, t);
      g.linearRampToValueAtTime(peak * 1.35, t + at);
      g.setTargetAtTime(peak * 0.9, t + at, 0.12);
      g.setTargetAtTime(0, t + dur, rel);
      lf.setValueAtTime(this._cap(cut * 1.4), t);
      lf.setTargetAtTime(cut, t + at, 0.15);
    } else {
      this._env(g, t, dur, a, peak, 1, 0, rel);
      lf.setValueAtTime(this._cap(f * 1.3 + 150), t);
      lf.setTargetAtTime(cut, t, Math.max(0.03, a * 0.5));
    }
    const oscs = c.detunes.map((d) => {
      const o = this._osc('sawtooth', f, t, end, d + rnd(1.5));
      o.frequency.setValueAtTime(f * (0.992 - Math.random() * 0.004), t);
      o.frequency.setTargetAtTime(f, t, 0.05);
      o.connect(lp);
      return o;
    });
    this._vib(oscs, c.vibRate, c.vibDepth, t, c.vibDelay, dur);
    lp.connect(amp); amp.connect(out);
    return end;
  }

  _violin(n) {
    return this._bowed(n, { detunes: [-3, 3], aSlow: 0.35, aFast: 0.08, rel: 0.22, cutLo: 3, cutHi: 8, vibRate: 5.9, vibDepth: 19, vibDelay: 0.18 });
  }
  _cello(n) {
    return this._bowed(n, { detunes: [-2.5, 2.5], aSlow: 0.4, aFast: 0.1, rel: 0.28, cutLo: 2.5, cutHi: 6, vibRate: 5.3, vibDepth: 15, vibDelay: 0.22 });
  }
  _contrabass(n) {
    if (n.dur < 0.4) {
      return this._pluck(n, { wave: 'bass', bright: lerp(4, 8, n.vel), dark: 1.6, ftau: 0.12, atau: 0.55, rel: 0.12 });
    }
    return this._bowed(n, { detunes: [-2, 3], aSlow: 0.45, aFast: 0.12, rel: 0.3, cutLo: 2, cutHi: 4.5, vibRate: 4.8, vibDepth: 8, vibDelay: 0.3 });
  }

  // ---------- metales ----------
  _brass({ f, t, dur, vel, accent, peak, out }) {
    const a = accent ? 0.025 : lerp(0.14, 0.045, vel);
    const aa = Math.min(a, dur * 0.5);
    const rel = 0.12;
    const end = t + dur + rel * 6;
    const top = this._cap(f * lerp(2, 9, vel) + 500 * vel);
    const lp = this._filter('lowpass', f * 1.1 + 120, 1.1);
    const lf = lp.frequency, g = this._gain(0);
    lf.setValueAtTime(this._cap(f * 1.1 + 120), t);
    lf.linearRampToValueAtTime(this._cap(top * (accent ? 1.6 : 1.25)), t + aa); // "blat"
    g.gain.setValueAtTime(0, t);
    if (dur > 1.5 && !accent) {
      // Crescendo dramático: se abre y crece hasta el final
      g.gain.linearRampToValueAtTime(peak * 0.6, t + aa);
      g.gain.linearRampToValueAtTime(peak * 1.15, t + dur * 0.95);
      lf.linearRampToValueAtTime(top * 0.8, t + aa + 0.15);
      lf.linearRampToValueAtTime(this._cap(top * 1.8), t + dur * 0.95);
    } else {
      g.gain.linearRampToValueAtTime(peak * (accent ? 1.4 : 1), t + aa);
      g.gain.setTargetAtTime(peak * 0.8, t + aa, 0.1);
      lf.setTargetAtTime(top, t + aa, 0.12);
    }
    g.gain.setTargetAtTime(0, t + dur, rel);
    const oscs = [-6, 5].map((d) => {
      const o = this._osc('sawtooth', f, t, end, d + rnd(2));
      o.frequency.setValueAtTime(f * 0.982, t); // ataque de labio
      o.frequency.setTargetAtTime(f, t, 0.025);
      o.connect(lp);
      return o;
    });
    this._vib(oscs, 5.2, 5, t, 0.5, dur);
    lp.connect(g); g.connect(out);
    return end;
  }

  _horn({ f, t, dur, vel, accent, peak, out }) {
    const a = accent ? 0.04 : lerp(0.2, 0.07, vel);
    const rel = 0.18;
    const end = t + dur + rel * 6;
    const top = this._cap(f * lerp(1.5, 4, vel) + 200);
    const lp = this._filter('lowpass', f + 100, 0.5);
    const amp = this._gain(0);
    lp.frequency.setValueAtTime(this._cap(f + 100), t);
    if (dur > 1.2 && !accent) {
      const aa = Math.min(a, dur * 0.3);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(peak * 0.8, t + aa);
      amp.gain.linearRampToValueAtTime(peak, t + dur * 0.7);
      amp.gain.setTargetAtTime(0, t + dur, rel);
      lp.frequency.linearRampToValueAtTime(top * 0.85, t + aa);
      lp.frequency.linearRampToValueAtTime(this._cap(top * 1.2), t + dur * 0.7);
    } else {
      this._env(amp.gain, t, dur, a, peak * (accent ? 1.2 : 1), 0.85, 0.15, rel);
      lp.frequency.setTargetAtTime(top, t, Math.max(0.03, a * 0.5));
    }
    const o1 = this._osc('sawtooth', f, t, end, rnd(2));
    const o2 = this._osc('triangle', f, t, end, 3 + rnd(1));
    o1.frequency.setValueAtTime(f * 0.988, t);
    o1.frequency.setTargetAtTime(f, t, 0.04);
    o1.connect(lp); o2.connect(lp);
    this._vib([o1, o2], 5, 4, t, 0.6, dur);
    lp.connect(amp); amp.connect(out);
    return end;
  }

  // ---------- coro y vientos ----------
  _choir({ f, t, dur, vel, accent, peak, out }) {
    const a = accent ? 0.08 : lerp(0.7, 0.25, vel);
    const rel = 0.45;
    const end = t + dur + rel * 6;
    const lp = this._filter('lowpass', f * lerp(3, 8, vel) + 700, 0.5);
    const amp = this._gain(0);
    this._env(amp.gain, t, dur, a, peak, 1, 0, rel);
    const oscs = [-9, 0, 8].map((d) => {
      const o = this._osc('sawtooth', f, t, end, d + rnd(3));
      o.frequency.setValueAtTime(f * (0.99 - Math.random() * 0.005), t);
      o.frequency.setTargetAtTime(f, t, 0.12);
      o.connect(lp);
      return o;
    });
    this._vib(oscs, 4.9, 11, t, 0.35, dur);
    lp.connect(amp); amp.connect(out);
    return end;
  }

  _flute({ f, t, dur, vel, accent, peak, out }) {
    const a = accent ? 0.03 : lerp(0.12, 0.05, vel);
    const rel = 0.09;
    const amp = this._gain(0);
    const end = this._env(amp.gain, t, dur, a, peak, 0.9, 0.2, rel);
    const o1 = this._osc('sine', f, t, end);
    const o2 = this._osc('triangle', f, t, end, 2);
    const g2 = this._gain(0.22);
    o2.connect(g2);
    // Soplo: ruido filtrado con "chiff" inicial
    const ns = this._noise(t, end);
    const bp = this._filter('bandpass', f * 2, 1.2);
    const gn = this._gain(0);
    const ca = Math.min(0.02, dur * 0.4);
    gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(0.55 + 0.4 * vel, t + ca);
    gn.gain.setTargetAtTime(0.14, t + ca, 0.06);
    gn.gain.setTargetAtTime(0, t + dur, rel);
    ns.connect(bp); bp.connect(gn);
    this._vib([o1, o2], 5.1, 7, t, 0.3, dur);
    o1.connect(amp); g2.connect(amp); gn.connect(amp); amp.connect(out);
    return end;
  }

  // ---------- sintetizadores ----------
  _synthpad({ f, t, dur, vel, peak, out }) {
    const a = lerp(1.2, 0.35, vel);
    const rel = 0.8;
    const end = t + dur + rel * 6;
    const lp = this._filter('lowpass', f, 1.5);
    lp.frequency.setValueAtTime(this._cap(f), t);
    lp.frequency.setTargetAtTime(this._cap(f * lerp(2.5, 6, vel) + 300), t, Math.max(0.05, a * 0.8));
    const amp = this._gain(0);
    this._env(amp.gain, t, dur, a, peak, 1, 0, rel);
    const L = this._pan(lp, -0.7), R = this._pan(lp, 0.7);
    const oA = this._osc('sawtooth', f, t, end, -14 + rnd(2));
    const oB = this._osc('sawtooth', f, t, end, 14 + rnd(2));
    const oC = this._osc('sawtooth', f / 2, t, end, rnd(3));
    oA.connect(L); oB.connect(R); oC.connect(lp);
    // Barrido lento compartido del filtro
    if (!this._sweep) {
      this._sweep = this._gain(700);
      this._lfo(0.11).connect(this._sweep);
    }
    const sw = this._sweep;
    sw.connect(lp.detune);
    this._addCleanup(oA, () => { try { sw.disconnect(lp.detune); } catch (e) { /* ok */ } });
    lp.connect(amp); amp.connect(out);
    return end;
  }

  _synthlead({ midi, f, t, dur, vel, peak, out }) {
    const rel = 0.1;
    const amp = this._gain(0);
    const end = this._env(amp.gain, t, dur, 0.01, peak, 0.8, 0.2, rel);
    const prev = this._lead;
    const glide = prev && t >= prev.t && t - prev.end < 0.25 && prev.midi !== midi;
    const o1 = this._osc('sawtooth', f, t, end);
    const o2 = this._osc('square', f, t, end, 7);
    if (glide) {
      const pf = hz(prev.midi);
      for (const o of [o1, o2]) {
        o.frequency.setValueAtTime(pf, t);
        o.frequency.exponentialRampToValueAtTime(f, t + Math.min(0.06, dur * 0.5));
      }
    }
    this._lead = { midi, t, end: t + dur };
    const lp = this._filter('lowpass', f * 8 * vel + 800, 4);
    lp.frequency.setValueAtTime(this._cap(f * 8 * vel + 800), t);
    lp.frequency.setTargetAtTime(this._cap(f * 3), t + 0.01, 0.2);
    const g2 = this._gain(0.5);
    o1.connect(lp); o2.connect(g2); g2.connect(lp);
    this._vib([o1, o2], 5.6, 12, t, 0.25, dur);
    lp.connect(amp); amp.connect(out);
    return end;
  }

  _subbass({ f, t, dur, peak, out }) {
    const amp = this._gain(0);
    const end = this._env(amp.gain, t, dur, 0.008, peak, 0.9, 0.3, 0.06);
    const o = this._osc('sine', f, t, end);
    o.connect(amp); amp.connect(out);
    return end;
  }

  // ---------- percusión ----------
  _decayGain(t, peak, tau, a = 0.002) {
    const g = this._gain(0);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setTargetAtTime(0, t + a + 0.001, tau);
    return g;
  }
  _noiseHit(t, peak, tau, filters, out, a = 0.002) {
    const end = t + a + tau * 7 + 0.02;
    const ns = this._noise(t, end);
    let prev = ns;
    for (const [type, f, Q] of filters) { const b = this._filter(type, f, Q); prev.connect(b); prev = b; }
    const g = this._decayGain(t, peak, tau, a);
    prev.connect(g); g.connect(out);
    return end;
  }
  // Componente metálica: cuadradas inarmónicas -> paso alto
  _metal(t, end, dest, hpF) {
    const mix = this._gain(0.25);
    const hp = this._filter('highpass', hpF, 0.7);
    for (const fr of [317, 523.3, 789.1]) this._osc('square', fr * (1 + rnd(0.01)), t, end).connect(mix);
    mix.connect(hp); hp.connect(dest);
  }

  _p_kick(t, peak, vel, out) {
    const end = t + 0.8;
    const o = this._osc('sine', 160, t, end);
    o.frequency.setValueAtTime(this._cap(150 + 40 * vel), t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.12);
    const g = this._decayGain(t, peak, 0.12);
    o.connect(g); g.connect(out);
    this._noiseHit(t, peak * 0.25, 0.004, [['lowpass', 3500, 0.7]], out, 0.001);
    return end;
  }
  _p_snare(t, peak, vel, out) {
    const o = this._osc('triangle', 185, t, t + 0.5);
    o.frequency.setValueAtTime(230, t);
    o.frequency.setTargetAtTime(180, t, 0.02);
    const g = this._decayGain(t, peak * 0.6, 0.06);
    o.connect(g); g.connect(out);
    return this._noiseHit(t, peak, 0.07 + 0.05 * vel, [['highpass', 1400, 0.7], ['peaking', 4000, 1, 3]], out);
  }
  _p_hat(t, peak, vel, out) { return this._noiseHit(t, peak, 0.025, [['highpass', 7000, 0.7]], out, 0.001); }
  _p_openhat(t, peak, vel, out) { return this._noiseHit(t, peak, 0.22, [['highpass', 6500, 0.7]], out, 0.002); }
  _p_shaker(t, peak, vel, out) { return this._noiseHit(t, peak, 0.035, [['bandpass', 6500, 1.5]], out, 0.025); }
  _p_clap(t, peak, vel, out) {
    const end = t + 0.6;
    const ns = this._noise(t, end);
    const bp = this._filter('bandpass', 1150, 1.2);
    const g = this._gain(0), p = g.gain;
    p.setValueAtTime(0, t);
    for (const k of [0, 0.011, 0.022]) {
      p.linearRampToValueAtTime(peak, t + k + 0.001);
      p.linearRampToValueAtTime(peak * 0.15, t + k + 0.009);
    }
    p.linearRampToValueAtTime(peak, t + 0.034);
    p.setTargetAtTime(0, t + 0.035, 0.07);
    ns.connect(bp); bp.connect(g); g.connect(out);
    return end;
  }
  _p_rim(t, peak, vel, out) {
    const o = this._osc('triangle', 1650, t, t + 0.15);
    const g = this._decayGain(t, peak, 0.012, 0.001);
    o.connect(g); g.connect(out);
    return this._noiseHit(t, peak * 0.5, 0.015, [['bandpass', 3000, 2]], out, 0.001);
  }
  _p_tom(t, peak, vel, out, midi = 50) {
    const f = hz(midi);
    const end = t + 1.4;
    const o = this._osc('sine', f, t, end);
    o.frequency.setValueAtTime(f * 1.35, t);
    o.frequency.setTargetAtTime(f, t, 0.05);
    const g = this._decayGain(t, peak, 0.22);
    o.connect(g); g.connect(out);
    this._noiseHit(t, peak * 0.3, 0.02, [['bandpass', f * 4, 1]], out, 0.001);
    return end;
  }
  _p_taiko(t, peak, vel, out) {
    const end = t + 2.2;
    const o = this._osc('sine', 90, t, end);
    o.frequency.setValueAtTime(95, t);
    o.frequency.exponentialRampToValueAtTime(52, t + 0.25);
    const g = this._decayGain(t, peak, 0.32);
    o.connect(g); g.connect(out);
    this._noiseHit(t, peak * 0.5, 0.05, [['lowpass', 700, 0.8]], out, 0.002);
    return end;
  }
  _p_timpani(t, peak, vel, out, midi = 41) {
    const f = hz(Number.isFinite(midi) ? midi : 41);
    const tau = lerp(1.1, 1.7, vel);
    const end = t + tau * 6;
    const amp = this._decayGain(t, peak, tau, 0.003);
    [[1, 1], [1.5, 0.45], [1.98, 0.22]].forEach(([r, l]) => {
      const o = this._osc('sine', f * r, t, end);
      o.frequency.setValueAtTime(f * r * 1.025, t); // la membrana baja de afinación tras el golpe
      o.frequency.setTargetAtTime(f * r, t, 0.08);
      const g = this._gain(0);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(l, t + 0.003);
      g.gain.setTargetAtTime(0, t + 0.004, tau / r);
      o.connect(g); g.connect(amp);
    });
    amp.connect(out);
    this._noiseHit(t, peak * 0.35, 0.03, [['lowpass', 500, 0.8]], out, 0.002);
    return end;
  }
  _p_cymbal(t, peak, vel, out) {
    // Platillo suspendido con baqueta: entrada suave y cola larga
    const tau = 1.3;
    const end = t + 0.05 + tau * 6;
    const amp = this._decayGain(t, peak, tau, 0.04);
    const ns = this._noise(t, end);
    const hp = this._filter('highpass', 3500, 0.7);
    ns.connect(hp); hp.connect(amp);
    this._metal(t, end, amp, 3000);
    amp.connect(out);
    return end;
  }
  _p_crash(t, peak, vel, out) {
    const tau = 0.9;
    const end = t + tau * 7;
    const amp = this._decayGain(t, peak, tau, 0.002);
    const ns = this._noise(t, end);
    const hp = this._filter('highpass', 2500, 0.7);
    ns.connect(hp); hp.connect(amp);
    this._metal(t, end, amp, 2200);
    amp.connect(out);
    return end;
  }
  _p_gong(t, peak, vel, out, midi) {
    const f0 = Number.isFinite(midi) ? hz(midi) : 62;
    const end = t + 12;
    const car = this._osc('sine', f0, t, end);
    const mod = this._osc('sine', f0 * 1.483, t, end);
    const mg = this._gain(0);
    mg.gain.setValueAtTime(f0 * 0.3, t);
    mg.gain.linearRampToValueAtTime(f0 * 2.2, t + 1.2); // el brillo crece tras el golpe
    mg.gain.setTargetAtTime(f0 * 0.5, t + 1.2, 2);
    mod.connect(mg); mg.connect(car.frequency);
    const c2 = this._osc('sine', f0 * 2.76, t, end);
    const g2 = this._gain(0.3);
    c2.connect(g2);
    const amp = this._gain(0);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(peak, t + 0.008);
    amp.gain.setTargetAtTime(peak * 0.7, t + 0.01, 0.3);
    amp.gain.setTargetAtTime(0, t + 0.5, 2.2);
    car.connect(amp); g2.connect(amp); amp.connect(out);
    // Ruido de "lavado" que se hincha
    const ns = this._noise(t, end);
    const bp = this._filter('bandpass', 900, 0.7);
    const gn = this._gain(0);
    gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(peak * 0.25, t + 0.6);
    gn.gain.setTargetAtTime(0, t + 0.6, 1.8);
    ns.connect(bp); bp.connect(gn); gn.connect(out);
    return end;
  }
  _p_riser(t, peak, vel, out) {
    const s = Math.max(this.ctx.currentTime, t - 2);
    if (t - s < 0.05) return t;
    const end = t + 0.4;
    const ns = this._noise(s, end);
    const bp = this._filter('bandpass', 300, 6);
    bp.frequency.setValueAtTime(300, s);
    bp.frequency.exponentialRampToValueAtTime(this._cap(7000), t);
    const g = this._gain(0);
    g.gain.setValueAtTime(0, s);
    g.gain.linearRampToValueAtTime(peak, t);
    g.gain.setTargetAtTime(0, t, 0.05);
    ns.connect(bp); bp.connect(g); g.connect(out);
    return end;
  }

  // Redoble de timbales: tono sostenido modulado por golpes (~16/s) con crescendo
  _rollTimpani(t, dur, from, to, midi) {
    const out = this._pan(this._chan('orchperc'), PPAN.timpani);
    const f = hz(Number.isFinite(midi) ? midi : 41);
    const end = t + dur + 0.6 * 6;
    const lv = PLV.timpani * 0.75;
    const cresc = this._gain(0);
    cresc.gain.setValueAtTime(0, t);
    cresc.gain.linearRampToValueAtTime(lv * vcurve(from), t + 0.03);
    cresc.gain.linearRampToValueAtTime(lv * vcurve(to), t + dur);
    cresc.gain.setTargetAtTime(0, t + dur, 0.6);
    const am = this._gain(0.6);
    const strokes = this._osc('sawtooth', 16 + rnd(0.8), t, end);
    const sd = this._gain(-0.4); // diente invertido: subida brusca y caída = golpe
    strokes.connect(sd); sd.connect(am.gain);
    [[1, 1], [1.5, 0.4], [1.98, 0.2]].forEach(([r, l]) => {
      const o = this._osc('sine', f * r, t, end, rnd(4));
      const g = this._gain(l);
      o.connect(g); g.connect(cresc);
    });
    const ns = this._noise(t, end);
    const lp = this._filter('lowpass', 600, 0.8);
    const gn = this._gain(0.45);
    ns.connect(lp); lp.connect(gn); gn.connect(cresc);
    cresc.connect(am); am.connect(out);
    return t + dur;
  }

  // Swell de platillo: ruido filtrado que crece y se abre
  _rollCymbal(t, dur, from, to) {
    const out = this._pan(this._chan('orchperc'), PPAN.cymbal);
    const end = t + dur + 0.9 * 6;
    const lv = PLV.cymbal * 1.1;
    const amp = this._gain(0);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(lv * vcurve(from), t + 0.05);
    amp.gain.linearRampToValueAtTime(lv * vcurve(to), t + dur);
    amp.gain.setTargetAtTime(0, t + dur, 0.9);
    const ns = this._noise(t, end);
    const hp = this._filter('highpass', 2500, 0.7);
    const bp = this._filter('bandpass', 3000, 0.8);
    bp.frequency.setValueAtTime(3000, t);
    bp.frequency.exponentialRampToValueAtTime(this._cap(9000), t + dur);
    const gb = this._gain(1.6);
    ns.connect(hp); hp.connect(amp); hp.connect(bp); bp.connect(gb); gb.connect(amp);
    this._metal(t, end, amp, 3000);
    amp.connect(out);
    return t + dur;
  }
}

installModern(Orchestra);
