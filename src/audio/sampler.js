// Instrumentos GRABADOS para Sinestesia.
// 1) Paquete propio (pack.js, public/samples/v1/): orquesta VSCO-2 CE y piano Salamander, grabaciones
//    reales multicapa servidas desde el mismo sitio (y cacheadas por el service worker).
// 2) Respaldo: soundfont FluidR3_GM (Frank Wen, CC BY 3.0) vía gleitz/midi-js-soundfonts, para los
//    instrumentos sin grabación libre (coro, celesta, clave, sintes, étnicos) o si el paquete no carga.
// 3) Si tampoco hay eso, la orquesta sintética (Orchestra).
// SampleBank descarga y decodifica sólo lo que usa la partitura; SampledOrchestra reproduce a través
// de la cadena orquestal de Orchestra (buses por familia -> pegamento/limitador + sala real).
// Funciona en AudioContext y OfflineAudioContext.

import { Orchestra } from './orchestra.js';
import { loadHall, getDecodeCtx, decode } from './hall.js';
import { loadPack, packReady, packFailed, routable, filesFor, prepareFiles, filesReady, playPack, hitPack, rollPack } from './pack.js';

export const SAMPLE_BASE = 'https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/';

// nombre nuestro -> nombre GM (snake_case de FluidR3_GM)
export const SAMPLE_MAP = {
  // los 19 de orchestra.js
  piano: 'acoustic_grand_piano',
  strings: 'string_ensemble_1',
  violin: 'violin',
  cello: 'cello',
  contrabass: 'contrabass',
  pizzicato: 'pizzicato_strings',
  brass: 'brass_section',
  horn: 'french_horn',
  choir: 'choir_aahs',
  flute: 'flute',
  harp: 'orchestral_harp',
  harpsichord: 'harpsichord',
  celesta: 'celesta',
  organ: 'church_organ',
  synthpad: 'pad_2_warm',
  synthlead: 'lead_1_square',
  subbass: 'synth_bass_1',
  guitar: 'acoustic_guitar_nylon',
  epiano: 'electric_piano_1',
  // nuevos
  viola: 'viola',
  oboe: 'oboe',
  clarinet: 'clarinet',
  bassoon: 'bassoon',
  trumpet: 'trumpet',
  trombone: 'trombone',
  tuba: 'tuba',
  piccolo: 'piccolo',
  recorder: 'recorder',
  panflute: 'pan_flute',
  shakuhachi: 'shakuhachi',
  koto: 'koto',
  sitar: 'sitar',
  lute: 'acoustic_guitar_nylon',
  vibraphone: 'vibraphone',
  marimba: 'marimba',
  glockenspiel: 'glockenspiel',
  musicbox: 'music_box',
  bells: 'tubular_bells',
  voices: 'voice_oohs',
  tremolo: 'tremolo_strings',
  strings2: 'string_ensemble_2',
  dulcimer: 'dulcimer',
  accordion: 'accordion',
  bagpipe: 'bagpipe',
  sax: 'alto_sax',
  timpaniM: 'timpani',
};

// Instrumentos que se sostienen mientras dura la nota (necesitan bucle si la nota es larga)
export const SUSTAINED = new Set([
  'strings', 'strings2', 'tremolo', 'violin', 'viola', 'cello', 'contrabass',
  'choir', 'voices', 'organ', 'synthpad', 'synthlead', 'accordion', 'bagpipe',
  'brass', 'horn', 'trumpet', 'trombone', 'tuba',
  'flute', 'piccolo', 'oboe', 'clarinet', 'bassoon', 'recorder', 'panflute', 'shakuhachi', 'sax',
]);

// Teclados con apagador: suenan mientras dura la nota y luego se apagan
const DAMPED = new Set(['piano', 'epiano', 'harpsichord', 'subbass']);
// El resto (pulsados/percutidos) suena la muestra entera.

