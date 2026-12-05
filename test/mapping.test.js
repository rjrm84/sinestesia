import { describe, it, expect } from 'vitest';
import { heuristicDirection } from '../src/paint/direction.js';
import { noteColor, chromaColor, rgbCss, rgbHex, hslToRgb, midiInfo, NOTE_NAMES_ES, NOTE_HUE } from '../src/paint/notecolor.js';
import { STYLE_NAMES } from '../src/paint/painter.js';

const HEX = /^#[0-9a-f]{6}$/;
const SUMMARY = (o = {}) => ({ tonic: 0, mode: 'major', meanEnergy: 0.5, meanBrightness: 0.4, key: 'C mayor', tempo: 100, emotion: { valence: 0.4, arousal: 0.4, label: 'euforia luminosa' }, ...o });

describe('sonido → pintura (dirección de arte sin IA)', () => {
  it('devuelve 5 colores hexadecimales válidos y un horizonte razonable', () => {
    const d = heuristicDirection(SUMMARY());
    expect(d.palette).toHaveLength(5);
    d.palette.forEach((c) => expect(c).toMatch(HEX));
    expect(d.horizon).toBeGreaterThan(0.25);
    expect(d.horizon).toBeLessThan(0.85);
    expect(d.elements.length).toBeGreaterThanOrEqual(2);
  });

  it('cada cuadrante emocional elige su estilo y un guion de subtítulos', () => {
    const style = (label, valence, arousal, bright = 0.4) => heuristicDirection(SUMMARY({ meanBrightness: bright, emotion: { valence, arousal, label } })).style;
    expect(style('melancolía', -0.5, -0.5)).toBe('nocturno');
    expect(style('tensión dramática', -0.5, 0.5)).toBe('expresionista');
    expect(style('serenidad', 0.5, -0.5)).toBe('acuarela');
    expect(style('euforia luminosa', 0.5, 0.5, 0.7)).toBe('puntillista');
    expect(style('euforia luminosa', 0.5, 0.5, 0.2)).toBe('impresionista');
    const d = heuristicDirection(SUMMARY({ emotion: { valence: 0, arousal: 0, label: 'rara' } }));
    expect(d.captions.length).toBeGreaterThanOrEqual(4);
  });

  it('el menor es más oscuro que el mayor y cada tonalidad cambia el matiz', () => {
    const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) + ((n >> 8) & 255) + (n & 255)) / 3; };
    const major = heuristicDirection(SUMMARY({ mode: 'major' })).palette[0];
    const minor = heuristicDirection(SUMMARY({ mode: 'minor' })).palette[0];
    expect(lum(minor)).toBeLessThan(lum(major));
    expect(heuristicDirection(SUMMARY({ tonic: 0 })).palette[0]).not.toBe(heuristicDirection(SUMMARY({ tonic: 7 })).palette[0]);
  });

  it('el título usa el nombre de la pieza si lo hay', () => {
    expect(heuristicDirection(SUMMARY(), 'Claro de luna').title).toContain('Claro de luna');
    expect(heuristicDirection(SUMMARY()).title).toContain('C mayor');
  });

  it('los estilos usados existen en el pintor', () => {
    for (const [l, v, a] of [['x', -1, -1], ['x', -1, 1], ['x', 1, -1], ['x', 1, 1]]) {
      expect(STYLE_NAMES).toContain(heuristicDirection(SUMMARY({ emotion: { valence: v, arousal: a, label: l } })).style);
    }
  });
});

describe('nota → color (sinestesia)', () => {
  it('doce matices, uno por clase de altura, todos distintos', () => {
    expect(NOTE_HUE).toHaveLength(12);
    expect(new Set(NOTE_HUE).size).toBe(12);
    expect(NOTE_NAMES_ES).toHaveLength(12);
  });

  it('noteColor da RGB válido, más claro en el agudo y envuelve las clases', () => {
    const lo = noteColor(0, { octave: 2 }), hi = noteColor(0, { octave: 6 });
    for (const v of [...lo, ...hi]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(255); }
    expect(hi.reduce((s, x) => s + x, 0)).toBeGreaterThan(lo.reduce((s, x) => s + x, 0));
    expect(noteColor(12)).toEqual(noteColor(0));
    expect(noteColor(-1)).toEqual(noteColor(11));
  });

  it('chromaColor mezcla y, sin energía, cae al color neutro de Do', () => {
    const c = new Array(12).fill(0); c[0] = 1; c[7] = 0.9;
    const mix = chromaColor(c);
    expect(mix).toHaveLength(3);
    expect(chromaColor(new Array(12).fill(0))).toEqual(noteColor(0, { energy: 0 }));
  });

  it('formatos de color', () => {
    expect(rgbHex([255, 0, 128])).toBe('#ff0080');
    expect(rgbCss([10.7, 20.2, 30.9], 0.5)).toBe('rgba(10,20,30,0.5)');
    expect(hslToRgb(0, 1, 0.5).map(Math.round)).toEqual([255, 0, 0]);
  });

  it('midiInfo: La4 = 69', () => {
    expect(midiInfo(69)).toEqual({ pc: 9, octave: 4, name: 'La' });
    expect(midiInfo(60)).toMatchObject({ pc: 0, octave: 4 });
  });
});
