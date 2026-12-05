// Instrumentos y baterías del siglo XX–XXI sintetizados con Web Audio (sin muestras, 0 KB de descarga):
// jazz (ride, escobillas), rock (guitarra con distorsión, bajo eléctrico, batería acústica) y
// electrónica (supersaw, pad con sidechain, pluck con eco, bajo ácido, 808, bombo/caja/clap/hats).
// Se instalan como métodos de Orchestra (play → this['_' + inst], hit → this['_p_' + kind]),
// así funcionan igual en AudioContext, OfflineAudioContext y detrás de SampledOrchestra.

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, k) => a + (b - a) * k;
const rnd = (s) => (Math.random() * 2 - 1) * s;

export const MODERN_INSTRUMENTS = ['supersaw', 'epad', 'synthpluck', 'ebass', 'sub808', 'drive', 'eguitar', 'rhodes', 'jbass'];
export const MODERN_PERC = ['ekick', 'esnare', 'eclap', 'ehat', 'eopen', 'ride', 'brush', 'swish', 'rkick', 'rsnare', 'rhat', 'tabor', 'riser2'];

// Familias (buses) nuevas: la electrónica va casi seca; la banda, con algo de sala
export const MODERN_SEND = { esynth: 0.32, edrums: 0.1, band: 0.28, kit: 0.42 };
export const MODERN_FAMILY = {
  supersaw: 'esynth', epad: 'esynth', synthpluck: 'esynth', ebass: 'bass', sub808: 'bass',
  drive: 'band', eguitar: 'band', rhodes: 'keys', jbass: 'band', edrums: 'edrums', kit: 'kit',
};
export const MODERN_LV = {
  supersaw: 0.05, epad: 0.05, synthpluck: 0.12, ebass: 0.2, sub808: 0.34, drive: 0.075, eguitar: 0.17, rhodes: 0.2, jbass: 0.3,
};
export const MODERN_PLV = {
  ekick: 0.95, esnare: 0.42, eclap: 0.38, ehat: 0.12, eopen: 0.11, ride: 0.12, brush: 0.16, swish: 0.07,
  rkick: 0.85, rsnare: 0.5, rhat: 0.13, tabor: 0.5, riser2: 0.16,
};
export const MODERN_PAN = { supersaw: 0, epad: 0, synthpluck: 0.12, ebass: 0, sub808: 0, drive: -0.32, eguitar: 0.3, rhodes: -0.1, jbass: 0.08 };
export const MODERN_PPAN = { ekick: 0, esnare: 0.04, eclap: -0.04, ehat: 0.28, eopen: 0.3, ride: -0.35, brush: 0.08, swish: 0.1, rkick: 0, rsnare: 0.06, rhat: 0.32, tabor: -0.1, riser2: 0 };
// Canal de cada golpe moderno
export const MODERN_PCHAN = {
  ekick: 'edrums', esnare: 'edrums', eclap: 'edrums', ehat: 'edrums', eopen: 'edrums', riser2: 'edrums',
  ride: 'kit', brush: 'kit', swish: 'kit', rkick: 'kit', rsnare: 'kit', rhat: 'kit', tabor: 'kit',
};

// Sidechain simulado: la ganancia "bombea" con cada negra, como si el bombo la empujara
function pump(g, t, end, beat, depth = 0.6) {
  if (!(beat > 0.15)) return;
  const p = g.gain;
  const first = Math.ceil((t - 1e-4) / beat) * beat; // los tiempos van en la rejilla absoluta
  for (let tb = first; tb < end; tb += beat) {
    p.setValueAtTime(1 - depth, tb);
    p.setTargetAtTime(1, tb + 0.012, beat * 0.2);
  }
}

