import { describe, it, expect } from 'vitest';
import { fft, estimateKey, chromaFromSpectrum, spectralCentroid, analyzeBuffer, estimateEmotion, NOTE_NAMES } from '../src/audio/features.js';
import { detectPitch } from '../src/audio/pitch.js';

const SR = 22050;
const sine = (hz, n, sr = SR, amp = 0.5) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / sr));

/** AudioBuffer mínimo: lo que analyzeBuffer usa (sampleRate, length, canales). */
function fakeBuffer(data, sampleRate = SR) {
  return { sampleRate, length: data.length, numberOfChannels: 1, duration: data.length / sampleRate, getChannelData: () => data };
}

describe('fft', () => {
  it('un seno de 8 ciclos pone su energía en el bin 8', () => {
    const N = 256;
    const re = Float32Array.from({ length: N }, (_, i) => Math.sin((2 * Math.PI * 8 * i) / N));
    const im = new Float32Array(N);
    fft(re, im);
    const mag = Array.from({ length: N / 2 }, (_, k) => Math.hypot(re[k], im[k]));
    expect(mag.indexOf(Math.max(...mag))).toBe(8);
    expect(mag[8]).toBeGreaterThan(N / 2 - 1);
  });

  it('un impulso tiene espectro plano', () => {
    const N = 64;
    const re = new Float32Array(N); re[0] = 1;
    const im = new Float32Array(N);
    fft(re, im);
    for (let k = 0; k < N; k++) expect(Math.hypot(re[k], im[k])).toBeCloseTo(1, 5);
  });
});

describe('tonalidad', () => {
  it('reconoce Do mayor por su perfil de clases de altura', () => {
    const chroma = new Array(12).fill(0.05);
    [0, 4, 7].forEach((pc) => { chroma[pc] = 1; });
    [2, 5, 9, 11].forEach((pc) => { chroma[pc] = 0.35; });
    const k = estimateKey(chroma);
    expect(k.tonic).toBe(0);
    expect(k.mode).toBe('major');
    expect(k.name).toBe('C mayor');
  });

  it('reconoce La menor', () => {
    const chroma = new Array(12).fill(0.05);
    [9, 0, 4].forEach((pc) => { chroma[pc] = 1; });
    [11, 2, 5, 7].forEach((pc) => { chroma[pc] = 0.35; });
    const k = estimateKey(chroma);
    expect(k.tonic).toBe(9);
    expect(k.mode).toBe('minor');
    expect(NOTE_NAMES[k.tonic]).toBe('A');
  });
});

describe('espectro', () => {
  it('chromaFromSpectrum: un La 440 cae en la clase 9 (A)', () => {
    const N = 2048;
    const re = Float32Array.from(sine(440, N), (v, i) => v * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1))));
    const im = new Float32Array(N);
    fft(re, im);
    const mag = Float32Array.from({ length: N / 2 }, (_, k) => Math.hypot(re[k], im[k]));
    const chroma = chromaFromSpectrum(mag, SR, N);
    expect(chroma.indexOf(Math.max(...chroma))).toBe(9);
    expect(Math.max(...chroma)).toBe(1);
  });

  it('spectralCentroid: un tono agudo tiene centroide mayor que uno grave', () => {
    const N = 2048;
    const mag = (hz) => {
      const re = sine(hz, N); const im = new Float32Array(N);
      fft(re, im);
      return Float32Array.from({ length: N / 2 }, (_, k) => Math.hypot(re[k], im[k]));
    };
    const lo = spectralCentroid(mag(220), SR, N);
    const hi = spectralCentroid(mag(3000), SR, N);
    expect(hi).toBeGreaterThan(lo * 3);
    expect(hi).toBeGreaterThan(2500);
    expect(spectralCentroid(new Float32Array(8), SR, 16)).toBe(0);
  });
});

describe('analyzeBuffer', () => {
  it('resume un acorde de Do mayor sostenido', () => {
    const n = SR * 6;
    const a = sine(261.63, n), b = sine(329.63, n), c = sine(392, n);
    const chord = Float32Array.from({ length: n }, (_, i) => (a[i] + b[i] + c[i]) / 3);
    const s = analyzeBuffer(fakeBuffer(chord));
    expect(s.tonic).toBe(0);
    expect(s.mode).toBe('major');
    expect(s.tempo).toBeGreaterThanOrEqual(40);
    expect(s.tempo).toBeLessThanOrEqual(220);
    expect(s.duration).toBeCloseTo(6, 0);
    expect(s.emotion).toMatchObject({ label: expect.any(String) });
    expect(s.energyCurve).toHaveLength(16);
    expect(s.dominantNotes.length).toBeGreaterThan(0);
    expect(s.key).toBe('C mayor');
  });

  it('rechaza audio demasiado corto con un mensaje en castellano', () => {
    expect(() => analyzeBuffer(fakeBuffer(new Float32Array(100)))).toThrow(/demasiado corto/);
  });
});

describe('estimateEmotion (valencia × activación)', () => {
  it('cubre los cuatro cuadrantes', () => {
    expect(estimateEmotion({ mode: 'major', tempo: 150, meanEnergy: 0.9, meanBright: 0.7 }).label).toBe('euforia luminosa');
    expect(estimateEmotion({ mode: 'major', tempo: 70, meanEnergy: 0.2, meanBright: 0.5 }).label).toBe('serenidad');
    expect(estimateEmotion({ mode: 'minor', tempo: 150, meanEnergy: 0.9, meanBright: 0.2 }).label).toBe('tensión dramática');
    expect(estimateEmotion({ mode: 'minor', tempo: 60, meanEnergy: 0.1, meanBright: 0.1 }).label).toBe('melancolía');
  });

  it('valencia y activación quedan en [-1, 1]', () => {
    const e = estimateEmotion({ mode: 'major', tempo: 400, meanEnergy: 5, meanBright: 5 });
    expect(Math.abs(e.valence)).toBeLessThanOrEqual(1);
    expect(Math.abs(e.arousal)).toBeLessThanOrEqual(1);
  });
});

describe('detectPitch (YIN)', () => {
  it('un La 220 devuelve ~220 Hz y MIDI 57', () => {
    const p = detectPitch(sine(220, 4096, 44100), 44100);
    expect(p).not.toBeNull();
    expect(p.hz).toBeGreaterThan(215);
    expect(p.hz).toBeLessThan(225);
    expect(Math.round(p.midi)).toBe(57);
    expect(p.clarity).toBeGreaterThan(0.8);
  });

  it('el silencio no tiene altura', () => {
    expect(detectPitch(new Float32Array(4096), 44100)).toBeNull();
  });

  it('el ruido no tiene altura clara', () => {
    let s = 12345;
    const noise = Float32Array.from({ length: 4096 }, () => { s = (s * 1664525 + 1013904223) >>> 0; return (s / 4294967296 - 0.5) * 0.8; });
    const p = detectPitch(noise, 44100);
    expect(p === null || p.clarity < 0.75).toBe(true);
  });
});
