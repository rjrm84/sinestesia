import { describe, it, expect, vi } from 'vitest';
import { MOVEMENTS, ERAS, ERA_IDS, GROOVES, resolveEra, feelFor } from '../src/compose/movements.js';
import { composeFitted, describeEmotion, EMOTIONS } from '../src/compose/emotion.js';
import { readChallenge, challengeUrl } from '../src/growth.js';
import { MODERN_INSTRUMENTS, MODERN_PERC } from '../src/audio/modern.js';
import { INSTRUMENTS, PERCUSSION } from '../src/audio/orchestra.js';

vi.stubGlobal('location', { origin: 'https://ejemplo.test', pathname: '/sinestesia/', search: '' });
const EMOS = Object.keys(EMOTIONS);
const hash0 = (o) => { let x = 0; const s = JSON.stringify(o); for (let i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) >>> 0; return x; };
const piece = (id, movement, seconds = 30) => composeFitted(id, { seconds, movement, seed: 1 });
const notes = (score, inst) => score.events.filter((e) => e.k === 'n' && (!inst || e.inst === inst));
const hits = (score, kind) => score.events.filter((e) => e.k === 'h' && e.kind === kind);
// posición dentro del compás en tiempos (0..meter)
const beatPos = (t, tl, tempo) => { const s = tl.find((x) => t >= x.t - 1e-6 && t < x.t + x.dur - 1e-6); return s ? (t - s.t) / (60 / tempo) : null; };

describe('línea de tiempo de épocas 1300 → 2026', () => {
  it('nueve épocas, en orden, de 1300 a 2026, todas existentes y completas', () => {
    expect(ERA_IDS).toEqual(['medieval', 'renacimiento', 'barroco', 'neoclasicismo', 'romanticismo', 'impresionismo', 'jazz', 'rock', 'electronica']);
    expect(ERAS[0].year).toBe(1300);
    expect(ERAS.at(-1).year).toBe(2026);
    for (let i = 1; i < ERAS.length; i++) expect(ERAS[i].year).toBeGreaterThan(ERAS[i - 1].year);
    for (const e of ERAS) {
      const M = MOVEMENTS[e.id];
      expect(M, e.id).toBeTruthy();
      expect(e.label.length).toBeGreaterThan(2);
      expect(M.why.length).toBeGreaterThan(60);
      expect(M.progs.major.length).toBeGreaterThan(1);
    }
  });

  it('los textos nuevos de la interfaz no nombran personas', () => {
    for (const id of ['medieval', 'jazz', 'rock', 'electronica']) expect(MOVEMENTS[id].why).not.toMatch(/Machaut|Ellington|Armstrong|Beatles|Presley|Daft|Bach|Mozart/);
  });

  it('resolveEra: ids, sinónimos y tildes; lo desconocido no rompe', () => {
    expect(resolveEra('barroco')).toBe('barroco');
    expect(resolveEra('Clásico')).toBe('neoclasicismo');
    expect(resolveEra('electrónica')).toBe('electronica');
    expect(resolveEra('edm')).toBe('electronica');
    expect(resolveEra('pop')).toBe('rock');
    expect(resolveEra('JAZZ')).toBe('jazz');
    expect(resolveEra('algo')).toBeUndefined();
    expect(resolveEra()).toBeUndefined();
  });

  it('los enlaces de reto llevan la época y los viejos siguen andando', () => {
    const url = challengeUrl({ mode: 'emocion', emotion: 'alegria', movement: 'jazz' });
    expect(url).toContain('epoca=jazz');
    expect(readChallenge(new URL(url).search).movement).toBe('jazz');
    expect(resolveEra(readChallenge('?modo=emocion&emocion=tristeza&epoca=barroco').movement)).toBe('barroco');
    expect(resolveEra(readChallenge('?modo=emocion&emocion=tristeza&epoca=clasico').movement)).toBe('neoclasicismo');
    expect(readChallenge('?modo=emocion&emocion=tristeza').movement).toBeUndefined();
  });
});

describe('sin época elegida, la música es la de siempre', () => {
  it('Automático produce exactamente la misma partitura que antes', () => {
    // huellas de la partitura afinada (melodía en el compás y siguiendo al acorde; determinista: semilla 1)
    // (la marca «mel» de la melodía es sólo para la interpretación: no cambia ninguna nota)
    // (diciembre 2026: la guardia armónica corrige las notas sostenidas que quedaban a medio tono del acorde)
    const hash = (evs) => hash0(evs.map(({ mel, ...e }) => e));
    expect(hash(piece('alegria').score.events)).toBe(1321244045);
    expect(hash(piece('tristeza').score.events)).toBe(496689032);
    expect(hash(piece('ira').score.events)).toBe(3277684050);
    expect(hash(piece('alegria', 'barroco').score.events)).toBe(3983484040);
    expect(hash(piece('calma', 'impresionismo').score.events)).toBe(1780618515);
  });
});

