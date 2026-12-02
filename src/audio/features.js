// Análisis musical: FFT, croma, tonalidad, tempo y emoción (valencia/activación).
import { detectPitch } from './pitch.js';

export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr; cr = ncr;
      }
    }
  }
}

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// Perfiles de Krumhansl-Kessler
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function corr(a, b) {
  const ma = a.reduce((s, x) => s + x, 0) / a.length;
  const mb = b.reduce((s, x) => s + x, 0) / b.length;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < a.length; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return num / Math.sqrt(da * db || 1);
}

export function estimateKey(chroma) {
  let best = { score: -Infinity, tonic: 0, mode: 'major' };
  for (let t = 0; t < 12; t++) {
    const rot = chroma.map((_, i) => chroma[(i + t) % 12]);
    const sM = corr(rot, MAJOR), sm = corr(rot, MINOR);
    if (sM > best.score) best = { score: sM, tonic: t, mode: 'major' };
    if (sm > best.score) best = { score: sm, tonic: t, mode: 'minor' };
  }
  return { ...best, name: `${NOTE_NAMES[best.tonic]} ${best.mode === 'major' ? 'mayor' : 'menor'}` };
}

/** Mapea bins de un espectro de magnitud a 12 clases de altura. */
export function chromaFromSpectrum(mag, sampleRate, fftSize, out = new Float32Array(12)) {
  out.fill(0);
  const binHz = sampleRate / fftSize;
  // Solo picos espectrales, con interpolación parabólica de la frecuencia: evita que la
  // fuga de la ventana reparta energía entre semitonos vecinos.
  for (let k = 2; k < mag.length - 1; k++) {
    const b = mag[k];
    if (b <= mag[k - 1] || b < mag[k + 1]) continue;
    const la = Math.log(mag[k - 1] + 1e-9), lb = Math.log(b + 1e-9), lc = Math.log(mag[k + 1] + 1e-9);
    const den = la - 2 * lb + lc;
    const delta = den ? Math.max(-0.5, Math.min(0.5, (0.5 * (la - lc)) / den)) : 0;
    const f = (k + delta) * binHz;
    // Por debajo de ~100 Hz la resolución de la FFT mezcla semitonos vecinos
    if (f < 100 || f > 4200) continue;
    const midi = 69 + 12 * Math.log2(f / 440);
    const pc = ((Math.round(midi) % 12) + 12) % 12;
    out[pc] += b * b;
  }
  let max = 0;
  for (let i = 0; i < 12; i++) if (out[i] > max) max = out[i];
  for (let i = 0; i < 12; i++) out[i] /= max || 1;
  return out;
}

export function spectralCentroid(mag, sampleRate, fftSize) {
  let num = 0, den = 0;
  const binHz = sampleRate / fftSize;
  for (let k = 1; k < mag.length; k++) { num += k * binHz * mag[k]; den += mag[k]; }
  return den ? num / den : 0;
}

/**
 * Análisis completo offline de un AudioBuffer: resumen que se envía a la IA
 * y curvas que guían la pintura.
 */
