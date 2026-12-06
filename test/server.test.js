import { describe, it, expect } from 'vitest';
import { createHmac } from 'node:crypto';
import worker, { verifyStripeSignature, corsHeaders, validatePublish, sanitizeClaudeBody, cleanText, isLicenseToken, ipBucket, HttpError, MAX_IMAGE } from '../server/src/app.js';

const ENV = { ALLOWED_ORIGINS: 'https://rjrm84.github.io,http://localhost:5173' };
const jpeg = (n = 32) => `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, ...new Array(n).fill(7), 0xff, 0xd9]).toString('base64')}`;
const req = (headers = {}) => ({ headers: new Headers(headers) });

describe('firma de Stripe', () => {
  const secret = 'whsec_prueba';
  const payload = '{"type":"customer.subscription.deleted"}';
  const sign = (t, body = payload, s = secret) => createHmac('sha256', s).update(`${t}.${body}`).digest('hex');
  const now = 1_800_000_000_000;
  const t = now / 1000;

  it('acepta una firma válida y reciente', async () => {
    expect(await verifyStripeSignature(payload, `t=${t},v1=${sign(t)}`, secret, 300, now)).toBe(true);
  });
  it('acepta si una de varias firmas v1 es válida', async () => {
    expect(await verifyStripeSignature(payload, `t=${t},v1=deadbeef,v1=${sign(t)}`, secret, 300, now)).toBe(true);
  });
  it('rechaza cuerpo alterado, secreto distinto y firma vieja', async () => {
    expect(await verifyStripeSignature(payload + ' ', `t=${t},v1=${sign(t)}`, secret, 300, now)).toBe(false);
    expect(await verifyStripeSignature(payload, `t=${t},v1=${sign(t, payload, 'otro')}`, secret, 300, now)).toBe(false);
    const old = t - 301;
    expect(await verifyStripeSignature(payload, `t=${old},v1=${sign(old)}`, secret, 300, now)).toBe(false);
  });
  it('rechaza cabeceras vacías o mal formadas', async () => {
    expect(await verifyStripeSignature(payload, '', secret, 300, now)).toBe(false);
    expect(await verifyStripeSignature(payload, `v1=${sign(t)}`, secret, 300, now)).toBe(false);
    expect(await verifyStripeSignature(payload, `t=${t},v1=${sign(t)}`, '', 300, now)).toBe(false);
  });
});

describe('CORS', () => {
  it('solo responde a los orígenes permitidos', () => {
    expect(corsHeaders(req({ origin: 'https://rjrm84.github.io' }), ENV)['access-control-allow-origin']).toBe('https://rjrm84.github.io');
    expect(corsHeaders(req({ origin: 'https://malicioso.example' }), ENV)).toBeNull();
    expect(corsHeaders(req({}), ENV)).toBeNull();
    expect(corsHeaders(req({ origin: 'https://rjrm84.github.io' }), {})).toBeNull();
  });
  it('el Worker rechaza con 403 un origen no permitido', async () => {
    const res = await worker.fetch(new Request('https://api.test/api/health', { headers: { origin: 'https://otro.example' } }), ENV);
    expect(res.status).toBe(403);
  });
  it('health responde con un origen permitido aunque falten servicios', async () => {
    const res = await worker.fetch(new Request('https://api.test/api/health', { headers: { origin: 'http://localhost:5173' } }), ENV);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, ai: false, pro: false, gallery: false });
  });
  it('la IA sin clave responde 503 con mensaje en español', async () => {
    const res = await worker.fetch(new Request('https://api.test/api/anthropic/v1/messages', { method: 'POST', body: '{}', headers: { origin: 'http://localhost:5173' } }), ENV);
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/no está configurada/);
  });
});

