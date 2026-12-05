// Sala real para la reverb: respuesta al impulso estéreo de la Usina del Arte (Buenos Aires),
// de la biblioteca OpenAIR (CC BY 4.0, ver CREDITS.md). Se descarga una vez (≈55 kB), se decodifica
// a 44,1 kHz y se comparte entre todos los contextos (un AudioBuffer sirve para cualquier contexto
// con la misma frecuencia de muestreo). Mientras no llega, Orchestra usa su impulso sintético.

export const PACK_BASE = 'samples/v1/';
const IR_FILE = 'ir/usina-del-arte-s1-p5.mp3';

let hall = null; // AudioBuffer listo
let loading = null;
let decodeCtx = null;

export function getDecodeCtx() {
  if (decodeCtx) return decodeCtx;
  const g = globalThis;
  const OAC = g.OfflineAudioContext || g.webkitOfflineAudioContext;
  if (OAC) {
    try { decodeCtx = new OAC(1, 1, 44100); return decodeCtx; } catch (e) { /* probar AudioContext */ }
  }
  const AC = g.AudioContext || g.webkitAudioContext;
  if (AC) {
    try { decodeCtx = new AC({ sampleRate: 44100 }); } catch (e) { decodeCtx = new AC(); }
    return decodeCtx;
  }
  throw new Error('Web Audio no disponible para decodificar');
}

export function decode(ctx, arrayBuffer) {
  return new Promise((resolve, reject) => {
    // Forma con callbacks para Safari antiguo; la promesa (si existe) también resuelve.
    const p = ctx.decodeAudioData(arrayBuffer, resolve, reject);
    if (p && typeof p.then === 'function') p.then(resolve, reject);
  });
}

// Quita el silencio inicial (relleno del MP3) para que el pre-delay sea el que elige Orchestra
function trimOnset(ctx, buf) {
  const n = buf.numberOfChannels;
  let peak = 0;
  for (let c = 0; c < n; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; } }
  if (peak <= 0) return buf;
  let first = buf.length;
  for (let c = 0; c < n; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < Math.min(first, d.length); i++) if (Math.abs(d[i]) > peak * 0.02) { first = i; break; }
  }
  first = Math.max(0, first - 8);
  if (first === 0) return buf;
  const out = ctx.createBuffer(n, buf.length - first, buf.sampleRate);
  for (let c = 0; c < n; c++) out.getChannelData(c).set(buf.getChannelData(c).subarray(first));
  return out;
}

/** Descarga la sala (una sola vez). Nunca lanza: si falla, queda el impulso sintético. */
export function loadHall() {
  if (hall || loading) return loading || Promise.resolve(hall);
  if (typeof fetch !== 'function') return Promise.resolve(null);
  loading = (async () => {
    try {
      const res = await fetch(PACK_BASE + IR_FILE);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const ctx = getDecodeCtx();
      hall = trimOnset(ctx, await decode(ctx, await res.arrayBuffer()));
    } catch (e) {
      if (typeof console !== 'undefined') console.warn('[sala] uso la reverb sintética:', e.message || e);
      hall = null;
    }
    loading = null;
    return hall;
  })();
  return loading;
}

/** La respuesta de la sala si ya está y coincide la frecuencia de muestreo; si no, null. */
export function hallFor(sampleRate) {
  return hall && hall.sampleRate === sampleRate ? hall : null;
}
