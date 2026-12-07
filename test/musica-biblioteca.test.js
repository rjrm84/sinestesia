import { describe, it, expect } from 'vitest';
import { MUSIC } from '../src/library/music.js';
import { INSTRUMENTS } from '../src/audio/orchestra.js';
import { SAMPLE_MAP } from '../src/audio/sampler.js';
import { MOVEMENTS } from '../src/compose/movements.js';

// Se compone cada pieza con una partitura de prueba (sin audio) para revisar sus notas
function scoreOf(piece) {
  const events = [];
  let end = 0;
  const orch = { piano: 'piano', pad: 'strings', bass: 'cello', lead: 'violin', bell: 'celesta', ...piece.orch };
  const push = (e) => { events.push(e); end = Math.max(end, e.t + (e.dur || 0)); };
  const note = (inst, m, t, dur, vel) => push({ k: 'n', inst, midi: m, t, dur, vel });
  const sc = {
    orch, events,
    note, play: (i, m, t, d, v = 0.7) => note(i, m, t, d, v),
    piano: (m, t, d = 1) => note(orch.piano, m, t, d, 0.7), pad: (m, t, d) => note(orch.pad, m, t, d, 0.5),
    bass: (m, t, d) => note(orch.bass, m, t, d, 0.7), lead: (m, t, d) => note(orch.lead, m, t, d, 0.7),
    bell: (m, t) => note(orch.bell, m, t, 1, 0.6),
    drum: (kind, t) => push({ k: 'h', kind: kind === 'open' ? 'openhat' : kind, t }),
    hit: (kind, t) => push({ k: 'h', kind, t }), roll: (kind, t, dur) => push({ k: 'r', kind, t, dur }),
  };
  return { sc, events, get end() { return end; } };
}

describe('biblioteca de música de prueba', () => {
  it('tiene al menos 25 piezas, de clásica a K-pop, con ids únicos', () => {
    expect(MUSIC.length).toBeGreaterThanOrEqual(25);
    expect(new Set(MUSIC.map((p) => p.id)).size).toBe(MUSIC.length);
    for (const g of ['kpop', 'trap', 'metal', 'jazz', 'cumbia', 'clairdelune', 'primavera']) expect(MUSIC.some((p) => p.id === g), g).toBe(true);
  });

  for (const piece of MUSIC) {
    it(`${piece.id}: compone notas válidas, con instrumentos que existen`, () => {
      expect(MOVEMENTS[piece.movement], piece.movement).toBeTruthy();
      // Partitura real (la clase Score es interna): se usa el mismo contrato de métodos
      const { sc, events } = scoreOf(piece);
      sc.voice = (inst, str, t0, beat, vel = 0.6, legato = 1) => {
        let t = t0;
        for (const tok of str.trim().split(/\s+/)) { const [n, b] = tok.split('/'); if (n !== 'r') for (const x of n.split('+')) sc.play(inst, x, t, Number(b || 1) * beat * legato, vel); t += Number(b || 1) * beat; }
        return t;
      };
      sc.line = (str, t0, beat, voice = 'piano', gain, legato = 1) => {
        let t = t0;
        for (const tok of str.trim().split(/\s+/)) { const [n, b] = tok.split('/'); if (n !== 'r') for (const x of n.split('+')) sc[voice](x, t, Number(b || 1) * beat * legato, gain); t += Number(b || 1) * beat; }
        return t;
      };
      sc.chordNotes = () => [48, 52, 55];
      piece.compose(sc);
      expect(events.length).toBeGreaterThan(10);
      const known = new Set([...INSTRUMENTS, ...Object.keys(SAMPLE_MAP)]);
      for (const e of events) if (e.k === 'n') expect(known.has(e.inst), `${piece.id}: ${e.inst}`).toBe(true);
    });
  }
});
