// Paquete de instrumentos GRABADOS propios (public/samples/v1/, ver CREDITS.md y
// scripts/build-samples.py): orquesta de VSCO-2 Community Edition (CC0) y piano Salamander
// (CC-BY 3.0). Cada instrumento tiene una nota cada 3ª menor/4ª, dos capas de dinámica (p y f)
// y, donde existe, round-robin. Aquí vive:
//   - la carga perezosa (manifiesto + sólo las notas/capas que pide la partitura),
//   - el ruteo instrumento de la app -> instrumento grabado (registro, articulación corta/larga,
//     secciones de metales), con plegado de octava para quedar en el registro real,
//   - la reproducción realista: capas con fundido cruzado, round-robin, humanización, legato,
//     colas largas, "messa di voce" en cuerdas lentas y disposición orquestal en estéreo.

import { PACK_BASE, getDecodeCtx, decode } from './hall.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, k) => a + (b - a) * k;
const rnd = (s) => (Math.random() * 2 - 1) * s;
const db = (d) => Math.pow(10, d / 20);

// ---------------------------------------------------------------- manifiesto
let manifest = null;
let manifestFailed = false;
let manifestLoading = null;

/** Descarga el manifiesto (una vez). Resuelve true si el paquete está disponible. */
export function loadPack() {
  if (manifest) return Promise.resolve(true);
  if (manifestFailed) return Promise.resolve(false);
  if (manifestLoading) return manifestLoading;
  if (typeof fetch !== 'function') { manifestFailed = true; return Promise.resolve(false); }
  manifestLoading = (async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(PACK_BASE + 'manifest.json');
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const m = await res.json();
        for (const inst of Object.values(m.instruments)) {
          const ms = inst.zones.map((z) => z.m).filter(Number.isFinite);
          inst.lo = ms.length ? Math.min(...ms) : 0;
          inst.hi = ms.length ? Math.max(...ms) : 127;
        }
        manifest = m;
        manifestLoading = null;
        return true;
      } catch (e) {
        if (attempt === 1 && typeof console !== 'undefined') console.warn('[paquete] sin instrumentos propios, uso FluidR3:', e.message || e);
      }
    }
    manifestFailed = true;
    manifestLoading = null;
    return false;
  })();
  return manifestLoading;
}
export const packReady = () => !!manifest;
export const packFailed = () => manifestFailed;

// ---------------------------------------------------------------- ruteo
const SECTION = new Set(['vln-sus', 'vln-spic', 'vln-pizz', 'vln-trem', 'vla-sus', 'vc-sus', 'vc-spic', 'vc-pizz', 'vc-trem']);
const STRINGY = new Set(['vln-sus', 'vla-sus', 'vc-sus', 'cb-sus', 'vln-trem', 'vc-trem', 'solo-vln']);
// Instrumentos melódicos que ligan notas seguidas (legato)
const LEGATO = new Set(['violin', 'viola', 'cello', 'flute', 'oboe', 'clarinet', 'bassoon', 'horn', 'trumpet', 'trombone', 'piccolo']);

// Vibrato (cents de profundidad) de los solistas cuando la muestra entra en bucle
const VIBRATO = new Map([['solo-vln', 11], ['flute', 7], ['oboe', 8], ['clarinet', 3], ['piccolo', 6], ['bassoon', 5], ['horn-sus', 4], ['vc-sus', 6], ['vla-sus', 6], ['vln-sus', 5]]);
// Balance orquestal (dB) sobre la sonoridad medida de cada instrumento grabado
const MIX = {
  'vln-sus': -2, 'vln-spic': -2, 'vln-pizz': 0, 'vln-trem': -2, 'vla-sus': -3, 'vc-sus': 0, 'vc-spic': -1,
  'vc-pizz': 0, 'vc-trem': -2, 'cb-sus': 2, 'cb-pizz': 3, 'cb-spic': 1, 'solo-vln': 0, harp: 1,
  'horn-sus': -2, 'horn-stac': -2, 'tpt-sus': -3, 'tpt-stac': -3, 'tbn-sus': -2, 'tbn-stac': -2, 'tuba-sus': -2,
  flute: 1, oboe: 0, clarinet: 0, bassoon: -1, piccolo: -5,
  timp: 3, 'timp-roll': 0, glock: -5, marimba: -1, piano: 0,
  crash: -5, susp: -6, 'susp-roll': -4, gong: -3, bdrum: 5, snare: -6, shaker: -8,
};
const REF = -21; // dBFS de referencia (capa f a velocidad 1)

