import { describe, it, expect } from 'vitest';
import { PAINTINGS } from '../src/library/paintings.js';
import { READINGS } from '../src/library/readings.js';
import { EMOTIONS } from '../src/compose/emotion.js';
import { MOVEMENTS } from '../src/compose/movements.js';
import { parseChord } from '../src/compose/synth.js';
import { slug } from '../src/growth.js';
import { chladniMode, superformula } from '../src/paint/figures.js';
import { scoreForPainting } from '../src/compose/tour.js';

const FX = new Set(['riser', 'impact', 'shepard', 'cluster', 'grains', 'drone', 'tick', 'wind', 'doppler', 'bell', 'drops', 'beats']);

describe('lecturas curadas de la galería', () => {
  it('cada obra de la galería tiene su lectura de escena', () => {
    for (const a of PAINTINGS) expect(READINGS[slug(a.title)], a.title).toBeTruthy();
  });

  for (const [id, r] of Object.entries(READINGS)) {
    it(`${id}: escenas válidas, un clímax claro y eventos conocidos`, () => {
      expect(MOVEMENTS[r.movement], r.movement).toBeTruthy();
      expect(r.scenes.length).toBeGreaterThanOrEqual(3);
      let peak = 0;
      for (const s of r.scenes) {
        const { x, y, w, h } = s.bbox;
        expect(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1.0001 && y + h <= 1.0001, `${s.name} bbox`).toBe(true);
        expect(EMOTIONS[s.emotion], `${s.name}: ${s.emotion}`).toBeTruthy();
        for (const c of s.chords) expect(parseChord(c).intervals.length, `${s.name}: ${c}`).toBeGreaterThan(1);
        for (const f of s.fx) expect(FX.has(f.kind), `${s.name}: ${f.kind}`).toBe(true);
        peak = Math.max(peak, s.intensity);
      }
      expect(peak).toBeGreaterThanOrEqual(0.75);
    });
  }

  it('la gran ola: los eventos caen dentro de la pieza y el impacto viene después de la amenaza', () => {
    const plan = scoreForPainting(structuredClone(READINGS['la-gran-ola-de-kanagawa']));
    const fx = plan.score.events.filter((e) => e.k === 'fx');
    const riser = fx.find((e) => e.kind === 'riser');
    const impact = fx.find((e) => e.kind === 'impact');
    expect(riser && impact).toBeTruthy();
    expect(impact.t).toBeGreaterThan(riser.t);
    for (const e of fx) expect(e.t).toBeLessThan(plan.score.duration);
    expect(plan.scenes.find((s) => s.name === 'Las barcas').emotionId).toBe('miedo');
  });
});

describe('figuras que nacen del sonido', () => {
  it('Chladni: más agudo = modo con más líneas nodales', () => {
    const mode = (f) => { const [n, m] = chladniMode(f); return n * n + m * m; };
    expect(mode(880)).toBeGreaterThan(mode(220));
    expect(mode(220)).toBeGreaterThan(mode(55));
  });
  it('superfórmula: redonda (bouba) casi constante, estrella (kiki) con picos', () => {
    const spread = (sigma) => {
      const r = Array.from({ length: 64 }, (_, i) => superformula((i / 64) * Math.PI * 2, 8, sigma));
      return Math.max(...r) / Math.min(...r);
    };
    expect(spread(0)).toBeLessThan(1.3);
    expect(spread(1)).toBeGreaterThan(2);
  });
});
