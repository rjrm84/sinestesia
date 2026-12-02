// Motor de emociones: qué notas, intervalos, modos, acordes, tempos y timbres tiene cada emoción,
// y un compositor que arma una pieza con arco dramático (intro → crecimiento → clímax → resolución).
// La misma partitura sirve para: el modo Emoción, la biblioteca y el recorrido de cuadros.

import { parseChord } from './synth.js';

const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const ES = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
export const esNote = (n) => ES[n[0]] + (n[1] === '#' ? '♯' : n[1] === 'b' ? '♭' : '');

const MODES = {
  jonico: { name: 'mayor (jónico)', steps: [0, 2, 4, 5, 7, 9, 11] },
  eolico: { name: 'menor natural (eólico)', steps: [0, 2, 3, 5, 7, 8, 10] },
  armonico: { name: 'menor armónico', steps: [0, 2, 3, 5, 7, 8, 11] },
  dorico: { name: 'dórico', steps: [0, 2, 3, 5, 7, 9, 10] },
  frigio: { name: 'frigio', steps: [0, 1, 3, 5, 7, 8, 10] },
  lidio: { name: 'lidio', steps: [0, 2, 4, 6, 7, 9, 11] },
  mixolidio: { name: 'mixolidio', steps: [0, 2, 4, 5, 7, 9, 10] },
};

const INTERVAL = {
  1: '2ª menor', 2: '2ª mayor', 3: '3ª menor', 4: '3ª mayor', 5: '4ª justa', 6: 'tritono',
  7: '5ª justa', 8: '6ª menor', 9: '6ª mayor', 10: '7ª menor', 11: '7ª mayor', 12: 'octava',
};