// Disposición orquestal (vista desde el público, seating "americano")
const PAN = {
  'vln-sus': -0.5, 'vln-spic': -0.45, 'vln-pizz': -0.45, 'vln-trem': -0.45, 'solo-vln': -0.3,
  'vla-sus': 0.12, 'vc-sus': 0.4, 'vc-spic': 0.4, 'vc-pizz': 0.4, 'vc-trem': 0.4,
  'cb-sus': 0.6, 'cb-pizz': 0.6, 'cb-spic': 0.6, harp: -0.62,
  flute: -0.12, piccolo: -0.18, oboe: 0.1, clarinet: -0.16, bassoon: 0.14,
  'horn-sus': -0.28, 'horn-stac': -0.28, 'tpt-sus': 0.16, 'tpt-stac': 0.16, 'tbn-sus': 0.34, 'tbn-stac': 0.34, 'tuba-sus': 0.46,
  timp: -0.08, 'timp-roll': -0.08, glock: 0.3, marimba: 0.24, piano: -0.18,
  crash: 0.22, susp: 0.25, 'susp-roll': 0.25, gong: 0.3, bdrum: 0.05, snare: 0.1, shaker: -0.3,
};
// Familia (bus de Orchestra) de cada instrumento grabado
const FAMILY = (id) => (/^(vln|vla|vc|cb|solo)/.test(id) ? 'strings'
  : /^(horn|tpt|tbn|tuba)/.test(id) ? 'brass'
    : /^(flute|oboe|clarinet|bassoon|piccolo)$/.test(id) ? 'winds'
      : /^(timp|crash|susp|gong|bdrum|snare|shaker)/.test(id) ? 'orchperc' : 'keys');

const strSus = (m) => (m >= 55 ? 'vln-sus' : m >= 48 ? 'vla-sus' : m >= 36 ? 'vc-sus' : 'cb-sus');
const strShort = (m) => (m >= 55 ? 'vln-spic' : m >= 36 ? 'vc-spic' : 'cb-spic');
const brassOf = (base, short) => `${base}-${short && base !== 'tuba' ? 'stac' : 'sus'}`;

/** Instrumento de la app -> voces grabadas [{id, db, pan?}] (null si no hay grabación propia). */
export function route(inst, midi, dur) {
  const short = dur < 0.3;
  const bshort = dur < 0.36;
  switch (inst) {
    case 'violin': return [{ id: short ? 'vln-spic' : 'solo-vln', db: 0 }];
    case 'strings': case 'strings2': return [{ id: short ? strShort(midi) : strSus(midi), db: 0 }];
    case 'tremolo': return [{ id: midi >= 55 ? 'vln-trem' : 'vc-trem', db: 0 }];
    case 'viola': return [{ id: short ? strShort(midi) : 'vla-sus', db: 0 }];
    case 'cello': return [{ id: short ? 'vc-spic' : 'vc-sus', db: 0 }];
    case 'contrabass': return [{ id: short ? 'cb-spic' : 'cb-sus', db: 0 }];
    case 'pizzicato': return [{ id: midi >= 55 ? 'vln-pizz' : midi >= 36 ? 'vc-pizz' : 'cb-pizz', db: 0 }];
    case 'brass':
      // sección de metales: trompetas arriba, trombones en el medio, tuba abajo, siempre con trompas
      if (midi >= 58) return [{ id: brassOf('tpt', bshort), db: 0 }, { id: brassOf('horn', bshort), db: -5 }];
      if (midi >= 40) return [{ id: brassOf('tbn', bshort), db: 0 }, { id: brassOf('horn', bshort), db: -5 }];
      return [{ id: 'tuba-sus', db: 0 }, { id: brassOf('tbn', bshort), db: -6 }];
    case 'horn': return [{ id: brassOf('horn', bshort), db: 0 }];
    case 'trumpet': return [{ id: brassOf('tpt', bshort), db: 0 }];
    case 'trombone': return [{ id: brassOf('tbn', bshort), db: 0 }];
    case 'tuba': return [{ id: 'tuba-sus', db: 0 }];
    case 'flute': case 'oboe': case 'clarinet': case 'bassoon': case 'piccolo':
    case 'harp': case 'piano': case 'marimba':
      return [{ id: inst, db: 0 }];
    // la flauta dulce y el laúd del soundfont General MIDI sonaban a MIDI: van a la flauta y el arpa grabadas
    case 'recorder': return [{ id: 'flute', db: -2 }];
    case 'lute': return [{ id: 'harp', db: -2 }];
    case 'glockenspiel': return [{ id: 'glock', db: 0 }];
    case 'timpaniM': return [{ id: 'timp', db: 0 }];
    default: return null;
  }
}
// Golpes sin altura -> instrumento grabado
const HIT = { crash: 'crash', gong: 'gong', cymbal: 'susp', taiko: 'bdrum', kick: 'bdrum', snare: 'snare', shaker: 'shaker', hat: 'shaker', timpani: 'timp' };
const HIT_VEL = { kick: 0.55, hat: 0.6 };

