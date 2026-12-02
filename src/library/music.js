// Biblioteca musical que se genera en el navegador: no hace falta tener un MP3.
// - Clásicas: composiciones de dominio público, interpretadas por el sintetizador de la app.
// - Géneros: temas originales compuestos por código (sin derechos de terceros).
// Cada pieza se "toca" en un OfflineAudioContext y se convierte en un WAV que entra
// al mismo flujo que una canción subida por el usuario.

import { parseChord } from '../compose/synth.js';
import { renderScore, bufferToWavFile } from '../audio/render.js';

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** "C#4" → 61 */
export function midi(name) {
  const r = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!r) throw new Error(`Nota inválida: ${name}`);
  return 12 * (Number(r[3]) + 1) + PC[r[1]] + (r[2] === '#' ? 1 : r[2] === 'b' ? -1 : 0);
}
/** "E5/1 r/0.5 C4+E4/2" → [{ notes: [76], beats: 1 }, …] */
function seq(str) {
  return str.trim().split(/\s+/).map((tok) => {
    const [n, b] = tok.split('/');
    return { notes: n === 'r' ? [] : n.split('+').map(midi), beats: Number(b || 1) };
  });
}

/**
 * Partitura por "roles" (piano, pad, bass, lead, bell): cada pieza decide qué instrumento
 * de la orquesta toca cada rol, así dos piezas nunca suenan igual.
 */
class Score {
  constructor(orch = {}) {
    this.orch = { piano: 'piano', pad: 'strings', bass: 'cello', lead: 'violin', bell: 'celesta', ...orch };
    this.events = [];
    this.end = 0;
  }
  note(inst, m, t, dur, vel, tail = 1) {
    this.events.push({ k: 'n', inst, midi: m, t, dur, vel: Math.max(0.05, Math.min(1, vel)) });
    this.end = Math.max(this.end, t + dur + tail);
  }
  piano(m, t, dur = 1, gain = 0.12) { this.note(this.orch.piano, m, t, dur, gain * 6, 1.5); }
  pad(m, t, dur, gain = 0.03) { this.note(this.orch.pad, m, t, dur, gain * 20, 1.2); }
  bass(m, t, dur, gain = 0.14) { this.note(this.orch.bass, m, t, dur, gain * 5, 0.6); }
  lead(m, t, dur, gain = 0.06) { this.note(this.orch.lead, m, t, dur, gain * 12, 0.5); }
  bell(m, t, gain = 0.05) { this.note(this.orch.bell, m, t, 1, gain * 12, 2); }
  play(inst, m, t, dur, vel = 0.7) { this.note(inst, m, t, dur, vel, 1); }
  drum(kind, t, gain = 1) {
    this.events.push({ k: 'h', kind: kind === 'open' ? 'openhat' : kind, t, vel: Math.min(1, 0.75 * gain) });
    this.end = Math.max(this.end, t + 0.5);
  }
  hit(kind, t, vel = 0.9, midi) { this.events.push({ k: 'h', kind, t, vel, midi }); this.end = Math.max(this.end, t + 3); }
  roll(kind, t, dur, from = 0.1, to = 0.9, midi) { this.events.push({ k: 'r', kind, t, dur, from, to, midi }); this.end = Math.max(this.end, t + dur + 1); }
  /** Línea con un instrumento concreto de la orquesta (coro, metales…). */
  voice(inst, str, t0, beat, vel = 0.6, legato = 1) {
    let t = t0;
    for (const ev of seq(str)) {
      for (const n of ev.notes) this.play(inst, n, t, ev.beats * beat * legato, vel);
      t += ev.beats * beat;
    }
    return t;
  }
  /** Toca una secuencia con una voz; devuelve el tiempo final. */
  line(str, t0, beat, voice = 'piano', gain, legato = 1) {
    let t = t0;
    for (const ev of seq(str)) {
      for (const n of ev.notes) this[voice](n, t, ev.beats * beat * legato, gain);
      t += ev.beats * beat;
    }
    return t;
  }
  chordNotes(name, base = 48) {
    const { root, intervals } = parseChord(name);
    return intervals.map((iv) => base + root + iv);
  }
}