const METHODS = {
  // ---------- utilidades ----------
  _shaper(k) {
    this._shapers = this._shapers || new Map();
    let s = this._shapers.get(k);
    if (s) return s;
    const n = 2048, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; curve[i] = Math.tanh(k * x) / Math.tanh(k); }
    s = curve; this._shapers.set(k, s);
    return s;
  },
  _ws(k) { const w = this.ctx.createWaveShaper(); w.curve = this._shaper(k); w.oversample = '2x'; return w; },
  // Eco con puntillo (3/16) sincronizado al pulso, compartido por instrumento
  _echo(inst, beat, dest) {
    this._echos = this._echos || new Map();
    const key = inst + ':' + beat.toFixed(3);
    let e = this._echos.get(key);
    if (e) return e;
    const inG = this._gain(1);
    const d = this.ctx.createDelay(2);
    d.delayTime.value = clamp(beat * 0.75, 0.05, 1.9);
    const fb = this._gain(0.38), wet = this._gain(0.32);
    const lp = this._filter('lowpass', 3200, 0.5), hp = this._filter('highpass', 300, 0.5);
    inG.connect(d); d.connect(lp); lp.connect(hp); hp.connect(fb); fb.connect(d); hp.connect(wet); wet.connect(dest);
    e = inG; this._echos.set(key, e);
    return e;
  },

  // ---------- electrónica ----------
  _supersaw({ f, t, dur, vel, peak, out, pump: beat }) {
    const a = 0.012, end = t + dur + 1.4;
    const lp = this._filter('lowpass', f * 2, 0.9);
    const top = this._cap(f * lerp(5, 14, vel) + 1800 * vel);
    lp.frequency.setValueAtTime(this._cap(f * 1.5), t);
    lp.frequency.linearRampToValueAtTime(top, t + 0.06);
    lp.frequency.setTargetAtTime(this._cap(top * 0.55), t + 0.08, 0.6);
    const amp = this._gain(0);
    this._env(amp.gain, t, dur, a, peak, 0.85, 0.4, 0.22);
    const pg = this._gain(1);
    if (beat) pump(pg, t, end, beat, 0.55);
    const L = this._pan(pg, -0.6), R = this._pan(pg, 0.6), C = this._gain(0.7);
    C.connect(pg);
    const det = [-34, -21, -9, 0, 9, 21, 34];
    det.forEach((c, i) => {
      const o = this._osc('sawtooth', f, t, end, c + rnd(2));
      o.connect(i === 3 ? C : (i % 2 ? L : R));
    });
    // octava inferior suave para cuerpo
    const sub = this._osc('sawtooth', f / 2, t, end, 4); const sg = this._gain(0.35); sub.connect(sg); sg.connect(C);
    pg.connect(lp); lp.connect(amp); amp.connect(out);
    return end;
  },
  _epad({ f, t, dur, vel, peak, out, pump: beat }) {
    const end = t + dur + 2.2;
    const lp = this._filter('lowpass', f * 3, 0.7);
    lp.frequency.setValueAtTime(this._cap(f * 1.6 + 300), t);
    lp.frequency.linearRampToValueAtTime(this._cap(f * lerp(3, 7, vel) + 900), t + Math.min(dur, 1.6));
    const amp = this._gain(0);
    this._env(amp.gain, t, dur, Math.min(0.45, dur * 0.3), peak, 0.9, 0.8, 0.55);
    const pg = this._gain(1);
    if (beat) pump(pg, t, end, beat, 0.7);
    const o1 = this._osc('sawtooth', f, t, end, -11), o2 = this._osc('sawtooth', f, t, end, 12);
    const o3 = this._osc('triangle', f / 2, t, end, 3);
    const g3 = this._gain(0.6); o3.connect(g3);
    const L = this._pan(lp, -0.5), R = this._pan(lp, 0.5);
    o1.connect(L); o2.connect(R); g3.connect(lp);
    this._vib([o1, o2], 0.23, 6, t, 0.3, dur);
    lp.connect(amp); amp.connect(pg); pg.connect(out);
    return end;
  },
  _synthpluck({ inst, f, t, dur, vel, peak, out, pump: beat }) {
    const tau = lerp(0.12, 0.32, 1 - vel * 0.5);
    const end = t + Math.min(dur, 0.9) + tau * 6;
    const lp = this._filter('lowpass', f * 8, 2.2);
    lp.frequency.setValueAtTime(this._cap(f * lerp(6, 16, vel) + 1500), t);
    lp.frequency.setTargetAtTime(this._cap(f * 1.4 + 200), t + 0.004, tau * 0.6);
    const amp = this._gain(0);
    amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(peak, t + 0.003);
    amp.gain.setTargetAtTime(0, t + 0.004, tau);
    amp.gain.setTargetAtTime(0, t + dur, 0.06);
    const o1 = this._osc('sawtooth', f, t, end, -6), o2 = this._osc('square', f, t, end, 7);
    const g2 = this._gain(0.5); o2.connect(g2); o1.connect(lp); g2.connect(lp);
    lp.connect(amp); amp.connect(out);
    if (beat) amp.connect(this._echo(inst, beat, out));
    return end;
  },
  _ebass({ f, t, dur, vel, peak, out, accent }) {
    // bajo ácido/analógico: diente de sierra + cuadrada con filtro resonante y subgrave limpio
    const end = t + dur + 0.25;
    const lp = this._filter('lowpass', 400, accent ? 9 : 4);
    const top = this._cap(f * lerp(4, 12, vel) * (accent ? 1.6 : 1) + 200);
    lp.frequency.setValueAtTime(top, t);
    lp.frequency.setTargetAtTime(this._cap(f * 1.6 + 60), t + 0.005, accent ? 0.12 : 0.07);
    const amp = this._gain(0);
    this._env(amp.gain, t, dur, 0.004, peak, 0.7, 0.15, 0.04);
    const o1 = this._osc('sawtooth', f, t, end), o2 = this._osc('square', f, t, end, 5);
    const g2 = this._gain(0.4); o2.connect(g2);
    const ws = this._ws(2.5);
    o1.connect(lp); g2.connect(lp); lp.connect(ws); ws.connect(amp);
    const sub = this._osc('sine', f, t, end); const sg = this._gain(0.9); sub.connect(sg); sg.connect(amp);
    amp.connect(out);
    return end;
  },
  _sub808({ f, t, dur, peak, out }) {
    const end = t + Math.max(0.3, dur) + 0.3;
    const o = this._osc('sine', f, t, end);
    o.frequency.setValueAtTime(f * 2.2, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    const amp = this._gain(0);
    this._env(amp.gain, t, Math.max(0.25, dur), 0.003, peak, 0.6, Math.max(0.3, dur * 0.6), 0.08);
    const ws = this._ws(1.8);
    o.connect(ws); ws.connect(amp); amp.connect(out);
    return end;
  },
  _rhodes({ f, t, dur, vel, reg, peak, out }) {
    // piano eléctrico por FM: portadora + moduladora 1:1 (cuerpo) y "tine" metálico al ataque
    const tau = lerp(1.6, 0.5, reg);
    const end = t + Math.min(dur + 0.4, tau * 5);
    const car = this._osc('sine', f, t, end, rnd(3));
    const mod = this._osc('sine', f, t, end);
    const mg = this._gain(0);
    const idx = f * lerp(0.6, 2.2, vel);
    mg.gain.setValueAtTime(idx, t); mg.gain.setTargetAtTime(idx * 0.15, t + 0.002, 0.25);
    mod.connect(mg); mg.connect(car.frequency);
    const tine = this._osc('sine', f * 7.0, t, t + 0.4);
    const tg = this._gain(0); tg.gain.setValueAtTime(0.18 * vel, t); tg.gain.setTargetAtTime(0, t, 0.05);
    tine.connect(tg);
    const amp = this._gain(0);
    amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(peak, t + 0.004);
    amp.gain.setTargetAtTime(peak * 0.3, t + 0.004, tau);
    amp.gain.setTargetAtTime(0, t + dur, 0.12);
    car.connect(amp); tg.connect(amp); amp.connect(out);
    return end;
  },

  // ---------- banda ----------
  _drive({ f, t, dur, vel, peak, out }) {
    // guitarra eléctrica con distorsión: dos cuerdas casi al unísono -> saturación -> gabinete
    const mute = dur < 0.3; // palm mute en corcheas
    const end = t + dur + (mute ? 0.08 : 0.5);
    const o1 = this._osc('sawtooth', f, t, end, -5), o2 = this._osc('sawtooth', f * 1.002, t, end, 6);
    const pre = this._gain(0); pre.gain.setValueAtTime(0, t); pre.gain.linearRampToValueAtTime(1, t + 0.004);
    pre.gain.setTargetAtTime(mute ? 0.25 : 0.75, t + 0.01, mute ? 0.05 : 1.2);
    pre.gain.setTargetAtTime(0, t + dur, 0.05);
    const hp = this._filter('highpass', 110, 0.7);
    const ws = this._ws(lerp(7, 14, vel));
    const cab1 = this._filter('peaking', 1400, 1, 4), cab2 = this._filter('lowpass', mute ? 1600 : 3900, 0.8), cab3 = this._filter('peaking', 120, 1, 2.5);
    const amp = this._gain(peak);
    o1.connect(pre); o2.connect(pre); pre.connect(hp); hp.connect(ws); ws.connect(cab1); cab1.connect(cab2); cab2.connect(cab3); cab3.connect(amp); amp.connect(out);
    return end;
  },
  _eguitar({ f, t, dur, vel, reg, peak, out }) {
    // guitarra eléctrica limpia: cuerda pulsada (espectro de cuerda) con chorus leve
    const tau = lerp(1.4, 0.45, reg);
    const end = t + Math.min(dur + 0.3, tau * 5);
    const lp = this._filter('lowpass', 3000, 0.7);
    lp.frequency.setValueAtTime(this._cap(f * lerp(5, 10, vel) + 1200), t);
    lp.frequency.setTargetAtTime(this._cap(f * 2 + 400), t + 0.005, tau * 0.5);
    const amp = this._gain(0);
    amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(peak, t + 0.003);
    amp.gain.setTargetAtTime(0, t + 0.004, tau);
    amp.gain.setTargetAtTime(0, t + dur, 0.08);
    const o1 = this._osc(this._wave('guitar'), f, t, end, -4), o2 = this._osc(this._wave('guitar'), f, t, end, 5);
    const L = this._pan(lp, -0.35), R = this._pan(lp, 0.35);
    o1.connect(L); o2.connect(R);
    this._vib([o2], 0.8, 5, t, 0.01, dur);
    lp.connect(amp); amp.connect(out);
    return end;
  },
  _jbass({ f, t, dur, vel, peak, out }) {
    // bajo eléctrico con púa / contrabajo de jazz pulsado: fundamental redonda + ataque de cuerda
    const end = t + dur + 0.2;
    const lp = this._filter('lowpass', 900, 0.8);
    lp.frequency.setValueAtTime(this._cap(f * 8 + 400 * vel), t);
    lp.frequency.setTargetAtTime(this._cap(f * 2.5 + 120), t + 0.004, 0.09);
    const amp = this._gain(0);
    amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(peak, t + 0.004);
    amp.gain.setTargetAtTime(peak * 0.45, t + 0.01, 0.35);
    amp.gain.setTargetAtTime(0, t + dur, 0.05);
    const o1 = this._osc(this._wave('bass'), f, t, end), o2 = this._osc('sine', f, t, end);
    const g2 = this._gain(0.8); o2.connect(g2);
    o1.connect(lp); g2.connect(amp); lp.connect(amp); amp.connect(out);
    return end;
  },

  // ---------- baterías ----------
  _p_ekick(t, peak, vel, out) {
    const end = t + 0.6;
    const o = this._osc('sine', 50, t, end);
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.09);
    const a = this._gain(0); a.gain.setValueAtTime(peak, t); a.gain.setTargetAtTime(0, t + 0.02, 0.12);
    const ws = this._ws(2); o.connect(ws); ws.connect(a); a.connect(out);
    const n = this._noise(t, t + 0.02); const hp = this._filter('highpass', 3000, 0.7); const ng = this._gain(peak * 0.25);
    ng.gain.setTargetAtTime(0, t, 0.004); n.connect(hp); hp.connect(ng); ng.connect(out);
    return end;
  },
  _p_rkick(t, peak, vel, out) {
    const end = t + 0.5;
    const o = this._osc('sine', 55, t, end);
    o.frequency.setValueAtTime(115, t); o.frequency.exponentialRampToValueAtTime(52, t + 0.06);
    const a = this._gain(0); a.gain.setValueAtTime(peak, t); a.gain.setTargetAtTime(0, t + 0.01, 0.09);
    o.connect(a); a.connect(out);
    const n = this._noise(t, t + 0.05); const bp = this._filter('bandpass', 2600, 1.2); const ng = this._gain(peak * 0.3 * vel);
    ng.gain.setTargetAtTime(0, t, 0.008); n.connect(bp); bp.connect(ng); ng.connect(out);
    const thud = this._noise(t, t + 0.15); const lp = this._filter('lowpass', 180, 0.7); const tg = this._gain(peak * 0.5);
    tg.gain.setTargetAtTime(0, t, 0.04); thud.connect(lp); lp.connect(tg); tg.connect(out);
    return end;
  },
  _snareCore(t, peak, vel, out, { tone = 190, nTau = 0.14, bpF = 3800, body = 0.6 }) {
    const end = t + nTau * 6;
    const o = this._osc('triangle', tone, t, t + 0.3); o.frequency.setValueAtTime(tone * 1.5, t); o.frequency.exponentialRampToValueAtTime(tone, t + 0.03);
    const og = this._gain(0); og.gain.setValueAtTime(peak * body, t); og.gain.setTargetAtTime(0, t, 0.05);
    o.connect(og); og.connect(out);
    const n = this._noise(t, end); const bp = this._filter('bandpass', bpF, 0.6); const hp = this._filter('highpass', 900, 0.7);
    const ng = this._gain(0); ng.gain.setValueAtTime(peak, t); ng.gain.setTargetAtTime(0, t + 0.005, nTau);
    n.connect(hp); hp.connect(bp); bp.connect(ng); ng.connect(out);
    return end;
  },
  _p_esnare(t, peak, vel, out) { return this._snareCore(t, peak, vel, out, { tone: 200, nTau: 0.09, bpF: 4500, body: 0.7 }); },
  _p_rsnare(t, peak, vel, out) { return this._snareCore(t, peak, vel, out, { tone: 175, nTau: 0.16, bpF: 3200, body: 0.55 + 0.2 * vel }); },
  _p_eclap(t, peak, vel, out) {
    const end = t + 0.4;
    const n = this._noise(t, end); const bp = this._filter('bandpass', 1300, 1.1); const hp = this._filter('highpass', 700, 0.7);
    const g = this._gain(0);
    [0, 0.011, 0.022].forEach((o) => { g.gain.setValueAtTime(peak, t + o); g.gain.setTargetAtTime(0, t + o + 0.001, 0.004); });
    g.gain.setValueAtTime(peak * 0.9, t + 0.031); g.gain.setTargetAtTime(0, t + 0.032, 0.07);
    n.connect(hp); hp.connect(bp); bp.connect(g); g.connect(out);
    return end;
  },
  _hatCore(t, peak, out, tau, hpF = 7500) {
    const end = t + tau * 7;
    const n = this._noise(t, end); const hp = this._filter('highpass', hpF, 0.8); const pk = this._filter('peaking', 10000, 1.5, 6);
    const g = this._gain(0); g.gain.setValueAtTime(peak, t); g.gain.setTargetAtTime(0, t + 0.002, tau);
    n.connect(hp); hp.connect(pk); pk.connect(g); g.connect(out);
    // brillo metálico: dos cuadradas inarmónicas
    [317, 465].forEach((fr) => { const o = this._osc('square', fr * 1.0, t, end); const ob = this._filter('highpass', 6500, 0.9); const og = this._gain(0); og.gain.setValueAtTime(peak * 0.35, t); og.gain.setTargetAtTime(0, t + 0.002, tau); o.connect(ob); ob.connect(og); og.connect(out); });
    return end;
  },
  _p_ehat(t, peak, vel, out) { return this._hatCore(t, peak, out, 0.022); },
  _p_eopen(t, peak, vel, out) { return this._hatCore(t, peak, out, 0.14); },
  _p_rhat(t, peak, vel, out) { return this._hatCore(t, peak, out, 0.035, 6000); },
  _p_ride(t, peak, vel, out) {
    const end = t + 2;
    const n = this._noise(t, end); const hp = this._filter('highpass', 4800, 0.7); const bp = this._filter('peaking', 7500, 1, 5);
    const g = this._gain(0); g.gain.setValueAtTime(peak, t); g.gain.setTargetAtTime(peak * 0.25, t + 0.005, 0.05); g.gain.setTargetAtTime(0, t + 0.06, 0.55);
    n.connect(hp); hp.connect(bp); bp.connect(g); g.connect(out);
    // campana ("ping")
    [2960, 4220, 5470].forEach((fr, i) => { const o = this._osc('sine', fr + rnd(15), t, end); const og = this._gain(0); og.gain.setValueAtTime(peak * (0.22 - i * 0.05), t); og.gain.setTargetAtTime(0, t + 0.003, 0.35); o.connect(og); og.connect(out); });
    return end;
  },
  _p_brush(t, peak, vel, out) {
    const end = t + 0.3;
    const n = this._noise(t, end); const bp = this._filter('bandpass', 3200, 0.6);
    const g = this._gain(0); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.006); g.gain.setTargetAtTime(0, t + 0.008, 0.045);
    n.connect(bp); bp.connect(g); g.connect(out);
    return end;
  },
  _p_swish(t, peak, vel, out, midi) {
    // escobilla que gira sobre el parche (dura ~2 tiempos; midi lleva la duración en décimas)
    const d = Number.isFinite(midi) ? midi / 10 : 0.9;
    const end = t + d + 0.2;
    const n = this._noise(t, end); const bp = this._filter('bandpass', 2200, 0.8);
    bp.frequency.setValueAtTime(1800, t); bp.frequency.linearRampToValueAtTime(3600, t + d * 0.6); bp.frequency.linearRampToValueAtTime(2400, t + d);
    const g = this._gain(0); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + d * 0.45); g.gain.linearRampToValueAtTime(0, t + d);
    n.connect(bp); bp.connect(g); g.connect(out);
    return end;
  },
  _p_tabor(t, peak, vel, out) {
    // tamboril medieval (parche de cuero): tono grave corto + chasquido del bordón
    const end = t + 0.5;
    const o = this._osc('sine', 130, t, end); o.frequency.setValueAtTime(175, t); o.frequency.exponentialRampToValueAtTime(125, t + 0.05);
    const og = this._gain(0); og.gain.setValueAtTime(peak, t); og.gain.setTargetAtTime(0, t + 0.004, 0.1);
    o.connect(og); og.connect(out);
    const n = this._noise(t, t + 0.2); const bp = this._filter('bandpass', 900, 0.9); const ng = this._gain(0);
    ng.gain.setValueAtTime(peak * 0.5, t); ng.gain.setTargetAtTime(0, t + 0.002, 0.04);
    n.connect(bp); bp.connect(ng); ng.connect(out);
    return end;
  },
  _p_riser2(t, peak, vel, out, midi) {
    // subida de ruido filtrado antes del "drop" (midi = duración en décimas de segundo)
    const d = Number.isFinite(midi) ? midi / 10 : 2;
    const st = Math.max(this.ctx.currentTime, t - d);
    const n = this._noise(st, t + 0.05); const bp = this._filter('bandpass', 400, 2);
    bp.frequency.setValueAtTime(400, st); bp.frequency.exponentialRampToValueAtTime(9000, t);
    const g = this._gain(0); g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(peak, t - 0.01); g.gain.linearRampToValueAtTime(0, t + 0.04);
    n.connect(bp); bp.connect(g); g.connect(out);
    return t + 0.05;
  },
};

/** Instala los métodos modernos en la clase Orchestra. */
export function installModern(Cls) {
  for (const [k, fn] of Object.entries(METHODS)) {
    if (Cls.prototype[k] && Cls.prototype[k] !== fn) throw new Error(`modern.js: ${k} ya existe en ${Cls.name}`);
    Cls.prototype[k] = fn;
  }
}
