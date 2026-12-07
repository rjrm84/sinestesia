// Reproducción progresiva de una partitura: en vez de renderizar la pieza entera antes de
// que suene nada (~10 s en un celular), se renderiza en tramos cortos con OfflineAudioContext
// y cada tramo empieza a sonar apenas está listo. El primer tramo es corto (≈2 s) para que la
// música arranque en menos de un segundo; si las muestras grabadas tardan, ese primer tramo
// sale con la orquesta sintética liviana y los siguientes ya usan las grabaciones.

import { scheduleFx } from './fx.js';
import { SampleBank, SampledOrchestra, requestsFor, warmup } from './sampler.js';
import { Orchestra } from './orchestra.js';
import { schedule } from '../compose/emotion.js';

const RATE = 44100;
const TAIL = 3.2; // s de cola (reverb y relajación) que se renderizan después de cada tramo
const bank = new SampleBank();
warmup(); // manifiesto del paquete y sala: se piden apenas carga la app

/** Convierte los golpes de timbal afinados en notas de la muestra grabada (igual que renderScore). */
export function prepareEvents(score) {
  return score.events.map((e) => (e.k === 'h' && e.kind === 'timpani' && Number.isFinite(e.midi)
    ? { k: 'n', inst: 'timpaniM', midi: Math.max(36, Math.min(57, e.midi)), t: e.t, dur: 2.5, vel: Math.min(1, e.vel), accent: e.vel > 0.85 }
    : e));
}

/** Parte los eventos en tramos [a, b). El primero es corto para arrancar rápido. */
export function chunkPlan(duration, { first = 2, size = 4 } = {}) {
  const out = [];
  let a = 0;
  let len = first;
  while (a < duration) {
    const b = Math.min(duration, a + len);
    out.push([a, b]);
    a = b;
    len = size;
  }
  return out;
}

export function eventsIn(events, a, b) {
  return events.filter((e) => e.t >= a && e.t < b);
}

const sampleRequests = requestsFor;

const timeout = (ms) => new Promise((r) => setTimeout(() => r('timeout'), ms));

export class ScoreStream {
  /**
   * @param {{events: Array, duration: number}} score
   * @param {AudioContext} ctx  contexto en tiempo real
   * @param {AudioNode} dest    nodo donde suena (y se analiza/graba)
   */
  constructor(score, ctx, dest, { firstChunk = 2, chunk = 4, sampleBudgetMs = 1200, onStage } = {}) {
    this.score = score;
    this.ctx = ctx;
    this.events = prepareEvents(score);
    this.duration = score.duration;
    this.plan = chunkPlan(score.duration, { first: firstChunk, size: chunk });
    this.budget = sampleBudgetMs;
    this.onStage = onStage || (() => {});
    this.sources = new Set();
    this.stopped = false;
    this.synthChunks = 0;
    // Bus de salida: ganancia fija + limitador (los tramos no se normalizan por separado,
    // así no hay saltos de volumen entre uno y otro)
    this.bus = ctx.createGain();
    this.bus.gain.value = 1.1;
    this.lim = ctx.createDynamicsCompressor();
    this.lim.threshold.value = -1.5; this.lim.knee.value = 0; this.lim.ratio.value = 20;
    this.lim.attack.value = 0.002; this.lim.release.value = 0.12;
    this.bus.connect(this.lim);
    this.lim.connect(dest);
  }

  async _render(i, useSamples) {
    const [a, b] = this.plan[i];
    const evs = eventsIn(this.events, a, b);
    let end = b;
    for (const e of evs) end = Math.max(end, e.t + (e.dur || 0));
    const seconds = Math.min(24, end - a + TAIL);
    const off = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
    const orch = useSamples ? new SampledOrchestra(off, bank) : new Orchestra(off);
    schedule(orch, { ...this.score, events: evs.filter((e) => e.k !== 'fx') }, -a);
    // eventos sonoros (lluvia, viento, campana…): a la salida maestra, como en renderScore
    for (const e of evs) if (e.k === 'fx') scheduleFx(off, orch.out, { ...e, t: e.t - a }, orch.out);
    return off.startRendering();
  }

  _play(buffer, at) {
    if (this.stopped) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.bus);
    const now = this.ctx.currentTime;
    if (at >= now) src.start(at);
    else if (now - at < buffer.duration) src.start(now, now - at); // llegó tarde: entra en su lugar
    else return;
    this.sources.add(src);
    src.onended = () => { this.sources.delete(src); try { src.disconnect(); } catch { /* ya */ } };
  }

  /** Arranca: resuelve con el instante (ctx.currentTime) en que empieza la pieza. */
  async start() {
    // 1) muestras del primer tramo, con presupuesto de tiempo
    const first = eventsIn(this.events, ...this.plan[0]);
    const ready = await Promise.race([bank.prepare(sampleRequests(first)).then(() => 'ok', () => 'fail'), timeout(this.budget)]);
    const firstSampled = ready === 'ok';
    if (!firstSampled) { this.synthChunks++; this.onStage('synth'); }
    // 2) el resto de las muestras se baja en segundo plano, en orden de aparición
    this.loading = (async () => {
      for (let i = 0; i < this.plan.length && !this.stopped; i++) {
        try { await bank.prepare(sampleRequests(eventsIn(this.events, ...this.plan[i]))); } catch { /* caerá a síntesis */ }
      }
    })();
    const buf0 = await this._render(0, firstSampled);
    if (this.stopped) return null;
    this.t0 = this.ctx.currentTime + 0.06;
    this._play(buf0, this.t0);
    this.onStage(firstSampled ? 'samples' : 'synth-first');
    // 3) los demás tramos se renderizan por delante de la reproducción
    this.pump = (async () => {
      for (let i = 1; i < this.plan.length && !this.stopped; i++) {
        const [a] = this.plan[i];
        // Usa las grabaciones si ya llegaron (o si queda tiempo para esperarlas un poco)
        const lead = this.t0 + a - this.ctx.currentTime;
        const evs = eventsIn(this.events, ...this.plan[i]);
        let ok = bank.ready(sampleRequests(evs));
        if (!ok && lead > 1.5) {
          ok = (await Promise.race([bank.prepare(sampleRequests(evs)).then(() => true, () => false), timeout((lead - 1.2) * 1000)])) === true;
        }
        if (!ok) this.synthChunks++;
        let buf;
        try { buf = await this._render(i, true); } catch { buf = await this._render(i, false); }
        if (this.stopped) return;
        this._play(buf, this.t0 + a);
      }
    })();
    return this.t0;
  }

  /** Detiene todo. Con fade (s) baja el volumen suave antes de cortar. */
  stop(fade = 0) {
    this.stopped = true;
    const cut = () => {
      for (const s of this.sources) { try { s.stop(); } catch { /* ya */ } }
      this.sources.clear();
      try { this.lim.disconnect(); } catch { /* ya */ }
    };
    if (fade > 0) {
      const now = this.ctx.currentTime;
      this.bus.gain.cancelScheduledValues(now);
      this.bus.gain.setValueAtTime(this.bus.gain.value, now);
      this.bus.gain.linearRampToValueAtTime(0, now + fade);
      setTimeout(cut, fade * 1000 + 50);
    } else cut();
  }
}
