// Análisis musical: FFT, croma, tonalidad, tempo y emoción (valencia/activación).
import { detectPitch } from './pitch.js';
import { classifyGenre } from './genre.js';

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
 * Planitud espectral (Wiener): media geométrica / media aritmética del espectro de magnitud
 * en 40 Hz–16 kHz. 0 = tonal (picos), 1 = ruido blanco. Se usa la magnitud (no la potencia):
 * es la escala en la que se calibraron los rangos de genre.js (música ≈ 0.03–0.55).
 */
export function spectralFlatness(mag, sampleRate, fftSize) {
  const binHz = sampleRate / fftSize;
  const k0 = Math.max(1, Math.ceil(40 / binHz)), k1 = Math.min(mag.length - 1, Math.floor(16000 / binHz));
  let logSum = 0, sum = 0, n = 0;
  for (let k = k0; k <= k1; k++) { const e = mag[k]; logSum += Math.log(e + 1e-9); sum += e; n++; }
  if (!n || sum < 1e-7) return 0;
  return clamp01(Math.exp(logSum / n) / (sum / n));
}

/**
 * Proporción de energía (m²) en el subgrave 20–120 Hz respecto de 20 Hz–Nyquist.
 * Sumar energía (y no magnitud) hace que cada octava pese lo que suena, sin el sesgo hacia
 * los agudos de sumar magnitudes en bins lineales.
 */
export function subBassRatio(mag, sampleRate, fftSize) {
  const binHz = sampleRate / fftSize;
  let sub = 0, tot = 0;
  for (let k = 1; k < mag.length; k++) {
    const f = k * binHz;
    if (f < 20) continue;
    const e = mag[k] * mag[k];
    tot += e;
    if (f < 120) sub += e;
  }
  return tot > 1e-12 ? sub / tot : 0;
}

const PL_MAX = 0.1806; // máximo de e^{-3.5x} − e^{-5.75x} (en x ≈ 0.22)
/**
 * Aspereza sensorial de Plomp–Levelt (modelo de Sethares) sobre los picos dados.
 * s = 0.24/(0.021·min(fi,fj)+19); R = Σ ai·aj·(e^{−3.5 sΔ} − e^{−5.75 sΔ}) / Σai², llevado a 0..1.
 */
export function plompRoughness(freqs, amps) {
  let r = 0, a2 = 0;
  for (let i = 0; i < freqs.length; i++) {
    a2 += amps[i] * amps[i];
    for (let j = i + 1; j < freqs.length; j++) {
      const s = 0.24 / (0.021 * Math.min(freqs[i], freqs[j]) + 19);
      const x = s * Math.abs(freqs[j] - freqs[i]);
      r += amps[i] * amps[j] * (Math.exp(-3.5 * x) - Math.exp(-5.75 * x));
    }
  }
  if (a2 < 1e-12) return 0;
  return clamp01(1 - Math.exp((-1.5 * (r / a2)) / PL_MAX));
}

/** Los `n` picos espectrales mayores (50 Hz–5 kHz, > −30 dB del máximo) y su aspereza. */
export function spectralRoughness(mag, sampleRate, fftSize, n = 8) {
  const binHz = sampleRate / fftSize;
  const k0 = Math.max(2, Math.ceil(50 / binHz)), k1 = Math.min(mag.length - 2, Math.floor(5000 / binHz));
  let max = 0;
  for (let k = k0; k <= k1; k++) if (mag[k] > max) max = mag[k];
  if (max <= 0) return 0;
  const thr = max * 0.03;
  const fs = [], as = [];
  for (let k = k0; k <= k1; k++) {
    const m = mag[k];
    if (m < thr || m <= mag[k - 1] || m < mag[k + 1]) continue;
    if (as.length < n) { fs.push(k * binHz); as.push(m); continue; }
    let lo = 0;
    for (let i = 1; i < n; i++) if (as[i] < as[lo]) lo = i;
    if (m > as[lo]) { fs[lo] = k * binHz; as[lo] = m; }
  }
  return plompRoughness(fs, as);
}

/** Percentil p (0..1) de un arreglo (no lo modifica). */
function percentile(arr, p) {
  if (!arr.length) return 0;
  const s = Array.from(arr).sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))];
}
function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