// Familia -> bus de Orchestra (mismos nombres que su tabla SEND)
const FAM = {
  strings: 'strings', strings2: 'strings', tremolo: 'strings', violin: 'strings', viola: 'strings',
  cello: 'strings', contrabass: 'strings', pizzicato: 'strings',
  brass: 'brass', horn: 'brass', trumpet: 'brass', trombone: 'brass', tuba: 'brass',
  choir: 'voices', voices: 'voices',
  flute: 'winds', piccolo: 'winds', oboe: 'winds', clarinet: 'winds', bassoon: 'winds',
  recorder: 'winds', panflute: 'winds', shakuhachi: 'winds', accordion: 'winds', bagpipe: 'winds', sax: 'winds',
  piano: 'keys', epiano: 'keys', harpsichord: 'keys', celesta: 'keys', organ: 'keys', harp: 'keys',
  guitar: 'keys', lute: 'keys', koto: 'keys', sitar: 'keys', dulcimer: 'keys',
  vibraphone: 'keys', marimba: 'keys', glockenspiel: 'keys', musicbox: 'keys', bells: 'keys',
  synthpad: 'synth', synthlead: 'synth', subbass: 'bass', timpaniM: 'orchperc',
};

// Nivel de pico por nota a vel = 1 (cada muestra se normaliza a pico 1 al decodificar)
const SLV = {
  piano: 0.32, epiano: 0.26, harpsichord: 0.22, celesta: 0.24, organ: 0.15, harp: 0.3,
  guitar: 0.3, lute: 0.3, koto: 0.28, sitar: 0.24, dulcimer: 0.26,
  vibraphone: 0.24, marimba: 0.3, glockenspiel: 0.17, musicbox: 0.2, bells: 0.2,
  strings: 0.2, strings2: 0.2, tremolo: 0.18, violin: 0.24, viola: 0.24, cello: 0.26,
  contrabass: 0.28, pizzicato: 0.32,
  brass: 0.2, horn: 0.22, trumpet: 0.21, trombone: 0.22, tuba: 0.26,
  choir: 0.19, voices: 0.19,
  flute: 0.24, piccolo: 0.17, oboe: 0.22, clarinet: 0.22, bassoon: 0.24, recorder: 0.22,
  panflute: 0.22, shakuhachi: 0.24, accordion: 0.17, bagpipe: 0.14, sax: 0.2,
  synthpad: 0.13, synthlead: 0.13, subbass: 0.32, timpaniM: 0.5,
};

// Disposición orquestal por defecto (vista desde el público), coherente con Orchestra
const PAN = {
  violin: -0.45, viola: 0.12, cello: 0.4, contrabass: 0.55, pizzicato: -0.25,
  brass: 0.2, horn: 0.3, trumpet: 0.15, trombone: 0.3, tuba: 0.4,
  flute: -0.12, piccolo: -0.18, oboe: 0.08, clarinet: -0.06, bassoon: 0.12,
  recorder: -0.1, panflute: -0.15, shakuhachi: 0.1, accordion: 0.1, bagpipe: -0.1, sax: 0.15,
  harp: -0.55, harpsichord: -0.1, celesta: 0.35, organ: 0, synthpad: 0, synthlead: 0.08,
  subbass: 0, guitar: -0.3, lute: -0.3, koto: -0.2, sitar: 0.2, dulcimer: -0.15, epiano: 0.12,
  vibraphone: 0.25, marimba: 0.2, glockenspiel: 0.3, musicbox: 0.1, bells: 0.3, timpaniM: 0.25,
};

// Si no hay muestra: instrumento sintético equivalente de Orchestra
const SYNTH_FALLBACK = {
  viola: 'violin', oboe: 'flute', clarinet: 'flute', bassoon: 'horn', trumpet: 'brass',
  trombone: 'brass', tuba: 'horn', piccolo: 'flute', recorder: 'flute', panflute: 'flute',
  shakuhachi: 'flute', koto: 'harp', sitar: 'guitar', lute: 'guitar', vibraphone: 'celesta',
  marimba: 'celesta', glockenspiel: 'celesta', musicbox: 'celesta', bells: 'celesta',
  voices: 'choir', tremolo: 'strings', strings2: 'strings', dulcimer: 'harp',
  accordion: 'organ', bagpipe: 'organ', sax: 'horn',
};

