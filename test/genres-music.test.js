import { describe, it, expect } from 'vitest';
import {
  MOVEMENTS, GENRES, GENRE_IDS, GENRE_GROOVES, movementFromText, movementForGenre, resolveEra, feelFor,
} from '../src/compose/movements.js';
import { compose, emotionSections, composeFitted, describeEmotion, EMOTIONS } from '../src/compose/emotion.js';
import { INSTRUMENTS, PERCUSSION } from '../src/audio/orchestra.js';
import { SAMPLE_MAP } from '../src/audio/sampler.js';
import { imageFeatures, genreFromImageFeatures } from '../src/compose/image.js';
import { scoreForPainting } from '../src/compose/tour.js';

const NEW = ['kpop', 'hiphop', 'reggaeton', 'metal', 'lofi', 'folk'];
const EMOS = Object.keys(EMOTIONS);
const VALID = new Set([...INSTRUMENTS, ...Object.keys(SAMPLE_MAP)]);
const notes = (score, inst) => score.events.filter((e) => e.k === 'n' && (!inst || e.inst === inst));
const hits = (score, kind) => score.events.filter((e) => e.k === 'h' && e.kind === kind);

// Imagen sintética RGBA (como ImageData) a partir de una función (x, y, W, H) → [r, g, b]
function img(W, H, fn) {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [r, g, b] = fn(x, y, W, H);
    const i = (y * W + x) * 4;
    data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
  }
  return { data, width: W, height: H };
}
const rand = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const genreOf = (fn, seed = 7) => {
  let R = rand(seed);
  const color = img(160, 160, (x, y, W, H) => fn(x, y, W, H, R));
  R = rand(seed);
  const edges = img(256, 256, (x, y, W, H) => fn(x, y, W, H, R));
  return genreFromImageFeatures(imageFeatures(color, edges));
};

