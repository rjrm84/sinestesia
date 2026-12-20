// Interpretación: cómo se TOCA la partitura del cuadro.
// La composición (emotion.js) decide qué notas suenan; acá un "intérprete" decide cómo:
//   - rubato: cada frase se demora al final y la última cadencia se retiene (nadie toca en la rejilla),
//   - dinámica de frase: cada sección crece y se apaga (messa di voce),
//   - la melodía canta por encima del acompañamiento,
//   - y un estilo elegible que reorquesta: piano solo, guitarra, coro, orquesta o épico.
// Ideas trianguladas con Grok y Gemini (micro-timing, rubato, pedal, voicings, articulación).

export const STYLES = {
  auto: { label: 'Automático (según la época)', rubato: 0.1 },
  piano: { label: 'Piano solo', rubato: 0.18 },
  guitarra: { label: 'Guitarra', rubato: 0.12 },
  orquesta: { label: 'Orquesta', rubato: 0.12 },
  coro: { label: 'Coro que canta', rubato: 0.2 },
  epico: { label: 'Épico de película', rubato: 0.03 },
  luz: { label: 'La luz del cuadro (física óptica)', rubato: 0.1 },
};
export const STYLE_IDS = Object.keys(STYLES);

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
// Pliega una nota por octavas hasta que quede en el registro [lo, hi]
const fold = (m, lo, hi) => { while (m < lo) m += 12; while (m > hi) m -= 12; return m; };

/** Rubato: deforma el tiempo de cada sección (se demora hacia el final; la última, mucho más). */
export function warpFor(timeline, rubato, { band = false } = {}) {
  if (!timeline?.length || !(rubato > 0)) return (t) => t;
  const secs = timeline.map((s, i) => ({
    t: s.t, d: Math.max(1e-6, s.dur),
    // los géneros de banda mantienen el pulso: sólo respira el final
    a: i === timeline.length - 1 ? rubato * 3 + 0.25 : band ? 0 : rubato * (0.6 + 0.8 * (s.level ?? 0.5)),
  }));
  let shift = 0;
  for (const s of secs) { s.shift = shift; shift += (s.d * s.a) / 4; }
  const end = secs.at(-1).t + secs.at(-1).d;
  return (t) => {
    if (t < secs[0].t) return t;
    if (t >= end) return t + shift;
    let k = secs.length - 1;
    while (k > 0 && t < secs[k].t) k--;
    const s = secs[k];
    const x = clamp((t - s.t) / s.d, 0, 1);
    return s.t + s.shift + s.d * (x + (s.a * x ** 4) / 4);
  };
}

const sectionAt = (timeline, t) => {
  let k = timeline.length - 1;
  while (k > 0 && t < timeline[k].t - 1e-6) k--;
  return timeline[Math.max(0, k)];
};

/** Agrupa notas que empiezan juntas (acordes). */
function chords(notes) {
  const out = [];
  const sorted = [...notes].sort((a, b) => a.t - b.t);
  for (const n of sorted) {
    const g = out.at(-1);
    if (g && Math.abs(n.t - g[0].t) < 0.006) g.push(n); else out.push([n]);
  }
  return out;
}

/** Saca notas repetidas (misma altura, casi al mismo tiempo): un solo intérprete no las duplica. */
function dedupe(notes) {
  const seen = new Map();
  const out = [];
  for (const n of [...notes].sort((a, b) => a.t - b.t || (b.mel || 0) - (a.mel || 0))) {
    const prev = seen.get(n.midi);
    if (prev && n.t - prev.t < 0.04) { prev.dur = Math.max(prev.dur, n.dur); prev.vel = Math.max(prev.vel, n.vel); continue; }
    seen.set(n.midi, n);
    out.push(n);
  }
  return out;
}

/** Piano solo: mano izquierda y derecha, pedal hasta el cambio de acorde, acordes apenas arpegiados. */
function asPiano(notes, timeline, R) {
  const ns = dedupe(notes.map((n) => ({ ...n, inst: 'piano', midi: n.mel ? fold(n.midi, 60, 96) : fold(n.midi, 31, 79) })));
  const out = [];
  for (const g of chords(ns)) {
    const mel = g.filter((n) => n.mel);
    // acompañamiento: el bajo y hasta 4 notas (un pianista tiene 10 dedos, no una orquesta)
    let acc = g.filter((n) => !n.mel).sort((a, b) => a.midi - b.midi);
    if (acc.length > 5) acc = [acc[0], ...acc.slice(-4)];
    acc.forEach((n, k) => {
      const sec = sectionAt(timeline, n.t);
      const pedal = sec ? Math.min(sec.t + sec.dur - n.t + 0.08, 4.5) : n.dur; // pedal: suena hasta el cambio de acorde
      out.push({ ...n, t: n.t + k * (0.009 + R() * 0.006), dur: Math.max(n.dur, pedal), vel: n.vel * (k === 0 ? 0.9 : 0.72) });
    });
    // la melodía se adelanta unos milisegundos y canta más fuerte (así tocan los pianistas)
    mel.forEach((n) => out.push({ ...n, t: Math.max(0, n.t - 0.012), vel: Math.min(1, n.vel * 1.08 + 0.06) }));
  }
  return out;
}