const NOTE_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const MIDI_MIN = 21; // A0
const MIDI_MAX = 108; // C8
const LOOP_FROM = 0.6; // s: zona estable de las muestras sostenidas
const LOOP_TO = 2.75; // s: las muestras duran ~3.1 s y no traen release
const XFADE = 0.3; // s: fundido cruzado al cerrar el bucle

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, k) => a + (b - a) * k;
const rnd = (s) => (Math.random() * 2 - 1) * s;
const db = (d) => Math.pow(10, d / 20);
const noteName = (m) => NOTE_NAMES[m % 12] + (Math.floor(m / 12) - 1);
const sampleUrl = (gm, m) => `${SAMPLE_BASE}${gm}-mp3/${noteName(m)}.mp3`;

/** Peticiones de muestras de una lista de eventos (notas con duración y fuerza, golpes y redobles). */
export function requestsFor(events) {
  const seen = new Set();
  const req = [];
  for (const e of events) {
    let r = null;
    if (e.k === 'n' && (SAMPLE_MAP[e.inst] || routable(e.inst))) {
      r = { inst: e.inst, midi: e.midi, dur: e.dur, vel: e.vel };
      r.key = `n:${e.inst}:${e.midi}:${e.dur < 0.3 ? 's' : 'l'}:${e.vel <= 0.45 ? 'p' : e.vel >= 0.7 ? 'f' : 'x'}`;
    } else if (e.k === 'h') {
      r = { hit: e.kind, midi: e.midi, vel: e.vel, key: `h:${e.kind}:${e.midi}` };
    } else if (e.k === 'r') {
      r = { roll: e.kind, midi: e.midi, key: `r:${e.kind}:${e.midi}` };
    }
    if (r && !seen.has(r.key)) { seen.add(r.key); req.push(r); }
  }
  return req;
}

/** Empieza a bajar el manifiesto del paquete y la sala (llamar lo antes posible). */
export function warmup() { loadPack(); loadHall(); }

// ---------- banco de muestras ----------

// Caché global (compartida por todas las instancias): `${gm}:${midi}` -> entrada
// entrada = { promise, data: null | { buffer, loopBuffer, offset, norm, loopStart, loopEnd }, failed }
const CACHE = new Map();

// Analiza la muestra: pico (normalización), inicio real (salta el relleno del MP3)
// y, para instrumentos sostenidos, crea una copia con el bucle cerrado por fundido cruzado.
function analyse(ctx, buffer, sustained, inst) {
  const sr = buffer.sampleRate;
  const nCh = buffer.numberOfChannels;
  const len = buffer.length;
  let peak = 0;
  for (let c = 0; c < nCh; c++) {
    const d = buffer.getChannelData(c);
    for (let i = 0; i < len; i++) { const a = d[i] < 0 ? -d[i] : d[i]; if (a > peak) peak = a; }
  }
  if (peak < 1e-4) return null; // muestra vacía
  // Inicio: primera muestra por encima de -40 dB del pico, menos 3 ms de margen
  const thr = peak * 0.01;
  let first = len;
  for (let c = 0; c < nCh; c++) {
    const d = buffer.getChannelData(c);
    for (let i = 0; i < Math.min(first, len); i++) if (Math.abs(d[i]) > thr) { first = i; break; }
  }
  const offset = Math.max(0, first / sr - 0.003);
  const norm = Math.min(30, 1 / peak);
  const data = { buffer, loopBuffer: null, offset, norm, loopStart: 0, loopEnd: 0 };

  if (sustained) {
    const from = inst === 'synthpad' ? 1.2 : LOOP_FROM;
    const ls = offset + from;
    const le = Math.min(buffer.duration - 0.2, offset + LOOP_TO);
    if (le - ls > 0.6) {
      const x = Math.min(XFADE, ls - 0.05, (le - ls) / 3);
      const nX = Math.floor(x * sr);
      const s0 = Math.floor(ls * sr) - nX; // tramo previo al inicio del bucle
      const e0 = Math.floor(le * sr) - nX; // tramo previo al final del bucle
      try {
        const lb = ctx.createBuffer(nCh, len, sr);
        for (let c = 0; c < nCh; c++) {
          const src = buffer.getChannelData(c);
          const dst = lb.getChannelData(c);
          dst.set(src);
          // Fundido de potencia constante: al llegar a loopEnd la señal ya es la que precede
          // a loopStart, así el salto del bucle es continuo (sin clic ni salto de timbre).
          for (let i = 0; i < nX; i++) {
            const w = (i / nX) * Math.PI * 0.5;
            dst[e0 + i] = src[e0 + i] * Math.cos(w) + src[s0 + i] * Math.sin(w);
          }
        }
        // La copia con bucle sustituye a la original (el tramo fundido es casi idéntico):
        // así no se duplica memoria.
        data.buffer = lb;
        data.loopBuffer = lb;
        data.loopStart = s0 / sr + x; // = ls alineado a muestra
        data.loopEnd = (e0 + nX) / sr;
      } catch (e) { /* sin bucle: la nota decaerá al acabarse la muestra */ }
    }
  }
  return data;
}

