import { describe, it, expect } from 'vitest';
import { chunkPlan, eventsIn, prepareEvents } from '../src/audio/stream.js';

describe('reproducción por tramos', () => {
  it('chunkPlan: tramo corto primero y cubre toda la duración sin huecos', () => {
    const plan = chunkPlan(15);
    expect(plan[0]).toEqual([0, 2]);
    expect(plan[1]).toEqual([2, 6]);
    expect(plan.at(-1)[1]).toBe(15);
    for (let i = 1; i < plan.length; i++) expect(plan[i][0]).toBe(plan[i - 1][1]);
  });

  it('chunkPlan con piezas más cortas que el primer tramo', () => {
    expect(chunkPlan(1.2)).toEqual([[0, 1.2]]);
    expect(chunkPlan(0)).toEqual([]);
  });

  it('eventsIn filtra por [a, b)', () => {
    const evs = [{ t: 0 }, { t: 1.99 }, { t: 2 }, { t: 5 }];
    expect(eventsIn(evs, 0, 2).map((e) => e.t)).toEqual([0, 1.99]);
    expect(eventsIn(evs, 2, 6).map((e) => e.t)).toEqual([2, 5]);
  });

  it('prepareEvents convierte los timbales afinados en notas de muestra y deja el resto igual', () => {
    const out = prepareEvents({ events: [
      { k: 'h', kind: 'timpani', midi: 30, t: 1, vel: 1.4 },
      { k: 'h', kind: 'cymbal', t: 2, vel: 0.5 },
      { k: 'n', inst: 'piano', midi: 60, t: 0, dur: 1, vel: 0.5 },
    ] });
    expect(out[0]).toMatchObject({ k: 'n', inst: 'timpaniM', midi: 36, vel: 1, accent: true });
    expect(out[1]).toMatchObject({ k: 'h', kind: 'cymbal' });
    expect(out[2].inst).toBe('piano');
  });
});
