import { describe, it, expect } from 'vitest';
import { GENRES, GENRE_IDS, GENRE_RANGES, classifyGenre, GenreTracker, genreDirection } from '../src/audio/genre.js';
import { STYLE_NAMES } from '../src/paint/painter.js';
import { MOVEMENTS } from '../src/paint/scene.js';
import { plompRoughness, spectralFlatness, subBassRatio } from '../src/audio/features.js';

// Vectores típicos de cada género (no son el centro exacto de los rangos)
const TYPICAL = {
  kpop: { bpm: 124, onsetRate: 6, subBass: 0.42, centroid: 3000, flatness: 0.14, pulseClarity: 0.88, roughness: 0.35, dynRange: 8 },
  rock: { bpm: 132, onsetRate: 5, subBass: 0.4, centroid: 2500, flatness: 0.27, pulseClarity: 0.74, roughness: 0.62, dynRange: 11 },
  metal: { bpm: 180, onsetRate: 11, subBass: 0.42, centroid: 3800, flatness: 0.4, pulseClarity: 0.8, roughness: 0.88, dynRange: 8 },
  hiphop: { bpm: 140, onsetRate: 3.8, subBass: 0.66, centroid: 1600, flatness: 0.12, pulseClarity: 0.84, roughness: 0.3, dynRange: 9 }, // half-time
  reggaeton: { bpm: 95, onsetRate: 5.5, subBass: 0.6, centroid: 1900, flatness: 0.15, pulseClarity: 0.9, roughness: 0.36, dynRange: 7.5 },
  electronica: { bpm: 128, onsetRate: 7, subBass: 0.58, centroid: 3300, flatness: 0.2, pulseClarity: 0.95, roughness: 0.47, dynRange: 6.5 },
  jazz: { bpm: 150, onsetRate: 5.5, subBass: 0.33, centroid: 2100, flatness: 0.1, pulseClarity: 0.48, roughness: 0.35, dynRange: 19, swing: 1.7 },
  clasica: { bpm: 90, onsetRate: 3, subBass: 0.28, centroid: 1700, flatness: 0.07, pulseClarity: 0.4, roughness: 0.2, dynRange: 26 },
  lofi: { bpm: 80, onsetRate: 3, subBass: 0.52, centroid: 1300, flatness: 0.2, pulseClarity: 0.68, roughness: 0.36, dynRange: 11, swing: 1.3 },
  folk: { bpm: 100, onsetRate: 4, subBass: 0.3, centroid: 1800, flatness: 0.11, pulseClarity: 0.68, roughness: 0.26, dynRange: 15 },
};

/** Generador pseudoaleatorio con semilla (pruebas reproducibles). */
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