async function fetchSample(inst, gm, m) {
  const ctx = getDecodeCtx();
  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(sampleUrl(gm, m), { mode: 'cors' });
      if (!res.ok) {
        if (res.status === 404) return null; // nota inexistente: no reintentar
        throw new Error('HTTP ' + res.status);
      }
      const buf = await decode(ctx, await res.arrayBuffer());
      return analyse(ctx, buf, SUSTAINED.has(inst), inst);
    } catch (e) {
      lastErr = e;
    }
  }
  if (lastErr && typeof console !== 'undefined') console.warn('[sampler]', gm, noteName(m), lastErr.message || lastErr);
  return null;
}

export class SampleBank {
  constructor() { this.cache = CACHE; }

  static key(gm, m) { return gm + ':' + m; }

  /**
   * Descarga y decodifica las notas necesarias. Nunca lanza: lo que falle caerá a síntesis.
   * @param {Array<{inst: string, midi: number}>} requests
   * @param {(done: number, total: number) => void} [onProgress]
   */
  async prepare(requests, onProgress) {
    // El manifiesto del paquete y la sala son chicos (≈60 kB): se esperan antes de decidir
    await Promise.all([loadPack(), loadHall()]);
    const jobs = new Map(); // key -> {inst, gm, m}
    const packFiles = new Map();
    for (const r of requests || []) {
      if (!r) continue;
      if (packReady() && (r.hit || r.roll || routable(r.inst))) { filesFor(r, packFiles); continue; }
      if (r.hit || r.roll) continue;
      const gm = SAMPLE_MAP[r.inst];
      if (!gm || !Number.isFinite(r.midi)) continue;
      const m = clamp(Math.round(r.midi), MIDI_MIN, MIDI_MAX);
      const k = SampleBank.key(gm, m);
      if (!jobs.has(k)) jobs.set(k, { inst: r.inst, gm, m, k });
    }
    this._last = packFiles;
    const list = [...jobs.values()];
    const total = list.length + packFiles.size;
    let done = 0;
    const tick = () => { done++; if (onProgress) { try { onProgress(done, total); } catch (e) { /* ignorar */ } } };
    if (onProgress) { try { onProgress(0, total); } catch (e) { /* ignorar */ } }
    const packJob = packFiles.size ? prepareFiles(packFiles, tick) : Promise.resolve(0);

    let next = 0;
    const worker = async () => {
      while (next < list.length) {
        const job = list[next++];
        let entry = CACHE.get(job.k);
        if (!entry || (entry.failed && !entry.promise)) {
          entry = { data: null, failed: false, promise: null };
          entry.promise = fetchSample(job.inst, job.gm, job.m)
            .catch(() => null)
            .then((data) => { entry.data = data; entry.failed = !data; entry.promise = null; return data; });
          CACHE.set(job.k, entry);
        }
        if (entry.promise) await entry.promise;
        tick();
      }
    };
    const workers = [];
    for (let i = 0; i < Math.min(8, list.length); i++) workers.push(worker());
    const okPack = (await Promise.all([packJob, ...workers]))[0];
    return { total, ok: list.filter((j) => CACHE.get(j.k)?.data).length + okPack };
  }