export const routable = (inst) => route(inst, 60, 1) !== null;

// Plegado de octava: un orquestador escribe dentro del registro real del instrumento
function fold(id, midi) {
  const I = manifest.instruments[id];
  const tol = id === 'timp' || id === 'timp-roll' ? 6 : id === 'piano' ? 9 : 4;
  let m = midi;
  while (m > I.hi + tol && m - 12 >= I.lo - tol) m -= 12;
  while (m < I.lo - tol && m + 12 <= I.hi + tol) m += 12;
  return m;
}
function nearestZone(I, midi) {
  let best = null, bd = 1e9;
  for (const z of I.zones) {
    if (!Number.isFinite(z.m)) return z;
    const d = Math.abs(z.m - midi) + (z.m < midi ? 0.01 : 0); // empate: preferir la de arriba (bajar suena más natural)
    if (d < bd) { bd = d; best = z; }
  }
  return best;
}

// Curva de velocidad (amplitud relativa a la capa f tocada a 0.85)
const A = (v) => 0.06 + 0.94 * Math.pow(clamp(v, 0, 1), 1.6);
const VF = 0.85;
// Capas y pesos según velocidad: p sola, fundido cruzado (potencia constante), f sola
function layerWeights(z, vel) {
  if (!z.layers.p) return [['f', 1]];
  if (vel <= 0.45) return [['p', 1]];
  if (vel >= 0.7) return [['f', 1]];
  const w = ((vel - 0.45) / 0.25) * Math.PI * 0.5;
  return [['p', Math.cos(w)], ['f', Math.sin(w)]];
}

// ---------------------------------------------------------------- caché de muestras
const CACHE = new Map(); // archivo -> { promise, data, failed }
const RR = new Map(); // id:zona:capa -> contador

function analyse(ctx, buffer, kind, len) {
  const sr = buffer.sampleRate;
  const nCh = buffer.numberOfChannels;
  const n = buffer.length;
  let peak = 0, peakAt = 0;
  for (let c = 0; c < nCh; c++) {
    const d = buffer.getChannelData(c);
    for (let i = 0; i < n; i++) { const a = d[i] < 0 ? -d[i] : d[i]; if (a > peak) { peak = a; peakAt = i; } }
  }
  if (peak < 1e-5) return null;
  // inicio real (salta el relleno del MP3): primera muestra sobre -45 dB del pico, menos 2 ms
  const thr = peak * 0.0056;
  let first = n;
  for (let c = 0; c < nCh; c++) {
    const d = buffer.getChannelData(c);
    for (let i = 0; i < Math.min(first, n); i++) if (Math.abs(d[i]) > thr) { first = i; break; }
  }
  const offset = Math.max(0, first / sr - 0.002);
  const data = { buffer, offset, loop: false, loopStart: 0, loopEnd: 0, peakAt: Math.max(0, peakAt / sr - offset) };
  if (kind === 'sus') {
    const useful = Math.min(len || buffer.duration - offset, buffer.duration - offset);
    const ls = offset + Math.min(1.0, useful * 0.33);
    const le = offset + useful - 0.3; // antes del fundido de salida
    if (le - ls > 0.8) {
      // bucle cerrado por fundido cruzado de potencia constante (sin clic ni salto de timbre)
      const x = Math.min(0.35, (le - ls) / 3);
      const nX = Math.floor(x * sr);
      const s0 = Math.floor(ls * sr) - nX;
      const e0 = Math.floor(le * sr) - nX;
      try {
        const lb = ctx.createBuffer(nCh, n, sr);
        for (let c = 0; c < nCh; c++) {
          const src = buffer.getChannelData(c);
          const dst = lb.getChannelData(c);
          dst.set(src);
          for (let i = 0; i < nX; i++) {
            const w = (i / nX) * Math.PI * 0.5;
            dst[e0 + i] = src[e0 + i] * Math.cos(w) + src[s0 + i] * Math.sin(w);
          }
        }
        data.buffer = lb;
        data.loop = true;
        data.loopStart = s0 / sr + x;
        data.loopEnd = (e0 + nX) / sr;
      } catch (e) { /* sin bucle */ }
    }
  }
  return data;
}

