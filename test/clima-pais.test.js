import { describe, it, expect } from 'vitest';
import { typicalClimate, readMonth } from '../src/compose/climate.js';

describe('el clima suena a hoy y al lugar', () => {
  it('Oslo en invierno: género actual y violín nórdico con bordón', async () => {
    const { regionFlavor } = await import('../src/compose/climate.js');
    const r = readMonth({ month: 0, tmax: -1, tmin: -7, tmean: -4, rain: 1.5, wetDays: 0.4, wind: 12, sun: 1, daylight: 6.5 }, { lat: 59.9, city: 'Oslo', countryCode: 'NO' });
    expect(['electronica', 'lofi']).toContain(r.movement);
    expect(r.lead).toBe('violin');
    expect(r.fx.some((f) => f.kind === 'drone')).toBe(true);
    expect(r.text).toMatch(/nórdico/);
    expect(regionFlavor('jp').lead).toBe('koto');
    expect(regionFlavor('ZZ')).toBeNull();
  });
  it('ninguna estación suena a época antigua', () => {
    const old = ['medieval', 'gotico', 'renacimiento', 'barroco', 'neoclasicismo', 'romanticismo', 'impresionismo'];
    for (const lat of [60, 40, -35, 5]) for (const c of typicalClimate(lat)) expect(old).not.toContain(readMonth(c, { lat }).movement);
  });
});