describe('GENRES (contrato)', () => {
  it('tiene los diez géneros con todos sus campos', () => {
    expect(GENRE_IDS).toEqual(['kpop', 'rock', 'metal', 'hiphop', 'reggaeton', 'electronica', 'jazz', 'clasica', 'lofi', 'folk']);
    for (const id of GENRE_IDS) {
      const g = GENRES[id];
      expect(g.id).toBe(id);
      expect(typeof g.label).toBe('string');
      expect(g.emoji.length).toBeGreaterThan(0);
      expect(g.palette).toHaveLength(5);
      g.palette.forEach((c) => expect(c).toMatch(/^#[0-9a-f]{6}$/i));
      expect(['facetas', 'kiki', 'espinas', 'bloques', 'bouba', 'chladni', 'rulos', 'veladuras', 'grano', 'vetas']).toContain(g.shapes);
      for (const k of ['speed', 'length', 'jitter', 'pulse']) expect(g.brush[k]).toBeGreaterThan(0);
      expect(g.why.length).toBeGreaterThan(20);
    }
  });

  it('cada género apunta al movimiento musical y pictórico acordado', () => {
    const music = { kpop: 'kpop', rock: 'rock', metal: 'metal', hiphop: 'hiphop', reggaeton: 'reggaeton', electronica: 'electronica', jazz: 'jazz', clasica: 'romanticismo', lofi: 'lofi', folk: 'folk' };
    const paint = { kpop: 'popart', rock: 'expresionismo', metal: 'expresionismo', hiphop: 'popart', reggaeton: 'postimpresionismo', electronica: 'abstracto', jazz: 'cubismo', clasica: 'romanticismo', lofi: 'impresionismo', folk: 'postimpresionismo' };
    for (const id of GENRE_IDS) {
      expect(GENRES[id].music).toBe(music[id]);
      expect(GENRES[id].paint).toBe(paint[id]);
    }
  });
});

describe('classifyGenre', () => {
  it('clasifica los vectores típicos (al menos 8 de 10)', () => {
    let ok = 0;
    for (const [id, f] of Object.entries(TYPICAL)) if (classifyGenre(f).id === id) ok++;
    expect(ok).toBeGreaterThanOrEqual(8);
  });

  it('el centro de cada rango se clasifica como su género', () => {
    for (const id of GENRE_IDS) {
      const f = {};
      for (const [k, [a, b]] of Object.entries(GENRE_RANGES[id])) if (k !== 'tempoAlt') f[k] = (a + b) / 2;
      expect(classifyGenre(f).id).toBe(id);
    }
  });

  it('aguanta ruido en los rasgos (≥ 70 % con ±12 % de perturbación)', () => {
    const r = rng(42);
    let ok = 0, n = 0;
    for (let rep = 0; rep < 20; rep++) {
      for (const [id, f] of Object.entries(TYPICAL)) {
        const g = {};
        for (const [k, v] of Object.entries(f)) g[k] = k === 'swing' ? v : v * (1 + (r() - 0.5) * 0.24);
        if (classifyGenre(g).id === id) ok++;
        n++;
      }
    }
    expect(ok / n).toBeGreaterThanOrEqual(0.7);
  });

  it('desambigua el tempo doble o mitad', () => {
    expect(classifyGenre({ ...TYPICAL.hiphop, bpm: 75 }).id).toBe('hiphop');
    expect(classifyGenre({ ...TYPICAL.electronica, bpm: 64 }).id).toBe('electronica');
  });

  it('devuelve id, label, confianza 0..1 y puntajes de todos los géneros', () => {
    const r = classifyGenre(TYPICAL.reggaeton);
    expect(r).toMatchObject({ id: 'reggaeton', label: 'Reguetón' });
    expect(r.confidence).toBeGreaterThan(0.5);
    expect(r.confidence).toBeLessThanOrEqual(1);
    expect(Object.keys(r.scores).sort()).toEqual([...GENRE_IDS].sort());
  });

  it('acepta bass y tempo como alias y no falla sin datos', () => {
    const { subBass, bpm, ...rest } = TYPICAL.metal;
    expect(classifyGenre({ ...rest, bass: subBass, tempo: bpm }).id).toBe('metal');
    const empty = classifyGenre({});
    expect(GENRE_IDS).toContain(empty.id);
    expect(empty.confidence).toBe(0);
    expect(GENRE_IDS).toContain(classifyGenre({ bpm: null, onsetRate: NaN, dynRange: null }).id);
  });
});

describe('GenreTracker (EMA + histéresis)', () => {
  const feed = (t, f, secs, dt = 1 / 60) => {
    const out = [];
    for (let s = 0; s < secs; s += dt) out.push(t.update({ ...f, energy: 0.6, db: -20 }, dt));
    return out;
  };

  it('decide tras el calentamiento y avisa con changed una sola vez', () => {
    const t = new GenreTracker();
    const r = feed(t, TYPICAL.reggaeton, 6);
    expect(r[0].id).toBeNull();
    expect(r.filter((x) => x.changed)).toHaveLength(1);
    expect(r.at(-1)).toMatchObject({ id: 'reggaeton', changed: false });
    expect(r.at(-1).confidence).toBeGreaterThan(0.3);
  });

  it('no salta por un destello breve de otro género', () => {
    const t = new GenreTracker();
    feed(t, TYPICAL.clasica, 10);
    const blip = feed(t, TYPICAL.metal, 1.5);
    expect(blip.some((x) => x.changed)).toBe(false);
    expect(t.update({ ...TYPICAL.clasica, energy: 0.5 }, 1 / 60).id).toBe('clasica');
  });

  it('cambia cuando el nuevo género se sostiene, y respeta la permanencia mínima de 4 s', () => {
    const t = new GenreTracker();
    feed(t, TYPICAL.clasica, 10);
    let steps = 0, r;
    do { r = t.update({ ...TYPICAL.metal, energy: 0.6 }, 1 / 60); steps++; } while (!r.changed && steps < 60 * 20);
    expect(r).toMatchObject({ id: 'metal', changed: true });
    expect(steps / 60).toBeGreaterThan(1.5); // no fue instantáneo
    // inmediatamente después del cambio, volver a clásica no cambia antes de 4 s
    const back = feed(t, TYPICAL.clasica, 3.9);
    expect(back.some((x) => x.changed)).toBe(false);
    expect(feed(t, TYPICAL.clasica, 10).some((x) => x.changed && x.id === 'clasica')).toBe(true);
  });

  it('el silencio no mueve los puntajes', () => {
    const t = new GenreTracker();
    feed(t, TYPICAL.jazz, 6);
    for (let k = 0; k < 600; k++) t.update({ ...TYPICAL.metal, energy: 0.01, db: -80 }, 1 / 60);
    expect(t.update({ ...TYPICAL.metal, energy: 0.01, db: -80 }, 1 / 60).id).toBe('jazz');
  });

  it('el resultado es igual a 60 Hz que a 120 Hz', () => {
    const a = new GenreTracker(), b = new GenreTracker();
    feed(a, TYPICAL.folk, 6, 1 / 60);
    feed(b, TYPICAL.folk, 6, 1 / 120);
    const ra = a.update({ ...TYPICAL.folk, energy: 0.5 }, 0), rb = b.update({ ...TYPICAL.folk, energy: 0.5 }, 0);
    expect(ra.id).toBe(rb.id);
    expect(ra.confidence).toBeCloseTo(rb.confidence, 2);
  });
});

describe('genreDirection', () => {
  it('devuelve una dirección de arte válida para el pintor', () => {
    for (const id of GENRE_IDS) {
      const d = genreDirection(id);
      expect(STYLE_NAMES).toContain(d.movement);
      expect(MOVEMENTS).toContain(d.movement);
      expect(STYLE_NAMES).toContain(d.style);
      expect(d.movement).toBe(GENRES[id].paint);
      expect(d.palette).toEqual(GENRES[id].palette);
      expect(d.turbulence).toBeGreaterThan(0);
      expect(d.turbulence).toBeLessThanOrEqual(1);
      expect(d.elements.length).toBeGreaterThan(0);
      expect(d.title).toContain(GENRES[id].label);
      expect(d.captions.length).toBeGreaterThanOrEqual(3);
      d.captions.forEach((c) => { expect(c.at).toBeGreaterThanOrEqual(0); expect(c.at).toBeLessThan(1); expect(c.text.length).toBeGreaterThan(0); });
    }
  });
});

describe('rasgos espectrales nuevos', () => {
  it('Plomp–Levelt: dos tonos a ~¼ de banda crítica son ásperos; una octava, no', () => {
    expect(plompRoughness([440, 466], [1, 1])).toBeGreaterThan(0.4);
    expect(plompRoughness([440, 880], [1, 1])).toBeLessThan(0.05);
    expect(plompRoughness([440], [1])).toBe(0);
  });

  it('planitud: el ruido es plano y un tono no', () => {
    const N = 2048, sr = 44100;
    const r = rng(7);
    const noise = Float32Array.from({ length: N / 2 }, () => 0.5 + r());
    const tone = new Float32Array(N / 2); tone[20] = 1;
    expect(spectralFlatness(noise, sr, N)).toBeGreaterThan(0.8);
    expect(spectralFlatness(tone, sr, N)).toBeLessThan(0.05);
  });

  it('subgrave: energía bajo 120 Hz sobre el total', () => {
    const N = 2048, sr = 44100, mag = new Float32Array(N / 2);
    mag[3] = 1; // ≈ 65 Hz
    mag[100] = 1; // ≈ 2150 Hz
    expect(subBassRatio(mag, sr, N)).toBeCloseTo(0.5, 2);
  });
});
