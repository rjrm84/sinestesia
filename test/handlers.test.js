import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { installGlobalHandlers } from '../src/robust/handlers.js';

/** `window` mínimo: un EventTarget. */
let win;
beforeEach(() => {
  win = new EventTarget();
  vi.stubGlobal('window', win);
  vi.stubGlobal('navigator', { onLine: true });
});
afterEach(() => vi.unstubAllGlobals());

const fire = (type, props) => win.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), props));

describe('manejadores globales de error', () => {
  it('un error inesperado muestra un aviso amable y no la traza', () => {
    const notify = vi.fn(); const log = vi.fn();
    installGlobalHandlers(notify, { log });
    fire('error', { error: new Error('x is not a function'), message: 'x is not a function', filename: 'https://app/index.js' });
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify.mock.calls[0][0]).toMatch(/sigue andando/);
    expect(notify.mock.calls[0][0]).not.toMatch(/not a function/);
    expect(notify.mock.calls[0][1]).toEqual({ kind: 'error' });
    expect(log).toHaveBeenCalled();
  });

  it('una promesa rechazada también, y se evita el error rojo del navegador', () => {
    const notify = vi.fn();
    installGlobalHandlers(notify, { log: () => {} });
    const ev = Object.assign(new Event('unhandledrejection', { cancelable: true }), { reason: new Error('falló') });
    win.dispatchEvent(ev);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(ev.defaultPrevented).toBe(true);
  });

  it('la clave de API no llega ni a la consola ni a la pantalla', () => {
    const notify = vi.fn(); const log = vi.fn();
    installGlobalHandlers(notify, { log });
    fire('error', { error: new Error('401 con sk-ant-api03-TOPSECRET'), message: 'x' });
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/TOPSECRET/);
    expect(JSON.stringify(notify.mock.calls)).not.toMatch(/TOPSECRET|sk-ant/);
  });

  it('ignora el ruido (ResizeObserver, cancelar el menú de compartir)', () => {
    const notify = vi.fn();
    installGlobalHandlers(notify, { log: () => {} });
    fire('error', { message: 'ResizeObserver loop completed with undelivered notifications.' });
    win.dispatchEvent(Object.assign(new Event('unhandledrejection', { cancelable: true }), { reason: Object.assign(new Error('Share canceled'), { name: 'AbortError' }) }));
    expect(notify).not.toHaveBeenCalled();
  });

  it('no inunda la pantalla: máximo 3 avisos seguidos', () => {
    const notify = vi.fn();
    installGlobalHandlers(notify, { log: () => {} });
    for (let i = 0; i < 10; i++) fire('error', { error: new Error(`e${i}`), message: `e${i}` });
    expect(notify).toHaveBeenCalledTimes(3);
  });

  it('sin conexión explica que lo cargado sigue andando', () => {
    vi.stubGlobal('navigator', { onLine: false });
    const notify = vi.fn();
    installGlobalHandlers(notify, { log: () => {} });
    fire('error', { error: new TypeError('Failed to fetch'), message: 'Failed to fetch' });
    expect(notify.mock.calls[0][0]).toMatch(/sin conexión/i);
  });

  it('la función devuelta desinstala los manejadores', () => {
    const notify = vi.fn();
    const off = installGlobalHandlers(notify, { log: () => {} });
    off();
    fire('error', { error: new Error('x'), message: 'x' });
    expect(notify).not.toHaveBeenCalled();
  });
});
