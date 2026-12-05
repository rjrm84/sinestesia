import { describe, it, expect, beforeEach, vi } from 'vitest';

function fakeStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
}

let claude;
let local, session;
beforeEach(async () => {
  local = fakeStorage(); session = fakeStorage();
  vi.stubGlobal('localStorage', local);
  vi.stubGlobal('sessionStorage', session);
  claude = await import('../src/ai/claude.js');
});

describe('clave de IA opcional (guardada solo en el dispositivo)', () => {
  it('sin clave la app anda: hasKey es false y no se guarda nada', () => {
    expect(claude.settings.hasKey).toBe(false);
    expect(claude.settings.apiKey).toBe('');
    expect(local._m.size + session._m.size).toBe(0);
  });

  it('por defecto la clave vive solo en la pestaña (sessionStorage)', () => {
    claude.settings.setApiKey('  sk-ant-test-123  ', false);
    expect(claude.settings.apiKey).toBe('sk-ant-test-123');
    expect(claude.settings.remember).toBe(false);
    expect(local._m.size).toBe(0);
    expect(session._m.size).toBe(1);
  });

  it('«Recordar» la pasa a localStorage y borra la de la sesión', () => {
    claude.settings.setApiKey('sk-ant-test-123', true);
    expect(claude.settings.remember).toBe(true);
    expect(local._m.size).toBe(1);
    expect(session._m.size).toBe(0);
  });

  it('borrar la clave la quita de los dos lados', () => {
    claude.settings.setApiKey('sk-ant-test-123', true);
    claude.settings.setApiKey('', false);
    expect(claude.settings.hasKey).toBe(false);
    expect(local._m.size + session._m.size).toBe(0);
  });

  it('con el almacenamiento bloqueado (modo privado) no explota', () => {
    const boom = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, removeItem: () => { throw new Error('x'); } };
    vi.stubGlobal('localStorage', boom);
    vi.stubGlobal('sessionStorage', boom);
    expect(() => claude.settings.setApiKey('sk-ant-x', true)).not.toThrow();
    expect(claude.settings.hasKey).toBe(false);
    expect(claude.settings.model).toBe(claude.MODELS[0][0]);
  });

  it('describeError nunca deja ver la clave', () => {
    const msg = claude.describeError(new Error('request failed for key sk-ant-api03-SECRET_abc-123'));
    expect(msg).not.toMatch(/SECRET/);
    expect(msg).toContain('sk-ant-…');
  });

  it('describeError traduce errores de decodificación de audio', () => {
    expect(claude.describeError(Object.assign(new Error('x'), { name: 'EncodingError' }))).toMatch(/MP3, WAV u OGG/);
  });

  it('el código de la app nunca escribe la clave en consola', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('../src/ai/claude.js', import.meta.url), 'utf8');
    expect(src).not.toMatch(/console\.\w+\([^)]*apiKey/);
  });
});
