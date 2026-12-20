import { it, expect, describe } from 'vitest';
import { READINGS } from '../src/library/readings.js';
import { scoreForPainting } from '../src/compose/tour.js';
import { composeFitted, EMOTION_IDS } from '../src/compose/emotion.js';
import { MOVEMENT_IDS } from '../src/compose/movements.js';
import { parseChord } from '../src/compose/synth.js';
function clashes(score) {
  const ns = score.events.filter((e) => e.k === 'n');
  const mel = ns.filter((e) => e.mel);
  let bad = 0;
  const secPcs = (t) => { const s = [...score.timeline].reverse().find((x) => t >= x.t - 1e-6); if (!s) return []; const { root, intervals } = parseChord(s.name); return intervals.map((iv) => (root + iv) % 12); };
  for (const m of mel) {
    if (m.dur < 0.25) continue; // notas de paso rápidas no cuentan
    const pcs = secPcs(m.t);
    const others = ns.filter((o) => !o.mel && o.t <= m.t + 0.02 && o.t + o.dur > m.t + 0.12 && o.inst !== m.inst);
    if (others.some((o) => { const iv = ((m.midi - o.midi) % 12 + 12) % 12; return (iv === 1 || iv === 11) && !(pcs.includes(m.midi % 12) && pcs.includes(o.midi % 12)); })) bad++;
  }
  return [bad, mel.filter((m) => m.dur >= 0.25).length];
}
describe('afinación: nada sostenido a medio tono del acorde', () => {
  it('los cuadros curados casi no tienen choques (antes de la guardia: 19 %)', () => {
    let B = 0, N = 0;
    for (const slug of Object.keys(READINGS)) {
      const [b, n] = clashes(scoreForPainting(structuredClone(READINGS[slug])).score);
      B += b; N += n;
      if (slug === 'melencolia-i') expect(b, 'Durero').toBe(0);
    }
    expect(B / N).toBeLessThan(0.02);
  });
  it('emoción × época tampoco (antes: 12 %)', () => {
    let B = 0, N = 0;
    for (const mv of [undefined, ...MOVEMENT_IDS]) for (const id of EMOTION_IDS) {
      const [b, n] = clashes(composeFitted(id, { seconds: 30, movement: mv }).score); B += b; N += n;
    }
    expect(B / N).toBeLessThan(0.02);
  });
});