  /** ¿Ya está todo lo que piden estas peticiones (o falló sin remedio)? Sin descargar nada. */
  ready(requests) {
    if (!packReady() && !packFailed()) return false;
    const packFiles = new Map();
    for (const r of requests || []) {
      if (!r) continue;
      if (packReady() && (r.hit || r.roll || routable(r.inst))) { filesFor(r, packFiles); continue; }
      if (r.hit || r.roll) continue;
      const gm = SAMPLE_MAP[r.inst];
      if (gm && Number.isFinite(r.midi) && !this.has(r.inst, r.midi)) {
        const e = CACHE.get(SampleBank.key(gm, clamp(Math.round(r.midi), MIDI_MIN, MIDI_MAX)));
        if (!e || e.promise) return false;
      }
    }
    return filesReady(packFiles);
  }

  // Busca la muestra de la misma nota o, si no está, la más cercana ya cargada (±12 st)
  _find(inst, midi) {
    const gm = SAMPLE_MAP[inst];
    if (!gm || !Number.isFinite(midi)) return null;
    const target = Math.round(midi);
    const m0 = clamp(target, MIDI_MIN, MIDI_MAX);
    for (let d = 0; d <= 12; d++) {
      for (const s of d ? [1, -1] : [1]) {
        const m = m0 + d * s;
        if (m < MIDI_MIN || m > MIDI_MAX) continue;
        const e = CACHE.get(SampleBank.key(gm, m));
        if (e && e.data) return { data: e.data, sampleMidi: m };
      }
    }
    return null;
  }

  has(inst, midi) { return !!this._find(inst, midi); }

  /** @returns {{buffer: AudioBuffer, rate: number, loopBuffer, loopStart, loopEnd, offset, norm} | null} */
  get(inst, midi) {
    const f = this._find(inst, midi);
    if (!f) return null;
    const d = f.data;
    return {
      buffer: d.buffer,
      rate: Math.pow(2, (midi - f.sampleMidi) / 12), // admite midi fraccionario
      loopBuffer: d.loopBuffer, loopStart: d.loopStart, loopEnd: d.loopEnd,
      offset: d.offset, norm: d.norm,
    };
  }

  // Para pruebas: inyecta un AudioBuffer ya decodificado
  _put(inst, midi, buffer) {
    const gm = SAMPLE_MAP[inst];
    if (!gm) return;
    const ctx = (() => { try { return getDecodeCtx(); } catch (e) { return null; } })();
    const data = ctx ? analyse(ctx, buffer, SUSTAINED.has(inst), inst)
      : { buffer, loopBuffer: null, offset: 0, norm: 1, loopStart: 0, loopEnd: 0 };
    CACHE.set(SampleBank.key(gm, clamp(Math.round(midi), MIDI_MIN, MIDI_MAX)), { data, failed: !data, promise: null });
  }
}

// ---------- orquesta con muestras ----------

function defaultPan(inst, midi) {
  if (inst === 'strings' || inst === 'strings2' || inst === 'tremolo') {
    return lerp(0.4, -0.45, clamp((midi - 36) / 48, 0, 1)); // agudos a la izquierda
  }
  if (inst === 'piano') return (midi - 60) / 120;
  if (inst === 'choir' || inst === 'voices') return (60 - midi) / 100;
  return PAN[inst] || 0;
}

// Release (s) de los sostenidos por familia/registro
function releaseFor(inst, reg) {
  const fam = FAM[inst];
  if (inst === 'synthpad') return 0.9;
  if (inst === 'synthlead') return 0.12;
  if (inst === 'organ') return 0.18;
  if (inst === 'accordion' || inst === 'bagpipe') return 0.16;
  if (fam === 'strings') return lerp(0.6, 0.35, reg);
  if (fam === 'voices') return 0.5;
  if (fam === 'brass') return 0.25;
  if (fam === 'winds') return 0.2;
  return 0.3;
}