async function fetchFile(file, kind, len) {
  const ctx = getDecodeCtx();
  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(PACK_BASE + file);
      if (!res.ok) { if (res.status === 404) return null; throw new Error('HTTP ' + res.status); }
      return analyse(ctx, await decode(ctx, await res.arrayBuffer()), kind, len);
    } catch (e) { lastErr = e; }
  }
  if (lastErr && typeof console !== 'undefined') console.warn('[paquete]', file, lastErr.message || lastErr);
  return null;
}

/** Archivos (con su tipo y largo) que necesita una petición {inst, midi, dur, vel} o {hit}/{roll}. */
export function filesFor(req, out = new Map()) {
  if (!manifest) return out;
  const add = (id, z, layers) => {
    const I = manifest.instruments[id];
    for (const L of layers) for (const f of z.layers[L] || []) out.set(f, { kind: I.kind, len: z.len });
  };
  if (req.hit || req.roll) {
    const id = req.roll === 'timpani' ? 'timp-roll' : req.roll === 'cymbal' ? 'susp-roll' : HIT[req.hit || req.roll];
    const I = id && manifest.instruments[id];
    if (!I) return out;
    const z = Number.isFinite(I.zones[0].m) ? nearestZone(I, fold(id, Number.isFinite(req.midi) ? req.midi : 43)) : I.zones[0];
    add(id, z, Object.keys(z.layers));
    return out;
  }
  const voices = route(req.inst, req.midi, req.dur ?? 1);
  if (!voices) return out;
  for (const v of voices) {
    const I = manifest.instruments[v.id];
    if (!I) continue;
    const z = nearestZone(I, fold(v.id, req.midi));
    add(v.id, z, layerWeights(z, req.vel ?? 0.7).map(([L]) => L));
  }
  return out;
}

/** Descarga los archivos pedidos (8 en paralelo). Nunca lanza. */
export async function prepareFiles(files, tick) {
  const list = [...files.entries()];
  let next = 0;
  const worker = async () => {
    while (next < list.length) {
      const [file, { kind, len }] = list[next++];
      let e = CACHE.get(file);
      if (!e || (e.failed && !e.promise)) {
        e = { data: null, failed: false, promise: null };
        e.promise = fetchFile(file, kind, len).catch(() => null)
          .then((d) => { e.data = d; e.failed = !d; e.promise = null; return d; });
        CACHE.set(file, e);
      }
      if (e.promise) await e.promise;
      if (tick) tick();
    }
  };
  const ws = [];
  for (let i = 0; i < Math.min(8, list.length); i++) ws.push(worker());
  await Promise.all(ws);
  return list.filter(([f]) => CACHE.get(f)?.data).length;
}

/** ¿Están (o fallaron definitivamente) todos los archivos? */
export function filesReady(files) {
  for (const f of files.keys()) { const e = CACHE.get(f); if (!e || e.promise) return false; }
  return true;
}

const loaded = (f) => CACHE.get(f)?.data || null;

// Elige la muestra de una capa con round-robin
function pick(id, z, L) {
  const files = (z.layers[L] || []).filter(loaded);
  if (!files.length) return null;
  const k = `${id}:${z.m}:${L}`;
  const c = RR.get(k) || 0;
  RR.set(k, c + 1);
  return loaded(files[c % files.length]);
}
// Zona cargada más cercana (±5 st) si la ideal todavía no llegó
function zoneLoaded(I, midi, layers) {
  const zs = I.zones.filter((z) => layers.some((L) => (z.layers[L] || []).some(loaded)) || Object.values(z.layers).flat().some(loaded))
    .sort((a, b) => Math.abs(a.m - midi) - Math.abs(b.m - midi));
  const z = zs[0];
  if (!z) return null;
  return !Number.isFinite(z.m) || Math.abs(z.m - midi) <= 5 ? z : null;
}

