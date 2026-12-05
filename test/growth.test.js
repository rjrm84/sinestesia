import { describe, it, expect, beforeEach, vi } from 'vitest';
import { slug, readChallenge, challengeUrl, dailyChallenge, tabForMode, shareLink, gallery } from '../src/growth.js';
import { EMOTION_IDS } from '../src/compose/emotion.js';
import { MOVEMENT_IDS } from '../src/compose/movements.js';
import { PAINTINGS } from '../src/library/paintings.js';

beforeEach(() => {
  vi.stubGlobal('location', { origin: 'https://ejemplo.test', pathname: '/sinestesia/', search: '' });
});

describe('retos por enlace', () => {
  it('slug quita tildes y signos', () => {
    expect(slug('La noche estrellada')).toBe('la-noche-estrellada');
    expect(slug('Impresión, sol naciente')).toBe('impresion-sol-naciente');
    expect(slug('  ¡Hola!  ')).toBe('hola');
  });

  it('lee un reto completo y acota los números', () => {
    const c = readChallenge('?modo=emocion&emocion=miedo&epoca=barroco&intensidad=7&duracion=1&formato=v&de=Raúl');
    expect(c).toMatchObject({ mode: 'emocion', emotion: 'miedo', movement: 'barroco', intensity: 1, seconds: 10, format: 'v', from: 'Raúl' });
  });

  it('sin modo válido no hay reto', () => {
    expect(readChallenge('')).toBeNull();
    expect(readChallenge('?modo=hackear')).toBeNull();
    expect(readChallenge('?emocion=miedo')).toBeNull();
  });

  it('ignora formato inválido y limpia el nombre', () => {
    const c = readChallenge('?modo=vivo&formato=zz&de=%3Cscript%3E');
    expect(c.format).toBeUndefined();
    expect(c.from).toBe('script');
  });

  it('challengeUrl y readChallenge son inversas', () => {
    const c = { mode: 'cuadro', art: 'el-grito', movement: 'expresionismo', format: 's', from: 'Ana' };
    const url = challengeUrl(c);
    expect(url.startsWith('https://ejemplo.test/sinestesia/?')).toBe(true);
    expect(readChallenge(new URL(url).search)).toMatchObject(c);
  });

  it('tabForMode mapea los cuatro modos', () => {
    expect(tabForMode('emocion')).toBe('tab-emotion');
    expect(tabForMode('musica')).toBe('tab-music');
    expect(tabForMode('cuadro')).toBe('tab-paint');
    expect(tabForMode('vivo')).toBe('tab-live');
  });

  it('el reto del día es estable el mismo día y siempre válido', () => {
    const deps = { EMOTION_IDS, MOVEMENT_IDS, PAINTINGS };
    const d = new Date(2026, 11, 5);
    expect(dailyChallenge(deps, d)).toEqual(dailyChallenge(deps, new Date(2026, 11, 5, 23, 59)));
    for (let i = 0; i < 60; i++) {
      const c = dailyChallenge(deps, new Date(2026, 0, 1 + i));
      expect(['emocion', 'cuadro']).toContain(c.mode);
      if (c.mode === 'emocion') { expect(EMOTION_IDS).toContain(c.emotion); expect(MOVEMENT_IDS).toContain(c.movement); }
      else expect(PAINTINGS.map((p) => slug(p.title))).toContain(c.art);
    }
  });
});

describe('compartir y galería (con almacenamiento que falla)', () => {
  it('shareLink copia al portapapeles si no hay hoja nativa, y avisa si falla', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockResolvedValue() } });
    expect(await shareLink({ url: 'https://x.test' })).toBe('copied');
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('no')) } });
    expect(await shareLink({ url: 'https://x.test' })).toBe('failed');
    vi.stubGlobal('navigator', { share: vi.fn().mockRejectedValue(Object.assign(new Error('x'), { name: 'AbortError' })) });
    expect(await shareLink({ url: 'https://x.test' })).toBe('cancelled');
  });

  it('gallery.list tolera JSON roto y modo privado', () => {
    vi.stubGlobal('localStorage', { getItem: () => '{roto', setItem: () => {} });
    expect(gallery.list()).toEqual([]);
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('bloqueado'); }, setItem: () => { throw new Error('bloqueado'); } });
    expect(gallery.list()).toEqual([]);
    expect(() => gallery.remove('x')).not.toThrow();
  });
});