/** Claridad del pulso: pico de la autocorrelación normalizada de una envolvente (lags de 60–180 BPM). */
function pulseFromEnvelope(x, dt) {
  const n = x.length;
  let mean = 0;
  for (let i = 0; i < n; i++) mean += x[i];
  mean /= n || 1;
  let e0 = 0;
  for (let i = 0; i < n; i++) e0 += (x[i] - mean) ** 2;
  if (e0 < 1e-9) return 0;
  const var0 = e0 / n;
  let best = 0;
  const minLag = Math.max(1, Math.floor(60 / 180 / dt)), maxLag = Math.min(n - 2, Math.ceil(60 / 60 / dt));
  for (let l = minLag; l <= maxLag; l++) {
    let s = 0;
    for (let i = 0; i + l < n; i++) s += (x[i] - mean) * (x[i + l] - mean);
    best = Math.max(best, s / (n - l) / var0);
  }
  return pulseMap(best);
}
/** Autocorrelación normalizada (≈0.1 sin pulso, ≈0.8 con un bombo regular) → escala 0..1. */
const pulseMap = (r) => +Math.pow(clamp01(r), 0.6).toFixed(3);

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
  let subE = 0, totE = 0;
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
    // subgrave en energía (m²), ponderado por lo que suena
    for (let k = 1; k < N / 2; k++) {
      const f = (k * sr) / N;
      if (f < 20) continue;
      const e = mag[k] * mag[k];
      totE += e;
      if (f < 120) subE += e;
    }
    frames.push({
      t: start / sr, rms, centroid: spectralCentroid(mag, sr, N), flux,
      flatness: spectralFlatness(mag, sr, N), roughness: spectralRoughness(mag, sr, N),
    });
  }
  if (!frames.length) throw new Error('El audio es demasiado corto para analizarlo.');
  const key = estimateKey(Array.from(chromaSum));
  const maxRms = Math.max(...frames.map((f) => f.rms)) || 1;
  const maxFlux = Math.max(...frames.map((f) => f.flux)) || 1;
  frames.forEach((f) => { f.energy = f.rms / maxRms; f.onset = f.flux / maxFlux; });

  const [envOn, envDt, blockE, hiEnv] = onsetEnvelope(ch0, ch1, sr);
  const tempo = estimateTempo(envOn, envDt);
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

  // Rasgos de género: medias sobre lo que suena (se ignoran los silencios)
  const loud = frames.filter((f) => f.energy > 0.1);
  const avgOf = (prop) => (loud.length ? loud.reduce((s, f) => s + f[prop] * f.rms, 0) / (loud.reduce((s, f) => s + f.rms, 0) || 1) : 0);
  const flatness = +percentile(loud.map((f) => f.flatness), 0.5).toFixed(3);
  const roughness = +avgOf('roughness').toFixed(3);
  const centroidMean = Math.round(avgOf('centroid'));
  const subBass = +(totE > 1e-12 ? subE / totE : 0).toFixed(3);
  const onsetRate = +countOnsets(envOn.map((v, i) => v + hiEnv[i]), envDt).toFixed(2);
  const pulseClarity = pulseFromEnvelope(envOn, envDt);
  const dynRange = +rmsDynRange(blockE, envDt).toFixed(1);
  const genreRes = classifyGenre({ tempo, onsetRate, subBass, centroid: centroidMean, flatness, pulseClarity, roughness, dynRange });
  const genre = { id: genreRes.id, label: genreRes.label, confidence: genreRes.confidence, scores: genreRes.scores };

  return {
    duration: +buffer.duration.toFixed(1),
    key: key.name, tonic: key.tonic, mode: key.mode,
    tempo, meanEnergy: +meanEnergy.toFixed(2), meanBrightness: +meanBright.toFixed(2),
    dynamicRange: +dynamicRange.toFixed(2),
    energyCurve, brightnessCurve, dominantNotes, emotion,
    onsetRate, subBass, flatness, pulseClarity, roughness, dynRange, genre,
  };
}

/** Onsets por segundo: picos de la envolvente sobre un umbral adaptativo, con 50 ms de refracción. */
function countOnsets(env, dt) {
  const n = env.length;
  if (n < 3) return 0;
  let mean = 0;
  for (const v of env) mean += v;
  mean /= n;
  let sd = 0;
  for (const v of env) sd += (v - mean) ** 2;
  sd = Math.sqrt(sd / n);
  const thr = Math.max(0.3, mean + sd);
  const refr = Math.max(1, Math.round(0.05 / dt));
  let count = 0, last = -Infinity;
  for (let i = 1; i < n - 1; i++) {
    if (env[i] > thr && env[i] > env[i - 1] && env[i] >= env[i + 1] && i - last >= refr) { count++; last = i; }
  }
  return count / (n * dt);
}