function levelOf(id) {
  const I = manifest.instruments[id];
  return db(REF - I.rms + (MIX[id] || 0));
}

function releaseOf(id, reg) {
  if (id === 'vln-trem' || id === 'vc-trem') return 0.7;
  if (STRINGY.has(id)) return lerp(1.1, 0.65, reg); // cola de arco larga
  if (id === 'timp-roll') return 0.9;
  if (/^(horn|tpt|tbn|tuba)/.test(id)) return 0.45;
  return 0.38; // maderas
}

// ---------------------------------------------------------------- reproducción

/**
 * Toca una nota con el paquete. Devuelve el instante en que se apaga, o null si faltan muestras
 * (entonces SampledOrchestra prueba FluidR3 o la síntesis).
 */
export function playPack(orch, inst, midi, t, dur, { vel = 0.7, pan = 0, accent = false } = {}) {
  if (!manifest) return null;
  const voices = route(inst, midi, dur);
  if (!voices) return null;
  // Verifica que todas las voces tengan muestra antes de sonar (no media sección)
  const plan = [];
  for (const v of voices) {
    const I = manifest.instruments[v.id];
    if (!I) return null;
    const m = fold(v.id, midi);
    const ideal = nearestZone(I, m);
    const weights = layerWeights(ideal, vel);
    let z = ideal;
    if (!weights.some(([L]) => (z.layers[L] || []).some(loaded))) {
      z = zoneLoaded(I, m, weights.map(([L]) => L));
      if (!z) return null;
    }
    plan.push({ v, I, m, z });
  }
  const ctx = orch.ctx;
  t = Math.max(t, ctx.currentTime);
  dur = Math.max(0.05, dur);
  vel = clamp(vel, 0, 1);
  // legato: la nota anterior del mismo instrumento termina justo donde empieza ésta
  const last = orch._legato.get(inst);
  const legato = LEGATO.has(inst) && last && t - last.end > -0.12 && t - last.end < 0.05 && Math.abs(midi - last.midi) <= 12 && dur >= 0.3;
  orch._legato.set(inst, { end: t + dur, midi });
  let endAll = t;
  for (const { v, I, m, z } of plan) {
    let ws = layerWeights(z, vel).filter(([L]) => (z.layers[L] || []).some(loaded));
    if (!ws.length) ws = Object.keys(z.layers).filter((L) => z.layers[L].some(loaded)).map((L) => [L, 1]);
    for (const [L, w] of ws) {
      const s = pick(v.id, z, L);
      if (!s) continue;
      // nivel: curva de velocidad sobre la sonoridad natural de cada capa (p conserva su diferencia)
      const natural = L === 'p' && I.layerDb != null ? db(I.layerDb) : 1;
      let g = (A(vel) / A(VF)) / natural;
      if (L === 'p') g = Math.min(g, 2.5);
      g *= w * levelOf(v.id) * db(v.db) * (accent ? db(2) : 1) * db(rnd(1));
      const end = playOne(orch, { id: v.id, I, z, s, layer: L, m, t, dur, vel, accent, legato, g, pan: (v.id in PAN ? PAN[v.id] : 0) + (pan || 0), twoLayers: !!z.layers.p });
      endAll = Math.max(endAll, end);
    }
  }
  return endAll;
}

