import { describe, it, expect } from 'vitest';
import { monthlyFromDaily, typicalClimate, readMonth, seasonOf } from '../src/compose/climate.js';
import { PRESETS, breathAt, BREATH, droneChord, bowlPartials, droneOf, solfeggioPreset, SOLFEGGIO_HZ } from '../src/audio/meditation.js';
import { EMOTIONS } from '../src/compose/emotion.js';
import { MOVEMENTS } from '../src/compose/movements.js';
import { chladniMode } from '../src/paint/figures.js';

describe('el clima suena', () => {
  it('promedia por mes los datos diarios de Open-Meteo', () => {
    const daily = { time: ['2024-01-01', '2024-01-02', '2024-07-01'], temperature_2m_max: [10, 12, 30], temperature_2m_min: [0, 2, 20],
      precipitation_sum: [5, 0, 0], wind_speed_10m_max: [20, 30, 10], sunshine_duration: [3600 * 2, 3600 * 4, 3600 * 12], daylight_duration: [3600 * 9, 3600 * 9, 3600 * 15] };
    const m = monthlyFromDaily(daily);
    expect(m).toHaveLength(12);
    expect(m[0].tmax).toBe(11);
    expect(m[0].tmean).toBe(6);
    expect(m[0].wetDays).toBe(0.5);
    expect(m[0].sun).toBe(3);
    expect(m[6].tmean).toBe(25);
    expect(m[3].days).toBe(0);
  });

  it('las estaciones se invierten en el hemisferio sur y el trópico tiene lluvias y seca', () => {
    expect(seasonOf(0, 40)).toBe('invierno');
    expect(seasonOf(0, -34)).toBe('verano');
    expect(seasonOf(6, -34)).toBe('invierno');
    expect(seasonOf(6, 10, 8)).toBe('lluvias');
  });

  it('un año templado da emociones, épocas y eventos válidos, y el verano suena distinto del invierno', () => {
    const year = typicalClimate(40).map((c) => readMonth(c, { lat: 40, city: 'Madrid' }));
    for (const r of year) {
      expect(EMOTIONS[r.emotion], r.emotion).toBeTruthy();
      expect(MOVEMENTS[r.movement], r.movement).toBeTruthy();
      expect(r.seconds).toBeGreaterThanOrEqual(20);
      expect(r.seconds).toBeLessThanOrEqual(35);
      expect(r.text).toMatch(/°C/);
    }
    expect(year[6].emotion).not.toBe(year[0].emotion);
    expect(year[6].movement).not.toBe(year[0].movement);
    expect(year[6].seconds).toBeGreaterThan(year[0].seconds); // días más largos, pieza más larga
  });

  it('lluvia, viento, nieve y temporal se oyen', () => {
    const base = { month: 0, tmax: 0, tmin: -6, tmean: -3, rain: 7, wetDays: 0.6, wind: 35, sun: 2, daylight: 9 };
    const r = readMonth(base, { lat: 50 });
    const kinds = r.fx.map((f) => f.kind);
    expect(kinds).toEqual(expect.arrayContaining(['drops', 'wind', 'grains', 'impact']));
    expect(r.emotion).toBe('miedo');
    const sunny = readMonth({ month: 6, tmax: 34, tmin: 22, tmean: 28, rain: 0, wetDays: 0, wind: 12, sun: 12, daylight: 15 }, { lat: 37 });
    expect(sunny.emotion).toBe('euforia');
    expect(sunny.movement).toBe('reggaeton');
    expect(sunny.fx.map((f) => f.kind)).toContain('bell');
  });
});

describe('meditación', () => {
  it('respiración resonante: unas 6 por minuto, inhala y exhala en orden', () => {
    expect(60 / BREATH.period).toBeCloseTo(6, 0);
    expect(breathAt(0).phase).toBe('inhala');
    expect(breathAt(0).k).toBeCloseTo(0, 5);
    expect(breathAt(BREATH.inhale + 0.2).phase).toBe('retén');
    expect(breathAt(BREATH.period - 0.01).phase).toBe('exhala');
    expect(breathAt(BREATH.period * 3 + 1).phase).toBe('inhala');
  });

  it('cada preset es honesto y afinado: dice qué es, qué está comprobado y su acorde va en proporciones justas', () => {
    for (const p of [...PRESETS, ...SOLFEGGIO_HZ.map(solfeggioPreset)]) {
      expect(p.what.length, p.id).toBeGreaterThan(20);
      expect(p.science.length, p.id).toBeGreaterThan(20);
      const ch = droneChord(p);
      const f = droneOf(p.hz);
      expect(f).toBeGreaterThanOrEqual(110);
      expect(f).toBeLessThanOrEqual(260);
      for (const x of ch) expect([0.5, 1, 1.25, 1.5, 2]).toContain(Math.round((x / f) * 1000) / 1000);
      expect(chladniMode(f)).toHaveLength(2);
    }
    expect(PRESETS.map((p) => p.id)).toEqual(expect.arrayContaining(['432', '528', '963', 'akasha', 'tierra']));
  });

  it('los cuencos tienen parciales inarmónicos (no múltiplos enteros)', () => {
    const ps = bowlPartials(200);
    expect(ps[0].f).toBe(200);
    for (const p of ps.slice(1)) expect(Math.abs(p.f / 200 - Math.round(p.f / 200))).toBeGreaterThan(0.1);
  });
});