describe('géneros musicales de hoy: componen con sus reglas', () => {
  it('cada género nuevo está completo y solo usa instrumentos y golpes que existen', () => {
    for (const id of NEW) {
      const M = MOVEMENTS[id];
      expect(M, id).toBeTruthy();
      expect(M.band && M.groove, id).toBe(true);
      expect(M.why.length).toBeGreaterThan(60);
      expect(M.progs.major.length).toBeGreaterThan(1);
      expect(M.progs.minor.length).toBeGreaterThan(1);
      for (const r of M.rhythms) expect(r.reduce((a, b) => a + b, 0), `${id} ritmo`).toBeCloseTo(4, 6);
      for (const inst of Object.values(M.roles)) if (inst !== 'none') expect(VALID.has(inst), `${id}: ${inst}`).toBe(true);
      for (const v of [M.climax, M.vocal]) if (v) expect(VALID.has(v), `${id}: ${v}`).toBe(true);
      for (const g of Object.values(GENRE_GROOVES[id])) {
        for (const k of ['kick', 'snare', 'hat', 'open', 'bass']) expect(g[k] === '' || g[k].length === 16, `${id} ${k}`).toBe(true);
        for (const k of ['kickKind', 'snareKind', 'hatKind', 'openKind', 'fill']) if (g[k]) expect(PERCUSSION, `${id} ${k}`).toContain(g[k]);
        if (g.keys) expect(VALID.has(g.keys)).toBe(true);
      }
    }
  });

  it('todas las combinaciones género × emoción componen sin errores y con instrumentos válidos', () => {
    for (const mv of NEW) for (const id of EMOS) {
      const { tempo, sections } = emotionSections(id, { seconds: 30, movement: mv, seed: 3 });
      const score = compose({ emotion: id, sections, tempo, movement: mv, seed: 3 });
      expect(score.events.length, `${mv}/${id}`).toBeGreaterThan(40);
      for (const e of score.events) {
        expect(Number.isFinite(e.t), `${mv}/${id}`).toBe(true);
        if (e.k === 'n') {
          expect(VALID.has(e.inst), `${mv}/${id}: ${e.inst}`).toBe(true);
          expect(Number.isFinite(e.midi) && e.dur > 0).toBe(true);
        }
        if (e.k === 'h') expect(PERCUSSION, `${mv}/${id}: ${e.kind}`).toContain(e.kind);
      }
      const M = MOVEMENTS[mv];
      expect(notes(score, M.roles.lead).length + notes(score, M.roles.lead2).length, `${mv}/${id} melodía`).toBeGreaterThan(0);
    }
  });

  it('tempos dentro del rango de cada género', () => {
    for (const mv of NEW) {
      const [lo, hi] = MOVEMENTS[mv].bpmRange;
      for (const id of EMOS) {
        const { tempo } = composeFitted(id, { seconds: 15, movement: mv });
        expect(tempo, `${mv}/${id}`).toBeGreaterThanOrEqual(lo - 2);
        expect(tempo, `${mv}/${id}`).toBeLessThanOrEqual(hi + 2);
      }
    }
    expect(describeEmotion('alegria', undefined, 'kpop').chords).toEqual(['Bm7', 'Gmaj7', 'Dadd9', 'A']); // vi–IV–I–V
    expect(describeEmotion('tristeza', undefined, 'reggaeton').chords).toEqual(['Dm', 'Bb', 'F', 'C']); // i–VI–III–VII
    expect(describeEmotion('tristeza', undefined, 'metal').chords.slice(0, 2)).toEqual(['D5', 'Eb5']); // frigio i–bII
  });

  it('reguetón: bombo en cada negra y caja en el 3-3-2 (dembow)', () => {
    const { score, tempo } = composeFitted('alegria', { seconds: 30, movement: 'reggaeton' });
    const st = 60 / tempo / 4;
    // sin la sección previa al clímax (allí va el redoble que prepara la entrada)
    const tl = score.timeline;
    const peak = tl.reduce((best, s, k) => (s.level > tl[best].level ? k : best), 0);
    const loud = tl.filter((s, k) => s.level > 0.5 && k !== peak - 1);
    expect(loud.length).toBeGreaterThan(2);
    for (const s of loud) {
      const pos = (kind) => hits(score, kind).filter((h) => h.t >= s.t - 1e-6 && h.t < s.t + s.dur - 1e-6).map((h) => Math.round((h.t - s.t) / st) % 16);
      expect(new Set(pos('ekick'))).toEqual(new Set([0, 4, 8, 12]));
      expect(new Set(pos('esnare'))).toEqual(new Set([3, 6, 11, 14]));
    }
  });

  it('metal: doble bombo en la ira; hip hop: 808 y redobles de hi-hat en el trap; folk: guitarra rasgueada', () => {
    const m = composeFitted('ira', { seconds: 30, movement: 'metal' });
    expect(m.tempo).toBeGreaterThanOrEqual(170);
    expect(hits(m.score, 'rkick').length).toBeGreaterThan(150);
    expect(notes(m.score, 'drive').length).toBeGreaterThan(100);
    const h = composeFitted('miedo', { seconds: 30, movement: 'hiphop' });
    expect(notes(h.score, 'sub808').length).toBeGreaterThan(10);
    const hats = hits(h.score, 'ehat').map((x) => x.t).sort((a, b) => a - b);
    const minGap = Math.min(...hats.slice(1).map((t, k) => t - hats[k]));
    expect(minGap).toBeLessThan(60 / h.tempo / 4 - 1e-3); // más rápido que una semicorchea: redoble
    const f = composeFitted('alegria', { seconds: 30, movement: 'folk' });
    expect(notes(f.score, 'guitar').length).toBeGreaterThan(100);
    expect(notes(f.score, 'violin').length).toBeGreaterThan(5);
    expect(notes(f.score, 'dulcimer').length).toBeGreaterThan(0); // mandolina en trémolo
  });

  it('k-pop modula hacia el final; lo-fi suena en Rhodes', () => {
    const { sections } = emotionSections('alegria', { seconds: 30, movement: 'kpop' });
    expect(sections.at(-1).shift).toBe(1);
    expect(sections[0].shift).toBe(0);
    const l = composeFitted('nostalgia', { seconds: 30, movement: 'lofi' });
    expect(notes(l.score, 'rhodes').length).toBeGreaterThan(30);
    expect(feelFor('lofi', 'nostalgia').swing).toBeGreaterThan(0.5);
  });

  it('sin época nueva, las de siempre no cambian (feelFor de jazz/rock/electrónica intacto)', () => {
    expect(feelFor('barroco', 'alegria')).toBeNull();
    expect(feelFor('electronica', 'alegria').label).toBe('House');
    expect(feelFor('rock', 'ira').kind).toBe('drive');
  });
});