export function analyzeBuffer(buffer) {
  const sr = buffer.sampleRate;
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : ch0;
  const N = 2048;
  const hop = Math.max(N / 2, Math.floor(buffer.length / 900)); // ~900 ventanas máx
  const win = new Float32Array(N).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
  const re = new Float32Array(N), im = new Float32Array(N);
  const mag = new Float32Array(N / 2);
  const prevMag = new Float32Array(N / 2);
  const chromaSum = new Float32Array(12);
  const chroma = new Float32Array(12);
  const frames = [];
  for (let start = 0; start + N < buffer.length; start += hop) {
    let rms = 0;
    for (let i = 0; i < N; i++) {
      const s = (ch0[start + i] + ch1[start + i]) * 0.5;
      re[i] = s * win[i]; im[i] = 0; rms += s * s;
    }
    rms = Math.sqrt(rms / N);
    fft(re, im);
    let flux = 0;
    for (let k = 0; k < N / 2; k++) {
      mag[k] = Math.hypot(re[k], im[k]);
      const d = mag[k] - prevMag[k];
      if (d > 0 && frames.length) flux += d; // el primer frame no tiene referencia
      prevMag[k] = mag[k];
    }
    chromaFromSpectrum(mag, sr, N, chroma);
    for (let i = 0; i < 12; i++) chromaSum[i] += chroma[i] * rms;
    frames.push({ t: start / sr, rms, centroid: spectralCentroid(mag, sr, N), flux });
  }
  if (!frames.length) throw new Error('El audio es demasiado corto para analizarlo.');
  const key = estimateKey(Array.from(chromaSum));
  const maxRms = Math.max(...frames.map((f) => f.rms)) || 1;
  const maxFlux = Math.max(...frames.map((f) => f.flux)) || 1;
  frames.forEach((f) => { f.energy = f.rms / maxRms; f.onset = f.flux / maxFlux; });

  const tempo = estimateTempo(...onsetEnvelope(ch0, ch1, sr));
  const curve = (prop, n = 16) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = Math.floor((i / n) * frames.length);
      const b = Math.max(a + 1, Math.floor(((i + 1) / n) * frames.length));
      const seg = frames.slice(a, b);
      out.push(+(seg.reduce((s, f) => s + f[prop], 0) / seg.length).toFixed(2));
    }
    return out;
  };
  const energyCurve = curve('energy');
  const brightnessCurve = curve('centroid').map((c) => +Math.min(1, c / 4000).toFixed(2));
  const meanEnergy = frames.reduce((s, f) => s + f.energy, 0) / frames.length;
  const meanBright = brightnessCurve.reduce((s, x) => s + x, 0) / brightnessCurve.length;
  const dynamicRange = Math.max(...energyCurve) - Math.min(...energyCurve);
  const emotion = estimateEmotion({ mode: key.mode, tempo, meanEnergy, meanBright });
  const dominantNotes = Array.from(chromaSum)
    .map((v, i) => [NOTE_NAMES[i], v])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map((x) => x[0]);

  return {
    duration: +buffer.duration.toFixed(1),
    key: key.name, tonic: key.tonic, mode: key.mode,
    tempo, meanEnergy: +meanEnergy.toFixed(2), meanBrightness: +meanBright.toFixed(2),
    dynamicRange: +dynamicRange.toFixed(2),
    energyCurve, brightnessCurve, dominantNotes, emotion,
  };
}

/**
 * Envolvente de onsets con salto fijo (~11.6 ms a 44.1 kHz): subida positiva de la
 * log-energía por bloque. Es barata y su resolución temporal no depende de la duración.
 */
function onsetEnvelope(ch0, ch1, sr) {
  const hop = 512;
  const maxFrames = Math.floor((sr * 120) / hop); // basta con 2 minutos para el tempo
  const n = Math.min(maxFrames, Math.floor(ch0.length / hop));
  const env = new Float32Array(n);
  let prev = 0;
  for (let f = 0; f < n; f++) {
    let e = 0;
    for (let i = f * hop, end = i + hop; i < end; i++) { const s = (ch0[i] + ch1[i]) * 0.5; e += s * s; }
    const le = Math.log(1e-6 + e);
    env[f] = f ? Math.max(0, le - prev) : 0;
    prev = le;
  }
  return [Array.from(env), hop / sr];
}

function estimateTempo(onsets, dt) {
  // Autocorrelación del envolvente de onsets entre 60 y 180 BPM
  const mean = onsets.reduce((s, x) => s + x, 0) / onsets.length;
  const x = onsets.map((v) => v - mean);
  let best = { bpm: 90, score: -Infinity };
  for (let bpm = 60; bpm <= 180; bpm += 1) {
    const lag = Math.round(60 / bpm / dt);
    if (lag < 1 || lag >= x.length / 2) continue;
    let s = 0;
    for (let i = 0; i + lag < x.length; i++) s += x[i] * x[i + lag];
    s /= x.length - lag;
    // Preferencia perceptual por tempos cercanos a 110 BPM (evita elegir mitades/dobles)
    s *= Math.exp(-0.5 * (Math.log2(bpm / 110) / 0.7) ** 2);
    if (s > best.score) best = { bpm, score: s };
  }
  return best.bpm;
}