export class SampledOrchestra extends Orchestra {
  constructor(ctx, bank, opts = {}) {
    super(ctx, opts);
    this.bank = bank || null;
    this.schans = new Map();
    this._legato = new Map(); // última nota por instrumento (para ligar)
  }

  // Canal de un instrumento del paquete: directo al bus de su familia (seco + envío a la sala)
  _packDest(fam) {
    const k = 'pack:' + fam;
    let ch = this.schans.get(k);
    if (ch) return ch;
    ch = this._gain(1);
    ch.connect(this.buses[fam] || this.buses.keys);
    this.schans.set(k, ch);
    return ch;
  }

  hit(kind, t, opts = {}) {
    if (this.bank && Number.isFinite(t)) {
      try { const e = hitPack(this, kind, t, opts); if (e != null) return e; } catch (err) { /* síntesis */ }
    }
    return super.hit(kind, t, opts);
  }

  roll(kind, t, dur, opts = {}) {
    if (this.bank && Number.isFinite(t) && (kind === 'timpani' || kind === 'cymbal')) {
      try { const e = rollPack(this, kind, t, Math.max(0.2, Number.isFinite(dur) ? dur : 2), opts); if (e != null) return e; } catch (err) { /* síntesis */ }
    }
    return super.roll(kind, t, dur, opts);
  }

  // Nodo destino de un instrumento muestreado: canal propio -> bus de familia de Orchestra
  // (que va al compresor seco y, con su nivel SEND, a la reverb). Se saltan los filtros
  // "de cuerpo" de _chan(): la grabación ya trae el cuerpo/formantes reales.
  _sampleDest(inst) {
    let ch = this.schans.get(inst);
    if (ch) return ch;
    const bus = this.buses[FAM[inst]] || this.buses.keys;
    ch = this._gain(1);
    if (inst === 'subbass') {
      // el bajo sintético grabado conserva el filtro de graves de la orquesta
      const lp = this._filter('lowpass', 900, 0.6);
      ch.connect(lp); lp.connect(bus);
    } else {
      ch.connect(bus);
    }
    this.schans.set(inst, ch);
    return ch;
  }

  play(instrument, midi, t, dur, opts = {}) {
    if (this.bank && Number.isFinite(midi) && Number.isFinite(t)) {
      try {
        const e = playPack(this, instrument, midi, t, Number.isFinite(dur) ? dur : 0.5, opts);
        if (e != null) return e;
      } catch (err) { /* FluidR3 o síntesis */ }
    }
    const s = this.bank && SAMPLE_MAP[instrument] && Number.isFinite(midi) ? this.bank.get(instrument, midi) : null;
    if (!s) return this._synth(instrument, midi, t, dur, opts);
    try {
      return this._sample(instrument, midi, t, dur, opts, s);
    } catch (e) {
      return this._synth(instrument, midi, t, dur, opts);
    }
  }

  _synth(instrument, midi, t, dur, opts) {
    if (instrument === 'timpaniM') {
      return this.hit('timpani', t, { vel: opts && opts.vel, pan: opts && opts.pan, midi });
    }
    return super.play(SYNTH_FALLBACK[instrument] || instrument, midi, t, dur, opts);
  }

