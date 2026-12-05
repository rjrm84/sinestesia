import { describe, it, expect } from 'vitest';
import { MOVEMENTS, MOVEMENT_IDS, EXTRA_MODES, movementFromText, movementOfSummary } from '../src/compose/movements.js';
import { PAINTINGS } from '../src/library/paintings.js';

describe('épocas / movimientos', () => {
  it('hay al menos 16 y todos están completos', () => {
    expect(MOVEMENT_IDS.length).toBeGreaterThanOrEqual(16);
    for (const id of MOVEMENT_IDS) {
      const m = MOVEMENTS[id];
      expect(m.label, id).toBeTruthy();
      expect(m.era, id).toBeTruthy();
      expect(m.paint, id).toBeTruthy();
      expect(m.roles.lead, id).toBeTruthy();
      expect(m.progs.major.length, id).toBeGreaterThan(1);
      expect(m.progs.minor.length, id).toBeGreaterThan(1);
      expect(m.mode.major, id).toBeTruthy();
      expect(m.tempo, id).toBeGreaterThan(0);
      expect(m.why.length, id).toBeGreaterThan(30);
    }
  });

  it('las escalas extra tienen pasos ascendentes dentro de la octava', () => {
    for (const m of Object.values(EXTRA_MODES)) {
      expect(m.steps[0]).toBe(0);
      expect([...m.steps].sort((a, b) => a - b)).toEqual(m.steps);
      expect(m.steps.at(-1)).toBeLessThan(12);
    }
  });

  it('movementFromText: id exacto, artistas y compositores', () => {
    expect(movementFromText('barroco')).toBe('barroco');
    expect(movementFromText('Johann Sebastian Bach')).toBe('barroco');
    expect(movementFromText('Claude Debussy')).toBe('impresionismo');
    expect(movementFromText('Vincent van Gogh')).toBe('postimpresionismo');
    expect(movementFromText('Hokusai')).toBe('ukiyoe');
    expect(movementFromText('Pollock')).toBe('abstracto');
    expect(movementFromText('algo sin pistas')).toBeNull();
    expect(movementFromText()).toBeNull();
  });

  it('movementOfSummary siempre devuelve una época que existe', () => {
    const cases = [
      { mode: 'major', tempo: 150, meanEnergy: 0.8 }, { mode: 'minor', tempo: 150, meanEnergy: 0.8 },
      { dynamicRange: 0.6 }, { meanEnergy: 0.1, meanBrightness: 0.1, mode: 'minor' }, { meanBrightness: 0.7, dynamicRange: 0.1 },
      { dynamicRange: 0.05, meanBrightness: 0.4 }, {}, { mode: 'minor' },
    ];
    for (const c of cases) expect(MOVEMENT_IDS).toContain(movementOfSummary(c));
    expect(movementOfSummary({ mode: 'major', tempo: 150, meanEnergy: 0.8 })).toBe('popart');
    expect(movementOfSummary({ mode: 'minor', tempo: 150, meanEnergy: 0.8 })).toBe('expresionismo');
  });

  it('cada cuadro de la galería apunta a una época real', () => {
    expect(PAINTINGS.length).toBeGreaterThanOrEqual(14);
    for (const p of PAINTINGS) {
      expect(MOVEMENT_IDS, p.title).toContain(p.movement);
      expect(p.src).toMatch(/\.jpg$/);
    }
  });
});