/** Guitarra: acordes rasgueados y, si duran, punteo de arpegio (pulgar en el bajo). */
function asGuitar(notes, beat, R) {
  const ns = dedupe(notes.map((n) => ({ ...n, inst: 'guitar', midi: n.mel ? fold(n.midi, 59, 86) : fold(n.midi, 40, 71) })));
  const out = [];
  for (const g of chords(ns)) {
    g.filter((n) => n.mel).forEach((n) => out.push({ ...n, vel: Math.min(1, n.vel * 1.1 + 0.05) }));
    const acc = g.filter((n) => !n.mel).sort((a, b) => a.midi - b.midi).slice(0, 6);
    if (!acc.length) continue;
    const D = Math.max(...acc.map((n) => n.dur));
    if (D >= beat * 1.5 && acc.length >= 2) {
      // punteo p-i-m-a-m-i en corcheas
      const pat = [0, 2, 1, 3, 2, 1];
      const step = beat / 2;
      const n = Math.max(2, Math.floor(D / step));
      for (let s = 0; s < n; s++) {
        const src = acc[s === 0 ? 0 : Math.min(acc.length - 1, pat[s % pat.length] % acc.length)];
        out.push({ ...src, t: src.t + s * step + (R() - 0.5) * 0.012, dur: Math.min(D - s * step, beat * 2), vel: src.vel * (s % 4 === 0 ? 0.85 : 0.62) });
      }
    } else {
      // rasgueo hacia abajo: del grave al agudo, ~20 ms entre cuerdas
      acc.forEach((n, k) => out.push({ ...n, t: n.t + k * 0.02, vel: n.vel * (0.8 - k * 0.03) }));
    }
  }
  return out;
}

/** Coro: la melodía la canta una voz en «aah», el resto lo sostiene el coro en «ooh», sin figuras rápidas. */
function asChoir(notes, beat) {
  const ns = notes
    .filter((n) => n.mel || n.dur >= beat * 0.7)
    .map((n) => (n.mel
      ? { ...n, inst: 'choir', midi: fold(n.midi, 57, 79), dur: n.dur * 1.12, vel: Math.min(1, n.vel * 1.05 + 0.05) }
      : { ...n, inst: 'voices', midi: fold(n.midi, 43, 74), dur: n.dur * 1.1, vel: n.vel * 0.78 }));
  const out = [];
  for (const g of chords(dedupe(ns))) {
    const acc = g.filter((n) => !n.mel).sort((a, b) => a.midi - b.midi);
    const keep = acc.length > 4 ? [acc[0], ...acc.slice(-3)] : acc; // cuatro voces: bajo, tenor, contralto, soprano
    out.push(...g.filter((n) => n.mel), ...keep);
  }
  return out;
}