describe('texto → género / movimiento', () => {
  it('movementFromText reconoce los géneros y no confunde pop art', () => {
    expect(movementFromText('k-pop')).toBe('kpop');
    expect(movementFromText('K-Pop coreano')).toBe('kpop');
    expect(movementFromText('hip hop')).toBe('hiphop');
    expect(movementFromText('trap')).toBe('hiphop');
    expect(movementFromText('reguetón')).toBe('reggaeton');
    expect(movementFromText('reggaeton')).toBe('reggaeton');
    expect(movementFromText('dembow')).toBe('reggaeton');
    expect(movementFromText('metal')).toBe('metal');
    expect(movementFromText('heavy metal')).toBe('metal');
    expect(movementFromText('lo-fi')).toBe('lofi');
    expect(movementFromText('folk')).toBe('folk');
    expect(movementFromText('pop art')).toBe('popart');
    expect(movementFromText('Warhol')).toBe('popart');
    expect(movementFromText('pop')).toBe('rock'); // como ERA_ALIASES.pop: la época «Rock y pop»
    expect(movementFromText('punk rock')).toBe('rock');
    expect(movementFromText('barroco')).toBe('barroco');
    expect(movementFromText('expresionismo')).toBe('expresionismo');
    expect(movementFromText('algo raro')).toBeNull();
  });

  it('resolveEra acepta los sinónimos nuevos y mantiene los de siempre', () => {
    expect(resolveEra('k-pop')).toBe('kpop');
    expect(resolveEra('hip-hop')).toBe('hiphop');
    expect(resolveEra('reguetón')).toBe('reggaeton');
    expect(resolveEra('lo-fi')).toBe('lofi');
    expect(resolveEra('pop')).toBe('rock');
    expect(resolveEra('clásica')).toBe('neoclasicismo');
  });

  it('cada género tiene su movimiento musical; clásica toma la época del cuadro', () => {
    expect(GENRE_IDS).toEqual(['kpop', 'rock', 'metal', 'hiphop', 'reggaeton', 'electronica', 'jazz', 'clasica', 'lofi', 'folk']);
    for (const g of GENRE_IDS) expect(MOVEMENTS[movementForGenre(g, 'barroco')], g).toBeTruthy();
    expect(movementForGenre('clasica', 'barroco')).toBe('barroco');
    expect(movementForGenre('clasica', 'impresionismo')).toBe('impresionismo');
    expect(movementForGenre('clasica', 'popart')).toBe('neoclasicismo');
    expect(movementForGenre({ id: 'kpop' })).toBe('kpop');
    expect(movementForGenre('xx')).toBeNull();
    expect(GENRES.reggaeton.label).toBe('Reguetón');
  });
});