// progs: acordes como [semitonos desde la tónica, calidad]; sig: intervalos firma (semitonos, signo = dirección)
export const EMOTIONS = {
  alegria: {
    label: 'Alegría', emoji: '☀️', color: '#f5b83d', tonic: 2, mode: 'jonico', tempo: [116, 132], arc: 'build',
    sig: [4, 7, -3, 9], contour: 'up',
    progs: [[[0, ''], [7, ''], [9, 'm'], [5, '']], [[0, ''], [5, ''], [7, ''], [0, '']]],
    rhythms: [[0.5, 0.5, 1, 0.5, 0.5, 1], [1, 0.5, 0.5, 1, 1], [0.5, 0.5, 0.5, 0.5, 2]],
    lead: 'flute', lead2: 'violin', pad: 'strings', bass: 'pizzicato', texture: 'arpUp', texInst: 'harp',
    perc: 'light', ending: 'cadence',
    why: 'Terceras mayores y quintas que suben: el oído las siente como luz y apertura. La progresión I–V–vi–IV avanza sin dudas, luego I–IV–V–I cierra con una cadencia perfecta y las corcheas empujan hacia delante.',
    paint: { style: 'impresionista', palette: ['#ffd36e', '#ffb347', '#7cc36a', '#3a7d44', '#fff4c2'], elements: ['sol', 'campo', 'flores', 'nubes'], turbulence: 0.45, horizon: 0.55 },
  },
  tristeza: {
    label: 'Tristeza', emoji: '🌧️', color: '#5b7db8', tonic: 2, mode: 'eolico', tempo: [56, 66], arc: 'fade',
    sig: [-1, -3, -8, 3], contour: 'down',
    progs: [[[0, 'm'], [10, ''], [8, ''], [7, '']], [[0, 'm'], [8, ''], [3, ''], [10, '']], [[0, 'm'], [5, 'm'], [7, 'm'], [0, 'm']]],
    rhythms: [[2, 1, 1], [1.5, 0.5, 2], [3, 1], [1, 1, 2]],
    lead: 'cello', lead2: 'violin', pad: 'strings', bass: 'contrabass', texture: 'brokenSlow', texInst: 'piano',
    perc: 'swells', ending: 'fade',
    why: 'La 2ª menor descendente es el "suspiro" del lamento barroco; la 6ª menor oscurece el modo. El bajo baja por grados (i–VII–VI–V), como quien se hunde, y el tempo lento deja respirar el silencio.',
    paint: { style: 'nocturno', palette: ['#1d2b4a', '#3c5a8a', '#2c3e50', '#141b2b', '#c7d7f0'], elements: ['luna', 'agua', 'niebla', 'árboles'], turbulence: 0.2, horizon: 0.62 },
  },
  incertidumbre: {
    label: 'Incertidumbre', emoji: '🌫️', color: '#9a8fb5', tonic: 0, mode: 'lidio', tempo: [70, 82], arc: 'unresolved',
    sig: [6, -1, 2, -6], contour: 'wander',
    progs: [[[0, 'sus2'], [1, 'maj7'], [6, 'm7b5'], [7, 'sus4']], [[0, 'sus4'], [8, 'aug'], [2, '7'], [7, 'sus4']]],
    rhythms: [[1.5, 1, 1.5], [0.5, 1.5, 2], [1, 0.75, 0.25, 2]],
    lead: 'celesta', lead2: 'flute', pad: 'synthpad', bass: 'contrabass', texture: 'ostinato', texInst: 'pizzicato',
    perc: 'tense', ending: 'suspended',
    why: 'El tritono (la 4ª aumentada, "diabolus in musica") divide la octava justo a la mitad: no pertenece a ningún lado. Los acordes suspendidos no tienen tercera, así que no son ni mayores ni menores, y la frase termina sin volver a casa.',
    paint: { style: 'abstracto', palette: ['#8f8aa8', '#c9c3d8', '#5e6b7a', '#2e3440', '#e7e1f5'], elements: ['niebla', 'nubes', 'agua'], turbulence: 0.6, horizon: 0.5 },
  },
  miedo: {
    label: 'Miedo', emoji: '🕯️', color: '#8a3a4f', tonic: 4, mode: 'frigio', tempo: [84, 96], arc: 'build',
    sig: [1, 6, -1, -11], contour: 'wander',
    progs: [[[0, 'm'], [1, ''], [0, 'm'], [11, 'dim']], [[0, 'm'], [6, 'dim'], [1, ''], [0, 'm']]],
    rhythms: [[0.5, 0.5, 3], [0.25, 0.25, 0.5, 3], [2, 2]],
    lead: 'violin', lead2: 'choir', pad: 'strings', bass: 'contrabass', texture: 'heartbeat', texInst: 'cello',
    perc: 'horror', ending: 'stab',
    why: 'El modo frigio pone una 2ª menor justo encima de la tónica: un roce constante. El acorde de bII (napolitano) y el disminuido suenan a amenaza, y un pulso grave imita el latido acelerado.',
    paint: { style: 'expresionista', palette: ['#2b0f14', '#5a1f2b', '#1a1a1a', '#0b0b0b', '#c43b3b'], elements: ['montañas', 'nubes', 'figura', 'niebla'], turbulence: 0.85, horizon: 0.66 },
  },
  ira: {
    label: 'Ira', emoji: '🔥', color: '#d6452f', tonic: 9, mode: 'armonico', tempo: [138, 152], arc: 'wave',
    sig: [7, 5, -6, 12], contour: 'up',
    progs: [[[0, 'm'], [8, ''], [10, ''], [0, 'm']], [[0, 'm'], [1, ''], [10, ''], [7, '']]],
    rhythms: [[0.5, 0.5, 0.5, 0.5, 1, 1], [0.25, 0.25, 0.5, 1, 2], [1, 1, 0.5, 0.5, 1]],
    lead: 'brass', lead2: 'strings', pad: 'strings', bass: 'subbass', texture: 'spiccato', texInst: 'strings',
    perc: 'war', ending: 'stab',
    why: 'El ostinato martilla fundamental y quinta, saltos de quinta y octava en la melodía; el menor armónico añade la 2ª aumentada (Fa–Sol♯), áspera. Taikos, timbales y metales al frente: energía que no se contiene.',
    paint: { style: 'expresionista', palette: ['#3b0d0d', '#b3261e', '#5c1a10', '#160606', '#ff8a3d'], elements: ['montañas', 'nubes', 'olas'], turbulence: 1, horizon: 0.6 },
  },
  calma: {
    label: 'Calma', emoji: '🌊', color: '#4fb0a5', tonic: 5, mode: 'lidio', tempo: [58, 66], arc: 'wave',
    sig: [5, 2, 7, -2], contour: 'arch',
    progs: [[[0, 'maj7'], [2, ''], [0, 'maj7'], [2, '']], [[0, 'maj7'], [9, 'm7'], [5, 'maj7'], [7, 'sus4']]],
    rhythms: [[2, 2], [3, 1], [1, 1, 2]],
    lead: 'flute', lead2: 'harp', pad: 'synthpad', bass: 'cello', texture: 'arpUp', texInst: 'harp',
    perc: 'none', ending: 'cadence',
    why: 'Cuartas y quintas son los intervalos más "abiertos" después de la octava. La 4ª aumentada del lidio flota sin tensión y la alternancia I–II no tiene prisa por llegar a ningún sitio.',
    paint: { style: 'acuarela', palette: ['#a8dadc', '#e0f2f1', '#81b29a', '#457b9d', '#fdfcdc'], elements: ['agua', 'sol', 'nubes', 'árboles'], turbulence: 0.15, horizon: 0.55 },
  },
  nostalgia: {
    label: 'Nostalgia', emoji: '📼', color: '#c98b5a', tonic: 7, mode: 'mixolidio', tempo: [70, 78], arc: 'wave',
    sig: [9, -2, -1, 4], contour: 'arch',
    progs: [[[0, 'maj7'], [4, 'm7'], [5, 'maj7'], [5, 'm']], [[0, ''], [9, 'm'], [5, ''], [5, 'm']]],
    rhythms: [[1.5, 0.5, 2], [1, 1, 1, 1], [2, 1, 1]],
    lead: 'epiano', lead2: 'horn', pad: 'strings', bass: 'cello', texture: 'brokenSlow', texInst: 'piano',
    perc: 'swells', ending: 'cadence',
    why: 'La 6ª mayor que sube es la de "érase una vez"; el truco es el acorde iv menor prestado (IV → iv): lo dulce que de pronto se vuelve agridulce, como un recuerdo.',
    paint: { style: 'impresionista', palette: ['#e8a87c', '#d4a373', '#a3b18a', '#6b4f3a', '#fefae0'], elements: ['sol', 'campo', 'árboles', 'figura'], turbulence: 0.3, horizon: 0.58 },
  },
  euforia: {
    label: 'Euforia', emoji: '🚀', color: '#ff5fa2', tonic: 0, mode: 'jonico', tempo: [126, 136], arc: 'build',
    sig: [12, 7, 4, -5], contour: 'up',
    progs: [[[9, 'm'], [5, ''], [0, ''], [7, '']], [[0, ''], [10, ''], [5, ''], [0, '']]],
    rhythms: [[0.5, 0.5, 1, 1, 1], [1, 1, 2], [0.5, 0.5, 0.5, 0.5, 2]],
    lead: 'brass', lead2: 'choir', pad: 'strings', bass: 'subbass', texture: 'spiccato', texInst: 'strings',
    perc: 'epic', ending: 'cadence', modulate: true,
    why: 'Saltos de octava y quinta hacia arriba, el bVII "épico" y, en el último tercio, una modulación un tono arriba: el truco de las canciones que ponen la piel de gallina.',
    paint: { style: 'puntillista', palette: ['#ff9ad5', '#ffd23f', '#3bceac', '#540d6e', '#ffffff'], elements: ['sol', 'aurora', 'estrellas', 'ciudad'], turbulence: 0.7, horizon: 0.6 },
  },
  misterio: {
    label: 'Misterio', emoji: '🌌', color: '#5560c9', tonic: 9, mode: 'dorico', tempo: [72, 80], arc: 'wave',
    sig: [6, 9, -1, 5], contour: 'wander',
    progs: [[[0, 'm'], [5, ''], [0, 'm'], [5, '']], [[0, 'm9'], [1, 'maj7'], [0, 'm9'], [8, 'aug']]],
    rhythms: [[1, 1, 2], [0.5, 1.5, 2], [2, 0.5, 1.5]],
    lead: 'celesta', lead2: 'choir', pad: 'synthpad', bass: 'contrabass', texture: 'ostinato', texInst: 'harp',
    perc: 'swells', ending: 'suspended',
    why: 'El dórico es menor pero con una 6ª mayor que deja entrar una luz extraña; la alternancia i–IV gira sobre sí misma. Celesta y coro lejano: algo que se intuye y no se ve.',
    paint: { style: 'nocturno', palette: ['#0b1340', '#2e3a87', '#16213e', '#05050f', '#b8c0ff'], elements: ['estrellas', 'luna', 'aurora', 'montañas'], turbulence: 0.35, horizon: 0.64 },
  },
  amor: {
    label: 'Amor', emoji: '💗', color: '#e86a8a', tonic: 3, mode: 'jonico', tempo: [72, 80], arc: 'build',
    sig: [9, 4, -2, 5], contour: 'arch',
    progs: [[[0, 'maj7'], [9, 'm7'], [2, 'm7'], [7, '7']], [[0, ''], [4, 'm'], [5, ''], [7, 'sus4']]],
    rhythms: [[1.5, 0.5, 2], [2, 1, 1], [1, 1, 2]],
    lead: 'violin', lead2: 'horn', pad: 'strings', bass: 'cello', texture: 'arpUp', texInst: 'harp',
    perc: 'swells', ending: 'cadence',
    why: 'La 6ª mayor ascendente es el gran salto de los temas de amor; las séptimas mayores (maj7) dan calidez sin dramatismo y el ii–V–I llega a casa con suavidad.',
    paint: { style: 'impresionista', palette: ['#ffafcc', '#ffc8dd', '#cdb4db', '#7b2d4b', '#fff0f3'], elements: ['flores', 'sol', 'agua', 'figura'], turbulence: 0.3, horizon: 0.57 },
  },
};
export const EMOTION_IDS = Object.keys(EMOTIONS);