function playOne(orch, o) {
  const { id, I, z, s, m, vel, accent, legato, g } = o;
  const ctx = orch.ctx;
  const kind = I.kind;
  const reg = clamp((m - 21) / 87, 0, 1);
  // humanización: secciones un poco más sueltas que los solistas
  const section = SECTION.has(id) || /^(horn|tpt|tbn)/.test(id);
  const t = o.t + (kind === 'sus' ? Math.abs(rnd(0.008)) : rnd(0.003));
  const dur = o.dur;
  const cents = (Number.isFinite(z.m) ? (m - z.m) * 100 : 0) + (z.tune || 0) + rnd(section ? 6 : 2.5);
  const src = ctx.createBufferSource();
  src.buffer = s.buffer;
  let rate = 1;
  if (src.detune && typeof src.detune.value === 'number') src.detune.value = cents;
  else rate = Math.pow(2, cents / 1200);
  src.playbackRate.value = rate;
  const r = Math.pow(2, cents / 1200);
  const offset = s.offset + (legato && kind === 'sus' ? 0.07 : 0); // legato: se salta el ataque
  const playable = (s.buffer.duration - offset) / r;
  const useLoop = kind === 'sus' && s.loop && dur + 0.05 > (s.loopEnd - offset) / r;
  if (useLoop) { src.loop = true; src.loopStart = s.loopStart; src.loopEnd = s.loopEnd; }

  // brillo según dinámica (más sutil con dos capas: el timbre ya cambia con la grabación)
  let lp = null;
  if (kind !== 'perc') {
    lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    const open = clamp(Math.pow(vel, 1.25) * (accent ? 1.2 : 1), 0, 1);
    const f = 440 * Math.pow(2, (m - 69) / 12);
    lp.frequency.value = orch._cap(Math.max(f * 6, o.twoLayers ? lerp(9000, 20000, open) : lerp(4000, 20000, open)));
    lp.Q.value = 0.5;
  }
  const amp = orch._gain(0);
  const p = amp.gain;
  p.setValueAtTime(0, t);
  let end;
  if (kind === 'sus') {
    const fam = FAMILY(id);
    let a = 0.006;
    if (legato) a = 0.05;
    else if (!accent && vel < 0.6 && (fam === 'strings' || fam === 'winds')) a = Math.min(lerp(0.18, 0.07, vel / 0.6), dur * 0.6);
    if (o.cresc) {
      // redoble: crescendo de from a to a lo largo de la nota
      p.linearRampToValueAtTime(o.cresc[0], t + 0.05);
      p.linearRampToValueAtTime(o.cresc[1], t + dur);
    } else if (STRINGY.has(id) && dur >= 1.4 && !accent) {
      // messa di voce: notas largas de cuerda crecen y se relajan (cuerdas lentas)
      p.linearRampToValueAtTime(g * 0.55, t + a);
      p.linearRampToValueAtTime(g, t + dur * 0.45);
      p.linearRampToValueAtTime(g * 0.82, t + dur * 0.92);
    } else {
      p.linearRampToValueAtTime(g, t + a);
    }
    const rel = releaseOf(id, reg);
    const relEnd = t + dur;
    if (!useLoop && relEnd > t + playable - 0.05) {
      end = t + playable;
      p.setTargetAtTime(0, Math.max(t + 0.02, end - 0.25), 0.07);
    } else {
      p.setValueAtTime(o.cresc ? o.cresc[1] : STRINGY.has(id) && dur >= 1.4 && !accent ? g * 0.82 : g, relEnd);
      p.setTargetAtTime(0, relEnd, rel / 3.5);
      end = relEnd + rel * 2.2;
      if (!useLoop) end = Math.min(end, t + playable);
    }
  } else if (id === 'piano') {
    p.linearRampToValueAtTime(g, t + 0.003);
    // apagador al soltar; agudos sin apagador; "pedal" implícito más largo en notas largas
    const rel = m >= 89 ? 1.4 : lerp(0.6, 0.25, reg) + clamp(dur * 0.06, 0, 0.35);
    const relEnd = t + dur;
    if (relEnd < t + playable - 0.05) {
      p.setValueAtTime(g, relEnd);
      p.setTargetAtTime(0, relEnd, rel / 3.5);
      end = Math.min(t + playable, relEnd + rel * 2.2);
    } else {
      end = t + playable;
    }
  } else {
    // pulsados, staccatos y percusión: la muestra entera (ya trae su caída y su fundido)
    p.linearRampToValueAtTime(g, t + 0.002);
    end = t + playable;
  }
  const panner = orch._pan(orch._packDest(FAMILY(id)), o.pan);
  if (lp) { src.connect(lp); lp.connect(amp); } else src.connect(amp);
  amp.connect(panner);
  // vibrato con retardo en notas largas de solista: el loop de la muestra es quieto y delata la máquina
  let vib = null, vibG = null;
  if (kind === 'sus' && useLoop && dur >= 0.9 && VIBRATO.has(id) && src.detune && typeof src.detune.setValueAtTime === 'function') {
    vib = ctx.createOscillator();
    vib.frequency.value = 5 + Math.random() * 0.8; // fase y velocidad libres en cada nota
    vibG = ctx.createGain();
    vibG.gain.setValueAtTime(0, t);
    vibG.gain.setValueAtTime(0, t + 0.3);
    vibG.gain.linearRampToValueAtTime(VIBRATO.get(id), t + 0.75);
    vib.connect(vibG); vibG.connect(src.detune);
    vib.start(t + 0.25); vib.stop(Math.max(end, t + 0.3));
  }
  src.start(t, offset);
  src.stop(Math.max(end, t + 0.02));
  orch.voices.add(src);
  orch._addCleanup(src, () => {
    for (const n of [src, lp, amp, panner, vib, vibG]) { if (n) try { n.disconnect(); } catch (e) { /* ya */ } }
  });
  src.onended = () => { orch.voices.delete(src); orch._clean(src); };
  return end;
}

