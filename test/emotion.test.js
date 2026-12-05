import { describe, it, expect } from 'vitest';
import {
  EMOTIONS, EMOTION_IDS, describeEmotion, chordName, emotionSections, compose, composeFitted,
  emotionFromText, emotionOfSummary, emotionDirection, progressionsFor, esNote,
} from '../src/compose/emotion.js';
import { MOVEMENT_IDS } from '../src/compose/movements.js';
import ARTE from '../src/paint/direccion-arte.json';

const HEX = /^#[0-9a-fA-F]{6}$/;

describe('catálogo de emociones', () => {
  it('son las 10 esperadas', () => {
    expect(EMOTION_IDS).toEqual(['alegria', 'tristeza', 'incertidumbre', 'miedo', 'ira', 'calma', 'nostalgia', 'euforia', 'misterio', 'amor']);
  });

  it.each(EMOTION_IDS)('%s tiene todo lo que la app necesita', (id) => {
    const e = EMOTIONS[id];
    expect(e.label).toBeTruthy();
    expect(e.color).toMatch(HEX);
    expect(e.tempo[0]).toBeLessThan(e.tempo[1]);
    expect(e.progs.length).toBeGreaterThan(0);
    expect(e.paint.palette).toHaveLength(5);
    e.paint.palette.forEach((c) => expect(c).toMatch(HEX));
    expect(e.why.length).toBeGreaterThan(40);
  });

  it('la dirección de arte del diseñador cubre las mismas claves (se mapea directo)', () => {
    expect(Object.keys(ARTE.emociones).sort()).toEqual([...EMOTION_IDS].sort());
    for (const id of EMOTION_IDS) {
      expect(ARTE.emociones[id].paleta).toHaveLength(6);
      ARTE.emociones[id].paleta.forEach((c) => expect(c).toMatch(HEX));
      expect(ARTE.emociones[id].acento).toMatch(HEX);
    }
  });
});

describe('teoría', () => {
  it('chordName escribe acordes y usa bemoles en los prestados', () => {
    expect(chordName(0, [0, ''])).toBe('C');
    expect(chordName(0, [9, 'm'])).toBe('Am');
    expect(chordName(0, [10, ''])).toBe('Bb');
    expect(chordName(2, [7, 'm7'])).toBe('Am7');
  });

  it('esNote traduce a solfeo', () => {
    expect(esNote('C')).toBe('Do');
    expect(esNote('F#')).toBe('Fa♯');
    expect(esNote('Bb')).toBe('Si♭');
  });

  it('describeEmotion devuelve escala, acordes e instrumentos legibles', () => {
    const d = describeEmotion('tristeza');
    expect(d.label).toBe('Tristeza');
    expect(d.scale).toHaveLength(7);
    expect(d.chords.length).toBeGreaterThan(0);
    expect(d.key).toMatch(/menor/);
    expect(new Set(d.instruments).size).toBe(d.instruments.length);
  });

  it('progressionsFor cambia con la época', () => {
    const base = progressionsFor('alegria');
    const barroco = progressionsFor('alegria', 'barroco');
    expect(base).toHaveLength(2);
    expect(barroco).toHaveLength(2);
    expect(JSON.stringify(barroco)).not.toBe(JSON.stringify(base));
  });
});

describe('texto → emoción y señal → emoción', () => {
  it('emotionFromText reconoce ids y palabras', () => {
    expect(emotionFromText('miedo')).toBe('miedo');
    expect(emotionFromText('una noche de terror')).toBe('miedo');
    expect(emotionFromText('Melancolía de otoño')).toBe('tristeza');
    expect(emotionFromText('xyz')).toBeNull();
    expect(emotionFromText()).toBeNull();
  });

  it('emotionOfSummary cubre los cuadrantes', () => {
    expect(emotionOfSummary({ emotion: { valence: 0.5, arousal: 0.6 } })).toBe('euforia');
    expect(emotionOfSummary({ emotion: { valence: 0.5, arousal: 0.2 } })).toBe('alegria');
    expect(emotionOfSummary({ emotion: { valence: -0.5, arousal: 0.6 } })).toBe('ira');
    expect(emotionOfSummary({ emotion: { valence: -0.5, arousal: -0.4 }, dynamicRange: 0.1 })).toBe('tristeza');
    expect(emotionOfSummary({ emotion: { valence: 0, arousal: 0 }, mode: 'minor' })).toBe('misterio');
    expect(emotionOfSummary()).toBe('incertidumbre');
  });

  it('emotionDirection arma subtítulos y turbulencia acotada', () => {
    for (const id of EMOTION_IDS) {
      const d = emotionDirection(id, 1);
      expect(d.captions.length).toBe(4);
      expect(d.turbulence).toBeLessThanOrEqual(1);
      expect(d.title).toContain(EMOTIONS[id].label);
    }
  });
});

describe('compositor', () => {
  it.each(EMOTION_IDS)('%s: composeFitted respeta la duración pedida y produce eventos válidos', (id) => {
    const { tempo, score } = composeFitted(id, { intensity: 0.8, seconds: 15, seed: 3 });
    expect(tempo).toBeGreaterThanOrEqual(EMOTIONS[id].tempo[0] - 1);
    expect(score.duration).toBeGreaterThan(5);
    expect(score.duration).toBeLessThan(15 + 4);
    expect(score.events.length).toBeGreaterThan(8);
    for (const ev of score.events) {
      expect(['n', 'h', 'r']).toContain(ev.k);
      expect(ev.t).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(ev.t)).toBe(true);
      if (ev.k === 'n') { expect(Number.isFinite(ev.midi)).toBe(true); expect(ev.dur).toBeGreaterThan(0); expect(ev.vel).toBeGreaterThan(0); }
    }
    expect(score.timeline.length).toBeGreaterThan(0);
  });

  it('es determinista con la misma semilla y cambia con otra', () => {
    const a = composeFitted('nostalgia', { seconds: 20, seed: 11 }).score;
    const b = composeFitted('nostalgia', { seconds: 20, seed: 11 }).score;
    const c = composeFitted('nostalgia', { seconds: 20, seed: 12 }).score;
    expect(JSON.stringify(a.events)).toBe(JSON.stringify(b.events));
    expect(JSON.stringify(a.events)).not.toBe(JSON.stringify(c.events));
  });

  it('emotionSections: un acorde por compás y arco con nivel en [0.08, 1]', () => {
    const { tempo, sections } = emotionSections('euforia', { seconds: 48, intensity: 1 });
    expect(tempo).toBeGreaterThan(0);
    expect(sections.length).toBeGreaterThanOrEqual(8);
    expect(sections[0].level).toBeLessThanOrEqual(0.22); // intro íntima
    for (const s of sections) { expect(s.level).toBeGreaterThanOrEqual(0.08); expect(s.level).toBeLessThanOrEqual(1); }
    const peak = Math.max(...sections.map((s) => s.level));
    expect(peak).toBeGreaterThan(0.6);
  });

  it('compone en el lenguaje de cada época sin romperse', () => {
    for (const mv of MOVEMENT_IDS) {
      const { score } = composeFitted('calma', { seconds: 12, seed: 5, movement: mv });
      expect(score.events.length, mv).toBeGreaterThan(5);
      expect(Number.isFinite(score.duration), mv).toBe(true);
    }
  });

  it('compose acepta secciones propias', () => {
    const score = compose({ emotion: 'amor', tempo: 80, seed: 2, sections: [{ chord: [0, 'maj7'], beats: 4, level: 0.4 }, { chord: [5, ''], beats: 4, level: 0.6 }] });
    expect(score.events.length).toBeGreaterThan(0);
  });
});