/** Modelo circumplejo simple: valencia (triste↔alegre) y activación (calma↔energía). */
export function estimateEmotion({ mode, tempo, meanEnergy, meanBright }) {
  const clamp = (v) => Math.max(-1, Math.min(1, v));
  const valence = clamp((mode === 'major' ? 0.35 : -0.35) + (meanBright - 0.35) * 1.2 + (tempo - 100) / 200);
  const arousal = clamp((meanEnergy - 0.4) * 1.6 + (tempo - 100) / 120);
  let label;
  if (valence >= 0 && arousal >= 0) label = 'euforia luminosa';
  else if (valence >= 0) label = 'serenidad';
  else if (arousal >= 0) label = 'tensión dramática';
  else label = 'melancolía';
  return { valence: +valence.toFixed(2), arousal: +arousal.toFixed(2), label };
}

/**
 * Analizador en tiempo real para la pintura en vivo.
 * read() (≈60 veces/s) devuelve: energy, bass, mid, treble, centroid, onset, pitchClass
 * y además chroma (copia), pitch (nota cantada estable), bpm, beat y db.
 */
export class LiveAnalyzer {
  constructor(ctx, source) {
    this.ctx = ctx;
    this.source = source;
    this.node = ctx.createAnalyser();
    this.node.fftSize = 2048;
    this.node.smoothingTimeConstant = 0.6;
    source.connect(this.node);
    this.freq = new Float32Array(this.node.frequencyBinCount);
    this.time = new Float32Array(this.node.fftSize);
    this.mag = new Float32Array(this.node.frequencyBinCount);
    this.prev = new Float32Array(this.node.frequencyBinCount);
    this.chroma = new Float32Array(12);
    this.fluxAvg = 0.01;
    this.peak = 0.05;
    // Altura: historial para la mediana y nota estable con histéresis
    this.pitchHist = [];
    this.stableNote = null;
    this.candNote = null;
    this.candCount = 0;
    this.pitchMiss = 0;
    this.lastPitch = null;
    // Tempo: envolvente de novedad en una rejilla fija de 50 Hz, ventana de 8 s
    this.envDt = 0.02;
    this.envLen = 400;
    this.env = new Float32Array(this.envLen);
    this.envPos = 0; // índice absoluto del próximo bin
    this.envT0 = null;
    this.binMax = 0;
    this.bpm = 0;
    this.bpmCand = 0;
    this.bpmZero = 0;
    this.lastTempoAt = 0;
    this.nextBeat = Infinity;
    this.lastBeat = -Infinity;
    this.beatPeriod = 0;
  }

  /** Desconecta el analizador de la fuente (la fuente la gestiona quien la creó). */
  disconnect() {
    try { this.source.disconnect(this.node); } catch { /* ya desconectado */ }
    try { this.node.disconnect(); } catch { /* idem */ }
  }

  read() {
    const n = this.node;
    const sr = this.ctx.sampleRate;
    n.getFloatFrequencyData(this.freq);
    n.getFloatTimeDomainData(this.time);
    let rms = 0;
    for (const s of this.time) rms += s * s;
    rms = Math.sqrt(rms / this.time.length);
    this.peak = Math.max(rms, this.peak * 0.999, 0.01);
    let flux = 0, bass = 0, mid = 0, treble = 0, maxMag = 0;
    const binHz = sr / n.fftSize;
    for (let k = 0; k < this.freq.length; k++) {
      const m = Number.isFinite(this.freq[k]) ? Math.pow(10, this.freq[k] / 20) : 0;
      this.mag[k] = m;
      if (m > maxMag) maxMag = m;
      const d = m - this.prev[k];
      if (d > 0) flux += d;
      const f = k * binHz;
      if (f < 250) bass += m; else if (f < 2000) mid += m; else treble += m;
      this.prev[k] = m;
    }
    const total = bass + mid + treble || 1;
    const onset = flux > this.fluxAvg * 1.8 && flux > 0.02;
    const fluxRef = this.fluxAvg;
    this.fluxAvg = this.fluxAvg * 0.95 + flux * 0.05;
    chromaFromSpectrum(this.mag, sr, n.fftSize, this.chroma);
    let pc = 0;
    for (let i = 1; i < 12; i++) if (this.chroma[i] > this.chroma[pc]) pc = i;
    const energy = Math.min(1, rms / this.peak);
    const db = rms > 1e-5 ? Math.max(-100, Math.min(0, 20 * Math.log10(rms))) : -100;

    const pitch = this._pitch(maxMag, binHz);
    const now = this.ctx.currentTime;
    const strong = onset && energy > 0.45 && db > -50;
    const beat = this._tempo(now, Math.max(0, flux - fluxRef), db, strong);

    return {
      energy,
      bass: bass / total, mid: mid / total, treble: treble / total,
      centroid: spectralCentroid(this.mag, sr, n.fftSize),
      onset, pitchClass: pc,
      chroma: Float32Array.from(this.chroma),
      pitch, bpm: this.bpm, beat, db,
    };
  }

