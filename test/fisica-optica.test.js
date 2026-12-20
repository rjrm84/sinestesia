import { describe, it, expect } from 'vitest';
import { hzToNm, midiToNm, nmToMidi, nmToRgb, midiToRgb, spectrumToRgb, thinFilmRgb, lissajous, cauchy, prismDeviation, interference, dominantNm, octavesToLight } from '../src/paint/optics.js';
import { physChromaColor } from '../src/paint/physics-layer.js';
import { scoreForPainting, addLight } from '../src/compose/tour.js';

describe('sonido → luz (f·2ⁿ = c/λ)', () => {
  it('La4 = 440 Hz sube 40 octavas y es luz naranja-roja de ~620 nm', () => {
    expect(octavesToLight(440)).toBe(40);
    expect(hzToNm(440)).toBeCloseTo(619.7, 0);
    const [r, g, b] = midiToRgb(69);
    expect(r).toBeGreaterThan(g); expect(g).toBeGreaterThanOrEqual(b);
  });
  it('cada nota cae en el visible (una octava exacta) y subir una octava no cambia el color', () => {
    for (let m = 21; m <= 108; m++) { const nm = midiToNm(m); expect(nm).toBeGreaterThan(389); expect(nm).toBeLessThanOrEqual(781); }
    expect(midiToNm(57)).toBeCloseTo(midiToNm(69), 6);
    // más agudo dentro de la octava = λ más corta (del rojo al violeta)
    expect(midiToNm(70)).toBeLessThan(midiToNm(69));
  });
  it('la inversa vuelve a la misma nota (misma clase de altura, en la octava Fa4–Fa5)', () => {
    for (const m of [60, 64, 67, 71, 69]) {
      const back = Math.round(nmToMidi(midiToNm(m)));
      expect(((back - m) % 12 + 12) % 12).toBe(0);
      expect(back).toBeGreaterThanOrEqual(65); expect(back).toBeLessThan(78);
    }
    expect(Math.round(nmToMidi(midiToNm(69)))).toBe(69);
  });
  it('colores espectrales: 450 azul, 530 verde, 610 rojo', () => {
    const [r1, , b1] = nmToRgb(450); expect(b1).toBeGreaterThan(r1);
    const [r2, g2] = nmToRgb(530); expect(g2).toBeGreaterThan(r2);
    const [r3, g3, b3] = nmToRgb(610); expect(r3).toBeGreaterThan(g3); expect(r3).toBeGreaterThan(b3);
  });
  it('un seno da un color saturado; el ruido blanco, casi gris', () => {
    const N = 2048, bin = 44100 / 4096;
    const pure = new Float32Array(N); pure[Math.round(440 / bin)] = 1;
    const c1 = spectrumToRgb(pure, bin);
    const noise = new Float32Array(N).fill(1);
    const c2 = spectrumToRgb(noise, bin);
    const spread = (c) => Math.max(...c) - Math.min(...c);
    expect(spread(c1)).toBeGreaterThan(spread(c2));
  });
  it('acorde: suma de luces', () => {
    const ch = new Array(12).fill(0); ch[0] = 1; ch[4] = 1; ch[7] = 1;
    expect(physChromaColor(ch).every((v) => v >= 0 && v <= 255)).toBe(true);
  });
});

describe('ondas y óptica', () => {
  it('Lissajous: la quinta 3:2 es más consonante que la segunda menor 16:15 y la curva se cierra', () => {
    const q = lissajous(7), m2 = lissajous(1);
    expect([q.p, q.q]).toEqual([3, 2]);
    expect(q.consonance).toBeGreaterThan(m2.consonance);
    const a = q.pts[0], b = q.pts.at(-1);
    expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(1e-9);
  });
  it('prisma: el violeta se desvía más que el rojo (dispersión normal, Cauchy)', () => {
    expect(cauchy(400)).toBeGreaterThan(cauchy(700));
    expect(prismDeviation(400)).toBeGreaterThan(prismDeviation(700));
  });
  it('película delgada: el color cambia con el espesor', () => {
    expect(thinFilmRgb(300)).not.toEqual(thinFilmRgb(500));
  });
  it('interferencia: dos fuentes en fase refuerzan en la mediatriz', () => {
    const I = interference([{ x: 10, y: 10, lambda: 4 }, { x: 30, y: 10, lambda: 4 }], 41, 21, 0);
    expect(I[10 * 41 + 20]).toBeGreaterThan(0.5);
    expect(Math.max(...I)).toBeCloseTo(1, 5);
  });
});

describe('luz → sonido (el cuadro)', () => {
  it('longitud de onda dominante de colores', () => {
    expect(dominantNm([255, 0, 0]).nm).toBeGreaterThan(600);
    expect(dominantNm([0, 0, 255]).nm).toBeLessThan(480);
    const g = dominantNm([40, 200, 60]); expect(g.nm).toBeGreaterThan(500); expect(g.nm).toBeLessThan(570);
    expect(dominantNm([128, 128, 128]).purity).toBe(0);
    expect(dominantNm([200, 0, 200]).purple).toBe(true);
  });
  it('el estilo «luz» suma la nota de cada escena y el cuadro como espectrograma', () => {
    const comp = {
      title: 'Luz', heuristic: true, key: 'Do mayor', mode: 'major', tempo: 70, movement: 'romanticismo', style: 'luz',
      scenes: [0, 1, 2].map((k) => ({ name: `${k}`, description: 'x', bbox: { x: 0, y: 0, w: 0.5, h: 0.5 }, emotion: 'calma', intensity: 0.5, beats: 16 })),
    };
    const grid = Array.from({ length: 12 }, (_, r) => Array.from({ length: 32 }, (_, c) => ((r + c) % 5) / 5));
    const { score } = scoreForPainting(comp, { grid, colors: [[220, 40, 30], [30, 160, 60], [40, 60, 220]] });
    const fx = score.events.find((e) => e.kind === 'luz');
    expect(fx.grid).toHaveLength(12);
    expect(score.light).toHaveLength(3);
    // rojo → nota más grave que azul (λ larga = frecuencia baja), y todas en Do mayor
    expect(score.light[0].midi).toBeLessThan(score.light[2].midi);
    for (const l of score.light) expect([0, 2, 4, 5, 7, 9, 11]).toContain(((l.midi % 12) + 12) % 12);
    expect(typeof addLight).toBe('function');
  });
});