/** Épico: la orquesta del cuadro + taikos, ostinato de cuerdas, coro grande y un bajo que empuja. */
function epicLayer(notes, timeline, beat, meter) {
  const add = [];
  const hits = [];
  const rolls = [];
  let climax = 0;
  timeline.forEach((s, i) => { if ((s.level ?? 0) > (timeline[climax].level ?? 0)) climax = i; });
  timeline.forEach((s, i) => {
    const L = s.level ?? 0.5;
    const inSec = notes.filter((n) => !n.mel && n.t >= s.t - 0.01 && n.t < s.t + s.dur);
    const low = inSec.length ? Math.min(...inSec.map((n) => n.midi)) : null;
    const bars = Math.max(1, Math.round(s.dur / (beat * meter)));
    // taikos: latido en las partes suaves, patrón de guerra en las fuertes
    const pat = L > 0.55 ? [[0, 1], [1.5, 0.55], [2, 0.8], [3, 0.6], [3.5, 0.75]] : L > 0.3 ? [[0, 0.85], [2.5, 0.5]] : [[0, 0.6]];
    for (let b = 0; b < bars; b++) {
      for (const [p, v] of pat) {
        const t = s.t + (b * meter + (p * meter) / 4) * beat;
        if (t < s.t + s.dur - 0.01) hits.push({ k: 'h', kind: 'taiko', t, vel: clamp(v * (0.45 + L * 0.6), 0.2, 1) });
      }
      if (L > 0.55 && b === bars - 1 && i + 1 === climax) {
        for (let q = 0; q < 4; q++) hits.push({ k: 'h', kind: 'tom', t: s.t + (b * meter + meter - 1 + q / 4) * beat, vel: 0.5 + q * 0.12 });
      }
    }
    if (low != null) {
      if (L > 0.3) add.push({ k: 'n', inst: 'subbass', midi: fold(low, 28, 39), t: s.t, dur: s.dur, vel: 0.35 + L * 0.4 });
      // ostinato de cuerdas en corcheas (spiccato): raíz, raíz, octava, raíz
      if (L > 0.5) {
        const o = fold(low, 45, 56);
        const n = Math.floor(s.dur / (beat / 2));
        for (let q = 0; q < n; q++) add.push({ k: 'n', inst: 'strings', midi: [o, o, o + 12, o][q % 4], t: s.t + (q * beat) / 2, dur: 0.22, vel: (q % 4 === 0 ? 0.75 : 0.55) * (0.6 + L * 0.4) });
      }
      // coro grande sobre los acordes largos
      if (L > 0.45) {
        const tones = [...new Set(inSec.filter((n) => n.dur >= beat && n.t < s.t + 0.05).map((n) => fold(n.midi, 55, 76)))].slice(0, 4);
        tones.forEach((m) => add.push({ k: 'n', inst: 'choir', midi: m, t: s.t, dur: s.dur, vel: 0.3 + L * 0.45 }));
      }
    }
    if (i === climax) {
      hits.push({ k: 'h', kind: 'crash', t: s.t, vel: 0.9 }, { k: 'h', kind: 'gong', t: s.t, vel: 0.8 });
      if (s.t - beat * 2 > 0) rolls.push({ k: 'r', kind: 'timpani', t: s.t - beat * 2, dur: beat * 2, from: 0.2, to: 0.95 });
    }
  });
  const last = timeline.at(-1);
  if (last) hits.push({ k: 'h', kind: 'taiko', t: last.t, vel: 1 }, { k: 'h', kind: 'gong', t: last.t + 0.02, vel: 0.6 });
  return [...add, ...hits, ...rolls];
}

/**
 * Interpreta una partitura: devuelve una nueva (no modifica la original).
 * @param {{events:any[], timeline:any[], duration:number, tempo:number}} score
 * @param {string} style  una de STYLE_IDS
 * @param {{meter?:number, band?:boolean, seed?:number}} [o]
 */
export function perform(score, style = 'auto', { meter = 4, band = false, seed = 1 } = {}) {
  const S = STYLES[style] || STYLES.auto;
  const R = rng(seed * 2654435761);
  const beat = 60 / (score.tempo || 72);
  const timeline = score.timeline || [];
  let notes = score.events.filter((e) => e.k === 'n');
  let other = score.events.filter((e) => e.k !== 'n');

  if (style === 'piano') { notes = asPiano(notes, timeline, R); other = other.filter((e) => e.k === 'fx'); }
  else if (style === 'guitarra') { notes = asGuitar(notes, beat, R); other = other.filter((e) => e.k === 'fx'); }
  else if (style === 'coro') { notes = asChoir(notes, beat); other = other.filter((e) => e.k === 'fx' || (e.k === 'h' && e.kind === 'gong')); }
  else if (style === 'epico') {
    // sin la batería de banda: la reemplazan los taikos
    other = other.filter((e) => e.k === 'fx' || (e.k === 'h' && ['gong', 'crash', 'timpani', 'cymbal'].includes(e.kind)) || (e.k === 'r' && e.kind === 'timpani'));
    const extra = epicLayer(notes, timeline, beat, meter);
    notes = [...notes, ...extra.filter((e) => e.k === 'n')];
    other = [...other, ...extra.filter((e) => e.k !== 'n')];
  }

  // dinámica de frase: cada sección crece hasta el medio y se apaga; la melodía, por encima
  notes = notes.map((n) => {
    const s = sectionAt(timeline, n.t);
    const x = s ? clamp((n.t - s.t) / Math.max(1e-6, s.dur), 0, 1) : 0.5;
    const arc = 0.88 + 0.22 * Math.sin(Math.PI * x);
    return { ...n, vel: clamp(n.vel * arc + (n.mel && style === 'auto' ? 0.04 : 0), 0.05, 1) };
  });

  // rubato (los géneros de banda conservan el pulso salvo que los toque un solista)
  const W = warpFor(timeline, S.rubato, { band: band && !['piano', 'coro', 'guitarra'].includes(style) });
  const warpEv = (e) => {
    const t = W(e.t);
    return e.dur != null ? { ...e, t, dur: Math.max(0.02, W(e.t + e.dur) - t) } : { ...e, t };
  };
  const events = [...notes, ...other].map(warpEv).sort((a, b) => a.t - b.t);
  const tl = timeline.map((s) => { const t = W(s.t); return { ...s, t, dur: W(s.t + s.dur) - t }; });
  const end = events.reduce((m, e) => Math.max(m, e.t + (e.dur || 0)), 0);
  return { ...score, events, timeline: tl, duration: Math.max(W(score.duration), end + 2.5), style };
}