describe('cada época compone con sus reglas y la emoción sigue mandando', () => {
  it('todas las combinaciones época × emoción dan una partitura válida, de la duración pedida', () => {
    for (const era of ERA_IDS) for (const id of EMOS) for (const seconds of [15, 30]) {
      const { score } = piece(id, era, seconds);
      expect(score.events.length, `${era}/${id}`).toBeGreaterThan(10);
      for (const e of score.events) {
        expect(Number.isFinite(e.t), `${era}/${id}`).toBe(true);
        if (e.k === 'n') { expect(Number.isFinite(e.midi)).toBe(true); expect(e.dur).toBeGreaterThan(0); }
      }
      if (seconds === 15) expect(score.duration).toBeLessThan(15 + 4.5);
    }
  });

  it('con época, hasta las piezas de 15 s tienen melodía', () => {
    for (const era of ERA_IDS) {
      const M = MOVEMENTS[era];
      const { score } = piece('tristeza', era, 15);
      expect(notes(score, M.roles.lead).length + notes(score, M.roles.lead2).length, era).toBeGreaterThan(0);
    }
  });

  it('la emoción manda el clima: la tristeza es más lenta y menor que la alegría en todas las épocas', () => {
    for (const era of ERA_IDS) {
      expect(piece('tristeza', era).tempo, era).toBeLessThan(piece('alegria', era).tempo);
      const dt = describeEmotion('tristeza', undefined, era), da = describeEmotion('alegria', undefined, era);
      expect(dt.key, era).not.toBe(da.key);
    }
  });

  it('Medieval (~1300): quintas/cuartas sin terceras, cuarta paralela, hoquetus y tamboril sólo en lo alegre', () => {
    const { score } = piece('calma', 'medieval');
    // armonía de las voces (pad): sólo unísonos, cuartas, quintas y octavas
    const byT = new Map();
    for (const n of notes(score, 'voices')) if (n.dur > 1) byT.set(n.t.toFixed(3), [...(byT.get(n.t.toFixed(3)) || []), n.midi]);
    expect(byT.size).toBeGreaterThan(3);
    for (const ms of byT.values()) for (const a of ms) for (const b of ms) expect([0, 5, 7]).toContain(((a - b) % 12 + 12) % 12);
    // organum paralelo: la fídula dobla a la flauta dulce una cuarta abajo
    const rec = notes(score, 'recorder');
    const par = rec.filter((r) => notes(score, 'viola').some((v) => Math.abs(v.t - r.t) < 1e-6 && r.midi - v.midi === 5));
    expect(par.length).toBeGreaterThan(2);
    expect(hits(piece('alegria', 'medieval').score, 'tabor').length).toBeGreaterThan(0);
    expect(hits(piece('tristeza', 'medieval').score, 'tabor').length).toBe(0);
    expect(MOVEMENTS.medieval.roles.texInst).toBe('lute');
  });

  it('Barroco: bajo continuo caminante en corcheas y clave', () => {
    const { score } = piece('alegria', 'barroco');
    expect(notes(score, 'harpsichord').length).toBeGreaterThan(20);
    expect(notes(score, 'cello').filter((n) => n.dur < 0.3).length).toBeGreaterThan(30);
  });

  it('Clásico: bajo Alberti (1-5-3-5) en el piano', () => {
    const { score } = piece('alegria', 'neoclasicismo');
    expect(MOVEMENTS.neoclasicismo.texture).toBe('alberti');
    expect(notes(score, 'piano').length).toBeGreaterThan(30);
  });

  it('Jazz: swing (corcheas desiguales), contrabajo caminando, acordes de 7ª/9ª y escobillas en la balada', () => {
    const { score, tempo } = piece('alegria', 'jazz');
    const tl = score.timeline;
    const offs = hits(score, 'ride').map((h) => beatPos(h.t, tl, tempo)).filter((p) => p != null).map((p) => p - Math.floor(p)).filter((f) => f > 0.05 && f < 0.95);
    expect(offs.length).toBeGreaterThan(4);
    for (const f of offs) expect(f).toBeCloseTo(0.64, 2); // la corchea de swing llega tarde (no en 0,5)
    // caminando: en las secciones con nivel, una nota de bajo por tiempo
    const loud = tl.filter((s) => s.level > 0.5);
    const per = loud.map((s) => notes(score, 'jbass').filter((n) => n.t >= s.t - 1e-6 && n.t < s.t + s.dur - 1e-6).length);
    expect(per.every((c) => c === 4)).toBe(true);
    expect(describeEmotion('alegria', undefined, 'jazz').chords.every((c) => /7|9/.test(c))).toBe(true);
    expect(hits(piece('tristeza', 'jazz').score, 'swish').length).toBeGreaterThan(0);
    expect(hits(score, 'swish').length).toBe(0);
  });

  it('Rock y pop: caja en 2 y 4 (backbeat) y power chords de quinta', () => {
    const { score, tempo } = piece('alegria', 'rock');
    const pos = hits(score, 'rsnare').map((h) => beatPos(h.t, score.timeline, tempo)).filter((p) => p != null && Math.abs(p - Math.round(p)) < 1e-3).map(Math.round);
    expect(pos.length).toBeGreaterThan(6);
    const back = pos.filter((p) => p === 1 || p === 3).length; // tiempos 2 y 4 (base 0)
    expect(back / pos.length).toBeGreaterThan(0.8);
    const drive = notes(score, 'drive');
    const chordAt = new Map();
    for (const n of drive.filter((x) => x.midi < 60)) chordAt.set(n.t.toFixed(3), [...(chordAt.get(n.t.toFixed(3)) || []), n.midi]);
    const shapes = [...chordAt.values()].map((c) => [...new Set(c)]).filter((c) => c.length >= 2).map((c) => c.sort((a, b) => a - b).map((m) => m - c[0]).join(','));
    expect(shapes.length).toBeGreaterThan(4);
    for (const sh of shapes) expect(['0,7', '0,7,12']).toContain(sh);
  });

  it('Electrónica: un pulso por emoción (house, trance, techno, half-time, lo-fi…) con su BPM', () => {
    expect(feelFor('electronica', 'alegria')).toBe(GROOVES.house);
    expect(feelFor('electronica', 'euforia')).toBe(GROOVES.trance);
    expect(feelFor('electronica', 'ira')).toBe(GROOVES.techno);
    expect(feelFor('electronica', 'miedo')).toBe(GROOVES.halftime);
    expect(feelFor('electronica', 'tristeza')).toBe(GROOVES.lofi);
    expect(piece('alegria', 'electronica').tempo).toBe(124);
    expect(piece('euforia', 'electronica').tempo).toBe(138);
    expect(piece('tristeza', 'electronica').tempo).toBe(82);
    for (const g of Object.values(GROOVES)) for (const k of ['kick', 'snare', 'hat', 'open', 'bass']) expect(g[k] === '' || g[k].length === 16, k).toBe(true);
  });

  it('Electrónica: bombo en negras (four on the floor) en el house, caja en el 3 en el half-time', () => {
    const { score, tempo } = piece('alegria', 'electronica');
    const loud = score.timeline.filter((s) => s.level > 0.5);
    for (const s of loud) {
      const k = hits(score, 'ekick').filter((h) => h.t >= s.t - 1e-6 && h.t < s.t + s.dur - 1e-6).map((h) => Math.round(beatPos(h.t, score.timeline, tempo) * 100) / 100);
      for (const b of [0, 1, 2, 3]) expect(k).toContain(b);
    }
    const ht = piece('miedo', 'electronica');
    const sn = hits(ht.score, 'esnare').map((h) => beatPos(h.t, ht.score.timeline, ht.tempo)).filter((p) => p != null && Math.abs(p - Math.round(p)) < 1e-3).map(Math.round);
    expect(sn.filter((p) => p === 2).length / sn.length).toBeGreaterThan(0.6);
  });

  it('Electrónica: todo sintetizado de calidad (nada de General MIDI) y con sidechain', () => {
    const { score } = piece('euforia', 'electronica');
    const insts = new Set(notes(score).map((n) => n.inst));
    for (const i of insts) expect(MODERN_INSTRUMENTS, i).toContain(i);
    expect(notes(score, 'epad').every((n) => n.pump > 0)).toBe(true);
  });

  it('la orquesta conoce todos los instrumentos y golpes modernos', () => {
    for (const i of MODERN_INSTRUMENTS) expect(INSTRUMENTS).toContain(i);
    for (const p of MODERN_PERC) expect(PERCUSSION).toContain(p);
  });
});
