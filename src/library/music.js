// Biblioteca musical que se genera en el navegador: no hace falta tener un MP3.
// - Clásicas: composiciones de dominio público, interpretadas por el sintetizador de la app.
// - Géneros: temas originales compuestos por código (sin derechos de terceros).
// Cada pieza se "toca" en un OfflineAudioContext y se convierte en un WAV que entra
// al mismo flujo que una canción subida por el usuario.

import { parseChord } from '../compose/synth.js';
import { chordScale } from '../compose/emotion.js';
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
      // Melodía generada: pasos cortos por la escala ajustada al acorde del compás (nunca choca), con silencios
      const { root, intervals } = parseChord(chords[b % chords.length]);
      const sc2 = chordScale(scale, root, intervals);
      let deg = Math.floor(R() * sc2.length);
      for (let k = 0; k < 8; k++) {
        if (R() < 0.35) continue;
        deg = Math.max(0, Math.min(sc2.length - 1, deg + Math.round((R() - 0.5) * 4)));
        const len = R() < 0.3 ? 1 : 0.5;
        const tl = tb + (k * beat) / 2 + (k % 2 ? (swing * beat) / 4 : 0);
        if (leadVoice === 'bell') sc.bell(sc2[deg], tl, leadGain);
        else if (sc[leadVoice]) sc[leadVoice](sc2[deg], tl, beat * len, leadGain);
        else sc.play(leadVoice, sc2[deg], tl, beat * len, 0.3 + leadGain * 6);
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

// ---------------------------------------------------------------------------
// MÁS CLÁSICAS (dominio público; arreglos breves de los temas conocidos)
// ---------------------------------------------------------------------------

/** Clair de lune (Debussy, 1905): terceras que bajan en Re bemol, arpegios de arpa y cuerdas. */
function clairDeLune(sc) {
  const beat = 60 / 54; // 9/8 lento: un "tiempo" = negra con puntillo
  const third = (a, b) => `${a}+${b}`;
  const mel = [
    'r/1', third('Ab4', 'F5') + '/2', third('Gb4', 'Eb5') + '/1',
    third('F4', 'Db5') + '/2', third('Eb4', 'C5') + '/0.5', third('F4', 'Db5') + '/0.5', third('Eb4', 'C5') + '/1.5', third('Db4', 'Bb4') + '/1.5',
    third('C4', 'Ab4') + '/2', third('Db4', 'Bb4') + '/0.5', third('C4', 'Ab4') + '/0.5', third('Bb3', 'Gb4') + '/3',
    third('Ab3', 'F4') + '/2', third('Bb3', 'Gb4') + '/0.5', third('Ab3', 'F4') + '/0.5', third('Gb3', 'Eb4') + '/3',
  ].join(' ');
  const chords = ['Db', 'Dbmaj7', 'Bbm', 'Gb', 'Db', 'Ebm7', 'Ab7', 'Db'];
  let t = 0.3;
  for (let rep = 0; rep < 2; rep++) {
    const start = t;
    t = sc.line(mel, t, beat, 'piano', 0.1 - rep * 0.02, 1.1);
    chords.forEach((c, i) => {
      const n = sc.chordNotes(c, 48);
      const tb = start + i * 1.5 * beat;
      sc.piano(n[0] - 12, tb, beat * 1.5, 0.07);
      if (rep) { [0, 1, 2, 1, 2, 0].forEach((k, j) => sc.play('harp', n[k] + 12 * (1 + (j > 2)), tb + j * beat * 0.25, beat, 0.4)); n.forEach((m) => sc.pad(m + 12, tb, beat * 1.5, 0.012)); }
    });
  }
  ['Db2', 'Ab2', 'F4', 'Ab4', 'Db5'].forEach((n) => sc.piano(midi(n), t, beat * 3, 0.08));
}

/** La primavera (Vivaldi, 1725): el ritornello en Mi mayor con cuerdas y clave, y los pájaros del violín. */
function primavera(sc) {
  const beat = 60 / 104;
  const rit = 'E5/1 G#5/0.5 G#5/0.5 G#5/0.5 F#5/0.5 E5/1 B5/1.5 r/0.5 B5/0.5 A5/0.5 G#5/0.5 G#5/0.5 G#5/0.5 F#5/0.5 E5/1 B5/1.5 r/0.5 ' +
    'B5/0.5 A5/0.5 G#5/0.5 A5/0.5 B5/1 A5/0.5 G#5/0.5 F#5/1 r/1';
  const chords = ['E', 'E', 'E', 'E', 'E', 'B7', 'E', 'B'];
  let t = 0.2;
  for (let rep = 0; rep < 2; rep++) {
    const start = t;
    t = sc.voice('violin', rit, t, beat, 0.7, 0.85);
    sc.voice('strings', rit.replace(/(\d)\//g, (m, o) => `${Number(o) - 1}/`), start, beat, 0.35, 0.85);
    chords.forEach((c, i) => {
      const n = sc.chordNotes(c, 48);
      for (let k = 0; k < 2; k++) { sc.bass(n[0] - 12, start + (i * 2 + k) * beat, beat * 0.8, 0.1); n.forEach((m) => sc.play('harpsichord', m + 12, start + (i * 2 + k) * beat, beat * 0.5, 0.35)); }
    });
    if (rep === 0) { // los pájaros: trinos del violín solo
      for (let k = 0; k < 16; k++) sc.play('violin', midi(k % 2 ? 'C#6' : 'B5'), t + k * 0.08, 0.09, 0.45);
      for (let k = 0; k < 12; k++) sc.play('violin', midi(k % 2 ? 'E6' : 'D#6'), t + 1.6 + k * 0.08, 0.09, 0.4);
      t += 3;
    }
  }
  ['E2', 'E3', 'B3', 'G#4', 'E5'].forEach((n) => sc.play('strings', midi(n), t, 2, 0.6));
}

/** Greensleeves (tradicional inglesa, s. XVI): flauta dulce y laúd en 6/8. */
function greensleeves(sc) {
  const beat = 60 / 150; // corchea
  const mel = 'A4/1 C5/2 D5/1 E5/1.5 F5/0.5 E5/1 D5/2 B4/1 G4/1.5 A4/0.5 B4/1 C5/2 A4/1 A4/1.5 G#4/0.5 A4/1 B4/2 G#4/1 E4/2 ' +
    'A4/1 C5/2 D5/1 E5/1.5 F5/0.5 E5/1 D5/2 B4/1 G4/1.5 A4/0.5 B4/1 C5/1.5 B4/0.5 A4/1 G#4/1.5 F#4/0.5 G#4/1 A4/3 A4/2';
  const chords = ['Am', 'C', 'G', 'Em', 'Am', 'E', 'E', 'Am', 'C', 'G', 'Em', 'Am', 'E', 'Am'];
  let t = 0.3;
  for (let rep = 0; rep < 2; rep++) {
    const start = t;
    t = sc.voice(rep ? 'recorder' : 'flute', mel, t + beat * 2, beat, 0.6, 0.95);
    chords.forEach((c, i) => {
      const n = sc.chordNotes(c, 48);
      const tb = start + i * 3 * beat;
      [0, 1, 2].forEach((k) => sc.play('lute', n[k], tb + k * beat, beat * 2.5, 0.45));
      sc.bass(n[0] - 12, tb, beat * 3, 0.08);
    });
  }
}

/** Habanera de Carmen (Bizet, 1875): la línea cromática que baja sobre el ritmo de habanera. */
function habanera(sc) {
  const beat = 60 / 72;
  const mel = 'D5/0.75 C#5/0.25 C5/0.5 C5/0.5 B4/0.75 Bb4/0.25 A4/0.5 A4/0.5 Ab4/0.5 G4/0.5 F4/0.5 F4/0.25 E4/0.25 F4/0.5 G4/0.25 F4/0.25 E4/1 ' +
    'D5/0.75 C#5/0.25 C5/0.5 C5/0.5 B4/0.75 Bb4/0.25 A4/0.5 A4/0.5 Ab4/0.5 G4/0.5 F4/0.5 G4/0.5 E4/1 D4/1';
  let t = 0.3;
  for (let rep = 0; rep < 2; rep++) {
    const start = t;
    t = sc.voice(rep ? 'violin' : 'oboe', mel, t, beat, 0.65, 0.9);
    const bars = Math.round((t - start) / (beat * 2));
    for (let b = 0; b < bars; b++) { // ritmo de habanera: corchea con puntillo, semicorchea, dos corcheas
      const tb = start + b * 2 * beat;
      [[0, 0.75], [0.75, 0.25], [1, 0.5], [1.5, 0.5]].forEach(([o, d]) => sc.play('pizzicato', midi('D3'), tb + o * beat, d * beat, 0.55));
      if (rep) sc.hit('shaker', tb + beat, 0.4);
    }
  }
  ['D2', 'A2', 'D3', 'F4', 'A4', 'D5'].forEach((n) => sc.play('strings', midi(n), t, 2, 0.7));
}

/** El lago de los cisnes (Chaikovski, 1876): el tema del cisne en el oboe sobre el trémolo de las cuerdas. */
function swanLake(sc) {
  const beat = 60 / 76;
  const mel = 'F#5/3 B4/0.5 C#5/0.5 D5/0.5 E5/0.5 F#5/1.5 D5/0.5 F#5/1.5 D5/0.5 F#5/1.5 B4/0.5 D5/0.5 B4/0.5 G4/0.5 D5/0.5 B4/3 ' +
    'E5/1.5 D5/0.5 C#5/3 r/1';
  const chords = ['Bm', 'Bm', 'G', 'Bm', 'G', 'Em', 'Bm', 'F#'];
  let t = 0.3;
  for (let rep = 0; rep < 2; rep++) {
    const start = t;
    t = sc.voice(rep ? 'horn' : 'oboe', mel, t, beat, rep ? 0.85 : 0.65, 0.95);
    if (rep) sc.voice('strings', mel, start, beat, 0.6, 0.95);
    chords.forEach((c, i) => {
      const n = sc.chordNotes(c, 48);
      const tb = start + i * 2 * beat;
      n.forEach((m) => sc.play('tremolo', m + 12, tb, beat * 2, 0.3 + rep * 0.25));
      sc.bass(n[0] - 12, tb, beat * 2, 0.1);
      if (rep) sc.play('harp', n[0] + 24, tb, beat, 0.4);
    });
  }
  sc.hit('timpani', t, 0.9, midi('B1'));
  ['B1', 'F#2', 'B2', 'D4', 'F#4', 'B4'].forEach((n) => sc.play('strings', midi(n), t, 2.5, 0.8));
}

// ---------------------------------------------------------------------------
// MÁS GÉNEROS (originales)
// ---------------------------------------------------------------------------

function kpop(sc) {
  groove(sc, {
    bpm: 120, bars: 20, seed: 21,
    chords: ['Fmaj7', 'G', 'Em7', 'Am'],
    pattern: { kick: 'x...x...x...x...', eclap: '....x.......x...', hat: 'x.x.x.x.x.x.x.xx', open: '......x.......x.' },
    comp: (s, n, t, beat, b) => { for (let k = 0; k < 8; k++) s.play('synthpluck', n[k % 3] + 24, t + (k * beat) / 2, beat * 0.35, 0.4); if (b >= 12) n.forEach((m) => s.play('supersaw', m + 12, t, beat * 4, 0.4)); },
    bass: (s, n, t, beat) => [0, 1.5, 2, 3].forEach((o) => s.bass(n[0] - 24, t + o * beat, beat * 0.45, 0.14)),
    scale: scaleFrom(72, [0, 2, 4, 5, 7, 9, 11]), leadVoice: 'synthlead', leadGain: 0.06,
  });
}
function trap(sc) {
  groove(sc, {
    bpm: 140, bars: 16, seed: 23,
    chords: ['Cm', 'Ab', 'Fm', 'G'],
    pattern: { kick: 'x.........x.....', snare: '........X.......', hat: 'x.x.x.x.xxxxx.x.', open: '..............x.' },
    comp: (s, n, t, beat) => [0, 0.75, 1.5].forEach((o, k) => s.piano(n[k % 3] + 12, t + o * beat, beat * 0.6, 0.05)),
    bass: (s, n, t, beat) => { s.play('sub808', n[0] - 24, t, beat * 2.5, 0.8); s.play('sub808', n[0] - 24, t + beat * 2.75, beat, 0.6); },
    scale: scaleFrom(72, [0, 2, 3, 5, 7, 8, 11]), leadVoice: 'bell', leadGain: 0.04,
  });
}
function metal(sc) {
  const power = (root) => [root, root + 7, root + 12];
  groove(sc, {
    bpm: 150, bars: 16, seed: 27,
    chords: ['Em', 'C', 'D', 'B'],
    pattern: { kick: 'xxxxxxxxxxxxxxxx', snare: '....X.......X...', crash: 'x...............' },
    comp: (s, n, t, beat) => { for (let k = 0; k < 8; k++) power(n[0] - 12).forEach((m) => s.play('drive', m, t + (k * beat) / 2, beat * 0.4, 0.75)); },
    bass: (s, n, t, beat) => { for (let k = 0; k < 8; k++) s.play('ebass', n[0] - 24, t + (k * beat) / 2, beat * 0.4, 0.7); },
    scale: scaleFrom(64, [0, 2, 3, 5, 7, 8, 10]), leadVoice: 'drive', leadGain: 0.08,
  });
}
function jazz(sc) {
  groove(sc, {
    bpm: 132, bars: 16, seed: 29, swing: 0.6,
    chords: ['Dm7', 'G7', 'Cmaj7', 'A7'],
    pattern: { ride: 'x...x.x.x...x.x.', hat: '....x.......x...', kick: 'o...............' },
    comp: (s, n, t, beat) => [1.5, 3].forEach((o) => n.forEach((m) => s.piano(m + 12, t + o * beat, beat * 0.5, 0.04))),
    bass: (s, n, t, beat) => [0, 2, 1, 2].forEach((iv, k) => s.bass(n[0] - 12 + [0, 4, 7, 5][k], t + k * beat, beat * 0.9, 0.12)),
    scale: scaleFrom(62, [0, 2, 3, 5, 7, 9, 10]), leadVoice: 'sax', leadGain: 0.07,
  });
}
function cumbia(sc) {
  groove(sc, {
    bpm: 96, bars: 16, seed: 31,
    chords: ['Am', 'G', 'F', 'E'],
    pattern: { shaker: 'x.xxx.xxx.xxx.xx', kick: 'x.......x.......', tom: '..o...o...o...o.' },
    comp: (s, n, t, beat) => [0.5, 1.5, 2.5, 3.5].forEach((o) => n.forEach((m) => s.play('accordion', m + 12, t + o * beat, beat * 0.4, 0.4))),
    bass: (s, n, t, beat) => { s.bass(n[0] - 12, t, beat, 0.13); s.bass(n[0] - 5, t + beat * 2, beat, 0.12); },
    scale: scaleFrom(69, [0, 2, 3, 5, 7, 8, 11]), leadVoice: 'accordion', leadGain: 0.07,
  });
}
function folk(sc) {
  groove(sc, {
    bpm: 108, bars: 16, seed: 33,
    chords: ['D', 'G', 'D', 'A'],
    pattern: { kick: 'x.......x.......', shaker: '....x.......x...' },
    comp: (s, n, t, beat) => [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].forEach((o, k) => n.forEach((m, j) => s.play('guitar', m + (k % 2 ? 12 : 0), t + o * beat + j * 0.012, beat * 0.45, k % 2 ? 0.35 : 0.5))),
    bass: (s, n, t, beat) => { s.bass(n[0] - 12, t, beat * 1.8, 0.11); s.bass(n[2] - 12, t + beat * 2, beat * 1.8, 0.1); },
    scale: scaleFrom(74, [0, 2, 4, 7, 9]), leadVoice: 'violin', leadGain: 0.06,
  });
}
function synthwave(sc) {
  groove(sc, {
    bpm: 100, bars: 20, seed: 37,
    chords: ['Am', 'F', 'C', 'G'],
    pattern: { kick: 'x...x...x...x...', snare: '....X.......X...', hat: '..x...x...x...x.' },
    comp: (s, n, t, beat) => n.forEach((m) => s.play('synthpad', m + 12, t, beat * 4, 0.35)),
    bass: (s, n, t, beat) => { for (let k = 0; k < 8; k++) s.play('ebass', n[0] - 24 + (k % 2) * 12, t + (k * beat) / 2, beat * 0.4, 0.6); },
    scale: scaleFrom(69, PENTA_MIN), leadVoice: 'synthlead', leadGain: 0.06,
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
  { id: 'clairdelune', movement: 'impresionismo', orch: { piano: 'piano', pad: 'strings' }, title: 'Claro de luna', author: 'Claude Debussy (1905)', genre: 'Impresionismo', compose: clairDeLune },
  { id: 'primavera', movement: 'barroco', orch: { bass: 'cello' }, title: 'La primavera (Las cuatro estaciones)', author: 'Antonio Vivaldi (1725)', genre: 'Barroco', compose: primavera },
  { id: 'greensleeves', movement: 'renacimiento', orch: { bass: 'cello' }, title: 'Greensleeves', author: 'Tradicional inglesa (s. XVI)', genre: 'Renacimiento', compose: greensleeves },
  { id: 'habanera', movement: 'romanticismo', orch: { bass: 'cello' }, title: 'Habanera (Carmen)', author: 'Georges Bizet (1875)', genre: 'Ópera', compose: habanera },
  { id: 'cisnes', movement: 'romanticismo', orch: { bass: 'contrabass' }, title: 'El lago de los cisnes', author: 'P. I. Chaikovski (1876)', genre: 'Ballet', compose: swanLake },
  { id: 'kpop', movement: 'kpop', orch: { piano: 'epiano', bass: 'subbass' }, title: 'Luz de Seúl', author: 'Original Sinestesia', genre: 'K-pop', compose: kpop },
  { id: 'trap', movement: 'hiphop', orch: { piano: 'piano', bass: 'subbass', bell: 'musicbox' }, title: 'Noche en el barrio', author: 'Original Sinestesia', genre: 'Trap / hip hop', compose: trap },
  { id: 'metal', movement: 'metal', orch: { bass: 'subbass' }, title: 'Forja de hierro', author: 'Original Sinestesia', genre: 'Metal', compose: metal },
  { id: 'jazz', movement: 'jazz', orch: { piano: 'piano', bass: 'contrabass' }, title: 'Café a medianoche', author: 'Original Sinestesia', genre: 'Jazz swing', compose: jazz },
  { id: 'cumbia', movement: 'folk', orch: { bass: 'contrabass' }, title: 'Cumbia del río', author: 'Original Sinestesia', genre: 'Cumbia', compose: cumbia },
  { id: 'folk', movement: 'folk', orch: { bass: 'contrabass' }, title: 'Camino de tierra', author: 'Original Sinestesia', genre: 'Folk', compose: folk },
  { id: 'synthwave', movement: 'electronica', orch: { bass: 'subbass' }, title: 'Autopista 1986', author: 'Original Sinestesia', genre: 'Synthwave', compose: synthwave },
  { id: 'reggaeton', movement: 'popart', orch: { piano: 'epiano', bass: 'subbass', bell: 'synthlead' }, title: 'Dembow de medianoche', author: 'Original Sinestesia', genre: 'Reguetón', compose: reggaeton },
];

/** Renderiza una pieza de la biblioteca con la orquesta y la devuelve como File WAV. */
export async function renderPiece(piece, onProgress) {
  const score = new Score(piece.orch);
  piece.compose(score);
  const buffer = await renderScore({ events: score.events, duration: score.end + 0.5 }, { onProgress });
  return bufferToWavFile(buffer, `${piece.id}.wav`);
}