// Generador pseudoaleatorio con semilla: el mismo tema suena siempre igual
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** Batería por pasos de semicorchea: { kick: 'x...x...', snare: … }; X = acento, o = suave */
function drums(sc, pattern, t0, beat, bars, { swing = 0 } = {}) {
  const step = beat / 4;
  for (let b = 0; b < bars; b++) {
    for (const [kind, p] of Object.entries(pattern)) {
      for (let i = 0; i < p.length; i++) {
        if (p[i] === '.') continue;
        const sw = i % 2 ? swing * step : 0;
        sc.drum(kind, t0 + (b * 16 + i) * step + sw, p[i] === 'X' ? 1.2 : p[i] === 'o' ? 0.6 : 1);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// CLÁSICAS (composiciones de dominio público)
// ---------------------------------------------------------------------------

function bachPrelude(sc) {
  const beat = 60 / 76;
  const s16 = beat / 4;
  const bars = [
    'C4 E4 G4 C5 E5', 'C4 D4 A4 D5 F5', 'B3 D4 G4 D5 F5', 'C4 E4 G4 C5 E5',
    'C4 E4 A4 E5 A5', 'C4 D4 F#4 A4 D5', 'B3 D4 G4 D5 G5', 'B3 C4 E4 G4 C5',
    'A3 C4 E4 G4 C5', 'D3 A3 D4 F#4 C5', 'G3 B3 D4 G4 B4', 'G3 Bb3 E4 G4 C#5',
    'F3 A3 D4 A4 D5', 'F3 Ab3 D4 F4 B4', 'E3 G3 C4 G4 C5', 'E3 F3 A3 C4 F4',
    'D3 F3 A3 C4 F4', 'G2 D3 G3 B3 F4', 'C3 E3 G3 C4 E4',
  ];
  let t = 0.2;
  for (const bar of bars) {
    const n = bar.split(' ').map(midi);
    for (let half = 0; half < 2; half++) {
      [0, 1, 2, 3, 4, 2, 3, 4].forEach((idx, k) => {
        const tt = t + (half * 8 + k) * s16;
        sc.piano(n[idx], tt, idx === 0 ? beat * 2 : idx === 1 ? beat * 1.75 : s16 * 2, idx < 2 ? 0.1 : 0.085);
      });
    }
    t += 16 * s16;
  }
  for (const n of ['C2', 'C3', 'E4', 'G4', 'C5']) sc.piano(midi(n), t, beat * 4, 0.1);
  ['C3', 'G3', 'E4'].forEach((n) => sc.play('strings', midi(n), t, beat * 5, 0.35));
}

function gymnopedie(sc) {
  const beat = 60 / 72;
  const bar = beat * 3;
  const lh = [['G2', 'B3+D4+F#4'], ['D2', 'A3+C#4+F#4']];
  const melody = 'r/3 r/3 r/3 r/3 ' +
    'r/1 F#5/1 A5/1 G5/1 F#5/1 C#5/1 B4/1 C#5/1 D5/1 A4/3 F#4/3 F#4/3 F#4/3 ' +
    'r/1 F#5/1 A5/1 G5/1 F#5/1 C#5/1 B4/1 C#5/1 D5/1 A4/3 C#5/3 F#5/3 E5/3';
  const end = sc.line(melody, 0.2, beat, 'piano', 0.13);
  const nBars = Math.round((end - 0.2) / bar);
  for (let i = 0; i < nBars; i++) {
    const [b, ch] = lh[i % 2];
    const t = 0.2 + i * bar;
    sc.piano(midi(b), t, bar, 0.1);
    for (const n of ch.split('+')) sc.piano(midi(n), t + beat, beat * 2, 0.055);
  }
}

function furElise(sc) {
  const s16 = 0.16;
  const phrase = 'E5 D#5 E5 D#5 E5 B4 D5 C5 ' +
    'A4+A2 E3 A3 C4 E4 A4 B4+E2 E3 G#3 E4 G#4 B4 C5+A2 E3 A3 E4 E5 D#5 ' +
    'E5 D#5 E5 B4 D5 C5 A4+A2 E3 A3 C4 E4 A4 B4+E2 E3 G#3 E4 C5 B4 A4+A2 E3 A3 r r r';
  let t = 0.2;
  for (let rep = 0; rep < 3; rep++) t = sc.line(phrase.replace(/(\S+)/g, '$1/1'), t, s16, 'piano', 0.11, 2.2);
}

function odeToJoy(sc) {
  const beat = 60 / 108;
  const mel = 'E5 E5 F5 G5 G5 F5 E5 D5 C5 C5 D5 E5 E5/1.5 D5/0.5 D5/2 ' +
    'E5 E5 F5 G5 G5 F5 E5 D5 C5 C5 D5 E5 D5/1.5 C5/0.5 C5/2';
  const chords = ['C', 'G', 'C', 'G', 'C', 'G', 'C', 'C'];
  let t = 0.2;
  for (let rep = 0; rep < 2; rep++) {
    const start = t;
    t = sc.line(mel, t, beat, rep ? 'lead' : 'piano', rep ? 0.07 : 0.12);
    if (rep) {
      sc.voice('choir', mel, start, beat, 0.6);
      sc.roll('cymbal', start - beat * 4, beat * 4, 0.05, 0.85);
      sc.roll('timpani', start - beat * 2, beat * 2, 0.2, 0.9, midi('G2'));
      sc.hit('crash', start, 1);
    }
    chords.forEach((c, i) => {
      const notes = sc.chordNotes(c, 48);
      const tb = start + i * 4 * beat;
      sc.bass(notes[0] - 12, tb, beat * 4, 0.12);
      if (rep) {
        notes.forEach((n) => sc.play('brass', n, tb, beat * 3.6, 0.65));
        sc.hit('timpani', tb, 0.8, notes[0] - 12);
      } else notes.forEach((n) => sc.pad(n, tb, beat * 4, 0.02));
    });
  }
}

function canon(sc) {
  const beat = 60 / 62;
  const prog = ['D', 'A', 'Bm', 'F#m', 'G', 'D', 'G', 'A'];
  const upper = 'F#5/2 E5/2 D5/2 C#5/2 B4/2 A4/2 B4/2 C#5/2';
  let t = 0.2;
  for (let cyc = 0; cyc < 3; cyc++) {
    prog.forEach((c, i) => {
      const notes = sc.chordNotes(c, 48);
      const tb = t + i * 2 * beat;
      sc.piano(notes[0] - 12, tb, beat * 2, 0.11);
      notes.forEach((n) => sc.pad(n + 12, tb, beat * 2, 0.01, 1400));
      if (cyc === 2) [0, 1, 2, 1].forEach((k, j) => sc.play('harp', notes[k] + 24, tb + (j * beat) / 2, beat, 0.5));
    });
    if (cyc === 1) sc.line(upper, t, beat, 'piano', 0.1);
    if (cyc === 2) sc.voice('violin', upper.replace(/(\d)\//g, (m, o) => `${Number(o) + 1}/`), t, beat, 0.7);
    t += 16 * beat;
  }
  ['D3', 'F#4', 'D5'].forEach((n) => sc.piano(midi(n), t, beat * 4, 0.1));
}

function mountainKing(sc) {
  const motif = 'B2/0.5 C#3/0.5 D3/0.5 E3/0.5 F#3/0.5 D3/0.5 F#3/1 F3/0.5 C#3/0.5 F3/1 E3/0.5 C3/0.5 E3/1 ' +
    'B2/0.5 C#3/0.5 D3/0.5 E3/0.5 F#3/0.5 D3/0.5 F#3/0.5 B3/0.5 A3/0.5 F#3/0.5 D3/0.5 F#3/0.5 A3/2';
  const octave = (str, d) => str.replace(/([A-G][#b]?)(\d)/g, (_, n, o) => `${n}${Number(o) + d}`);
  let t = 0.2;
  for (let rep = 0; rep < 5; rep++) {
    const beat = 60 / (96 + rep * 22); // accelerando
    const line = octave(motif, rep >= 2 ? 1 : 0);
    const start = t;
    t = sc.line(line, t, beat, 'piano', 0.12 + rep * 0.015, 0.7);
    if (rep >= 1) sc.line(octave(line, -1), start, beat, 'bass', 0.1, 0.6);
    if (rep >= 3) {
      for (let k = 0; k < 16; k++) sc.hit(k % 2 ? 'snare' : 'timpani', start + k * beat, 0.75, midi('B1'));
      sc.voice('brass', line, start, beat, 0.75, 0.6);
    }
    if (rep === 4) sc.roll('cymbal', t - beat * 4, beat * 4, 0.1, 1);
  }
  sc.hit('crash', t, 1);
  sc.hit('timpani', t, 1, midi('B1'));
  ['B1', 'B2', 'F#3', 'B3', 'D4'].forEach((n) => sc.play('brass', midi(n), t, 1.6, 0.95));
  ['B2', 'F#3', 'B3', 'D4'].forEach((n) => sc.play('strings', midi(n), t, 2, 0.8));
}

function kleineNachtmusik(sc) {
  const beat = 60 / 132;
  const mel = 'G4+G5/1 r/0.5 D4+D5/0.5 G4+G5/1 r/0.5 D4+D5/0.5 G4+G5/0.5 D4+D5/0.5 G4+G5/0.5 B4+B5/0.5 D5+D6/2 ' +
    'C5+C6/1 r/0.5 A4+A5/0.5 C5+C6/1 r/0.5 A4+A5/0.5 C5+C6/0.5 A4+A5/0.5 F#4+F#5/0.5 A4+A5/0.5 D4+D5/2';
  let t = 0.2;
  for (let rep = 0; rep < 3; rep++) {
    const start = t;
    t = sc.line(mel, t, beat, rep === 1 ? 'piano' : 'lead', rep === 1 ? 0.11 : 0.035, 0.85);
    ['G', 'G', 'D7', 'D7'].forEach((c, i) => {
      const notes = sc.chordNotes(c, 48);
      for (let k = 0; k < 4; k++) {
        sc.bass(notes[0] - 12, start + (i * 4 + k) * beat, beat * 0.5, 0.1);
        notes.forEach((n) => sc.piano(n, start + (i * 4 + k) * beat + beat / 2, beat * 0.3, 0.035));
      }
    });
  }
  ['G2', 'G3', 'B4', 'D5', 'G5'].forEach((n) => sc.piano(midi(n), t, 2, 0.12));
}

// ---------------------------------------------------------------------------
// GÉNEROS (temas originales generados por código)
// ---------------------------------------------------------------------------

function groove(sc, { bpm, bars, chords, pattern, swing = 0, bass, comp, scale, seed, leadVoice = 'lead', leadGain = 0.05 }) {
  const beat = 60 / bpm;
  const t0 = 0.2;
  const R = rng(seed);
  drums(sc, pattern, t0 + 2 * 4 * beat, beat, bars - 2, { swing });
  for (let b = 0; b < bars; b++) {
    const tb = t0 + b * 4 * beat;
    const notes = sc.chordNotes(chords[b % chords.length], 48);
    comp(sc, notes, tb, beat, b);
    if (b >= 1) bass(sc, notes, tb, beat, b);
    if (scale && b >= 4 && b < bars - 1) {
      // Melodía generada: pasos cortos por la escala, con silencios
      let deg = Math.floor(R() * scale.length);
      for (let k = 0; k < 8; k++) {
        if (R() < 0.35) continue;
        deg = Math.max(0, Math.min(scale.length - 1, deg + Math.round((R() - 0.5) * 4)));
        const len = R() < 0.3 ? 1 : 0.5;
        const tl = tb + (k * beat) / 2 + (k % 2 ? (swing * beat) / 4 : 0);
        if (leadVoice === 'bell') sc.bell(scale[deg], tl, leadGain);
        else sc[leadVoice](scale[deg], tl, beat * len, leadGain);
      }
    }
  }
}
const scaleFrom = (root, steps, octaves = 2) => {
  const out = [];
  for (let o = 0; o < octaves; o++) for (const s of steps) out.push(root + 12 * o + s);
  return out;
};
const PENTA_MIN = [0, 3, 5, 7, 10];
const PENTA_MAJ = [0, 2, 4, 7, 9];
const BLUES = [0, 3, 5, 6, 7, 10];

function lofi(sc) {
  groove(sc, {
    bpm: 78, bars: 16, seed: 7, swing: 0.35,
    chords: ['Fmaj7', 'Em7', 'Dm7', 'Cmaj7'],
    pattern: { kick: 'x......x..x.....', snare: '....x.......x...', hat: 'x.o.x.o.x.o.x.oo' },
    comp: (s, n, t, beat) => n.forEach((m, i) => s.piano(m + 12, t + i * 0.03, beat * 3.5, 0.045)),
    bass: (s, n, t, beat) => { s.bass(n[0] - 12, t, beat * 1.5); s.bass(n[0] - 12, t + beat * 2.5, beat); },
    scale: scaleFrom(72, PENTA_MAJ), leadVoice: 'piano', leadGain: 0.07,
  });
}
function techno(sc) {
  groove(sc, {
    bpm: 126, bars: 24, seed: 3,
    chords: ['Am', 'Am', 'F', 'G'],
    pattern: { kick: 'X...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', open: '......x.......x.' },
    comp: (s, n, t, beat, b) => { if (b % 2 === 0) n.forEach((m) => s.pad(m + 12, t, beat * 8, 0.014, 2600)); },
    bass: (s, n, t, beat) => { for (let k = 0; k < 8; k++) s.bass(n[0] - 24, t + (k * beat) / 2 + beat / 4, beat / 4, 0.16, 'sawtooth'); },
    scale: scaleFrom(69, PENTA_MIN), leadVoice: 'bell', leadGain: 0.05,
  });
}
function bossa(sc) {
  groove(sc, {
    bpm: 132, bars: 16, seed: 11,
    chords: ['Cmaj7', 'Am7', 'Dm7', 'G7'],
    pattern: { rim: 'x..x..x...x..x..', kick: 'x..x....x..x....', hat: 'oooooooooooooooo' },
    comp: (s, n, t, beat) => [0, 1.5, 2.5, 3.5].forEach((o) => n.forEach((m) => s.piano(m + 12, t + o * beat, beat * 0.6, 0.04))),
    bass: (s, n, t, beat) => { s.bass(n[0] - 12, t, beat * 1.4); s.bass(n[2] - 24, t + beat * 2, beat * 1.4); },
    scale: scaleFrom(72, [0, 2, 4, 5, 7, 9, 11]), leadVoice: 'piano', leadGain: 0.08,
  });
}
function blues(sc) {
  groove(sc, {
    bpm: 92, bars: 24, seed: 5, swing: 0.6,
    chords: ['A7', 'A7', 'A7', 'A7', 'D7', 'D7', 'A7', 'A7', 'E7', 'D7', 'A7', 'E7'],
    pattern: { kick: 'x.......x.......', snare: '....x.......x...', hat: 'x.xxx.xxx.xxx.xx' },
    comp: (s, n, t, beat) => [0.5, 2.5].forEach((o) => n.forEach((m) => s.piano(m, t + o * beat + 0.1, beat * 0.4, 0.04))),
    bass: (s, n, t, beat) => [0, 4, 7, 9, 10, 9, 7, 4].forEach((iv, k) => s.bass(n[0] - 12 + iv, t + (k * beat) / 2 + (k % 2 ? beat * 0.15 : 0), beat * 0.4, 0.13)),
    scale: scaleFrom(69, BLUES), leadVoice: 'lead', leadGain: 0.045,
  });
}
function ambient(sc) {
  const beat = 1;
  const R = rng(21);
  const chords = ['Dbmaj7', 'Gbmaj7', 'Ebm7', 'Absus4'];
  const scale = scaleFrom(73, PENTA_MAJ);
  for (let b = 0; b < 10; b++) {
    const notes = sc.chordNotes(chords[b % 4], 48);
    const t = 0.2 + b * 4 * beat;
    notes.forEach((m) => sc.pad(m, t, beat * 4.5, 0.02, 1200));
    sc.pad(notes[0] - 12, t, beat * 4.5, 0.025, 500);
    for (let k = 0; k < 4; k++) if (R() < 0.6) sc.bell(scale[Math.floor(R() * scale.length)], t + k * beat + R() * 0.3, 0.035);
  }
}
function rock(sc) {
  const power = (root) => [root, root + 7, root + 12];
  groove(sc, {
    bpm: 124, bars: 16, seed: 9,
    chords: ['E', 'C', 'G', 'D'],
    pattern: { kick: 'x.....x.x.......', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' },
    comp: (s, n, t, beat) => { for (let k = 0; k < 8; k++) power(n[0] - 12).forEach((m) => s.lead(m, t + (k * beat) / 2, beat * 0.45, 0.018, 'sawtooth')); },
    bass: (s, n, t, beat) => { for (let k = 0; k < 8; k++) s.bass(n[0] - 24, t + (k * beat) / 2, beat * 0.4, 0.13, 'square'); },
    scale: scaleFrom(64, PENTA_MIN), leadVoice: 'lead', leadGain: 0.04,
  });
}
function reggaeton(sc) {
  groove(sc, {
    bpm: 94, bars: 16, seed: 13,
    chords: ['Am', 'F', 'C', 'G'],
    pattern: { kick: 'x...x...x...x...', snare: '...x..x....x..x.', hat: 'x.x.x.x.x.x.x.x.' },
    comp: (s, n, t, beat) => [0.5, 1.5, 2.5, 3.5].forEach((o) => n.forEach((m) => s.piano(m + 12, t + o * beat, beat * 0.35, 0.035))),
    bass: (s, n, t, beat) => {
      s.bass(n[0] - 24, t, beat * 0.75, 0.16, 'sine');
      s.bass(n[0] - 24, t + beat * 1.5, beat * 0.5, 0.14, 'sine');
      s.bass(n[0] - 24, t + beat * 2, beat * 1.5, 0.16, 'sine');
    },
    scale: scaleFrom(69, PENTA_MIN), leadVoice: 'bell', leadGain: 0.045,
  });
}

export const MUSIC = [
  { id: 'bach', movement: 'barroco', orch: { piano: 'piano' }, title: 'Preludio en Do mayor, BWV 846', author: 'J. S. Bach (1722)', genre: 'Barroco', compose: bachPrelude },
  { id: 'gymnopedie', movement: 'impresionismo', orch: { piano: 'piano' }, title: 'Gymnopédie n.º 1', author: 'Erik Satie (1888)', genre: 'Impresionismo', compose: gymnopedie },
  { id: 'elisa', movement: 'neoclasicismo', orch: { piano: 'piano' }, title: 'Para Elisa', author: 'L. van Beethoven (1810)', genre: 'Clásico', compose: furElise },
  { id: 'alegria', movement: 'romanticismo', orch: { piano: 'strings', lead: 'brass', bass: 'contrabass', pad: 'strings' }, title: 'Himno de la alegría', author: 'L. van Beethoven (1824)', genre: 'Sinfónico', compose: odeToJoy },
  { id: 'canon', movement: 'barroco', orch: { piano: 'cello', pad: 'strings' }, title: 'Canon en Re', author: 'Johann Pachelbel (c. 1680)', genre: 'Barroco', compose: canon },
  { id: 'grieg', movement: 'romanticismo', orch: { piano: 'pizzicato', bass: 'contrabass' }, title: 'En la gruta del rey de la montaña', author: 'Edvard Grieg (1875)', genre: 'Romántico', compose: mountainKing },
  { id: 'mozart', movement: 'neoclasicismo', orch: { piano: 'strings', lead: 'violin', bass: 'cello' }, title: 'Eine kleine Nachtmusik', author: 'W. A. Mozart (1787)', genre: 'Clásico', compose: kleineNachtmusik },
  { id: 'lofi', movement: 'minimalismo', orch: { piano: 'epiano', bass: 'contrabass' }, title: 'Lluvia en la ventana', author: 'Original Sinestesia', genre: 'Lo-fi hip hop', compose: lofi },
  { id: 'techno', movement: 'abstracto', orch: { pad: 'synthpad', bass: 'subbass', bell: 'synthlead' }, title: 'Pulso de neón', author: 'Original Sinestesia', genre: 'Techno', compose: techno },
  { id: 'bossa', movement: 'impresionismo', orch: { piano: 'guitar', bass: 'contrabass' }, title: 'Tarde en Ipanema imaginaria', author: 'Original Sinestesia', genre: 'Bossa nova', compose: bossa },
  { id: 'blues', movement: 'expresionismo', orch: { piano: 'organ', bass: 'contrabass', lead: 'guitar' }, title: 'Blues del ferrocarril', author: 'Original Sinestesia', genre: 'Blues', compose: blues },
  { id: 'ambient', movement: 'minimalismo', orch: { pad: 'synthpad', bell: 'celesta' }, title: 'Respiración de nubes', author: 'Original Sinestesia', genre: 'Ambient', compose: ambient },
  { id: 'rock', movement: 'expresionismo', orch: { lead: 'synthlead', bass: 'subbass' }, title: 'Carretera eléctrica', author: 'Original Sinestesia', genre: 'Rock', compose: rock },
  { id: 'reggaeton', movement: 'popart', orch: { piano: 'epiano', bass: 'subbass', bell: 'synthlead' }, title: 'Dembow de medianoche', author: 'Original Sinestesia', genre: 'Reguetón', compose: reggaeton },
];

/** Renderiza una pieza de la biblioteca con la orquesta y la devuelve como File WAV. */
export async function renderPiece(piece, onProgress) {
  const score = new Score(piece.orch);
  piece.compose(score);
  const buffer = await renderScore({ events: score.events, duration: score.end + 0.5 }, { onProgress });
  return bufferToWavFile(buffer, `${piece.id}.wav`);
}
