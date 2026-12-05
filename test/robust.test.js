import { describe, it, expect, vi } from 'vitest';
import { redact, micErrorMessage, friendlyError, shouldIgnoreError, makeLimiter } from '../src/robust/messages.js';
import { VIDEO_TYPES, pickVideoType, extOfMime, canRecordVideo } from '../src/robust/formats.js';

describe('mensajes amables', () => {
  it('redact tapa cualquier clave de Anthropic', () => {
    expect(redact('falló con sk-ant-api03-AbC_123-xyz en la llamada')).toBe('falló con sk-ant-… en la llamada');
    expect(redact(undefined)).toBe('');
    expect(redact('sin claves')).toBe('sin claves');
  });

  it('micrófono: permiso denegado explica qué hacer', () => {
    const m = micErrorMessage({ name: 'NotAllowedError' });
    expect(m).toMatch(/permiso/);
    expect(m).toMatch(/candado/);
    expect(m).toMatch(/otros modos/);
    expect(micErrorMessage({ name: 'SecurityError' })).toMatch(/permiso/);
  });

  it('micrófono: sin dispositivo, ocupado, desconocido', () => {
    expect(micErrorMessage({ name: 'NotFoundError' })).toMatch(/ningún micrófono/);
    expect(micErrorMessage({ name: 'NotReadableError' })).toMatch(/otra aplicación/);
    expect(micErrorMessage(new Error('boom sk-ant-secreta'))).toBe('boom sk-ant-…');
    expect(micErrorMessage(null)).toBe('error desconocido');
  });

  it('friendlyError no muestra tecnicismos ni claves', () => {
    expect(friendlyError(Object.assign(new Error('x'), { name: 'EncodingError' }))).toMatch(/MP3, WAV u OGG/);
    expect(friendlyError(new Error('Unable to decode audio data'))).toMatch(/audio/);
    expect(friendlyError(Object.assign(new Error('x'), { name: 'QuotaExceededError' }))).toMatch(/espacio/);
    expect(friendlyError(new TypeError('Failed to fetch'), { online: false })).toMatch(/sin conexión/i);
    expect(friendlyError(new TypeError('Failed to fetch'), { online: true })).toMatch(/descargar/);
    const generic = friendlyError(new Error('TypeError: x is undefined sk-ant-zzz'));
    expect(generic).not.toMatch(/undefined|sk-ant/);
    expect(generic).toMatch(/sigue andando/);
  });

  it('shouldIgnoreError descarta ruido de fondo', () => {
    expect(shouldIgnoreError({ message: 'ResizeObserver loop completed with undelivered notifications.' })).toBe(true);
    expect(shouldIgnoreError({ reason: { name: 'AbortError', message: 'Share canceled' } })).toBe(true);
    expect(shouldIgnoreError({ message: 'Script error.' })).toBe(true);
    expect(shouldIgnoreError({ message: 'x', filename: 'chrome-extension://abc/content.js' })).toBe(true);
    expect(shouldIgnoreError({ message: 'Cannot read properties of undefined', filename: 'https://x/app.js' })).toBe(false);
    expect(shouldIgnoreError(undefined)).toBe(false);
  });

  it('el limitador deja pasar 3 avisos por ventana y se recupera', () => {
    let t = 0;
    const ok = makeLimiter(3, 1000, () => t);
    expect([ok(), ok(), ok(), ok()]).toEqual([true, true, true, false]);
    t = 1500;
    expect(ok()).toBe(true);
  });
});

describe('formatos de grabación', () => {
  it('prefiere MP4 (iPhone) y cae a WebM', () => {
    expect(pickVideoType((t) => t.startsWith('video/mp4'))).toEqual(['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'mp4']);
    expect(pickVideoType((t) => t === 'video/mp4')).toEqual(['video/mp4', 'mp4']);
    expect(pickVideoType((t) => t.startsWith('video/webm'))).toEqual(['video/webm;codecs=vp9,opus', 'webm']);
    expect(pickVideoType((t) => t === 'video/webm')).toEqual(['video/webm', 'webm']);
  });

  it('si nada está soportado (o isTypeSupported falla) deja que el navegador elija', () => {
    expect(pickVideoType(() => false)).toEqual(['', 'webm']);
    expect(pickVideoType(() => { throw new Error('x'); })).toEqual(['', 'webm']);
    expect(pickVideoType(undefined)).toEqual(['', 'webm']);
  });

  it('la lista es MP4 primero', () => {
    expect(VIDEO_TYPES[0][1]).toBe('mp4');
    expect(VIDEO_TYPES.at(-1)).toEqual(['video/webm', 'webm']);
  });

  it('extOfMime usa el tipo real que devolvió el grabador', () => {
    expect(extOfMime('video/mp4;codecs=avc1')).toBe('mp4');
    expect(extOfMime('video/webm;codecs=vp9')).toBe('webm');
    expect(extOfMime('video/quicktime')).toBe('mp4');
    expect(extOfMime('', 'webm')).toBe('webm');
  });

  it('canRecordVideo detecta navegadores sin MediaRecorder o sin captureStream', () => {
    expect(canRecordVideo({})).toBe(false);
    expect(canRecordVideo({ MediaRecorder: function MR() {}, HTMLCanvasElement: { prototype: {} } })).toBe(false);
    expect(canRecordVideo({ MediaRecorder: function MR() {}, HTMLCanvasElement: { prototype: { captureStream: vi.fn() } } })).toBe(true);
  });
});
