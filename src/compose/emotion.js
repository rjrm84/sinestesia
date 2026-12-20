// Motor de emociones: qué notas, intervalos, modos, acordes, tempos y timbres tiene cada emoción,
// y un compositor que arma una pieza con arco dramático (intro → crecimiento → clímax → resolución).
// La misma partitura sirve para: el modo Emoción, la biblioteca y el recorrido de cuadros.

import { parseChord } from './synth.js';
import { MOVEMENTS, EXTRA_MODES, feelFor } from './movements.js';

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
  ...EXTRA_MODES,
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
    dbl: ['clarinet', -12, 0.5], // maderas: el clarinete dobla a la flauta una octava abajo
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
    texOct: -12, // piano en el registro grave, lento, bajo el chelo
    perc: 'swells', ending: 'fade',
    why: 'La 2ª menor descendente es el "suspiro" del lamento barroco; la 6ª menor oscurece el modo. El bajo baja por grados (i–VII–VI–V), como quien se hunde, y el tempo lento deja respirar el silencio.',
    paint: { style: 'nocturno', palette: ['#1d2b4a', '#3c5a8a', '#2c3e50', '#141b2b', '#c7d7f0'], elements: ['luna', 'agua', 'niebla', 'árboles'], turbulence: 0.2, horizon: 0.62 },
  },
  incertidumbre: {
    label: 'Incertidumbre', emoji: '🌫️', color: '#9a8fb5', tonic: 0, mode: 'lidio', tempo: [70, 82], arc: 'unresolved',
    sig: [6, -1, 2, -6], contour: 'wander',
    progs: [[[0, 'sus2'], [1, 'maj7'], [6, 'm7b5'], [7, 'sus4']], [[0, 'sus4'], [8, 'aug'], [2, '7'], [7, 'sus4']]],
    rhythms: [[1.5, 1, 1.5], [0.5, 1.5, 2], [1, 0.75, 0.25, 2]],
    lead: 'clarinet', lead2: 'flute', pad: 'strings', bass: 'contrabass', texture: 'ostinato', texInst: 'pizzicato',
    perc: 'tense', ending: 'suspended',
    why: 'El tritono (la 4ª aumentada, "diabolus in musica") divide la octava justo a la mitad: no pertenece a ningún lado. Los acordes suspendidos no tienen tercera, así que no son ni mayores ni menores, y la frase termina sin volver a casa.',
    paint: { style: 'abstracto', palette: ['#8f8aa8', '#c9c3d8', '#5e6b7a', '#2e3440', '#e7e1f5'], elements: ['niebla', 'nubes', 'agua'], turbulence: 0.6, horizon: 0.5 },
  },
  miedo: {
    label: 'Miedo', emoji: '🕯️', color: '#8a3a4f', tonic: 4, mode: 'frigio', tempo: [84, 96], arc: 'build',
    sig: [1, 6, -1, -11], contour: 'wander',
    progs: [[[0, 'm'], [1, ''], [0, 'm'], [11, 'dim']], [[0, 'm'], [6, 'dim'], [1, ''], [0, 'm']]],
    rhythms: [[0.5, 0.5, 3], [0.25, 0.25, 0.5, 3], [2, 2]],
    lead: 'violin', lead2: 'choir', pad: 'tremolo', bass: 'contrabass', texture: 'heartbeat', texInst: 'cello',
    perc: 'horror', ending: 'stab', // trémolo grave, golpes secos de chelo (col legno) y redobles de timbal
    why: 'El modo frigio pone una 2ª menor justo encima de la tónica: un roce constante. El acorde de bII (napolitano) y el disminuido suenan a amenaza, y un pulso grave imita el latido acelerado.',
    paint: { style: 'expresionista', palette: ['#2b0f14', '#5a1f2b', '#1a1a1a', '#0b0b0b', '#c43b3b'], elements: ['montañas', 'nubes', 'figura', 'niebla'], turbulence: 0.85, horizon: 0.66 },
  },
  ira: {
    label: 'Ira', emoji: '🔥', color: '#d6452f', tonic: 9, mode: 'armonico', tempo: [138, 152], arc: 'wave',
    sig: [7, 5, -6, 12], contour: 'up',
    progs: [[[0, 'm'], [8, ''], [10, ''], [0, 'm']], [[0, 'm'], [1, ''], [10, ''], [7, '']]],
    rhythms: [[0.5, 0.5, 0.5, 0.5, 1, 1], [0.25, 0.25, 0.5, 1, 2], [1, 1, 0.5, 0.5, 1]],
    lead: 'brass', lead2: 'strings', pad: 'strings', bass: 'contrabass', texture: 'spiccato', texInst: 'strings',
    dbl: ['trombone', -12, 0.6], // metales en octavas
    perc: 'war', ending: 'stab',
    why: 'El ostinato martilla fundamental y quinta, saltos de quinta y octava en la melodía; el menor armónico añade la 2ª aumentada (Fa–Sol♯), áspera. Taikos, timbales y metales al frente: energía que no se contiene.',
    paint: { style: 'expresionista', palette: ['#3b0d0d', '#b3261e', '#5c1a10', '#160606', '#ff8a3d'], elements: ['montañas', 'nubes', 'olas'], turbulence: 1, horizon: 0.6 },
  },
  calma: {
    label: 'Calma', emoji: '🌊', color: '#4fb0a5', tonic: 5, mode: 'lidio', tempo: [58, 66], arc: 'wave',
    sig: [5, 2, 7, -2], contour: 'arch',
    progs: [[[0, 'maj7'], [2, ''], [0, 'maj7'], [2, '']], [[0, 'maj7'], [9, 'm7'], [5, 'maj7'], [7, 'sus4']]],
    rhythms: [[2, 2], [3, 1], [1, 1, 2]],
    lead: 'flute', lead2: 'harp', pad: 'strings', bass: 'cello', texture: 'arpUp', texInst: 'harp',
    perc: 'none', ending: 'cadence',
    why: 'Cuartas y quintas son los intervalos más "abiertos" después de la octava. La 4ª aumentada del lidio flota sin tensión y la alternancia I–II no tiene prisa por llegar a ningún sitio.',
    paint: { style: 'acuarela', palette: ['#a8dadc', '#e0f2f1', '#81b29a', '#457b9d', '#fdfcdc'], elements: ['agua', 'sol', 'nubes', 'árboles'], turbulence: 0.15, horizon: 0.55 },
  },
  nostalgia: {
    label: 'Nostalgia', emoji: '📼', color: '#c98b5a', tonic: 7, mode: 'mixolidio', tempo: [70, 78], arc: 'wave',
    sig: [9, -2, -1, 4], contour: 'arch',
    progs: [[[0, 'maj7'], [4, 'm7'], [5, 'maj7'], [5, 'm']], [[0, ''], [9, 'm'], [5, ''], [5, 'm']]],
    rhythms: [[1.5, 0.5, 2], [1, 1, 1, 1], [2, 1, 1]],
    lead: 'oboe', lead2: 'horn', pad: 'strings', bass: 'cello', texture: 'brokenSlow', texInst: 'piano',
    perc: 'swells', ending: 'cadence',
    why: 'La 6ª mayor que sube es la de "érase una vez"; el truco es el acorde iv menor prestado (IV → iv): lo dulce que de pronto se vuelve agridulce, como un recuerdo.',
    paint: { style: 'impresionista', palette: ['#e8a87c', '#d4a373', '#a3b18a', '#6b4f3a', '#fefae0'], elements: ['sol', 'campo', 'árboles', 'figura'], turbulence: 0.3, horizon: 0.58 },
  },
  euforia: {
    label: 'Euforia', emoji: '🚀', color: '#ff5fa2', tonic: 0, mode: 'jonico', tempo: [126, 136], arc: 'build',
    sig: [12, 7, 4, -5], contour: 'up',
    progs: [[[9, 'm'], [5, ''], [0, ''], [7, '']], [[0, ''], [10, ''], [5, ''], [0, '']]],
    rhythms: [[0.5, 0.5, 1, 1, 1], [1, 1, 2], [0.5, 0.5, 0.5, 0.5, 2]],
    lead: 'brass', lead2: 'choir', pad: 'strings', bass: 'contrabass', texture: 'spiccato', texInst: 'strings',
    dbl: ['horn', -12, 0.6], // tutti: trompas debajo de la melodía
    perc: 'epic', ending: 'cadence', modulate: true,
    why: 'Saltos de octava y quinta hacia arriba, el bVII "épico" y, en el último tercio, una modulación un tono arriba: el truco de las canciones que ponen la piel de gallina.',
    paint: { style: 'puntillista', palette: ['#ff9ad5', '#ffd23f', '#3bceac', '#540d6e', '#ffffff'], elements: ['sol', 'aurora', 'estrellas', 'ciudad'], turbulence: 0.7, horizon: 0.6 },
  },
  misterio: {
    label: 'Misterio', emoji: '🌌', color: '#5560c9', tonic: 9, mode: 'dorico', tempo: [72, 80], arc: 'wave',
    sig: [6, 9, -1, 5], contour: 'wander',
    progs: [[[0, 'm'], [5, ''], [0, 'm'], [5, '']], [[0, 'm9'], [1, 'maj7'], [0, 'm9'], [8, 'aug']]],
    rhythms: [[1, 1, 2], [0.5, 1.5, 2], [2, 0.5, 1.5]],
    lead: 'celesta', lead2: 'choir', pad: 'tremolo', bass: 'contrabass', texture: 'ostinato', texInst: 'harp',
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
    dbl: ['cello', -12, 0.45], // el chelo canta la melodía del violín una octava abajo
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

/**
 * Escala de la melodía ajustada al acorde que suena (chord-scale): las notas del acorde mandan.
 * Se quitan las que chocan a medio tono: una nota medio tono ARRIBA de una nota del acorde (novena
 * menor, el choque más áspero) o pegada a su tercera (mayor contra menor). Así un modo fuerte (lidio,
 * frigio) o un acorde prestado (La mayor en Re menor) nunca dejan la flauta «desafinada».
 */
export function chordScale(scale, root, intervals) {
  const pcs = intervals.map((iv) => (((root + iv) % 12) + 12) % 12);
  const third = pcs[1];
  const lo = scale[0], hi = scale[scale.length - 1];
  const keep = scale.filter((m) => {
    const pc = m % 12;
    if (pcs.includes(pc)) return true;
    if (pcs.includes((pc + 11) % 12)) return false; // medio tono arriba de una nota del acorde
    if (pcs.includes((pc + 1) % 12)) return false; // medio tono abajo: sostenida contra el acorde suena desafinada
    if (third != null && Math.min((pc - third + 12) % 12, (third - pc + 12) % 12) === 1) return false; // pegada a la tercera
    return true;
  });
  for (let m = lo; m <= hi; m++) if (pcs.includes(m % 12) && !keep.includes(m)) keep.push(m);
  return keep.sort((a, b) => a - b);
}

/** Explicación de "qué notas tiene esta emoción", para la interfaz. */
export function describeEmotion(id, tonic, movement) {
  const e = EMOTIONS[id];
  const M = MOVEMENTS[movement];
  const tn = tonic ?? e.tonic;
  const flats = useFlats(tn, e.mode);
  if (M) {
    const minor = isMinorMode(e.mode);
    const mode = M.mode[minor ? 'minor' : 'major'];
    const [pa, pb] = progressionsFor(id, movement);
    const feel = feelFor(movement, id);
    const roles = [...Object.values(M.roles), feel?.keys].filter((v, i, a) => v && v !== 'none' && a.indexOf(v) === i);
    const tp = sectionTempo(id, M, movement, 0.8);
    const lo = sectionTempo(id, M, movement, 0), hi = sectionTempo(id, M, movement, 1);
    const tempoTxt = feel?.bpm ? `${tp} BPM` : M.bpmRange ? (lo === hi ? `${lo} BPM` : `${lo}–${hi} BPM`)
      : `${Math.round(e.tempo[0] * M.tempo)}–${Math.round(e.tempo[1] * M.tempo)} BPM`;
    return {
      label: e.label, emoji: e.emoji, color: e.color, movement: M.label, era: M.era,
      key: `${esNote(noteName(tn, flats))} ${MODES[mode].name}`,
      scale: MODES[mode].steps.map((st) => esNote(noteName(tn + st, flats))),
      chords: pa.map((c) => chordName(tn, c, flats)), chords2: pb.map((c) => chordName(tn, c, flats)),
      intervals: e.sig.map((st) => `${INTERVAL[Math.abs(st)] || `${Math.abs(st)} st`} ${st > 0 ? '↑' : '↓'}`),
      tempo: feel?.label ? `${tempoTxt} · ${feel.label}` : tempoTxt,
      feel: feel?.label, instruments: roles, why: `${M.why} ${e.why}`,
    };
  }
  return {
    label: e.label, emoji: e.emoji, color: e.color,
    key: `${esNote(noteName(tn, flats))} ${MODES[e.mode].name}`,
    scale: MODES[e.mode].steps.map((s) => esNote(noteName(tn + s, flats))),
    chords: e.progs[0].map((c) => chordName(tn, c, flats)),
    chords2: (e.progs[1] || []).map((c) => chordName(tn, c, flats)),
    intervals: e.sig.map((s) => `${INTERVAL[Math.abs(s)] || `${Math.abs(s)} st`} ${s > 0 ? '↑' : '↓'}`),
    tempo: `${e.tempo[0]}–${e.tempo[1]} BPM`,
    instruments: [e.lead, e.lead2, e.pad, e.bass, e.texInst, e.dbl?.[0]].filter((v, i, a) => v && a.indexOf(v) === i),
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

const isMinorMode = (m) => ['eolico', 'armonico', 'dorico', 'frigio', 'in'].includes(m);

/** Progresiones (exposición, desarrollo) para una emoción, opcionalmente en el lenguaje de un movimiento. */
export function progressionsFor(id, movement) {
  const e = EMOTIONS[id];
  const M = MOVEMENTS[movement];
  if (!M) return [e.progs[0], e.progs[1] || e.progs[0]];
  const p = M.progs[isMinorMode(e.mode) ? 'minor' : 'major'];
  // desarrollo: la misma progresión empezando desde la mitad (variación natural)
  const h = Math.floor(p.length / 2);
  return [p, [...p.slice(h), ...p.slice(0, h)]];
}

/** Tempo de una emoción en una época: la emoción manda; la época escala, acota o fija su pulso. */
function sectionTempo(id, M, movement, intensity) {
  const e = EMOTIONS[id];
  let tempo = Math.round((e.tempo[0] + (e.tempo[1] - e.tempo[0]) * intensity) * (M ? M.tempo : 1));
  const feel = M ? feelFor(movement, id) : null;
  if (feel?.bpm) tempo = Math.round(feel.bpm + (intensity - 0.8) * 10); // pulso de pista de baile
  else if (M?.bpmRange) tempo = Math.max(M.bpmRange[0], Math.min(M.bpmRange[1], tempo));
  return tempo;
}

/** Secciones de una pieza de emoción: un acorde por compás, con nivel dramático. */
export function emotionSections(id, { intensity = 0.8, seconds = 48, seed = 1, movement } = {}) {
  const e = EMOTIONS[id];
  const M = MOVEMENTS[movement];
  const tempo = sectionTempo(id, M, movement, intensity);
  const meter = M?.meter || 4;
  const bar = (60 / tempo) * meter;
  // Exposición con la progresión principal y desarrollo con la segunda (las que la tarjeta explica)
  const [progA, progB] = progressionsFor(id, movement);
  const len = progA.length;
  // Piezas cortas (Reels: 10–15 s) no se redondean a progresiones completas
  const bars = seconds < 24 ? Math.max(2, Math.round(seconds / bar)) : Math.max(8, Math.round(seconds / bar / len) * len);
  const half = Math.floor(bars / len / 2) * len;
  const arc = ARCS[e.arc];
  const sections = [];
  for (let b = 0; b < bars; b++) {
    const x = b / (bars - 1);
    let level = arc(x) * (0.55 + 0.45 * intensity);
    if (b < 2) level = Math.min(level, 0.22); // introducción íntima
    sections.push({ chord: (b < half ? progA : progB)[b % len], beats: meter, level: Math.max(0.08, Math.min(1, level)), shift: e.modulate && !M && x > 0.66 ? 2 : M?.modulate && x > 0.66 ? M.modulate : 0 });
  }
  return { tempo, sections };
}

// ------------------------------------------------------------------ compositor

/**
 * Convierte secciones en eventos para la orquesta.
 * sections: [{ chordName? | chord:[semi,q], beats, level 0..1, shift?, emotion? }]
 * movement: id de MOVEMENTS (orquestación, textura, armonía y estilo de interpretación de una época)
 */
export function compose({ emotion, sections, tempo, tonic, mode: forcedMode, movement, seed = 1, t0 = 0.3, lead: leadOverride, singable = false }) {
  const base = EMOTIONS[emotion] || EMOTIONS.misterio;
  const M = MOVEMENTS[movement] || null;
  const tn = tonic ?? base.tonic;
  const flats = useFlats(tn, base.mode);
  const R = rng(seed * 7919 + tn);
  const beat0 = 60 / tempo;
  const ev = [];
  const N = (inst, midi, t, dur, vel, extra = {}) => {
    if (!Number.isFinite(midi) || !Number.isFinite(t) || !(dur > 0)) return;
    ev.push({ k: 'n', inst, midi: Math.round(midi), t, dur, vel: Math.max(0.05, Math.min(1, vel)), ...(M?.electro ? { pump: beat0 } : null), ...extra });
  };
  const H = (kind, t, vel = 0.8, midi) => ev.push({ k: 'h', kind, t, vel, midi });
  const ROLL = (kind, t, dur, from, to, midi) => ev.push({ k: 'r', kind, t, dur, from, to, midi });
  // lead: instrumento que canta la melodía (p. ej. voces si en el cuadro hay personas)
  const role = (e, key) => (key === 'lead' && leadOverride) || (M && M.roles[key]) || e[key];
  const band = !!M?.band; // jazz, rock, electrónica y géneros de hoy: sección rítmica en vez de orquesta
  const groove = !!M?.groove; // géneros de hoy: batería y bajo por patrones de 16 semicorcheas
  // Swing: la segunda corchea de cada tiempo llega tarde (relación ~2:1)
  const swingAt = (x, from, bt, ratio = M?.swing) => {
    if (!ratio) return x;
    const pos = (x - from) / bt, fr = pos - Math.floor(pos);
    return Math.abs(fr - 0.5) < 0.02 ? x + (ratio - 0.5) * bt : x;
  };

  let climax = 0;
  sections.forEach((s, i) => { if (s.level > sections[climax].level) climax = i; });

  let t = t0;
  let prevMel = 72 + (tn % 12) - 12;
  let prevVoicing = null;
  const timeline = [];
  const secPcs = []; // notas de cada acorde, para la guardia armónica
  sections.forEach((sec, i) => {
    const eid = sec.emotion && EMOTIONS[sec.emotion] ? sec.emotion : emotion;
    const e = EMOTIONS[eid] || base;
    const minor = isMinorMode(e.mode);
    // Las emociones de modo fuerte (frigio del miedo, menor armónico de la ira, lidio de la incertidumbre,
    // dórico del misterio) conservan su modo aunque la tonalidad o la época impongan otro: es su firma audible
    // …pero sólo cuando ese modo también arma los acordes: si la tonalidad la pone el cuadro (forcedMode) o la
    // armonía la pone la época, la melodía usa esa misma escala (si no, la flauta tocaba Re lidio sobre Sol menor)
    const strongMode = sec.emotion && ['miedo', 'ira', 'incertidumbre', 'misterio'].includes(eid) && !forcedMode && !M;
    const melMode = strongMode ? e.mode : (forcedMode || (M ? M.mode[minor ? 'minor' : 'major'] : e.mode));
    const shift = sec.shift || 0;
    const name = sec.chordName || chordName(tn + shift, sec.chord, flats);
    const { root, intervals } = parseChord(name);
    const csc = (lo, hi) => chordScale(scaleMidis(tn + shift, melMode, lo, hi), root, intervals);
    const L = sec.level;
    // Rubato (romanticismo): más lento en lo íntimo, ritardando al final
    let stretch = 1;
    if (M?.rubato) stretch = 1 + M.rubato * (0.5 - L) * 0.35 + (i >= sections.length - 2 ? 0.12 * (i - sections.length + 3) : 0);
    const beat = beat0 * stretch;
    const dur = sec.beats * beat;
    timeline.push({ t, dur, name, level: L, emotion: eid, movement });
    secPcs.push({ t, end: t + dur, pcs: intervals.map((iv) => (((root + iv) % 12) + 12) % 12) });
    const feel = M ? feelFor(movement, eid) : null;

    // 1) Armonía: voces cerradas con conducción suave; quintas abiertas en medieval/gótico; cluster en expresionismo
    let ivs = M?.open ? [0, intervals[2] ?? 7, 12] : intervals.slice(0, 4); // quinta abierta, la del acorde (disminuida en un acorde disminuido)
    if (M?.cluster && L > 0.45) ivs = [...ivs, 1];
    let voicing = ivs.map((iv) => { let m = 48 + root + iv; while (m < 53) m += 12; while (m > 67) m -= 12; return m; }).sort((a, b) => a - b);
    if (prevVoicing && !M?.open) {
      // conducción de voces: cada nota a la octava más cercana de la voz anterior
      voicing = voicing.map((m, k) => { const p = prevVoicing[Math.min(k, prevVoicing.length - 1)]; while (m - p > 6) m -= 12; while (p - m > 6) m += 12; return m; }).sort((a, b) => a - b);
    }
    prevVoicing = voicing;
    const pad = role(e, 'pad');
    const tex = M?.texture || e.texture;
    if (pad !== 'none' && tex !== 'planing' && tex !== 'waltz') voicing.forEach((m) => N(pad, m, t, dur * 1.02, 0.25 + L * 0.45));
    if (L > 0.55 && pad !== 'strings' && !M?.open && !band) voicing.forEach((m) => N('strings', m + 12, t, dur, 0.12 + (L - 0.55) * 0.55));

    // 2) Bajo
    const bassNote = 36 + root;
    const bassInst = role(e, 'bass');
    if (tex === 'continuo') {
      // bajo continuo caminante en corcheas (notas del acorde + notas de paso)
      const walk = [0, intervals[1] ?? 4, intervals[2] ?? 7, (intervals[1] ?? 4) + 1, 12, intervals[2] ?? 7, intervals[1] ?? 4, 2];
      for (let k = 0; k < sec.beats * 2; k++) N(bassInst, bassNote + walk[k % walk.length], t + (k * beat) / 2, beat * 0.48, 0.45 + L * 0.35);
    } else if (tex === 'organum') {
      N(bassInst, bassNote, t, dur * 1.05, 0.35 + L * 0.3); // bordón
    } else if (tex === 'waltz') {
      for (let k = 0; k < sec.beats; k++) {
        if (k % 3 === 0) N(bassInst, bassNote, t + k * beat, beat * 0.9, 0.45 + L * 0.3);
        else voicing.forEach((m) => N(pad, m, t + k * beat, beat * 0.6, 0.2 + L * 0.3));
      }
    } else if (tex === 'comping') {
      // contrabajo caminando: fundamental, notas del acorde y aproximación cromática al acorde siguiente
      const nx = sections[i + 1];
      const nRoot = nx ? parseChord(nx.chordName || chordName(tn + (nx.shift || 0), nx.chord, flats)).root : root;
      let target = 36 + nRoot;
      while (target - bassNote > 6) target -= 12;
      while (bassNote - target > 6) target += 12;
      const two = feel?.brush && L < 0.35; // balada: "en dos" (blancas) antes de caminar
      const line = [bassNote, bassNote + (intervals[1] ?? 4), bassNote + (intervals[2] ?? 7), target + (R() < 0.6 ? -1 : 1)];
      for (let k = 0; k < sec.beats; k += two ? 2 : 1) N(bassInst, line[Math.min(k, 3)], t + k * beat, beat * (two ? 1.9 : 0.92), 0.5 + L * 0.35, { accent: k === 0 });
    } else if (tex === 'rock') {
      const kind = feel?.kind;
      if (kind === 'ballad') { N(bassInst, bassNote, t, beat * 2.4, 0.5 + L * 0.3); N(bassInst, bassNote + (L > 0.5 ? 7 : 0), t + beat * 2.5, beat * 1.4, 0.45 + L * 0.3); }
      else if (kind === 'half') { N(bassInst, bassNote, t, dur * 0.98, 0.55 + L * 0.35); }
      else for (let k = 0; k < sec.beats * 2; k++) N(bassInst, bassNote + (kind === 'pop' && k === 7 ? 12 : 0), t + (k * beat) / 2, beat * 0.42, 0.5 + L * 0.35, { accent: k % 2 === 0 });
    } else if (groove) {
      // géneros de hoy: el bajo sigue el patrón del pulso (808 que se sostiene hasta el siguiente golpe)
      const pat = feel?.bass || 'x...............';
      const st = beat / 4;
      const low = feel?.bass808 ? (bassNote >= 41 ? bassNote - 12 : bassNote) : bassNote;
      const binst = feel?.bass808 ? 'sub808' : bassInst;
      if (L > 0.18 || i > 0) {
        for (let k = 0; k < sec.beats * 4; k++) {
          const c = pat[k % 16];
          if (c === '.' || !c) continue;
          let n = 1;
          while (k + n < sec.beats * 4 && pat[(k + n) % 16] === '.') n++;
          const len = feel?.bass808 || feel?.kind === 'doom' ? st * n * 0.95 : st * Math.min(n, 2) * 0.8;
          const iv = c === 'o' ? 12 : c === '5' ? 7 : 0;
          N(binst, low + iv, swingAt(t + k * st, t, st * 2, feel?.swing), len, (0.5 + L * 0.4) * (feel?.soft ? 0.85 : 1), { accent: k % 4 === 0 });
        }
      }
    } else if (tex === 'edm') {
      // bajo según el patrón de 16 semicorcheas del pulso (808 largo o bajo analógico corto)
      const pat = feel?.bass || 'x...............';
      const st = beat / 4;
      const low = feel?.bass808 ? (bassNote >= 41 ? bassNote - 12 : bassNote) : bassNote;
      if (L > 0.2 || i > 0) {
        for (let k = 0; k < sec.beats * 4; k++) {
          const c = pat[k % 16];
          if (c === '.' || !c) continue;
          let len = st * 0.8;
          if (feel?.bass808) { let n = 1; while (k + n < sec.beats * 4 && pat[(k + n) % 16] === '.') n++; len = st * n * 0.95; }
          const iv = c === 'o' ? 12 : c === '5' ? 7 : 0;
          N(feel?.bass808 ? 'sub808' : bassInst, low + iv, swingAt(t + k * st, t, st * 2, feel?.swing), len, 0.5 + L * 0.4, { accent: !!feel?.acid && k % 4 === 2 });
        }
      }
    } else if (i > 0 || L > 0.2) {
      if (bassInst === 'pizzicato') for (let k = 0; k < sec.beats; k++) N('pizzicato', bassNote + (k % 2 ? 7 : 0), t + k * beat, beat * 0.5, 0.45 + L * 0.4);
      else N(bassInst, bassNote, t, dur, 0.35 + L * 0.45);
    }
    if (L > 0.75 && !band && bassInst !== 'contrabass' && !['organum', 'continuo'].includes(tex)) N('contrabass', bassNote - 12, t, dur, 0.5 + L * 0.3);

    // 3) Textura según la emoción o el movimiento
    if (L > 0.26 || ['continuo', 'alberti', 'minimal', 'koto', 'organum', 'polyphony', 'waltz', 'planing', 'comping', 'rock'].includes(tex) || ((tex === 'edm' || groove) && L > 0.2)) {
      const to = M ? 0 : (e.texOct || 0);
      const tones = [...voicing, voicing[0] + 12, voicing[1] + 12].map((m) => m + to);
      const inst = role(e, 'texInst');
      const v = 0.28 + L * 0.38;
      switch (tex) {
        case 'arpUp': for (let k = 0; k < sec.beats * 2; k++) N(inst, tones[k % tones.length] + 12, t + (k * beat) / 2, beat * 1.2, v); break;
        case 'brokenSlow': [0, 2, 1, 2].forEach((idx, k) => N(inst, tones[idx], t + k * beat, beat * 1.5, v)); break;
        case 'ostinato': for (let k = 0; k < sec.beats * 2; k++) N(inst, (k % 3 === 2 ? voicing[2] : voicing[0]) + (k % 4 === 3 ? 12 : 0), t + (k * beat) / 2, beat * 0.4, v); break;
        case 'spiccato': for (let k = 0; k < sec.beats * 4; k++) N(inst, voicing[0] + (k % 8 >= 6 ? 7 : 0), t + (k * beat) / 4, beat * 0.2, v + 0.08, { accent: k % 4 === 0 }); break;
        case 'heartbeat':
          for (let k = 0; k < sec.beats; k += 2) { H('kick', t + k * beat, 0.5 + L * 0.4); H('kick', t + (k + 0.35) * beat, 0.35 + L * 0.3); }
          N(inst, bassNote + 12, t, dur, v); break;
        case 'continuo': // clave: acordes en cada pulso
          for (let k = 0; k < sec.beats; k++) voicing.forEach((m) => N(inst, m + 12, t + k * beat, beat * 0.5, v));
          break;
        case 'alberti': // bajo Alberti 1-5-3-5
          for (let k = 0; k < sec.beats * 2; k++) N(inst, [voicing[0], voicing[2] ?? voicing[1], voicing[1], voicing[2] ?? voicing[1]][k % 4], t + (k * beat) / 2, beat * 0.45, v);
          break;
        case 'polyphony': { // tres voces que se mueven por grados, en blancas
          const inner = voicing.slice(1);
          const sc = csc(36, 96);
          // cada voz da un paso por la escala del acorde (arriba o abajo), nunca medio tono cromático
          const step = (m, dir) => (dir > 0 ? sc.find((x) => x > m) : [...sc].reverse().find((x) => x < m)) ?? m;
          inner.forEach((m, j) => { N(inst, m, t + j * 0.02, beat * 2, v); N(inst, step(m, j % 2 ? -1 : 1), t + beat * 2, beat * 2, v * 0.9); });
          break;
        }
        case 'organum': // campanas/salterio en los tiempos fuertes
          N(inst, voicing[0] + 24, t, beat * 2, v * 0.8); if (L > 0.5) N(inst, voicing[1] + 24, t + beat * 2, beat * 2, v * 0.7);
          break;
        case 'sweep': // arpegios románticos de dos octavas, subiendo y bajando
          for (let k = 0; k < sec.beats * 3; k++) { const up = [...tones, ...tones.map((m) => m + 12)]; const idx = k < up.length ? k : 2 * up.length - k - 2; N(inst, up[Math.max(0, idx)] , t + (k * beat) / 3, beat * 0.9, v); }
          break;
        case 'planing': // acordes paralelos de novena deslizándose (Debussy)
          [0, 1.5, 2.5].forEach((o, k) => voicing.forEach((m) => N(pad, m + [0, 2, -1][k], t + o * beat, beat * 1.6, 0.25 + L * 0.35)));
          for (let k = 0; k < 6; k++) N(inst, tones[k % tones.length] + 12 + (k > 2 ? 12 : 0), t + k * 0.07, 2.5, v * 0.8); // glissando de arpa
          break;
        case 'waltz': break; // ya resuelto en el bajo
        case 'stabs': // golpes disonantes a destiempo
          [0, 1.5, 2.75].forEach((o) => { if (R() < 0.8) voicing.forEach((m) => N(inst, m, t + o * beat, beat * 0.3, v + 0.15, { accent: true })); });
          break;
        case 'fragments': // ritmo cubista: acentos desplazados
          for (let k = 0; k < sec.beats * 2; k++) if ([0, 3, 5, 6].includes(k % 8)) N(inst, tones[(k * 3) % tones.length] + 12, t + (k * beat) / 2, beat * 0.35, v, { accent: k % 8 === 3 });
          break;
        case 'dream': // caja de música y vibráfono lentos, tonos enteros
          for (let k = 0; k < 4; k++) N(inst, voicing[k % voicing.length] + 24 + (k % 2) * 2, t + k * beat + R() * 0.1, beat * 2, v * 0.8);
          break;
        case 'koto': // koto: patrón pulsado tipo "sakura"
          [0, 0.5, 1, 2, 2.5, 3].forEach((o, k) => N(inst, tones[[0, 1, 2, 3, 2, 1][k]] + 12, t + o * beat, beat * 0.9, v));
          break;
        case 'pop': // piano eléctrico a contratiempo
          [0.5, 1.5, 2.5, 3.5].forEach((o) => voicing.forEach((m) => N(inst, m + 12, t + o * beat, beat * 0.35, v)));
          break;
        case 'comping': { // piano de jazz: voicings sin fundamental (3ª, 7ª, 9ª) a contratiempo, tipo "Charleston"
          const rootless = intervals.slice(1).concat(intervals.length < 5 ? [14] : []).slice(0, 4)
            .map((iv) => { let m = 48 + root + iv; while (m < 55) m += 12; while (m > 70) m -= 12; return m; }).sort((a, b) => a - b);
          const hits = feel?.brush && L < 0.45 ? [[0, sec.beats * 0.9]] : (i % 2 ? [[0.5, 0.4], [2.5, 0.6]] : [[0, 0.5], [1.5, 1.2]]);
          hits.forEach(([o, d]) => rootless.forEach((m, j) => N(inst, m, swingAt(t + o * beat, t, beat) + j * 0.008, beat * d, v * 0.85)));
          break;
        }
        case 'rock': { // guitarra: power chords apagados en corcheas, acordes abiertos en el estribillo, arpegio limpio en la balada
          const pr = 40 + ((root - 4 + 12) % 12);
          const power = [pr, pr + 7, pr + 12];
          if (feel?.kind === 'ballad') {
            const arp = [...voicing, voicing[1] + 12, voicing[2] ? voicing[2] + 12 : voicing[0] + 24];
            for (let k = 0; k < sec.beats * 2; k++) N('eguitar', arp[[0, 1, 2, 3, 4, 3, 2, 1][k % 8]], t + (k * beat) / 2, beat * 1.4, v * 0.9);
            if (L > 0.6) power.forEach((m) => N(inst, m, t, dur * 0.95, v * 0.8));
          } else if (feel?.kind === 'half') {
            power.forEach((m) => N(inst, m, t, beat * 1.9, v + 0.1, { accent: true }));
            power.forEach((m) => N(inst, m + (R() < 0.5 ? 1 : 0), t + beat * 2.5, beat * 1.4, v));
          } else if (L > 0.7) {
            [[0, 1.4], [1.5, 1.4], [3, 0.9]].forEach(([o, d]) => power.forEach((m) => N(inst, m, t + o * beat, beat * d, v + 0.08, { accent: o === 0 })));
          } else {
            for (let k = 0; k < sec.beats * 2; k++) power.slice(0, 2).forEach((m) => N(inst, m, t + (k * beat) / 2, beat * 0.22, v, { accent: k % 2 === 0 }));
          }
          break;
        }
        case 'edm': { // arpegio de pluck en la subdivisión del pulso, o acordes de piano eléctrico; supersaw en el drop
          if (feel?.keys) [[0, 1.4], [1.5, 0.9], [2.5, 1.4]].forEach(([o, d]) => voicing.forEach((m) => N(feel.keys, m + 12, swingAt(t + o * beat, t, beat, feel.swing), beat * d, v * 0.85)));
          if (feel?.arp) {
            const per = feel.arp === 12 ? 3 : feel.arp / 4; // notas por tiempo (12 = tresillos de corchea)
            const seq = [0, 1, 2, 3, 2, 4, 1, 3];
            for (let k = 0; k < sec.beats * per; k++) N(inst, tones[seq[k % seq.length] % tones.length] + 12, t + (k * beat) / per, (beat / per) * 0.8, v * (k % per === 0 ? 0.9 : 0.7));
          }
          if (L > 0.72 && !feel?.soft) voicing.forEach((m) => N('supersaw', m + 12, t, dur * 0.98, 0.35 + L * 0.35));
          break;
        }
        case 'kpop': { // pluck en corcheas/semicorcheas, piano eléctrico en el R&B; pre-estribillo que sube; supersaw en el estribillo
          if (feel?.keys) [[0, 1.4], [1.5, 0.9], [2.5, 1.4]].forEach(([o, d]) => voicing.forEach((m) => N(feel.keys, m + 12, swingAt(t + o * beat, t, beat, feel.swing), beat * d, v * 0.85)));
          if (i === climax - 1) { // pre-estribillo: escala que sube en semicorcheas hacia el estribillo
            const sc = csc(64, 96);
            const start = Math.max(0, sc.findIndex((m) => m >= voicing[0] + 12));
            for (let k = 0; k < sec.beats * 4; k++) N(inst, sc[Math.min(sc.length - 1, start + Math.floor(k / 2))], t + (k * beat) / 4, (beat / 4) * 0.8, 0.3 + (k / (sec.beats * 4)) * 0.5);
          } else if (feel?.arp) {
            const per = feel.arp / 4;
            const seq = [0, 2, 1, 3, 2, 4, 1, 3];
            for (let k = 0; k < sec.beats * per; k++) N(inst, tones[seq[k % seq.length] % tones.length] + 12, t + (k * beat) / per, (beat / per) * 0.8, v * (k % per === 0 ? 0.9 : 0.7));
          }
          if (L > 0.72 && !feel?.soft) voicing.forEach((m) => N('supersaw', m + 12, t, dur * 0.98, 0.35 + L * 0.35));
          if (feel?.soft && L > 0.6) voicing.forEach((m) => N('strings', m + 12, t, dur, 0.2 + L * 0.3));
          break;
        }
        case 'trap': { // piano oscuro: motivo de dos compases que se repite (trap) o acordes "sampleados" con swing (boom bap)
          if (feel?.kind === 'boombap') {
            const ki = feel.keys || inst;
            [[0, 0.9], [1.75, 0.5], [2.5, 1.2]].forEach(([o, d]) => voicing.forEach((m) => N(ki, m, swingAt(t + o * beat, t, beat, feel.swing), beat * d, v * 0.8)));
          } else {
            const mot = i % 2 ? [[0, 2], [0.75, 1], [1.5, 3], [3, 1]] : [[0, 0], [0.75, 2], [1.5, 1], [2.5, 3], [3.25, 2]];
            mot.forEach(([o, idx]) => N(inst, tones[idx % tones.length] + 12, t + o * beat, beat * 0.9, v * 0.85));
            if (L > 0.55) N('celesta', tones[(i * 3) % tones.length] + 24, t + beat * 2, beat * 1.5, v * 0.5); // campanita aguda
          }
          break;
        }
        case 'dembow': { // plucks en el mismo 3-3-2 de la caja; guitarra/teclado suave en el romántico
          const st = beat / 4;
          if (feel?.keys) [[0, 1.4], [1.5, 0.9], [2.5, 1.4]].forEach(([o, d]) => voicing.forEach((m) => N(feel.keys, m + 12, t + o * beat, beat * d, v * 0.8)));
          for (let k = 0; k < sec.beats * 4; k++) {
            if (![0, 3, 6, 8, 11, 14].includes(k % 16)) continue;
            N(inst, tones[[0, 2, 1, 3, 2, 1][[0, 3, 6, 8, 11, 14].indexOf(k % 16)] % tones.length] + 12, t + k * st, st * 2.2, v * (k % 8 === 0 ? 0.95 : 0.75));
          }
          if (L > 0.72 && !feel?.soft) voicing.forEach((m) => N('supersaw', m + 12, t, dur * 0.98, 0.3 + L * 0.3));
          break;
        }
        case 'riff': { // guitarra con distorsión: galope o semicorcheas en apagado de palma, roce frigio (bII) y acordes de quinta
          const pr = 40 + ((root - 4 + 12) % 12);
          const power = [pr, pr + 7, pr + 12];
          const mute = (m, at, d, vel, acc) => { N(inst, m, at, d, vel, { accent: acc }); N(inst, m + 7, at, d, vel * 0.9); };
          if (feel?.kind === 'doom') {
            power.forEach((m) => N(inst, m, t, beat * 2.9, v + 0.1, { accent: true }));
            power.forEach((m) => N(inst, m + 1, t + beat * 3, beat * 0.95, v)); // i–bII que se arrastra
          } else if (feel?.kind === 'gallop') {
            for (let b = 0; b < sec.beats; b++) {
              [[0, 0.45], [0.5, 0.2], [0.75, 0.2]].forEach(([o, d], k) => mute(b % 4 === 3 && k === 2 && R() < 0.5 ? pr + 1 : pr, t + (b + o) * beat, beat * d, v + (k === 0 ? 0.1 : 0), k === 0));
            }
            if (L > 0.7) power.forEach((m) => N(inst, m, t, beat * 0.9, v + 0.12, { accent: true }));
          } else {
            for (let k = 0; k < sec.beats * 4; k++) {
              const acc = [0, 6, 12].includes(k % 16) && L > 0.45;
              if (acc) power.forEach((m) => N(inst, m, t + (k * beat) / 4, beat * 0.7, v + 0.1, { accent: true }));
              else if (k % 2 === 0 || L > 0.6) mute(k % 16 === 14 ? pr + 1 : pr, t + (k * beat) / 4, beat * 0.18, v * 0.85, false);
            }
          }
          break;
        }
        case 'lofi': { // Rhodes perezoso, un poco detrás del pulso, y vibráfono suelto
          const late = beat * 0.04;
          [[0, 1.4], [1.5, 0.9], [2.5, 1.4]].forEach(([o, d]) => voicing.forEach((m, j) => N(inst, m + 12, swingAt(t + o * beat, t, beat, feel?.swing) + late + j * 0.012, beat * d, v * 0.75)));
          if (L > 0.5 && i % 2) N('vibraphone', tones[(i + 2) % tones.length] + 24, t + beat * 3.5, beat * 1.2, v * 0.5);
          break;
        }
        case 'strum': { // guitarra acústica rasgueada (o punteada en la balada); mandolina en trémolo cuando sube
          const strings = [voicing[0] - 12, ...voicing, voicing[0] + 12].sort((a, b) => a - b);
          const strum = (at, up, vel) => (up ? [...strings].reverse() : strings).forEach((m, j) => N(inst, m, at + j * 0.014, beat * 0.9, vel * (up ? 0.75 : 1)));
          if (feel?.kind === 'pick') { // punteo alternando bajo y agudos (estilo Travis)
            const pick = [strings[0], strings[3], strings[1], strings[4], strings[0] + 7, strings[3], strings[1], strings[4]];
            for (let k = 0; k < sec.beats * 2; k++) N(inst, pick[k % 8], t + (k * beat) / 2, beat * 1.1, v * (k % 2 ? 0.7 : 0.85));
          } else { // abajo, abajo-arriba, arriba-abajo-arriba
            [[0, false], [1, false], [1.5, true], [2.5, true], [3, false], [3.5, true]].forEach(([o, up]) => { if (o < sec.beats) strum(t + o * beat, up, v); });
          }
          if (L > 0.6) { const top = voicing.at(-1) + 12; for (let k = 0; k < sec.beats * 4; k++) N('dulcimer', k % 2 ? top : top - (voicing.at(-1) - voicing[1]), t + (k * beat) / 4, (beat / 4) * 0.9, v * 0.55); }
          break;
        }
        case 'minimal': { // patrón repetido de 8 corcheas con fase que se desplaza (Reich)
          const pat = [0, 2, 1, 3, 2, 0, 3, 1];
          for (let k = 0; k < sec.beats * 2; k++) N(inst, tones[pat[(k + i) % 8] % tones.length] + 12, t + (k * beat) / 2, beat * 0.45, v);
          break;
        }
        default: break;
      }
    }

    // 3b) Apertura de época (primeras dos secciones): el oído viaja antes de que entre la orquesta
    if (M && i < 2) {
      const sc = csc(60, 84);
      const at = (k) => sc[Math.max(0, Math.min(sc.length - 1, k))];
      const mid = Math.floor(sc.length / 2);
      const intro = M.intro;
      if (intro === 'chant') { // canto llano: voz sola, por grados, melisma alrededor de la final
        [0, 1, 2, 1, 2, 3, 2, 1].forEach((d, k) => N('voices', at(mid - 3 + d), t + k * (dur / 8), (dur / 8) * 1.1, 0.55));
      } else if (intro === 'consort' && i === 0) { // laúd arpegiado + flauta dulce
        voicing.forEach((m, k) => N('lute', m, t + k * 0.12, dur * 0.8, 0.55));
        [0, 2, 4, 3].forEach((d, k) => N('recorder', at(mid + d), t + dur * 0.5 + k * (dur / 8), dur / 8, 0.45));
      } else if (intro === 'ritornello') { // clave y cuerdas al unísono: motor barroco
        for (let k = 0; k < sec.beats * 4; k++) N(k % 2 ? 'harpsichord' : 'strings', at(mid + [0, 2, 4, 2, 0, -1, 0, 4][k % 8]), t + (k * beat) / 4, (beat / 4) * 0.9, 0.55);
      } else if (intro === 'fanfare' && i === 0) { // acordes de llamada clásicos
        [0, 0.5, 1].forEach((o) => voicing.forEach((m) => N('horn', m, t + o * beat, beat * 0.4, 0.7, { accent: true })));
      } else if (intro === 'horncall' && i === 0) { // llamada de trompa romántica: fundamental, quinta y sexta (octava en menor) que se abren
        [0, 7, intervals[1] === 4 ? 9 : 12, 7].forEach((iv, k) => N('horn', 48 + root + iv, t + k * beat * 0.75, beat * (k === 3 ? 2 : 0.75), 0.75));
      } else if (intro === 'glissando' && i === 0) { // glissando de arpa impresionista
        sc.slice(0, 14).forEach((m, k) => N('harp', m, t + k * 0.05, 2.5, 0.5));
      } else if (intro === 'cluster' && i === 0) { // golpe disonante del siglo XX
        [0, 1, 6, 11].forEach((iv) => N(movement === 'cubismo' ? 'marimba' : 'tremolo', 48 + root + iv, t, beat * 2, 0.75, { accent: true }));
      } else if (intro === 'musicbox') { // caja de música que gira sola
        [0, 4, 2, 5, 3, 6].forEach((d, k) => N('musicbox', at(mid + d), t + k * (dur / 6), dur / 6, 0.5));
      } else if (intro === 'shakuhachi' && i === 0) { // flauta zen sola, notas largas
        [0, 1, 3, 2].forEach((d, k) => N('shakuhachi', at(mid + d), t + k * (dur / 4), (dur / 4) * 1.1, 0.6));
      } else if (intro === 'drumfill' && i === 1) {
        [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.25, 3.5, 3.75].forEach((o, k) => H(k < 6 ? 'tom' : 'snare', t + o * beat, 0.6 + k * 0.03));
      } else if (intro === 'pickup' && i === 0) { // jazz: el piano abre con un acorde arpegiado y el bajo
        voicing.forEach((m, k) => N('piano', m + 12, t + k * 0.05, beat * 2, 0.4));
      } else if (intro === 'countin') { // rock: cuenta en el hi-hat y redoble de toms antes de entrar
        if (i === 0) for (let k = 0; k < sec.beats; k++) H('rhat', t + k * beat, 0.5);
        else [0, 0.25, 0.5, 0.75].forEach((o, k) => H(k < 2 ? 'rsnare' : 'tom', t + (sec.beats - 1 + o) * beat, 0.5 + k * 0.1));
      } else if (intro === 'filter') { // electrónica: arpegio filtrado y subida de ruido hacia la entrada
        for (let k = 0; k < sec.beats * 2; k++) N('synthpluck', voicing[[0, 1, 2, 1][k % 4]] + 12, t + (k * beat) / 2, beat * 0.4, 0.32);
        if (i === 1) H('riser2', t + dur, 0.5, Math.round(Math.min(dur, 3) * 10));
      } else if (intro === 'keys') { // géneros de hoy: el instrumento de acompañamiento entra solo, arpegiado
        const ki = M.roles.texInst;
        [...voicing, voicing[0] + 12].forEach((m, k) => N(ki, m + (ki === 'guitar' ? 0 : 12), t + k * (dur / 8) + (i ? dur / 2 : 0), dur / 3, 0.42));
      } else if (intro === 'pulse') { // pulso de marimba en corcheas desde el principio
        for (let k = 0; k < sec.beats * 2; k++) N('marimba', voicing[k % 2 ? 1 : 0] + 12, t + (k * beat) / 2, beat * 0.4, 0.5);
      }
    }

    // 4) Melodía: motivo con los intervalos firma; notas del acorde en tiempos fuertes
    // (con una época elegida y piezas muy cortas, la melodía entra antes para que la época se escuche)
    const shortEra = M && sections.length <= 4;
    if (i >= (shortEra ? 1 : 2) && (i < sections.length - 1 || (shortEra && sections.length <= 3))) {
      const scale = csc(62, 86);
      const chordPcs = intervals.map((iv) => (root + iv) % 12);
      const pool = M?.rhythms || e.rhythms;
      let rhythm = pool[(i >> 1) % pool.length];
      const rsum = rhythm.reduce((a, b) => a + b, 0);
      if (Math.abs(rsum - sec.beats) > 0.01) rhythm = rhythm.map((d) => (d * sec.beats) / rsum);
      const lead2 = role(e, 'lead2');
      const leadInst = L > 0.7 && lead2 !== 'choir' && (!M || M.lead2High) ? lead2 : role(e, 'lead');
      let tt = t;
      const melFrom = ev.length; // para marcar las notas de la melodía (la interpretación las canta por encima)
      rhythm.forEach((d0, k) => {
        const d = d0 * beat; // en segundos (antes se sumaban tiempos como si fueran segundos y la melodía se corría del acorde)
        let cand;
        const strong = k === 0 || d0 >= 2;
        if (strong) {
          cand = scale.filter((m) => chordPcs.includes(m % 12)).sort((a, b) => Math.abs(a - prevMel) - Math.abs(b - prevMel))[0] ?? prevMel;
        } else if (R() < (singable ? 0.25 : 0.55)) {
          cand = prevMel + e.sig[Math.floor(R() * e.sig.length)]; // intervalo característico de la emoción
        } else {
          const dir = e.contour === 'down' ? -1 : e.contour === 'up' ? 1 : e.contour === 'arch' ? (i / sections.length < 0.6 ? 1 : -1) : (R() < 0.5 ? -1 : 1);
          const idx = scale.findIndex((m) => m >= prevMel);
          cand = scale[Math.max(0, Math.min(scale.length - 1, (idx < 0 ? scale.length - 1 : idx) + dir))];
        }
        cand = scale.reduce((best, m) => (Math.abs(m - cand) < Math.abs(best - cand) ? m : best), scale[0]);
        if (cand > 84) cand -= 12;
        if (cand < 62) cand += 12;
        const vel = 0.45 + L * 0.5;
        const ts = swingAt(tt, t, beat);
        const hocket = M?.hocket && L > 0.6 && k % 2 === 1; // hoquetus medieval: la melodía salta de voz
        const li = hocket ? lead2 : leadInst;
        const nt = li === 'sax' && cand > 79 ? cand - 12 : cand; // registro real del saxo
        const rest = d0 < 1 && R() < 0.15; // a veces una corchea es silencio (respiración)
        if (!rest && (M?.swing || M?.parallel || M?.hocket || M?.ornament === 'scoop')) {
          if (M?.ornament === 'scoop' && strong && R() < 0.55) N(li, nt - 1, Math.max(0, ts - 0.07), 0.08, vel * 0.7); // nota de blues: entra desde medio tono abajo
          N(li, nt, ts, d * (M?.swing && d0 < 1 ? 0.8 : 0.95), vel, { accent: strong && L > 0.7 });
          if (M?.parallel && L <= 0.6) { // organum a la cuarta, dentro de la escala del acorde
            const tgt = nt + M.parallel;
            const pool = scale.flatMap((m) => [m - 12, m]);
            N(lead2, pool.reduce((b, m) => (Math.abs(m - tgt) < Math.abs(b - tgt) ? m : b)), ts, d * 0.95, vel * 0.7);
          }
        } else if (!rest) {
          if (M?.ornament === 'trill' && d0 >= 1.5) {
            // trino barroco: alterna con la nota superior de la escala y se resuelve
            const up = scale.find((m) => m > cand) ?? cand + 2;
            const n = Math.floor((d * 0.5) / 0.09);
            for (let q = 0; q < n; q++) N(leadInst, q % 2 ? up : cand, tt + q * 0.09, 0.1, vel * 0.85);
            N(leadInst, cand, tt + n * 0.09, d * 0.5, vel);
          } else {
            N(leadInst, cand, tt, d * 0.95, vel, { accent: strong && L > 0.7 });
            if (e.dbl && !M && L > 0.35) {
              const tgt = cand + e.dbl[1];
              N(e.dbl[0], scale.concat(scale.map((m) => m - 12), scale.map((m) => m + 12)).reduce((b, m) => (Math.abs(m - tgt) < Math.abs(b - tgt) ? m : b)), tt, d * 0.95, vel * e.dbl[2]);
            }
          }
          // imitación (renacimiento/barroco): la segunda voz responde una quinta abajo
          if (M?.imitation && L > 0.3 && tt + beat + d * 0.5 < t + dur) {
            const below = scale.filter((m) => m <= cand - 5 && m >= cand - 9 + 0);
            const ans = below.length ? below.reduce((b, m) => (Math.abs(m - (cand - 7)) < Math.abs(b - (cand - 7)) ? m : b)) : cand - 12;
            N(lead2, ans, tt + beat, Math.min(d * 0.9, t + dur - tt - beat), vel * 0.7);
          }
        }
        prevMel = cand;
        tt += d;
      });
      for (let q = melFrom; q < ev.length; q++) if (ev[q].inst === leadInst || (M?.hocket && ev[q].inst === lead2)) ev[q].mel = 1;
      if (L > 0.62 && (lead2 === 'choir' || lead2 === 'voices')) voicing.forEach((m) => N(lead2, m + 12, t, dur, 0.25 + L * 0.4));
    }

    // 5) Percusión: la del movimiento manda sobre la de la emoción
    const P = M ? M.perc : e.perc;
    if (P === 'light' && L > 0.45) for (let k = 0; k < sec.beats * 2; k++) H(k % 2 ? 'shaker' : 'hat', t + (k * beat) / 2, 0.25 + L * 0.2);
    if (P === 'light' && L > 0.7) [0, 2].forEach((k) => H('kick', t + k * beat, 0.5));
    if ((P === 'epic' || P === 'war') && L > 0.4) {
      for (let k = 0; k < sec.beats; k++) H(k % 2 ? 'snare' : (P === 'war' ? 'taiko' : 'kick'), t + k * beat, 0.4 + L * 0.5);
      if (L > 0.7) for (let k = 0; k < sec.beats * 2; k++) H('hat', t + (k * beat) / 2, 0.25);
    }
    if (P === 'war' && L > 0.6) H('timpani', t, 0.7 + L * 0.3, bassNote);
    if (P === 'war' && L > 0.45) [1, 2.5, 3].forEach((o) => H('timpani', t + o * beat, 0.45 + L * 0.35, bassNote + (o === 2.5 ? 7 : 0))); // timbales staccato
    if (P === 'tense' && L > 0.35 && i % 2 === 1) H('rim', t + beat * (1.5 + Math.floor(R() * 2)), 0.4);
    if (P === 'horror' && L > 0.5 && i % 2 === 0) N('brass', bassNote + 12, t + beat * 2.5, beat * 0.4, 0.8, { accent: true });
    if (P === 'horror' && L > 0.3 && i % 2 === 1) ROLL('timpani', t, dur * 0.8, 0.08, 0.35 + L * 0.4, bassNote);
    if (P === 'timpani' && L > 0.55) { H('timpani', t, 0.5 + L * 0.4, bassNote); if (L > 0.8) H('timpani', t + beat * 2, 0.6, bassNote + 7); }
    if (P === 'taiko' && L > 0.35) [0, 1.5, 2, 3].forEach((o, k) => H(k === 0 ? 'taiko' : 'tom', t + o * beat, 0.4 + L * 0.45));
    if (P === 'kit' && L > 0.3) {
      for (let k = 0; k < sec.beats; k++) H(k % 2 ? 'snare' : 'kick', t + k * beat, 0.5 + L * 0.4);
      for (let k = 0; k < sec.beats * 2; k++) H('hat', t + (k * beat) / 2, 0.25 + L * 0.15);
    }
    if (P === 'swing' && L > 0.12) {
      const sw = (x) => swingAt(x, t, beat);
      if (feel?.brush) { // escobillas: barrido continuo y golpe en 2 y 4
        for (let k = 0; k < sec.beats; k += 2) H('swish', t + k * beat, 0.35 + L * 0.35, Math.round(beat * 1.9 * 10));
        for (let k = 1; k < sec.beats; k += 2) H('brush', t + k * beat, 0.4 + L * 0.35);
        if (L > 0.55) for (let k = 0; k < sec.beats; k++) H('ride', t + k * beat, 0.25 + L * 0.2);
      } else { // ride "ding, ding-a-ding" con hi-hat de pie en 2 y 4
        for (let k = 0; k < sec.beats; k++) {
          H('ride', t + k * beat, (k % 2 ? 0.55 : 0.42) + L * 0.25);
          if (k % 2 === 1) { H('ride', sw(t + (k + 0.5) * beat), 0.32 + L * 0.2); H('rhat', t + k * beat, 0.35); }
          H('rkick', t + k * beat, 0.12 + L * 0.08); // "feathering": bombo casi inaudible
        }
        if (L > 0.5) [1.5, 3.5].forEach((o) => { if (R() < (feel?.bombs ? 0.9 : 0.5)) H(feel?.bombs && R() < 0.4 ? 'rkick' : 'rsnare', sw(t + o * beat), 0.25 + L * 0.3); });
      }
    }
    if (P === 'rock' && L > 0.22) {
      const kind = feel?.kind || 'pop';
      const kicks = kind === 'ballad' ? [0, 2.5] : kind === 'half' ? [0, 0.75] : kind === 'drive' ? [0, 1.5, 2, 2.5] : [0, 2, 2.5];
      const snares = kind === 'half' ? [2] : [1, 3];
      kicks.forEach((o) => H('rkick', t + o * beat, 0.6 + L * 0.35));
      snares.forEach((o) => H('rsnare', t + o * beat, 0.55 + L * 0.4));
      const sub = kind === 'ballad' && L < 0.5 ? 1 : 2;
      for (let k = 0; k < sec.beats * sub; k++) H(kind === 'drive' && L > 0.7 ? 'ride' : 'rhat', t + (k * beat) / sub, (k % sub ? 0.3 : 0.45) + L * 0.15);
      if (L > 0.8 && i % 2 === 0) H('crash', t, 0.7);
    }
    if (P === 'edm' && feel && (L > 0.2 || i > 0)) {
      const st = beat / 4;
      const at = (k) => swingAt(t + k * st, t, st * 2, feel.swing);
      for (let k = 0; k < sec.beats * 4; k++) {
        const s16 = k % 16;
        if (L > 0.3 && feel.kick[s16] === 'x') H('ekick', t + k * st, 0.75 + L * 0.25);
        if (L > 0.35 && feel.snare[s16] === 'x') H(feel.snareKind, at(k), 0.55 + L * 0.4);
        if (L > 0.2 && feel.hat[s16] === 'x') H('ehat', at(k), (s16 % 4 === 0 ? 0.45 : 0.32) + L * 0.2);
        if (L > 0.45 && feel.open[s16] === 'x') H('eopen', at(k), 0.4 + L * 0.2);
      }
    }
    if (P === 'groove' && feel && (L > 0.18 || i > 0)) {
      const st = beat / 4;
      const at = (k) => swingAt(t + k * st, t, st * 2, feel.swing);
      const sv = feel.soft ? 0.72 : 1;
      for (let k = 0; k < sec.beats * 4; k++) {
        const s16 = k % 16;
        if (L > 0.28 && feel.kick[s16] === 'x') H(feel.kickKind, t + k * st, (0.7 + L * 0.3) * sv);
        if (L > 0.33 && feel.snare[s16] === 'x') H(feel.snareKind, at(k), (0.55 + L * 0.4) * sv);
        if (L > 0.2 && feel.hat[s16] === 'x') {
          // trap: redoble de hi-hat (fusas o tresillos) al final de cada compás
          if (feel.rolls && L > 0.4 && s16 === 14) { const n = R() < 0.5 ? 4 : 3; for (let q = 0; q < n * 2; q++) H(feel.hatKind, t + k * st + (q * 2 * st) / (n * 2), 0.25 + 0.03 * q + L * 0.1); k++; continue; }
          H(feel.hatKind, at(k), ((s16 % 4 === 0 ? 0.45 : 0.32) + L * 0.2) * sv);
        }
        if (L > 0.45 && feel.open[s16] === 'x') H(feel.openKind, at(k), (0.4 + L * 0.2) * sv);
      }
    }
    if (M?.tabor && ['alegria', 'euforia', 'ira'].includes(eid) && L > 0.3) [0, 1, 1.5, 2, 3].forEach((o, k) => H('tabor', t + o * beat, (k === 0 ? 0.6 : 0.42) + L * 0.3)); // estampida
    if (P === 'kit-light' && L > 0.35) [0, 1.75, 2.5].forEach((o, k) => H(k === 1 ? 'rim' : 'hat', t + o * beat, 0.35 + L * 0.2));

    // 6) Preparación y llegada del clímax
    const quiet = M && M.perc === 'none'; // épocas sin percusión: el clímax es de voces y órgano/cuerdas
    if (i === climax - 1 && band) {
      if (M.electro) { // subida y redoble que se acelera antes del "drop"
        H('riser2', t + dur, 0.8, Math.round(Math.min(dur, 4) * 10));
        [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].forEach((k) => { const o = k < 8 ? k * 0.25 : 2 + (k - 8) * 0.25; if (k < 4 && k % 2) return; H('esnare', t + o * (sec.beats / 4) * beat, 0.25 + k * 0.045); });
      } else if (M.swing) [2, 2 + 2 / 3, 2 + 4 / 3, 3, 3 + 1 / 3, 3 + 2 / 3].forEach((o, k) => H('rsnare', t + o * beat, 0.4 + k * 0.08)); // redoble en tresillos
      else [3, 3.25, 3.5, 3.75].forEach((o, k) => H(feel?.fill || (k < 2 ? 'rsnare' : 'tom'), t + o * (sec.beats / 4) * beat, 0.6 + k * 0.1));
    } else if (i === climax - 1) {
      if (!quiet) {
        ROLL('timpani', t, dur, 0.15, 0.95, 36 + ((tn + shift + 7) % 12));
        ROLL('cymbal', t + dur * 0.25, dur * 0.75, 0.05, 0.9);
      }
      if (['incertidumbre', 'miedo', 'misterio'].includes(eid) && !quiet) H('riser', t + dur, 0.7);
    }
    if (i === climax && band) {
      const gentle = feel?.soft || feel?.brush || feel?.kind === 'ballad';
      H(gentle ? (M.electro ? 'eopen' : 'ride') : 'crash', t, gentle ? 0.6 : 1);
      if (M.electro) H('ekick', t, 1);
      // jazz: "shout" de metales; rock: acordes de quinta; electrónica: supersaw (o el instrumento suave del pulso)
      const ci = feel?.climax || (feel?.brush ? 'piano' : M.climax);
      const pr = 40 + ((root - 4 + 12) % 12);
      const shape = ci === 'drive' ? [pr, pr + 7, pr + 12] : voicing.map((m) => m + (M.electro ? 12 : 0));
      shape.forEach((m) => N(ci, m, t, M.swing && !feel?.brush ? beat * 0.5 : dur * 0.9, gentle ? 0.6 : 0.9, { accent: !gentle }));
    } else if (i === climax) {
      if (!quiet) {
        H(['miedo', 'misterio', 'tristeza'].includes(eid) ? 'gong' : 'crash', t, 1);
        H('timpani', t, 1, 36 + ((tn + shift) % 12));
      } else if (M.roles.texInst === 'bells') voicing.forEach((m) => N('bells', m + 12, t, dur, 0.7));
      const climInst = M?.climax || (quiet ? role(e, 'pad') : (M && ['barroco', 'neoclasicismo'].includes(movement) ? 'trumpet' : 'brass'));
      voicing.forEach((m) => N(climInst, m, t, dur * 0.9, 0.9, { accent: true }));
      voicing.forEach((m) => N(M?.roles.lead2 === 'voices' ? 'voices' : 'choir', m + 12, t, dur, 0.7));
    }
    t += dur;
  });

  // 7) Final según la emoción (y la época)
  const last = sections[sections.length - 1];
  const endName = last.chordName || chordName(tn + (last.shift || 0), last.chord, flats);
  const endE = EMOTIONS[last.emotion] || base;
  const { root: er } = parseChord(endName);
  const beat = beat0 * (M?.rubato ? 1.3 : 1);
  const endMode = forcedMode || (M ? M.mode[isMinorMode(endE.mode) ? 'minor' : 'major'] : endE.mode);
  if (band) {
    const home = tn + (last.shift || 0);
    const majorEnd = ['jonico', 'lidio', 'mixolidio', 'yo'].includes(endMode);
    if (M.electro) { // el pad queda solo, respirando, sobre el subgrave
      (majorEnd ? [0, 4, 7, 14] : [0, 3, 7, 14]).forEach((iv) => N('epad', 60 + home + iv, t, beat * 6, 0.45));
      N('sub808', 36 + (home % 12), t, beat * 4, 0.6);
      H('ekick', t, 0.8);
      t += beat * 6;
    } else if (M.swing) { // acorde final de jazz con novena, platillo y bajo
      (majorEnd ? [4, 9, 11, 14] : [3, 7, 10, 14]).forEach((iv, k) => N('piano', 60 + home + iv, t + k * 0.04, beat * 5, 0.45));
      N(M.roles.bass, 36 + (home % 12), t, beat * 4, 0.6);
      H('ride', t, 0.6); H('crash', t, 0.45);
      t += beat * 6;
    } else if (M.finale === 'keys') { // hip hop / lo-fi: el acorde del teclado queda solo sobre el bajo
      const ki = M.roles.texInst;
      (majorEnd ? [0, 4, 11, 14] : [0, 3, 10, 14]).forEach((iv, k) => N(ki, 60 + home + iv, t + k * 0.05, beat * 5, 0.42));
      N(M.roles.bass, 36 + (home % 12), t, beat * 4, 0.55);
      t += beat * 6;
    } else if (M.finale === 'strum') { // folk: rasgueo final que queda sonando, violín en la tónica
      (majorEnd ? [-12, 0, 4, 7, 12, 16] : [-12, 0, 3, 7, 12, 15]).forEach((iv, k) => N(M.roles.texInst, 52 + ((home - 4 + 12) % 12) + iv + 12, t + k * 0.02, beat * 5, 0.6));
      N(M.roles.lead, 72 + (home % 12), t, beat * 5, 0.45);
      N(M.roles.bass, 36 + (home % 12), t, beat * 4, 0.6);
      t += beat * 6;
    } else { // rock: último golpe de toda la banda que queda sonando
      const pr = 40 + ((home % 12 - 4 + 12) % 12);
      [pr, pr + 7, pr + 12].forEach((m) => N('drive', m, t, beat * 4, 0.9, { accent: true }));
      N(M.roles.bass, 36 + (home % 12), t, beat * 4, 0.7);
      H('crash', t, 0.9); H('rkick', t, 0.9);
      t += beat * 5;
    }
  } else if (M?.open) {
    // cadencia medieval: quinta y octava vacías, sin tercera
    [0, 7, 12].forEach((iv) => { N(role(endE, 'pad'), 48 + tn + iv, t, beat * 6, 0.5); N('voices', 60 + tn + iv, t, beat * 6, 0.35); });
    N(role(endE, 'bass'), 36 + tn, t, beat * 6, 0.5);
    t += beat * 6;
  } else if (endE.ending === 'cadence') {
    const home = tn + (last.shift || 0);
    const tri = ['jonico', 'lidio', 'mixolidio', 'yo'].includes(endMode) ? [0, 4, 7] : [0, 3, 7];
    tri.forEach((iv) => { N('strings', 60 + home + iv, t, beat * 6, 0.55); N('choir', 60 + home + iv, t, beat * 6, 0.35); });
    N('contrabass', 36 + home, t, beat * 6, 0.6);
    [0, 4, 7, 12, 16, 19, 24, 28].forEach((iv, k) => N('harp', 60 + home + iv - (tri[1] === 3 && iv % 12 === 4 ? 1 : 0), t + k * 0.06, 2, 0.4));
    if (!M || M.perc !== 'none') H('cymbal', t, 0.35);
    t += beat * 6;
  } else if (endE.ending === 'suspended') {
    [0, 5, 7, 14].forEach((iv) => N(M ? role(endE, 'pad') : 'synthpad', 60 + er + iv, t, beat * 6, 0.35));
    N(M ? role(endE, 'lead') : 'celesta', 72 + er + 6, t + beat, beat * 2, 0.4); // el tritono queda en el aire
    t += beat * 6;
  } else if (endE.ending === 'stab') {
    if (!M || M.perc !== 'none') { H('timpani', t, 1, 36 + er); H('crash', t, 0.9); }
    [0, 7, 12].forEach((iv) => N(M && M.perc === 'none' ? role(endE, 'pad') : 'brass', 48 + er + iv, t, beat * 0.6, 1, { accent: true }));
    t += beat * 3;
  } else {
    N(role(endE, 'texInst') || 'piano', 60 + er, t, beat * 4, 0.3);
    t += beat * 5;
  }

  harmonicGuard(ev, secPcs);
  return { events: ev, duration: t + 2.5, timeline, tempo };
}

/**
 * Partitura que dura lo pedido (±1,5 s) también en piezas cortas: compone y, si el final
 * y la cola la alargan, recorta compases. Para Reels de 10–15 s.
 */
export function composeFitted(id, { intensity = 0.8, seconds = 15, seed = 1, movement, lead } = {}) {
  let target = seconds;
  let out;
  for (let k = 0; k < 6; k++) {
    const { tempo, sections } = emotionSections(id, { intensity, seconds: target, seed, movement });
    const score = compose({ emotion: id, sections, tempo, seed, movement, lead });
    out = { tempo, sections, score };
    if (seconds >= 24 || score.duration <= seconds + 1.5 || sections.length <= 2) break;
    target -= Math.max(1, score.duration - seconds) * 0.8;
  }
  return out;
}

const semi = (a, b) => { const d = (((a - b) % 12) + 12) % 12; return d === 1 || d === 11; };
/**
 * Guardia armónica: nada que se sostenga puede quedar a medio tono del acorde que suena.
 *  1) una nota de acompañamiento que sigue sonando cuando cambia el acorde se corta en el cambio si choca;
 *  2) una nota sostenida (≥ 0,6 s) de textura que no es del acorde y roza una del acorde va a la más cercana;
 *  3) una nota larga de la melodía que roza algo que suena (y no es del acorde) baja o sube a una nota del acorde.
 * Las notas de paso cortas quedan: son color, no desafinación. (Durero: la flauta ya no choca con el laúd.)
 */
export function harmonicGuard(ev, secs) {
  if (!secs.length) return ev;
  const secAt = (t) => { let k = secs.length - 1; while (k > 0 && t < secs[k].t - 1e-6) k--; return t >= secs[0].t - 1e-6 ? secs[k] : null; };
  const near = (m, pcs) => { let best = m, bd = 99; for (let d = -2; d <= 2; d++) if (pcs.includes((((m + d) % 12) + 12) % 12) && Math.abs(d) < bd) { bd = Math.abs(d); best = m + d; } return best; };
  for (const e of ev) {
    if (e.k !== 'n' || e.mel) continue;
    const s = secAt(e.t);
    if (!s) continue;
    const pc = ((e.midi % 12) + 12) % 12;
    // 2) textura sostenida fuera del acorde y pegada a él
    if (e.dur >= 0.6 && !s.pcs.includes(pc) && s.pcs.some((c) => semi(pc, c))) e.midi = near(e.midi, s.pcs);
    // 1) se corta al entrar a un acorde con el que choca
    const end = e.t + e.dur;
    for (const n of secs) {
      if (n.t <= e.t + 1e-6 || n.t >= end - 0.05) continue;
      if (!n.pcs.includes(((e.midi % 12) + 12) % 12) && n.pcs.some((c) => semi(e.midi, c))) { e.dur = Math.max(0.05, n.t - e.t + 0.04); break; }
    }
  }
  // 3) melodía larga contra lo que suena
  const acc = ev.filter((e) => e.k === 'n' && !e.mel).sort((a, b) => a.t - b.t);
  for (const m of ev) {
    if (m.k !== 'n' || !m.mel || m.dur < 0.25) continue;
    const s = secAt(m.t);
    if (!s || s.pcs.includes(((m.midi % 12) + 12) % 12)) continue;
    const hit = acc.some((o) => o.t <= m.t + 0.02 && o.t + o.dur > m.t + 0.12 && o.inst !== m.inst && semi(m.midi, o.midi));
    if (hit) m.midi = near(m.midi, s.pcs);
  }
  return ev;
}

/** Programa una partitura en una Orchestra (en vivo o en OfflineAudioContext). */
export function schedule(orch, score, offset = 0, { humanize = 1 } = {}) {
  const R = rng(score.events.length * 13 + 5);
  for (const e of score.events) {
    if (e.k === 'n') {
      // Humanización: ningún músico toca exactamente en la rejilla ni con la misma fuerza
      // (la electrónica va casi en la rejilla: secuenciador)
      const hu = e.pump ? humanize * 0.2 : humanize;
      const jt = hu * (R() - 0.5) * 0.024;
      const jv = hu * (R() - 0.5) * 0.12;
      orch.play(e.inst, e.midi, Math.max(0, e.t + offset + jt), e.dur * (1 + hu * (R() - 0.5) * 0.06), { vel: Math.max(0.05, Math.min(1, e.vel + jv)), accent: e.accent, pump: e.pump });
    }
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
