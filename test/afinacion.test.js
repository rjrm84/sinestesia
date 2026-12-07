import { describe, it, expect } from 'vitest';
import { READINGS } from '../src/library/readings.js';
import { MOVEMENTS } from '../src/compose/movements.js';
import { scoreForPainting } from '../src/compose/tour.js';
import { chordScale, compose, EMOTION_IDS } from '../src/compose/emotion.js';
import { parseChord } from '../src/compose/synth.js';

// Voces que cantan la melodía (no el colchón ni el bajo ni la percusión)
const MELODIC = new Set(['flute', 'recorder', 'piccolo', 'oboe', 'clarinet', 'violin', 'viola', 'voices', 'choir', 'sax', 'trumpet', 'horn', 'shakuhachi', 'panflute', 'erhu', 'celesta']);

/** Notas de la melodía que chocan a medio tono por encima de una nota del acorde que suena. */
function clashes(score, melodicOnly = true) {
  const bad = [];
  for (const e of score.events) {
    if (e.k !== 'n' || (melodicOnly && !MELODIC.has(e.inst)) || e.dur < 0.2) continue;
    const mid = e.t + Math.min(e.dur, 0.6) / 2;
    const sec = score.timeline.find((s) => mid >= s.t && mid < s.t + s.dur);
    if (!sec) continue;
    const { root, intervals } = parseChord(sec.name);
    const pcs = intervals.map((iv) => (root + iv) % 12);
    const pc = e.midi % 12;
    if (!pcs.includes(pc) && pcs.includes((pc + 11) % 12)) bad.push(`${e.inst} ${e.midi} sobre ${sec.name}`);
  }
  return bad;
}

describe('afinación: la melodía respeta el acorde', () => {
  it('chordScale quita el sol sostenido del lidio sobre sol menor y conserva las notas del acorde', () => {
    const sc = chordScale([62, 64, 66, 68, 69, 71, 73, 74], parseChord('Gm').root, parseChord('Gm').intervals);
    expect(sc).not.toContain(68); // sol♯ contra sol
    expect(sc).toContain(67); // sol entra aunque no estaba en la escala
    expect(sc).toContain(70); // si♭
    expect(sc).toContain(62); // re
  });

  it('sobre La mayor en Re menor la melodía usa do sostenido, no do natural', () => {
    const { root, intervals } = parseChord('A');
    const sc = chordScale([60, 62, 64, 65, 67, 69, 70, 72], root, intervals);
    expect(sc).toContain(61);
    expect(sc).not.toContain(60);
    expect(sc).not.toContain(70); // si♭ medio tono arriba de la
  });

  for (const [id, r] of Object.entries(READINGS)) {
    const M = MOVEMENTS[r.movement];
    if (M?.cluster || M?.intro === 'cluster') continue; // el choque es el lenguaje de la época
    it(`${id}: ninguna nota de la melodía choca con el acorde`, () => {
      const { score } = scoreForPainting(structuredClone(r));
      expect(clashes(score)).toEqual([]);
    });
  }

  for (const emotion of EMOTION_IDS) {
    it(`${emotion} en todas las épocas clásicas: melodía afinada con la armonía`, () => {
      for (const movement of ['renacimiento', 'barroco', 'clasicismo', 'romanticismo', 'impresionismo']) {
        if (!MOVEMENTS[movement]) continue;
        const score = compose({ emotion, movement, tempo: 80, seed: 3, sections: [[0, 'm'], [5, ''], [7, ''], [9, 'm'], [2, '7'], [7, 'sus4'], [0, 'm']].map((c, i) => ({ chord: c, beats: 4, level: 0.3 + i * 0.1, emotion: i % 2 ? 'incertidumbre' : emotion })) });
        expect(clashes(score), `${emotion}/${movement}`).toEqual([]);
      }
    });
  }
});
