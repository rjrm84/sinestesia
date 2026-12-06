import { describe, it, expect, beforeEach, vi } from 'vitest';
import { API_BASE, apiEnabled, health, proActive, license, apiUrl } from '../src/api.js';

const store = new Map();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  });
});

describe('cliente del servidor (sin VITE_API_BASE)', () => {
  it('queda inactivo y la app sigue como siempre', async () => {
    expect(API_BASE).toBe('');
    expect(apiEnabled()).toBe(false);
    expect(await health()).toMatchObject({ ai: false, pro: false, gallery: false });
    expect(await proActive()).toBe(false);
    expect(apiUrl('/api/img/g/1.jpg')).toBe('/api/img/g/1.jpg');
  });
});

describe('licencia Pro en el dispositivo', () => {
  it('solo guarda licencias con el formato emitido por el servidor', () => {
    license.set('no-es-una-licencia');
    expect(license.get()).toBe('');
    license.set('ab'.repeat(24));
    expect(license.get()).toBe('ab'.repeat(24));
    license.clear();
    expect(license.get()).toBe('');
  });
  it('ignora valores manipulados guardados a mano', () => {
    store.set('sinestesia.license', '<script>');
    expect(license.get()).toBe('');
  });
});