/** Normaliza un "mood" libre (de Claude o del análisis) a una emoción conocida. */
export function emotionFromText(text = '') {
  const t = String(text).toLowerCase();
  if (EMOTIONS[t]) return t;
  const map = [
    ['ira', /\bira\b|furia|rabia|cólera|violen|guerra|batalla/], ['miedo', /miedo|terror|horror|angust|amenaz|pánico|muerte/],
    ['tristeza', /trist|melanc|duelo|pena|soledad|llanto|lamento/], ['incertidumbre', /incert|duda|inquiet|ambig|suspens|tensi|introspec/],
    ['misterio', /mister|enigma|noche|sueño|oscur|místic|secreto|sombra/], ['nostalgia', /nostal|recuerd|añor|memoria|pasado/],
    ['euforia', /eufor|triunf|épic|gloria|éxtasis|celebr|movimiento/], ['amor', /amor|ternura|romant|beso|pasión|intim/],
    ['calma', /calma|seren|paz|quiet|tranquil|contempl|silencio/], ['alegria', /alegr|felic|luz|esperanz|juego|fiesta|color/],
  ];
  for (const [id, re] of map) if (re.test(t)) return id;
  return null;
}

// ------------------------------------------------------------------ teoría

function rng(seed) {
  let s = seed >>> 0 || 7;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const useFlats = (tonic, mode) => (['eolico', 'armonico', 'dorico', 'frigio'].includes(mode)
  ? [2, 7, 0, 5, 10, 3, 8].includes(tonic) : [5, 10, 3, 8, 1, 6].includes(tonic));
const noteName = (pc, flats) => (flats ? FLAT : SHARP)[((pc % 12) + 12) % 12];

// Los acordes prestados (bII, bIII, bVI, bVII) se escriben con bemol aunque la tonalidad no los use
export function chordName(tonic, [semi, q], flats) {
  return noteName(tonic + semi, flats || [1, 3, 8, 10].includes(((semi % 12) + 12) % 12)) + q;
}

function scaleMidis(tonic, mode, lo, hi) {
  const steps = (MODES[mode] || MODES.jonico).steps;
  const out = [];
  for (let m = lo; m <= hi; m++) if (steps.includes((((m - tonic) % 12) + 12) % 12)) out.push(m);
  return out;
}

/** Explicación de "qué notas tiene esta emoción", para la interfaz. */
export function describeEmotion(id, tonic) {
  const e = EMOTIONS[id];
  const tn = tonic ?? e.tonic;
  const flats = useFlats(tn, e.mode);
  return {
    label: e.label, emoji: e.emoji, color: e.color,
    key: `${esNote(noteName(tn, flats))} ${MODES[e.mode].name}`,
    scale: MODES[e.mode].steps.map((s) => esNote(noteName(tn + s, flats))),
    chords: e.progs[0].map((c) => chordName(tn, c, flats)),
    chords2: (e.progs[1] || []).map((c) => chordName(tn, c, flats)),
    intervals: e.sig.map((s) => `${INTERVAL[Math.abs(s)] || `${Math.abs(s)} st`} ${s > 0 ? '↑' : '↓'}`),
    tempo: `${e.tempo[0]}–${e.tempo[1]} BPM`,
    instruments: [e.lead, e.lead2, e.pad, e.bass, e.texInst].filter((v, i, a) => a.indexOf(v) === i),
    why: e.why,
  };
}

// ------------------------------------------------------------------ arco dramático

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const ARCS = {
  build: (x) => 0.18 + 0.82 * smooth(0, 0.72, x) - 0.5 * smooth(0.82, 1, x),
  fade: (x) => 0.2 + 0.6 * smooth(0, 0.6, x) - 0.65 * smooth(0.62, 1, x),
  wave: (x) => (x < 0.45 ? 0.25 + 0.4 * Math.sin((Math.PI * x) / 0.45) : 0.25 + 0.75 * smooth(0.5, 0.78, x) - 0.6 * smooth(0.85, 1, x)),
  unresolved: (x) => 0.15 + 0.8 * smooth(0.05, 0.95, x),
};

/** Secciones de una pieza de emoción: un acorde por compás, con nivel dramático. */
export function emotionSections(id, { intensity = 0.8, seconds = 48, seed = 1 } = {}) {
  const e = EMOTIONS[id];
  const R = rng(seed);
  const tempo = Math.round(e.tempo[0] + (e.tempo[1] - e.tempo[0]) * intensity);
  const bar = (60 / tempo) * 4;
  // Exposición con la progresión principal y desarrollo con la segunda (la que la tarjeta explica)
  const progA = e.progs[0];
  const progB = e.progs[1] || e.progs[0];
  const prog = progA;
  const bars = Math.max(8, Math.round(seconds / bar / prog.length) * prog.length);
  const half = Math.floor(bars / prog.length / 2) * prog.length;
  const arc = ARCS[e.arc];
  const sections = [];
  for (let b = 0; b < bars; b++) {
    const x = b / (bars - 1);
    let level = arc(x) * (0.55 + 0.45 * intensity);
    if (b < 2) level = Math.min(level, 0.22); // introducción íntima
    sections.push({ chord: (b < half ? progA : progB)[b % prog.length], beats: 4, level: Math.max(0.08, Math.min(1, level)), shift: e.modulate && x > 0.66 ? 2 : 0 });
  }
  return { tempo, sections };
}

// ------------------------------------------------------------------ compositor

/**
 * Convierte secciones en eventos para la orquesta.
 * sections: [{ chordName? | chord:[semi,q], beats, level 0..1, shift?, emotion? }]
 */
export function compose({ emotion, sections, tempo, tonic, mode: forcedMode, seed = 1, t0 = 0.3 }) {
  const base = EMOTIONS[emotion] || EMOTIONS.misterio;
  const tn = tonic ?? base.tonic;
  const flats = useFlats(tn, base.mode);
  const R = rng(seed * 7919 + tn);
  const beat = 60 / tempo;
  const ev = [];
  const N = (inst, midi, t, dur, vel, extra = {}) => ev.push({ k: 'n', inst, midi: Math.round(midi), t, dur, vel: Math.max(0.05, Math.min(1, vel)), ...extra });
  const H = (kind, t, vel = 0.8, midi) => ev.push({ k: 'h', kind, t, vel, midi });
  const ROLL = (kind, t, dur, from, to, midi) => ev.push({ k: 'r', kind, t, dur, from, to, midi });

  let climax = 0;
  sections.forEach((s, i) => { if (s.level > sections[climax].level) climax = i; });

  let t = t0;
  let prevMel = 72 + (tn % 12) - 12;
  const timeline = [];
  sections.forEach((sec, i) => {
    const eid = sec.emotion && EMOTIONS[sec.emotion] ? sec.emotion : emotion;
    const e = EMOTIONS[eid] || base;
    const shift = sec.shift || 0;
    const name = sec.chordName || chordName(tn + shift, sec.chord, flats);
    const { root, intervals } = parseChord(name);
    const L = sec.level;
    const dur = sec.beats * beat;
    timeline.push({ t, dur, name, level: L, emotion: eid });

    // 1) Armonía (pad) en voces cerradas
    const voicing = intervals.slice(0, 4).map((iv) => { let m = 48 + root + iv; while (m < 53) m += 12; while (m > 67) m -= 12; return m; }).sort((a, b) => a - b);
    voicing.forEach((m) => N(e.pad, m, t, dur * 1.02, 0.25 + L * 0.45));
    if (L > 0.55 && e.pad !== 'strings') voicing.forEach((m) => N('strings', m + 12, t, dur, 0.15 + (L - 0.55) * 0.6));

    // 2) Bajo
    const bassNote = 36 + root;
    if (i > 0 || L > 0.2) {
      if (e.bass === 'pizzicato') for (let k = 0; k < sec.beats; k++) N('pizzicato', bassNote + (k % 2 ? 7 : 0), t + k * beat, beat * 0.5, 0.45 + L * 0.4);
      else N(e.bass, bassNote, t, dur, 0.35 + L * 0.45);
    }
    if (L > 0.75 && e.bass !== 'contrabass') N('contrabass', bassNote - 12, t, dur, 0.5 + L * 0.3);

    // 3) Textura rítmica (aparece al crecer)
    if (L > 0.28) {
      const tones = [...voicing, voicing[0] + 12, voicing[1] + 12];
      const inst = e.texInst;
      if (e.texture === 'arpUp') {
        for (let k = 0; k < sec.beats * 2; k++) N(inst, tones[k % tones.length] + 12, t + (k * beat) / 2, beat * 1.2, 0.3 + L * 0.35);
      } else if (e.texture === 'brokenSlow') {
        [0, 2, 1, 2].forEach((idx, k) => N(inst, tones[idx], t + k * beat, beat * 1.5, 0.25 + L * 0.35));
      } else if (e.texture === 'ostinato') {
        for (let k = 0; k < sec.beats * 2; k++) N(inst, (k % 3 === 2 ? voicing[2] : voicing[0]) + (k % 4 === 3 ? 12 : 0), t + (k * beat) / 2, beat * 0.4, 0.3 + L * 0.3);
      } else if (e.texture === 'spiccato') {
        for (let k = 0; k < sec.beats * 4; k++) N(inst, voicing[0] + (k % 8 >= 6 ? 7 : 0), t + (k * beat) / 4, beat * 0.2, 0.35 + L * 0.45, { accent: k % 4 === 0 });
      } else if (e.texture === 'heartbeat') {
        for (let k = 0; k < sec.beats; k += 2) { H('kick', t + k * beat, 0.5 + L * 0.4); H('kick', t + (k + 0.35) * beat, 0.35 + L * 0.3); }
        N(inst, bassNote + 12, t, dur, 0.3 + L * 0.3);
      }
    }

    // 4) Melodía: motivo con los intervalos firma; notas del acorde en tiempos fuertes
    if (i >= 2 && i < sections.length - 1) {
      const scale = scaleMidis(tn + shift, forcedMode || e.mode, 62, 86);
      const chordPcs = intervals.map((iv) => (root + iv) % 12);
      const rhythm = e.rhythms[(i >> 1) % e.rhythms.length];
      const leadInst = L > 0.7 && e.lead2 !== 'choir' ? e.lead2 : e.lead;
      let tt = t;
      rhythm.forEach((d, k) => {
        let cand;
        const strong = k === 0 || d >= 2;
        if (strong) {
          cand = scale.filter((m) => chordPcs.includes(m % 12)).sort((a, b) => Math.abs(a - prevMel) - Math.abs(b - prevMel))[0] ?? prevMel;
        } else if (R() < 0.55) {
          cand = prevMel + e.sig[Math.floor(R() * e.sig.length)]; // intervalo característico de la emoción
        } else {
          const dir = e.contour === 'down' ? -1 : e.contour === 'up' ? 1 : e.contour === 'arch' ? (i / sections.length < 0.6 ? 1 : -1) : (R() < 0.5 ? -1 : 1);
          const idx = scale.findIndex((m) => m >= prevMel);
          cand = scale[Math.max(0, Math.min(scale.length - 1, (idx < 0 ? scale.length - 1 : idx) + dir))];
        }
        cand = scale.reduce((best, m) => (Math.abs(m - cand) < Math.abs(best - cand) ? m : best), scale[0]);
        if (cand > 84) cand -= 12;
        if (cand < 62) cand += 12;
        if (!(d < 1 && R() < 0.15)) N(leadInst, cand, tt, d * beat * 0.95, 0.45 + L * 0.5, { accent: strong && L > 0.7 });
        prevMel = cand;
        tt += d * beat;
      });
      if (L > 0.62 && e.lead2 === 'choir') voicing.forEach((m) => N('choir', m + 12, t, dur, 0.25 + L * 0.4));
    }

    // 5) Percusión según la emoción
    const P = e.perc;
    if (P === 'light' && L > 0.45) for (let k = 0; k < sec.beats * 2; k++) H(k % 2 ? 'shaker' : 'hat', t + (k * beat) / 2, 0.25 + L * 0.2);
    if (P === 'light' && L > 0.7) [0, 2].forEach((k) => H('kick', t + k * beat, 0.5));
    if ((P === 'epic' || P === 'war') && L > 0.4) {
      for (let k = 0; k < sec.beats; k++) H(k % 2 ? 'snare' : (P === 'war' ? 'taiko' : 'kick'), t + k * beat, 0.4 + L * 0.5);
      if (L > 0.7) for (let k = 0; k < sec.beats * 2; k++) H('hat', t + (k * beat) / 2, 0.25);
    }
    if (P === 'war' && L > 0.6) H('timpani', t, 0.7 + L * 0.3, bassNote);
    if (P === 'tense' && L > 0.35 && i % 2 === 1) H('rim', t + beat * (1.5 + Math.floor(R() * 2)), 0.4);
    if (P === 'horror' && L > 0.5 && i % 2 === 0) N('brass', bassNote + 12, t + beat * 2.5, beat * 0.4, 0.8, { accent: true });

    // 6) Preparación y llegada del clímax
    if (i === climax - 1) {
      ROLL('timpani', t, dur, 0.15, 0.95, 36 + ((tn + shift + 7) % 12));
      ROLL('cymbal', t + dur * 0.25, dur * 0.75, 0.05, 0.9);
      if (['incertidumbre', 'miedo', 'misterio'].includes(eid)) H('riser', t + dur, 0.7);
    }
    if (i === climax) {
      H(['miedo', 'misterio', 'tristeza'].includes(eid) ? 'gong' : 'crash', t, 1);
      H('timpani', t, 1, 36 + ((tn + shift) % 12));
      voicing.forEach((m) => N('brass', m, t, dur * 0.9, 0.9, { accent: true }));
      voicing.forEach((m) => N('choir', m + 12, t, dur, 0.7));
    }
    t += dur;
  });

  // 7) Final según la emoción
  const last = sections[sections.length - 1];
  const endName = last.chordName || chordName(tn + (last.shift || 0), last.chord, flats);
  const endE = EMOTIONS[last.emotion] || base;
  const { root: er } = parseChord(endName);
  if (endE.ending === 'cadence') {
    const home = tn + (last.shift || 0);
    const tri = ['jonico', 'lidio', 'mixolidio'].includes(forcedMode || endE.mode) ? [0, 4, 7] : [0, 3, 7];
    tri.forEach((iv) => { N('strings', 60 + home + iv, t, beat * 6, 0.55); N('choir', 60 + home + iv, t, beat * 6, 0.35); });
    N('contrabass', 36 + home, t, beat * 6, 0.6);
    [0, 4, 7, 12, 16, 19, 24, 28].forEach((iv, k) => N('harp', 60 + home + iv, t + k * 0.06, 2, 0.4));
    H('cymbal', t, 0.35);
    t += beat * 6;
  } else if (endE.ending === 'suspended') {
    [0, 5, 7, 14].forEach((iv) => N('synthpad', 60 + er + iv, t, beat * 6, 0.35));
    N('celesta', 72 + er + 6, t + beat, beat * 2, 0.4); // el tritono queda en el aire
    t += beat * 6;
  } else if (endE.ending === 'stab') {
    H('timpani', t, 1, 36 + er);
    H('crash', t, 0.9);
    [0, 7, 12].forEach((iv) => N('brass', 48 + er + iv, t, beat * 0.6, 1, { accent: true }));
    t += beat * 3;
  } else {
    N('piano', 60 + er, t, beat * 4, 0.3);
    t += beat * 5;
  }

  return { events: ev, duration: t + 2.5, timeline, tempo };
}

/** Programa una partitura en una Orchestra (en vivo o en OfflineAudioContext). */
export function schedule(orch, score, offset = 0) {
  for (const e of score.events) {
    if (e.k === 'n') orch.play(e.inst, e.midi, e.t + offset, e.dur, { vel: e.vel, accent: e.accent });
    else if (e.k === 'h') orch.hit(e.kind, e.t + offset, { vel: e.vel, midi: e.midi });
    else if (e.k === 'r') orch.roll(e.kind, e.t + offset, e.dur, { from: e.from, to: e.to, midi: e.midi });
  }
}

/** Emoción más cercana a un análisis de audio (valencia/activación del modelo circumplejo). */
export function emotionOfSummary({ emotion = {}, mode, meanBrightness = 0.4, dynamicRange = 0.3 } = {}) {
  const v = emotion.valence ?? 0, a = emotion.arousal ?? 0;
  if (Math.abs(v) < 0.12 && Math.abs(a) < 0.25) return mode === 'minor' ? 'misterio' : 'incertidumbre';
  if (v >= 0 && a >= 0) return a > 0.45 ? 'euforia' : 'alegria';
  if (v >= 0) return meanBrightness > 0.45 ? 'calma' : (dynamicRange > 0.35 ? 'amor' : 'nostalgia');
  if (a >= 0) return a > 0.45 ? 'ira' : (dynamicRange > 0.35 ? 'miedo' : 'incertidumbre');
  return dynamicRange > 0.4 ? 'nostalgia' : 'tristeza';
}

/** Dirección de arte para que la emoción pinte su cuadro. */
export function emotionDirection(id, intensity = 0.8) {
  const e = EMOTIONS[id];
  const d = describeEmotion(id);
  return {
    ...e.paint,
    turbulence: Math.min(1, e.paint.turbulence * (0.7 + 0.5 * intensity)),
    title: `${e.label} en ${d.key}`,
    feeling: e.label.toLowerCase(),
    interpretation: e.why,
    captions: CAPTIONS[id].map((text, i, a) => ({ at: i / a.length, text })),
  };
}

const CAPTIONS = {
  alegria: ['Amanece en tercera mayor.', 'La melodía sube y el color se abre.', 'Todo el campo responde al pulso.', 'Cadencia perfecta: luz en casa.'],
  tristeza: ['Una segunda menor cae como una gota.', 'El bajo desciende, paso a paso.', 'La cuerda grave sostiene lo que duele.', 'Queda el silencio, y la luna.'],
  incertidumbre: ['Un tritono abre la puerta: ¿hacia dónde?', 'Sin tercera, el acorde no decide.', 'La niebla se mueve sin dirección.', 'Y la frase… queda en el aire.'],
  miedo: ['Algo late debajo.', 'Medio tono por encima de casa: el roce.', 'El cielo se cierra.', 'Un golpe. Silencio.'],
  ira: ['Quintas desnudas: golpe.', 'El ostinato no deja respirar.', 'Los metales rompen el cielo.', 'Último impacto.'],
  calma: ['Una cuarta abierta, como el horizonte.', 'El agua repite sin prisa.', 'El arpa dibuja la orilla.', 'Respira.'],
  nostalgia: ['Una sexta que sube: érase una vez.', 'Lo dulce se vuelve agridulce (IV → iv).', 'El recuerdo tiene luz de tarde.', 'Vuelve a casa, distinto.'],
  euforia: ['Octavas hacia arriba.', 'El bVII épico enciende la ciudad.', 'Modulación: un tono más alto, más cerca del cielo.', '¡Todo a la vez!'],
  misterio: ['Dórico: menor, pero con una luz extraña.', 'La celesta enciende estrellas.', 'Algo se intuye en la aurora.', 'Nadie responde.'],
  amor: ['Un salto de sexta: el abrazo.', 'Séptimas mayores, cálidas.', 'El violín canta en primera persona.', 'ii–V–I: llegar a casa.'],
};
