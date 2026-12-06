// Renderizado sin tiempo real: partitura → AudioBuffer (orquesta con instrumentos grabados) → WAV.
// Renderizar primero y reproducir después evita cortes aunque la pieza tenga miles de notas.

import { SampleBank, SampledOrchestra, requestsFor } from './sampler.js';
import { Orchestra } from './orchestra.js';
import { schedule } from '../compose/emotion.js';
import { scheduleFx } from './fx.js';

export const RENDER_RATE = 44100; // calidad completa: las muestras grabadas conservan su brillo
const bank = new SampleBank(); // caché global de muestras (se descargan una vez por sesión)

/**
 * @param {{events: Array, duration: number}} score
 * @param {{onProgress?: (done:number, total:number) => void, sampled?: boolean}} [o]
 */
export async function renderScore(score, { sampleRate = RENDER_RATE, onProgress, sampled = true } = {}) {
  // Timbales afinados: golpes con altura → muestra grabada de timbal
  const events = score.events.map((e) => (e.k === 'h' && e.kind === 'timpani' && Number.isFinite(e.midi)
    ? { k: 'n', inst: 'timpaniM', midi: Math.max(36, Math.min(57, e.midi)), t: e.t, dur: 2.5, vel: Math.min(1, e.vel), accent: e.vel > 0.85 }
    : e));
  let useSamples = sampled;
  if (useSamples) {
    const requests = requestsFor(events);
    try { await bank.prepare(requests, onProgress); } catch { useSamples = false; }
  }
  const seconds = Math.min(150, score.duration + 1.5);
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
  const orch = useSamples ? new SampledOrchestra(ctx, bank) : new Orchestra(ctx);
  schedule(orch, { ...score, events: events.filter((e) => e.k !== 'fx') });
  // Eventos sonoros de la escena (ola, grito, reloj de arena…), a la salida maestra de la orquesta
  for (const e of events) if (e.k === 'fx') scheduleFx(ctx, orch.out, e, orch.out);
  return normalize(await ctx.startRendering());
}

function normalize(buffer, target = 0.92) {
  let peak = 0.0001;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const d = buffer.getChannelData(c);
    for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; }
  }
  const k = target / peak;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const d = buffer.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] *= k;
  }
  return buffer;
}

export function bufferToWavFile(buffer, name = 'sinestesia.wav') {
  const chs = [buffer.getChannelData(0), buffer.getChannelData(buffer.numberOfChannels > 1 ? 1 : 0)];
  const n = buffer.length, sr = buffer.sampleRate;
  const out = new DataView(new ArrayBuffer(44 + n * 4));
  const w = (o, s) => [...s].forEach((ch, i) => out.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF'); out.setUint32(4, 36 + n * 4, true); w(8, 'WAVE'); w(12, 'fmt ');
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true);
  out.setUint32(24, sr, true); out.setUint32(28, sr * 4, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true);
  w(36, 'data'); out.setUint32(40, n * 4, true);
  for (let i = 0, o = 44; i < n; i++) {
    for (const c of chs) { out.setInt16(o, Math.max(-1, Math.min(1, c[i])) * 32767, true); o += 2; }
  }
  return new File([out.buffer], name, { type: 'audio/wav' });
}