  /** Altura con mediana de 5 lecturas e histéresis de nota. */
  _pitch(maxMag, binHz) {
    let raw = detectPitch(this.time, this.ctx.sampleRate);
    // Fundamental ausente en el espectro → probablemente un acorde (el YIN halla el "bajo común")
    if (raw && maxMag > 0) {
      const k = Math.round(raw.hz / binHz);
      let fm = 0;
      for (let j = Math.max(1, k - 2); j <= Math.min(this.mag.length - 1, k + 2); j++) fm = Math.max(fm, this.mag[j]);
      if (fm < maxMag * 0.05) raw = null;
    }
    const h = this.pitchHist;
    h.push(raw && raw.clarity >= 0.75 ? raw : null);
    if (h.length > 5) h.shift();
    const valid = h.filter(Boolean);
    if (valid.length < 3) {
      if (++this.pitchMiss > 8) { this.stableNote = null; this.candCount = 0; }
      return null;
    }
    this.pitchMiss = 0;
    const med = (arr) => { const s = arr.slice().sort((a, b) => a - b); return s[s.length >> 1]; };
    const midi = med(valid.map((p) => p.midi));
    const clarity = med(valid.map((p) => p.clarity));
    const near = Math.round(midi);
    if (this.stableNote === null) {
      this.stableNote = near;
    } else if (Math.abs(midi - this.stableNote) > 0.7) {
      // Cambiar de nota solo si la nueva se mantiene unos fotogramas (no saltar por vibrato o glissando breve)
      if (this.candNote === near) this.candCount++;
      else { this.candNote = near; this.candCount = 1; }
      if (this.candCount >= 3) { this.stableNote = near; this.candCount = 0; }
    } else {
      this.candCount = 0;
    }
    const note = this.stableNote;
    return {
      hz: 440 * Math.pow(2, (midi - 69) / 12),
      midi,
      clarity,
      note,
      cents: Math.max(-50, Math.min(50, Math.round((midi - note) * 100))),
    };
  }

  /** Tempo por autocorrelación de la envolvente de novedad (8 s) + fase para marcar el pulso. */
  _tempo(now, novelty, db, strongOnset) {
    const dt = this.envDt, L = this.envLen;
    if (this.envT0 === null) this.envT0 = now;
    const v = db > -60 ? Math.log1p(novelty * 20) : 0;
    let idx = Math.floor((now - this.envT0) / dt);
    if (idx < this.envPos - 1) { // reloj que retrocede o se reinicia
      this.envT0 = now; idx = 0; this.envPos = 0; this.env.fill(0);
    }
    // Rellenar los bins vencidos (máximo de la novedad caída en cada bin)
    if (idx >= this.envPos) {
      if (idx - this.envPos > L) { this.env.fill(0); this.envPos = idx - L; }
      while (this.envPos < idx) { this.env[this.envPos % L] = this.binMax; this.binMax = 0; this.envPos++; }
    }
    this.binMax = Math.max(this.binMax, v);

    if (now - this.lastTempoAt > 0.5 && this.envPos >= 4 / dt) {
      this.lastTempoAt = now;
      this._estimateTempo(now);
    }

    if (this.bpm > 0) {
      if (now >= this.nextBeat) {
        // Si nos quedamos muy atrás (pestaña en segundo plano), realinear sin disparar ráfagas
        while (now - this.nextBeat > this.beatPeriod) this.nextBeat += this.beatPeriod;
        this.lastBeat = this.nextBeat;
        this.nextBeat += this.beatPeriod;
        return true;
      }
      return false;
    }
    if (strongOnset && now - this.lastBeat > 0.25) { this.lastBeat = now; return true; }
    return false;
  }