  _sample(inst, midi, t, dur, { vel = 0.7, pan = 0, accent = false } = {}, s) {
    const ctx = this.ctx;
    if (!Number.isFinite(t)) return t;
    t = Math.max(t, ctx.currentTime);
    dur = Math.max(0.05, Number.isFinite(dur) ? dur : 0.5);
    vel = clamp(Number.isFinite(vel) ? vel : 0.7, 0, 1);
    const reg = clamp((midi - 21) / 87, 0, 1);
    const f = 440 * Math.pow(2, (midi - 69) / 12);
    const sustained = SUSTAINED.has(inst);
    const damped = DAMPED.has(inst);
    const fam = FAM[inst];

    // Humanización: ±4 cents y ±1.5 dB
    const cents = rnd(4);
    let rate = s.rate;
    // Tiempo real que dura la muestra desde su inicio útil
    const playable = (s.buffer.duration - s.offset) / rate;

    // ¿Hace falta bucle?
    const useLoop = sustained && s.loopBuffer && dur > (s.loopEnd - s.offset) / rate - 0.05;
    const src = ctx.createBufferSource();
    src.buffer = useLoop ? s.loopBuffer : s.buffer;
    if (useLoop) { src.loop = true; src.loopStart = s.loopStart; src.loopEnd = s.loopEnd; }
    if (src.detune && typeof src.detune.value === 'number') src.detune.value = cents;
    else rate *= Math.pow(2, cents / 1200);
    src.playbackRate.value = rate;

    // Ganancia: curva perceptual vel^1.6, acento +2.5 dB, humanización ±1.5 dB
    const G = (SLV[inst] || 0.22) * s.norm * Math.max(0.035, Math.pow(vel, 1.6))
      * (accent ? db(2.5) : 1) * db(rnd(1.5));

    // Brillo dinámico: pp oscuro, ff abierto (nunca por debajo de ~5 armónicos)
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    const open = Math.pow(vel, 1.3) * (accent ? 1.25 : 1);
    const cut = this._cap(Math.max(f * 5, lerp(900, 17000, clamp(open, 0, 1)) + 300 * reg));
    lp.frequency.value = cut;
    lp.Q.value = 0.5;

    const amp = this._gain(0);
    const p = amp.gain;
    p.setValueAtTime(0, t);
    const swell = (fam === 'strings' || fam === 'voices') && sustained && !accent && vel < 0.6;
    if (swell) {
      // crescendo natural de arco/voz: 150 ms (ppp) .. 60 ms (mp)
      const fi = Math.min(lerp(0.15, 0.06, vel / 0.6), dur * 0.7);
      p.linearRampToValueAtTime(G, t + fi);
    } else {
      p.linearRampToValueAtTime(G, t + 0.004); // respeta el ataque grabado, sin clic
    }

    let end;
    if (sustained) {
      const rel = releaseFor(inst, reg);
      const relEnd = t + dur;
      if (!useLoop && relEnd > t + playable - 0.05) {
        // muestra más corta que la nota y sin bucle: decae con la propia muestra
        end = t + playable;
        p.setTargetAtTime(0, Math.max(t + 0.01, end - 0.12), 0.03);
      } else {
        p.setValueAtTime(G, relEnd);
        p.setTargetAtTime(0, relEnd, rel / 3.5);
        end = relEnd + rel * 2;
        if (!useLoop) end = Math.min(end, t + playable);
      }
    } else if (damped) {
      // Teclado: suena mientras se pulsa (con la caída natural grabada) y el apagador corta.
      // Pianos: notas altas sin apagador y "pedal" implícito más largo en notas largas.
      let rel;
      if (inst === 'piano') rel = midi >= 89 ? 1.2 : lerp(0.45, 0.18, reg) + clamp(dur * 0.05, 0, 0.25);
      else if (inst === 'epiano') rel = 0.22;
      else if (inst === 'harpsichord') rel = 0.09;
      else rel = 0.12; // subbass
      const relEnd = t + dur;
      if (relEnd < t + playable - 0.05) {
        p.setValueAtTime(G, relEnd);
        p.setTargetAtTime(0, relEnd, rel / 3.5);
        end = Math.min(t + playable, relEnd + rel * 2);
      } else {
        end = t + playable;
        p.setTargetAtTime(0, Math.max(t + 0.01, end - 0.15), 0.04);
      }
    } else {
      // Pulsados/percutidos: la muestra entera; breve fundido final por si viene recortada
      end = t + playable;
      p.setTargetAtTime(0, Math.max(t + 0.01, end - 0.25), 0.06);
    }

    const panner = this._pan(this._sampleDest(inst), defaultPan(inst, midi) + (pan || 0));
    src.connect(lp); lp.connect(amp); amp.connect(panner);

    src.start(t, s.offset);
    src.stop(Math.max(end, t + 0.02));
    this.voices.add(src);
    this._addCleanup(src, () => {
      for (const n of [src, lp, amp, panner]) { try { n.disconnect(); } catch (e) { /* ya desconectado */ } }
    });
    src.onended = () => { this.voices.delete(src); this._clean(src); };
    return end;
  }
}