/** Rango dinámico: p95 − p15 del RMS en dB (bloques de ≈2048 muestras) en ventanas de 8 s; mediana. */
function rmsDynRange(blockE, dt) {
  const G = 4; // 4 bloques de 512 = 2048 muestras, como el analizador en vivo
  const db = [];
  for (let i = 0; i + G <= blockE.length; i += G) {
    let e = 0;
    for (let k = 0; k < G; k++) e += blockE[i + k];
    const rms = Math.sqrt(e / (512 * G));
    db.push(Math.max(-80, 20 * Math.log10(rms + 1e-9)));
  }
  if (db.length < 4) return 0;
  const per = Math.max(4, Math.round(8 / (dt * G)));
  if (db.length <= per) return percentile(db, 0.95) - percentile(db, 0.15);
  const out = [];
  for (let a = 0; a + per <= db.length; a += Math.max(1, per >> 1)) {
    const w = db.slice(a, a + per);
    out.push(percentile(w, 0.95) - percentile(w, 0.15));
  }
  return percentile(out, 0.5);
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
  const blockE = new Float32Array(n);
  // Segunda envolvente sobre la señal derivada (realza agudos: hi-hats, púas, consonantes)
  const hiEnv = new Float32Array(n);
  let prev = 0, prevHi = 0, last = 0;
  for (let f = 0; f < n; f++) {
    let e = 0, eh = 0;
    for (let i = f * hop, end = i + hop; i < end; i++) {
      const s = (ch0[i] + ch1[i]) * 0.5;
      e += s * s;
      const d = s - last; last = s;
      eh += d * d;
    }
    blockE[f] = e;
    const le = Math.log(1e-6 + e), lh = Math.log(1e-7 + eh);
    env[f] = f ? Math.max(0, le - prev) : 0;
    hiEnv[f] = f ? Math.max(0, lh - prevHi) : 0;
    prev = le; prevHi = lh;
  }
  return [Array.from(env), hop / sr, blockE, hiEnv];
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
 * Rasgos de género (suavizados, independientes de la tasa de refresco):
 *  · onsetRate   onsets/s en los últimos 6 s (null hasta tener 1 s)
 *  · subBass     energía 20–120 Hz / total (m²)
 *  · flatness    planitud espectral 0..1
 *  · pulseClarity pico de la autocorrelación normalizada del flujo de onsets, 0..1 (null hasta 4 s)
 *  · roughness   aspereza de Plomp–Levelt de los 8 picos mayores, 0..1
 *  · dynRange    p95 − p15 del RMS en dB en 8 s (null hasta tener 2 s)
 *  · swing       razón corchea larga/corta (1 si no se puede estimar)
 * bass/mid/treble son proporciones de ENERGÍA (m²) por bandas de octavas (20–250, 250–2000, 2000+ Hz).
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
    // Rasgos de género
    this.lastReadAt = null;
    this.startAt = null;
    this.onsetTimes = [];
    this.lastOnsetAt = -Infinity;
    this.subBass = 0;
    this.flatness = 0;
    this.roughness = 0;
    this.pulseClarity = null;
    this.dbHist = [];
    this.lastDbAt = -Infinity;
    this.lastDynAt = -Infinity;
    this.dynRange = null;
    this.swingHist = [];
    this.swing = 1;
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
    let flux = 0, bass = 0, mid = 0, treble = 0, sub = 0, maxMag = 0;
    const binHz = sr / n.fftSize;
    for (let k = 0; k < this.freq.length; k++) {
      const m = Number.isFinite(this.freq[k]) ? Math.pow(10, this.freq[k] / 20) : 0;
      this.mag[k] = m;
      if (m > maxMag) maxMag = m;
      const d = m - this.prev[k];
      if (d > 0) flux += d;
      const f = k * binHz;
      // energía (m²): sumar magnitudes en bins lineales sobrestimaba los agudos
      const e = m * m;
      if (f >= 20) {
        if (f < 120) sub += e;
        if (f < 250) bass += e; else if (f < 2000) mid += e; else treble += e;
      }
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
    this._genreFeatures(now, onset, db, sub / total, sr, n.fftSize);

    return {
      energy,
      bass: bass / total, mid: mid / total, treble: treble / total,
      centroid: spectralCentroid(this.mag, sr, n.fftSize),
      onset, pitchClass: pc,
      chroma: Float32Array.from(this.chroma),
      pitch, bpm: this.bpm, beat, db,
      onsetRate: this._onsetRate(now),
      subBass: +this.subBass.toFixed(3),
      flatness: +this.flatness.toFixed(3),
      pulseClarity: this.pulseClarity,
      roughness: +this.roughness.toFixed(3),
      dynRange: this.dynRange,
      swing: this.swing,
    };
  }

  /** Actualiza los rasgos de género con suavizado por tiempo real (igual a 60 o a 120 Hz). */
  _genreFeatures(now, onset, db, subRatio, sr, fftSize) {
    if (this.startAt === null || now < (this.lastReadAt ?? now)) { this.startAt = now; this.onsetTimes = []; this.dbHist = []; this.swingHist = []; }
    const dt = Math.max(0, Math.min(0.25, now - (this.lastReadAt ?? now)));
    this.lastReadAt = now;
    const sounding = db > -60;
    if (sounding) {
      const a = 1 - Math.exp(-dt / 0.6); // τ ≈ 0.6 s
      const first = !this.flatness && !this.roughness && !this.subBass;
      const k = first ? 1 : a;
      this.subBass += (subRatio - this.subBass) * k;
      this.flatness += (spectralFlatness(this.mag, sr, fftSize) - this.flatness) * k;
      this.roughness += (spectralRoughness(this.mag, sr, fftSize) - this.roughness) * k;
    }
    // Onsets (con 60 ms de refracción) para la tasa y el swing
    if (onset && sounding && now - this.lastOnsetAt > 0.06) {
      this.lastOnsetAt = now;
      this.onsetTimes.push(now);
      if (this.bpm > 0 && this.beatPeriod > 0 && Number.isFinite(this.lastBeat)) {
        const ph = (((now - this.lastBeat) / this.beatPeriod) % 1 + 1) % 1;
        // la corchea "de contratiempo": 0.5 recta, 0.667 swing de tresillo
        if (ph >= 0.45 && ph <= 0.72) this.swingHist.push([now, ph]);
      }
    }
    while (this.onsetTimes.length && now - this.onsetTimes[0] > 6) this.onsetTimes.shift();
    while (this.swingHist.length && now - this.swingHist[0][0] > 8) this.swingHist.shift();
    if (this.swingHist.length >= 6) {
      const ph = percentile(this.swingHist.map((x) => x[1]), 0.5);
      const r = ph / (1 - ph);
      this.swing = r < 1.08 ? 1 : +Math.min(3, r).toFixed(2);
    } else this.swing = 1;
    // Rango dinámico: RMS en dB muestreado a 20 Hz, ventana de 8 s
    if (now - this.lastDbAt >= 0.05) {
      this.lastDbAt = now;
      this.dbHist.push(Math.max(-80, db));
      if (this.dbHist.length > 160) this.dbHist.shift();
    }
    if (now - this.lastDynAt >= 0.5 && this.dbHist.length >= 40) {
      this.lastDynAt = now;
      this.dynRange = +(percentile(this.dbHist, 0.95) - percentile(this.dbHist, 0.15)).toFixed(1);
    }
  }

  _onsetRate(now) {
    const span = Math.min(6, now - (this.startAt ?? now));
    if (span < 1) return null;
    return +(this.onsetTimes.length / span).toFixed(2);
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
    if (e0 < 1e-3 || mean < 0.02) {
      this.pulseClarity = this.pulseClarity == null ? null : +(this.pulseClarity * 0.7).toFixed(3);
      this._setBpm(0);
      return;
    }
    const ac = (lag) => {
      let s = 0;
      for (let i = 0; i + lag < count; i++) s += x[i] * x[i + lag];
      return s / (count - lag);
    };
    const minLag = Math.floor(60 / 180 / dt), maxLag = Math.ceil(60 / 60 / dt);
    const raw = new Float32Array(2 * maxLag + 2);
    for (let l = minLag - 1; l <= Math.min(2 * maxLag + 1, count - 1); l++) raw[l] = ac(l);
    const var0 = e0 / count;
    // Claridad del pulso: el mayor pico de autocorrelación normalizada entre 60 y 180 BPM
    let peak = 0;
    for (let l = minLag; l <= Math.min(maxLag, count - 1); l++) peak = Math.max(peak, raw[l] / var0);
    const pcl = pulseMap(peak);
    this.pulseClarity = this.pulseClarity == null ? pcl : +(this.pulseClarity * 0.5 + pcl * 0.5).toFixed(3);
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