  _estimateTempo(now) {
    const dt = this.envDt, L = this.envLen;
    const count = Math.min(L, this.envPos);
    const x = new Float32Array(count);
    let mean = 0;
    for (let i = 0; i < count; i++) { x[i] = this.env[(this.envPos - count + i) % L]; mean += x[i]; }
    mean /= count;
    let e0 = 0;
    for (let i = 0; i < count; i++) { x[i] -= mean; e0 += x[i] * x[i]; }
    if (e0 < 1e-3 || mean < 0.02) { this._setBpm(0); return; }
    const ac = (lag) => {
      let s = 0;
      for (let i = 0; i + lag < count; i++) s += x[i] * x[i + lag];
      return s / (count - lag);
    };
    const minLag = Math.floor(60 / 180 / dt), maxLag = Math.ceil(60 / 60 / dt);
    const raw = new Float32Array(2 * maxLag + 2);
    for (let l = minLag - 1; l <= Math.min(2 * maxLag + 1, count - 1); l++) raw[l] = ac(l);
    const var0 = e0 / count;
    let best = -1, bestScore = -Infinity;
    for (let l = minLag; l <= maxLag; l++) {
      // Refuerzo con el doble del periodo (compás) y preferencia perceptual cerca de 110 BPM
      const s = raw[l] + 0.5 * raw[Math.min(2 * l, raw.length - 1)];
      const bpm = 60 / (l * dt);
      const w = Math.exp(-0.5 * (Math.log2(bpm / 110) / 0.8) ** 2);
      if (s * w > bestScore) { bestScore = s * w; best = l; }
    }
    if (best < 0 || raw[best] / var0 < 0.12) { this._setBpm(0); return; }
    // Interpolación parabólica del pico
    const a = raw[best - 1], b = raw[best], c = raw[best + 1];
    const den = a - 2 * b + c;
    const lag = best + (den < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den)) : 0);
    const bpm = Math.max(60, Math.min(180, 60 / (lag * dt)));
    this._setBpm(bpm);
    if (!this.bpm) return;

    // Fase: desplazamiento que maximiza la novedad en los pulsos de los últimos segundos
    const P = 60 / this.bpm / dt;
    let bestPh = 0, bestSum = -Infinity;
    for (let ph = 0; ph < P; ph++) {
      let s = 0;
      for (let k = 0; ; k++) {
        const pos = count - 1 - ph - k * P;
        if (pos < 0) break;
        const i = Math.round(pos);
        s += x[i] / (1 + 0.15 * k); // más peso a lo reciente
      }
      if (s > bestSum) { bestSum = s; bestPh = ph; }
    }
    const period = 60 / this.bpm;
    const binEnd = this.envT0 + this.envPos * dt; // fin del último bin cerrado
    let next = binEnd - (bestPh + 0.5) * dt;
    while (next <= now) next += period;
    const expected = this.lastBeat + period;
    if (now - this.lastBeat < period * 2) {
      // Ya hay pulso en marcha: corregir la fase con suavidad (sin saltarse ni duplicar pulsos)
      let diff = (next - expected) % period;
      if (diff > period / 2) diff -= period;
      if (diff < -period / 2) diff += period;
      next = expected + 0.35 * diff;
    }
    this.beatPeriod = period;
    this.nextBeat = next;
  }

  _setBpm(bpm) {
    if (!bpm) {
      // Pocas estimaciones sin pulso seguidas (≈2 s) bastan para soltar el tempo
      if (++this.bpmZero > 3) { this.bpm = 0; this.nextBeat = Infinity; this.bpmCand = 0; }
      return;
    }
    this.bpmZero = 0;
    if (this.bpm && Math.abs(bpm - this.bpm) / this.bpm < 0.05) {
      this.bpm = this.bpm * 0.7 + bpm * 0.3;
      this.bpmCand = 0;
      return;
    }
    // Primer tempo o cambio de tempo: exigir dos estimaciones coherentes seguidas
    if (this.bpmCand && Math.abs(bpm - this.bpmCand) / this.bpmCand < 0.05) {
      this.bpm = (bpm + this.bpmCand) / 2;
      this.bpmCand = 0;
    } else {
      this.bpmCand = bpm;
    }
  }
}