describe('validación de publicaciones', () => {
  it('acepta un JPEG pequeño y sanea el resto', () => {
    const v = validatePublish({ image: jpeg(), title: '  <b>Tristeza</b>\u0000 barroca ', mode: 'cuadro', url: 'https://rjrm84.github.io/sinestesia/?modo=cuadro', emotion: 'tristeza<x>', movement: 'Barroco!' }, ENV);
    expect(v.title).toBe('bTristeza/b barroca');
    expect(v.mode).toBe('cuadro');
    expect(v.link).toBe('https://rjrm84.github.io/sinestesia/?modo=cuadro');
    expect(v.emotion).toBe('tristezax');
    expect(v.movement).toBe('arroco');
    expect(v.bytes[0]).toBe(0xff);
  });
  it('descarta enlaces a otros sitios y modos desconocidos', () => {
    const v = validatePublish({ image: jpeg(), url: 'https://phishing.example/x', mode: 'hackear' }, ENV);
    expect(v.link).toBe('');
    expect(v.mode).toBe('emocion');
    expect(v.title).toBe('Sin título');
  });
  it('rechaza lo que no es JPEG o es demasiado grande', () => {
    expect(() => validatePublish({ image: 'data:image/png;base64,AAAA' }, ENV)).toThrow(HttpError);
    expect(() => validatePublish({ image: `data:image/jpeg;base64,${Buffer.from('<svg>').toString('base64')}` }, ENV)).toThrow(/JPEG/);
    expect(() => validatePublish({ image: jpeg(MAX_IMAGE + 10) }, ENV)).toThrow(/demasiado grande/);
    expect(() => validatePublish(null, ENV)).toThrow(HttpError);
    // empieza como JPEG pero no termina como JPEG: carga arbitraria
    const raw = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3, 4, 5]).toString('base64')}`;
    expect(() => validatePublish({ image: raw }, ENV)).toThrow(/JPEG/);
  });
  it('cleanText recorta y quita controles', () => {
    expect(cleanText('a\nb<c>', 10)).toBe('abc');
    expect(cleanText('x'.repeat(100), 80)).toHaveLength(80);
    expect(cleanText(undefined, 5)).toBe('');
    expect(cleanText('a\u202eb\u200bc', 10)).toBe('abc'); // sin trucos bidi ni de ancho cero
  });
});

describe('intermediario de Claude', () => {
  const ok = { model: 'claude-opus-5-5', max_tokens: 99999, messages: [{ role: 'user', content: 'hola' }] };
  it('acepta modelos de la app y limita max_tokens', () => {
    expect(sanitizeClaudeBody(ok).max_tokens).toBe(16000);
    expect(sanitizeClaudeBody({ ...ok, max_tokens: undefined }).max_tokens).toBe(4000);
  });
  it('rechaza otros modelos, streaming, herramientas y cuerpos vacíos', () => {
    expect(() => sanitizeClaudeBody({ ...ok, model: 'otro-modelo' })).toThrow(/Modelo/);
    expect(() => sanitizeClaudeBody({ ...ok, stream: true })).toThrow(/Opción/);
    expect(() => sanitizeClaudeBody({ ...ok, tools: [{ name: 'x' }] })).toThrow(/Opción/);
    expect(() => sanitizeClaudeBody({ ...ok, messages: [] })).toThrow(/mensajes/);
    expect(() => sanitizeClaudeBody([])).toThrow(HttpError);
  });
  it('solo deja pasar los campos que usa la app', () => {
    const out = sanitizeClaudeBody({ ...ok, service_tier: 'priority', thinking: { type: 'adaptive' }, top_k: 5, fallbacks: 'default', output_config: { effort: 'medium' } });
    expect(Object.keys(out).sort()).toEqual(['fallbacks', 'max_tokens', 'messages', 'model', 'output_config']);
  });
  it('rechaza listas de fallbacks (podrían colar otros modelos) y limita tokens gratis', () => {
    expect(() => sanitizeClaudeBody({ ...ok, fallbacks: [{ model: 'otro' }] })).toThrow(/Opción/);
    expect(sanitizeClaudeBody(ok, 8000).max_tokens).toBe(8000);
  });
  it('agrupa IPv6 por /64 y deja IPv4 igual', () => {
    expect(ipBucket('2001:db8:aa:bb:1:2:3:4')).toBe(ipBucket('2001:db8:aa:bb:ffff:0:0:9'));
    expect(ipBucket('203.0.113.7')).toBe('203.0.113.7');
  });
  it('reconoce solo licencias con el formato emitido', () => {
    expect(isLicenseToken('a'.repeat(48))).toBe(true);
    expect(isLicenseToken('A'.repeat(48))).toBe(false);
    expect(isLicenseToken("' OR 1=1 --")).toBe(false);
    expect(isLicenseToken(null)).toBe(false);
  });
});
