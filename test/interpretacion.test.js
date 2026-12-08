import { describe, it, expect } from 'vitest';
import { scoreForPainting } from '../src/compose/tour.js';
import { readFileSync } from 'node:fs';
import { perform, warpFor, STYLE_IDS, STYLES } from '../src/compose/perform.js';
import { guideCues, BREATH } from '../src/audio/meditation.js';
import { pickVoice } from '../src/ui/narrator.js';

const comp = (extra) => ({
  title: 'Prueba', heuristic: true, key: 'Re menor', mode: 'minor', tempo: 70, movement: 'romanticismo',
  scenes: [0, 1, 2].map((k) => ({ name: `${k}`, description: 'x', bbox: { x: 0, y: 0, w: 0.5, h: 0.5 }, emotion: k === 1 ? 'ira' : 'tristeza', intensity: k === 1 ? 0.9 : 0.5, beats: 16 })),
  ...extra,
});
const notes = (s) => s.events.filter((e) => e.k === 'n');
const insts = (s) => new Set(notes(s).map((e) => e.inst));

describe('interpretación del cuadro', () => {
  it('marca la melodía y el rubato estira el final sin desordenar el tiempo', () => {
    const { score } = scoreForPainting(comp());
    expect(notes(score).some((e) => e.mel)).toBe(true);
    const W = warpFor(score.timeline, 0.15);
    let prev = -1;
    for (let t = 0; t < score.duration; t += 0.05) { const w = W(t); expect(w).toBeGreaterThanOrEqual(prev); prev = w; }
    expect(W(score.duration)).toBeGreaterThan(score.duration + 0.5); // la última cadencia se retiene
  });

  it('cada estilo da una partitura válida', () => {
    for (const style of STYLE_IDS) {
      const { score, sceneTimes } = scoreForPainting(comp({ style }));
      expect(score.style).toBe(style);
      for (const e of score.events) { expect(Number.isFinite(e.t)).toBe(true); expect(e.t).toBeGreaterThanOrEqual(0); if (e.k === 'n') expect(e.dur).toBeGreaterThan(0); }
      expect(sceneTimes.every((s) => s.t1 > s.t0)).toBe(true);
      expect(score.duration).toBeLessThan(200);
    }
  });

  it('piano solo y guitarra son un solo instrumento, sin batería', () => {
    const p = scoreForPainting(comp({ style: 'piano' })).score;
    expect([...insts(p)]).toEqual(['piano']);
    expect(p.events.some((e) => e.k === 'h')).toBe(false);
    const g = scoreForPainting(comp({ style: 'guitarra' })).score;
    expect([...insts(g)]).toEqual(['guitar']);
    for (const e of notes(g)) expect(e.midi).toBeGreaterThanOrEqual(40);
  });

  it('el coro canta con voces y el épico suma taikos, coro y ostinato', () => {
    const c = scoreForPainting(comp({ style: 'coro' })).score;
    expect([...insts(c)].every((i) => i === 'choir' || i === 'voices')).toBe(true);
    const e = scoreForPainting(comp({ style: 'epico' })).score;
    expect(e.events.filter((x) => x.kind === 'taiko').length).toBeGreaterThan(5);
    expect(insts(e).has('choir')).toBe(true);
    expect(notes(e).some((n) => n.inst === 'strings' && n.dur < 0.3)).toBe(true);
  });

  it('un género de banda tocado con otro estilo pasa a armonía orquestal', () => {
    const plan = scoreForPainting(comp({ movement: 'kpop', style: 'piano' }));
    expect(plan.movement).toBe('romanticismo');
  });

  it('las opciones del selector del HTML son los estilos del intérprete', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const sel = html.slice(html.indexOf('id="paint-style"'), html.indexOf('</select>', html.indexOf('id="paint-style"')));
    expect([...sel.matchAll(/value="(\w+)">([^<]+)</g)].map((m) => [m[1], m[2]])).toEqual(STYLE_IDS.map((id) => [id, STYLES[id].label]));
  });

  it('no modifica la partitura original', () => {
    const s = { tempo: 60, duration: 10, timeline: [{ t: 0, dur: 8, level: 0.5 }], events: [{ k: 'n', inst: 'strings', midi: 60, t: 1, dur: 1, vel: 0.5 }] };
    const copy = JSON.stringify(s);
    perform(s, 'piano');
    expect(JSON.stringify(s)).toBe(copy);
  });
});

describe('meditación guiada', () => {
  for (const min of [3, 5, 10, 20]) {
    it(`guion de ${min} minutos: postura, respiración, cuerpo y cierre`, () => {
      const total = min * 60;
      const cues = guideCues(total, BREATH, { id: 'respira', label: 'Respiración' });
      expect(cues[0].text).toMatch(/posición cómoda/);
      expect(cues.some((c) => /^Inhalá/.test(c.text))).toBe(true);
      expect(cues.some((c) => /^Exhalá/.test(c.text))).toBe(true);
      expect(cues.some((c) => /hombros|pies/.test(c.text))).toBe(true);
      expect(cues.at(-1).text).toMatch(/abrí los ojos/);
      for (let i = 1; i < cues.length; i++) expect(cues[i].at).toBeGreaterThanOrEqual(cues[i - 1].at);
      expect(cues.every((c) => c.at >= 0 && c.at < total)).toBe(true);
      // las frases de respiración caen justo al empezar la inhalación o la exhalación
      for (const c of cues.filter((x) => /^Inhalá/.test(x.text))) expect((c.at % BREATH.period) < 0.01 || (c.at % BREATH.period) > BREATH.period - 0.01).toBe(true);
    });
  }
});

describe('voz de la meditación', () => {
  const v = (name, lang = 'es-MX', localService = true) => ({ name, lang, localService });
  it('elige una voz de mujer natural y nunca una de juguete', () => {
    const voices = [v('Eddy (Español (México))'), v('Grandma (Español (España))', 'es-ES'), v('Jorge (Mejorada)', 'es-ES'), v('Paulina'), v('Mónica (Mejorada)', 'es-ES')];
    expect(pickVoice(voices, 'es', { female: true }).name).toBe('Mónica (Mejorada)');
    expect(pickVoice([v('Eddy'), v('Paulina')]).name).toBe('Paulina');
  });
});
