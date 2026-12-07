// Requisitos de Google Play para la TWA: detección de la app de Play, venta de Pro y accesos directos.
import { describe, it, expect } from 'vitest';
import { detectPlatform, canSellOn, withoutUpsell, platform, isTWA, canSellDigitalGoods } from '../src/platform.js';
import { bareMode } from '../src/growth.js';

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const DESKTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

describe('detectPlatform (TWA de Google Play)', () => {
  it('referrer android-app:// → twa, aunque no haya parámetro ni modo app', () => {
    expect(detectPlatform({ referrer: 'android-app://io.github.rjrm84.sinestesia/', ua: ANDROID }).platform).toBe('twa');
  });

  it('?source=twa en Android y en modo standalone → twa, y limpia solo ese parámetro', () => {
    const r = detectPlatform({ search: '?source=twa', ua: ANDROID, standalone: true });
    expect(r.platform).toBe('twa');
    expect(r.search).toBe('');
    const r2 = detectPlatform({ search: '?modo=vivo&source=twa', ua: ANDROID, standalone: true });
    expect(r2).toEqual({ platform: 'twa', search: '?modo=vivo' });
  });

  it('?source=twa en un navegador normal (sin modo app) no es TWA', () => {
    expect(detectPlatform({ search: '?source=twa', ua: ANDROID, standalone: false }).platform).toBe('browser');
  });

  it('?source=twa fuera de Android no es TWA (aunque sea PWA instalada)', () => {
    expect(detectPlatform({ search: '?source=twa', ua: DESKTOP, standalone: true }).platform).toBe('pwa');
  });

  it('recuerda la TWA en la misma pestaña (sessionStorage) aunque ya no haya referrer ni parámetro', () => {
    expect(detectPlatform({ stored: 'twa' }).platform).toBe('twa');
  });

  it('sin señales: browser; instalada: pwa; sin ?source no toca la URL', () => {
    expect(detectPlatform({ ua: ANDROID })).toEqual({ platform: 'browser', search: null });
    expect(detectPlatform({ ua: ANDROID, standalone: true, search: '?modo=cuadro' })).toEqual({ platform: 'pwa', search: null });
    expect(detectPlatform().platform).toBe('browser');
  });

  it('?source con otro valor no cuenta ni se borra', () => {
    expect(detectPlatform({ search: '?source=web', ua: ANDROID, standalone: true })).toEqual({ platform: 'pwa', search: null });
  });
});

describe('canSellDigitalGoods', () => {
  it('no se vende Pro con Stripe en la app de Play; sí en web y PWA', () => {
    expect(canSellOn('twa')).toBe(false);
    expect(canSellOn('pwa')).toBe(true);
    expect(canSellOn('browser')).toBe(true);
  });

  it('en Node (sin window) la plataforma es browser y se puede vender', () => {
    expect(platform()).toBe('browser');
    expect(isTWA()).toBe(false);
    expect(canSellDigitalGoods()).toBe(true);
  });
});

describe('withoutUpsell', () => {
  it('quita la invitación a comprar Pro de los mensajes del servidor', () => {
    expect(withoutUpsell('Usaste tus 5 interpretaciones gratis de hoy. Con Pro tienes muchas más, o vuelve mañana.'))
      .toBe('Usaste tus 5 interpretaciones gratis de hoy. Vuelve mañana.');
    expect(withoutUpsell('Hazte Pro: sin marca de agua. Listo.')).not.toMatch(/Pro/);
  });
  it('deja intactos los mensajes sin venta', () => {
    expect(withoutUpsell('Llegaste al límite diario. Vuelve mañana.')).toBe('Llegaste al límite diario. Vuelve mañana.');
  });
});

describe('accesos directos ?modo=', () => {
  it('?modo= solo (con o sin source=twa) es un acceso directo', () => {
    for (const m of ['emocion', 'musica', 'cuadro', 'vivo']) expect(bareMode(`?modo=${m}`)).toBe(m);
    expect(bareMode('?modo=vivo&source=twa')).toBe('vivo');
  });
  it('un reto con más parámetros, o un modo desconocido, no lo es', () => {
    expect(bareMode('?modo=emocion&emocion=tristeza')).toBeNull();
    expect(bareMode('?modo=vivo&de=Ana')).toBeNull();
    expect(bareMode('?modo=otro')).toBeNull();
    expect(bareMode('')).toBeNull();
  });
});