describe('imagen → género (puntuación difusa)', () => {
  it('neón saturado y contrastado → k-pop', () => {
    const neon = [[255, 20, 147], [255, 230, 0], [0, 230, 255], [20, 10, 40]];
    const g = genreOf((x, y) => neon[(Math.floor(x / 16) + Math.floor(y / 16)) % 4]);
    expect(g.id).toBe('kpop');
    expect(g.label).toBe('K-pop');
    expect(g.confidence).toBeGreaterThan(0.3);
  });

  it('muy oscuro y lleno de bordes → metal', () => {
    expect(genreOf((x, y, W, H, R) => { const v = R() < 0.5 ? 10 : 70 + R() * 30; return [v, v * 0.9, v * 0.9]; }).id).toBe('metal');
  });

  it('desaturado, equilibrado y con gran rango de luces → clásica', () => {
    expect(genreOf((x, y, W, H) => { const v = 20 + 215 * (1 - Math.abs(x / W - 0.5) * 2) * (0.3 + 0.7 * y / H); return [v, v * 0.95, v * 0.85]; }).id).toBe('clasica');
  });

  it('pastel suave y claro → lo-fi', () => {
    expect(genreOf((x, y, W, H) => [235 - 20 * (x / W), 215 + 10 * (x / W), 225 + 15 * Math.sin((y / H) * 3)]).id).toBe('lofi');
  });

  it('cálido, saturado y simétrico → reguetón; terroso y horizontal → folk', () => {
    expect(genreOf((x, y, W) => { const dx = Math.abs(x - W / 2) / W; return [230 - 100 * dx, 120 - 60 * dx, 40]; }).id).toBe('reggaeton');
    const earth = [[150, 110, 70], [120, 140, 80], [170, 130, 90], [100, 80, 50], [140, 120, 70], [180, 150, 100]];
    expect(genreOf((x, y, W, H, R) => earth[Math.floor(y / (H / 6)) % 6].map((v) => v + R() * 12)).id).toBe('folk');
  });

  it('puntúa todos los géneros en 0..1 y tolera rasgos faltantes', () => {
    const g = genreFromImageFeatures({});
    expect(Object.keys(g.scores).sort()).toEqual([...GENRE_IDS].sort());
    for (const v of Object.values(g.scores)) expect(v >= 0 && v <= 1).toBe(true);
    expect(GENRE_IDS).toContain(g.id);
    expect(genreFromImageFeatures({ skin: 0.15 }).people).toBe(true);
    expect(genreFromImageFeatures({ skin: 0.8 }).people).toBe(false); // casi todo ocre: terreno, no gente
  });
});

describe('recorrido del cuadro con género', () => {
  const comp = (extra) => ({
    title: 'Prueba', heuristic: true, key: 'Re menor', mode: 'minor', tempo: 70,
    scenes: [0, 1, 2].map((k) => ({ name: `${k}`, description: 'x', bbox: { x: 0, y: 0, w: 0.5, h: 0.5 }, emotion: k === 1 ? 'ira' : 'alegria', intensity: k === 1 ? 0.9 : 0.5, beats: 16 })),
    ...extra,
  });

  it('usa el movimiento musical del género con su pulso', () => {
    const plan = scoreForPainting(comp({ movement: 'kpop', genre: { id: 'kpop' } }));
    expect(plan.movement).toBe('kpop');
    expect(plan.score.tempo).toBe(130); // pulso "girl crush" de la emoción dominante (ira)
    const m = scoreForPainting(comp({ genre: { id: 'metal' } }));
    expect(m.movement).toBe('metal');
    expect(m.score.tempo).toBe(180); // los géneros pueden pasar de 160 BPM
    expect(hits(m.score, 'rkick').length).toBeGreaterThan(50);
  });

  it('con personas, la melodía la cantan las voces', () => {
    const plan = scoreForPainting(comp({ movement: 'reggaeton', people: true }));
    expect(notes(plan.score, 'voices').length).toBeGreaterThan(0);
    expect(notes(plan.score, 'synthlead').length).toBe(0);
  });

  it('una época orquestal sigue sonando como antes', () => {
    const plan = scoreForPainting(comp({ movement: 'barroco' }));
    expect(plan.movement).toBe('barroco');
    expect(plan.score.tempo).toBe(70);
  });
});