/** Golpe de percusión grabado; null si no hay muestra. */
export function hitPack(orch, kind, t, { vel = 0.8, pan = 0, midi } = {}) {
  if (!manifest) return null;
  const id = HIT[kind];
  const I = id && manifest.instruments[id];
  if (!I) return null;
  vel = clamp(vel * (HIT_VEL[kind] || 1), 0, 1);
  const m = Number.isFinite(I.zones[0].m) ? fold(id, Number.isFinite(midi) ? midi : 43) : null;
  const z = m == null ? I.zones[0] : nearestZone(I, m);
  const ws = layerWeights(z, vel).filter(([L]) => (z.layers[L] || []).some(loaded));
  if (!ws.length) return null;
  t = Math.max(t, orch.ctx.currentTime);
  let end = t;
  for (const [L, w] of ws) {
    const s = pick(id, z, L);
    const natural = L === 'p' && I.layerDb != null ? db(I.layerDb) : 1;
    let g = (A(vel) / A(VF)) / natural;
    if (L === 'p') g = Math.min(g, 2.5);
    g *= w * levelOf(id) * db(rnd(1));
    end = Math.max(end, playOne(orch, { id, I, z, s, layer: L, m: m ?? 60, t, dur: 0.1, vel, accent: false, legato: false, g, pan: (PAN[id] || 0) + (pan || 0), twoLayers: !!z.layers.p }));
  }
  return end;
}

/** Redoble grabado: timbal (bucle con crescendo) o platillo suspendido (llega al pico en t+dur). */
export function rollPack(orch, kind, t, dur, { from = 0.1, to = 0.9, midi } = {}) {
  if (!manifest) return null;
  const ctx = orch.ctx;
  t = Math.max(t, ctx.currentTime);
  if (kind === 'timpani') {
    const id = 'timp-roll';
    const I = manifest.instruments[id];
    if (!I) return null;
    const m = fold(id, Number.isFinite(midi) ? midi : 43);
    const z = nearestZone(I, m);
    const L = z.layers.f && (z.layers.f || []).some(loaded) ? 'f' : 'p';
    const s = pick(id, z, L);
    if (!s) return null;
    const base = levelOf(id) / (L === 'p' && I.layerDb != null ? db(I.layerDb) : 1);
    const g0 = base * A(from) / A(VF);
    const g1 = base * A(to) / A(VF);
    return playOne(orch, { id, I, z, s, layer: L, m, t, dur, vel: to, accent: false, legato: false, g: g1, cresc: [g0, g1], pan: PAN[id], twoLayers: true });
  }
  if (kind === 'cymbal') {
    const id = 'susp-roll';
    const I = manifest.instruments[id];
    if (!I) return null;
    const z = I.zones[0];
    const s = pick(id, z, 'f');
    if (!s) return null;
    // el redoble grabado ya es un crescendo: se alinea su pico con el final pedido (t + dur)
    const g = levelOf(id) * A(to) / A(VF);
    const lead = Math.max(0, s.peakAt - dur); // si el pico llega después de dur, se entra más adelante
    const off = s.offset + lead;
    const startAt = t + Math.max(0, dur - s.peakAt);
    const end = startAt + (s.buffer.duration - off);
    const src = ctx.createBufferSource();
    src.buffer = s.buffer;
    const amp = orch._gain(0);
    amp.gain.setValueAtTime(0, startAt);
    amp.gain.linearRampToValueAtTime(g, startAt + 0.08);
    const panner = orch._pan(orch._packDest('orchperc'), PAN[id]);
    src.connect(amp); amp.connect(panner);
    src.start(startAt, off);
    src.stop(end);
    orch.voices.add(src);
    orch._addCleanup(src, () => { for (const n of [src, amp, panner]) { try { n.disconnect(); } catch (e) { /* ya */ } } });
    src.onended = () => { orch.voices.delete(src); orch._clean(src); };
    return t + dur;
  }
  return null;
}
