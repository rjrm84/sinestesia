// Servidor de Sinestesia (Cloudflare Worker).
//
//  GET  /api/health                     → qué está activo (ia, pagos, galería)
//  POST /api/anthropic/v1/messages      → intermediario de Claude: la clave vive aquí, con cuotas diarias
//  GET  /api/gallery?before=<id>        → galería pública (más recientes primero)
//  POST /api/gallery                    → publicar una creación (JPEG pequeño + metadatos)
//  POST /api/gallery/:id/like           → me gusta (uno por persona)
//  POST /api/gallery/:id/report         → denunciar (se oculta sola con 3 denuncias)
//  GET  /api/img/g/<id>.jpg             → imagen de la galería (R2)
//  POST /api/checkout                   → sesión de pago de Stripe (Pro)
//  GET  /api/pro/claim?session_id=…     → tras pagar, entrega la licencia
//  GET  /api/pro/status                 → ¿esta licencia está activa?
//  POST /api/stripe/webhook             → Stripe avisa de altas/bajas de la suscripción
//
// Bindings (wrangler.toml): DB (D1), IMAGES (R2).
// Secretos (wrangler secret put): ANTHROPIC_API_KEY, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, IP_SALT.
// Variables: ALLOWED_ORIGINS, STRIPE_PRICE_ID, FREE_AI_PER_DAY, PRO_AI_PER_DAY, PUBLISH_PER_DAY.

const ANTHROPIC = 'https://api.anthropic.com/v1/messages';
const STRIPE = 'https://api.stripe.com/v1';
export const MODELS = new Set(['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5']);
const MODES = new Set(['emocion', 'musica', 'cuadro', 'vivo']);
export const MAX_IMAGE = 400 * 1024; // bytes de la imagen publicada
const MAX_AI_BODY = 6 * 1024 * 1024; // un cuadro en base64 cabe holgado
const ALLOWED_BETAS = /^server-side-fallback-\d{4}-\d{2}-\d{2}$/;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    // El webhook de Stripe y las imágenes no vienen de la app: no exigen origen permitido
    if (url.pathname === '/api/stripe/webhook' && req.method === 'POST') return safe(() => stripeWebhook(req, env));
    if (url.pathname.startsWith('/api/img/') && req.method === 'GET') return safe(() => image(url, env));
    const cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: cors ? 204 : 403, headers: cors || {} });
    if (!cors) return json({ error: 'Origen no permitido.' }, 403);
    const res = await safe(() => route(req, env, url));
    for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
    return res;
  },
};

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function safe(fn) {
  try { return await fn(); } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    return json({ error: 'Error interno del servidor.' }, 500);
  }
}

async function route(req, env, url) {
  const p = url.pathname;
  const m = req.method;
  if (p === '/api/health' && m === 'GET') {
    return json({ ok: true, ai: !!env.ANTHROPIC_API_KEY, pro: !!(env.STRIPE_SECRET_KEY && env.STRIPE_PRICE_ID), gallery: !!(env.DB && env.IMAGES) });
  }
  if (p === '/api/anthropic/v1/messages' && m === 'POST') return claude(req, env);
  if (p === '/api/gallery' && m === 'GET') return galleryList(url, env);
  if (p === '/api/gallery' && m === 'POST') return galleryPublish(req, env);
  const vote = /^\/api\/gallery\/(\d{1,9})\/(like|report)$/.exec(p);
  if (vote && m === 'POST') return galleryVote(req, env, Number(vote[1]), vote[2]);
  if (p === '/api/checkout' && m === 'POST') return checkout(req, env);
  if (p === '/api/pro/claim' && m === 'GET') return claim(url, env);
  if (p === '/api/pro/status' && m === 'GET') return json({ pro: !!(await licenseOf(req, env)) });
  throw new HttpError(404, 'No encontrado.');
}

// ------------------------------------------------------------------ utilidades

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...headers } });
}

const allowedOrigins = (env) => String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);

/** Cabeceras CORS solo para los orígenes permitidos; null si el origen no lo está. */
export function corsHeaders(req, env) {
  const origin = req.headers.get('origin');
  if (!origin || !allowedOrigins(env).includes(origin)) return null;
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': [
      'content-type', 'anthropic-version', 'anthropic-beta', 'anthropic-dangerous-direct-browser-access',
      'x-api-key', 'x-sinestesia-license', 'x-stainless-arch', 'x-stainless-lang', 'x-stainless-os',
      'x-stainless-package-version', 'x-stainless-retry-count', 'x-stainless-runtime', 'x-stainless-runtime-version', 'x-stainless-timeout',
    ].join(', '),
    'access-control-expose-headers': 'x-sinestesia-quota',
    'access-control-max-age': '86400',
    vary: 'origin',
  };
}

const today = () => new Date().toISOString().slice(0, 10);

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Identidad anónima: hash salado de la IP (la IP nunca se guarda). */
async function whoOf(req, env) {
  const ip = req.headers.get('cf-connecting-ip') || 'local';
  return `ip:${(await sha256Hex(`${env.IP_SALT || 'sinestesia'}|${ip}`)).slice(0, 32)}`;
}

export const isLicenseToken = (t) => typeof t === 'string' && /^[a-f0-9]{48}$/.test(t);

async function licenseOf(req, env) {
  const token = req.headers.get('x-sinestesia-license');
  if (!isLicenseToken(token) || !env.DB) return null;
  const row = await env.DB.prepare('SELECT token FROM licenses WHERE token = ? AND active = 1').bind(token).first();
  return row ? token : null;
}

/** Suma 1 al contador del día (operación atómica) y dice si sigue dentro del límite. */
async function spend(env, who, kind, limit) {
  const row = await env.DB.prepare(
    'INSERT INTO usage (day, who, kind, n) VALUES (?, ?, ?, 1) ON CONFLICT(day, who, kind) DO UPDATE SET n = n + 1 RETURNING n',
  ).bind(today(), who, kind).first();
  const used = row?.n || 0;
  return { ok: used <= limit, used, limit };
}

// ------------------------------------------------------------------ Claude (intermediario)

/** Valida y recorta el cuerpo que la app manda a Claude. Lanza HttpError si no es aceptable. */
export function sanitizeClaudeBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Petición inválida.');
  if (!MODELS.has(body.model)) throw new HttpError(400, 'Modelo no permitido.');
  for (const k of ['stream', 'tools', 'tool_choice', 'mcp_servers', 'container', 'metadata']) {
    if (body[k] != null && body[k] !== false) throw new HttpError(400, 'Opción no permitida.');
  }
  if (!Array.isArray(body.messages) || !body.messages.length) throw new HttpError(400, 'Faltan los mensajes.');
  return { ...body, max_tokens: Math.max(1, Math.min(Number(body.max_tokens) || 4000, 16000)) };
}

async function claude(req, env) {
  if (!env.ANTHROPIC_API_KEY) throw new HttpError(503, 'La IA del servidor no está configurada.');
  if (!env.DB) throw new HttpError(503, 'El servidor no tiene base de datos.');
  if (Number(req.headers.get('content-length') || 0) > MAX_AI_BODY) throw new HttpError(413, 'Petición demasiado grande.');
  const raw = await req.text();
  if (raw.length > MAX_AI_BODY) throw new HttpError(413, 'Petición demasiado grande.');
  let parsed;
  try { parsed = JSON.parse(raw); } catch { throw new HttpError(400, 'JSON inválido.'); }
  const body = sanitizeClaudeBody(parsed);

  const license = await licenseOf(req, env);
  const who = license ? `pro:${license.slice(0, 16)}` : await whoOf(req, env);
  const limit = Number(license ? env.PRO_AI_PER_DAY || 60 : env.FREE_AI_PER_DAY || 3);
  const q = await spend(env, who, 'ai', limit);
  const quota = { 'x-sinestesia-quota': `${Math.min(q.used, q.limit)}/${q.limit}` };
  if (!q.ok) {
    const message = license
      ? 'Llegaste al límite diario de interpretaciones de Pro. Vuelve mañana.'
      : `Usaste tus ${limit} interpretaciones gratis de hoy. Con Pro tienes muchas más, o vuelve mañana.`;
    return json({ type: 'error', error: { type: 'rate_limit_error', message } }, 429, quota);
  }

  const headers = { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' };
  const betas = String(req.headers.get('anthropic-beta') || '').split(',').map((s) => s.trim()).filter((b) => ALLOWED_BETAS.test(b));
  if (betas.length) headers['anthropic-beta'] = betas.join(',');
  const upstream = await fetch(ANTHROPIC, { method: 'POST', headers, body: JSON.stringify(body) });
  const text = await upstream.text();
  return new Response(text, { status: upstream.status, headers: { 'content-type': 'application/json', ...quota } });
}

// ------------------------------------------------------------------ galería pública

// Quita controles y signos de etiqueta; el cliente además escapa todo al mostrarlo
// eslint-disable-next-line no-control-regex
export const cleanText = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, n);

/** Valida una publicación. Devuelve { bytes, title, mode, link, emotion, movement } o lanza HttpError. */
export function validatePublish(b, env) {
  if (!b || typeof b !== 'object') throw new HttpError(400, 'Petición inválida.');
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(b.image || ''));
  if (!m) throw new HttpError(400, 'La imagen debe ser un JPEG.');
  if (m[1].length > Math.ceil((MAX_IMAGE * 4) / 3) + 4) throw new HttpError(413, 'La imagen es demasiado grande.');
  let bytes;
  try { bytes = Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0)); } catch { throw new HttpError(400, 'La imagen está dañada.'); }
  if (bytes.length > MAX_IMAGE) throw new HttpError(413, 'La imagen es demasiado grande.');
  if (!(bytes[0] === 0xff && bytes[1] === 0xd8)) throw new HttpError(400, 'La imagen no es un JPEG válido.');
  let link = '';
  try {
    const u = new URL(String(b.url || ''));
    if (allowedOrigins(env).includes(u.origin)) link = u.toString().slice(0, 400);
  } catch { /* sin enlace */ }
  return {
    bytes,
    title: cleanText(b.title, 80) || 'Sin título',
    mode: MODES.has(b.mode) ? b.mode : 'emocion',
    link,
    emotion: cleanText(b.emotion, 24).replace(/[^a-z]/g, ''),
    movement: cleanText(b.movement, 24).replace(/[^a-z]/g, ''),
  };
}

async function galleryList(url, env) {
  if (!env.DB) throw new HttpError(503, 'La galería no está configurada.');
  const before = Math.min(Number(url.searchParams.get('before')) || 2 ** 31, 2 ** 31);
  const { results } = await env.DB.prepare(
    "SELECT id, title, mode, url, emotion, movement, image_key, likes, created FROM gallery WHERE hidden = 0 AND image_key != 'pending' AND id < ? ORDER BY id DESC LIMIT 24",
  ).bind(before).all();
  const items = results.map(({ image_key: key, ...r }) => ({ ...r, image: `/api/img/${key}` }));
  return json({ items, next: items.length === 24 ? items.at(-1).id : null }, 200, { 'cache-control': 'public, max-age=30' });
}

async function galleryPublish(req, env) {
  if (!env.DB || !env.IMAGES) throw new HttpError(503, 'La galería no está configurada.');
  if (Number(req.headers.get('content-length') || 0) > MAX_IMAGE * 2) throw new HttpError(413, 'La imagen es demasiado grande.');
  let b;
  try { b = await req.json(); } catch { throw new HttpError(400, 'JSON inválido.'); }
  const v = validatePublish(b, env);
  const q = await spend(env, await whoOf(req, env), 'publish', Number(env.PUBLISH_PER_DAY || 10));
  if (!q.ok) throw new HttpError(429, 'Llegaste al límite de publicaciones de hoy. Vuelve mañana.');
  const row = await env.DB.prepare(
    "INSERT INTO gallery (title, mode, url, emotion, movement, image_key, created) VALUES (?, ?, ?, ?, ?, 'pending', ?) RETURNING id",
  ).bind(v.title, v.mode, v.link, v.emotion, v.movement, new Date().toISOString()).first();
  const key = `g/${row.id}.jpg`;
  await env.IMAGES.put(key, v.bytes, { httpMetadata: { contentType: 'image/jpeg', cacheControl: 'public, max-age=31536000, immutable' } });
  await env.DB.prepare('UPDATE gallery SET image_key = ? WHERE id = ?').bind(key, row.id).run();
  return json({ id: row.id, title: v.title, image: `/api/img/${key}` }, 201);
}

async function galleryVote(req, env, id, kind) {
  if (!env.DB) throw new HttpError(503, 'La galería no está configurada.');
  const exists = await env.DB.prepare('SELECT likes FROM gallery WHERE id = ? AND hidden = 0').bind(id).first();
  if (!exists) throw new HttpError(404, 'Esa obra ya no está en la galería.');
  const who = await whoOf(req, env);
  const res = await env.DB.prepare('INSERT OR IGNORE INTO votes (item, who, kind) VALUES (?, ?, ?)').bind(id, who, kind).run();
  if (res.meta?.changes) {
    if (kind === 'like') await env.DB.prepare('UPDATE gallery SET likes = likes + 1 WHERE id = ?').bind(id).run();
    else await env.DB.prepare('UPDATE gallery SET reports = reports + 1, hidden = CASE WHEN reports + 1 >= 3 THEN 1 ELSE hidden END WHERE id = ?').bind(id).run();
  }
  const row = await env.DB.prepare('SELECT likes FROM gallery WHERE id = ?').bind(id).first();
  return json({ ok: true, likes: row?.likes ?? exists.likes });
}

async function image(url, env) {
  const key = url.pathname.slice('/api/img/'.length);
  if (!/^g\/\d{1,9}\.jpg$/.test(key) || !env.IMAGES) return new Response('No encontrado.', { status: 404 });
  const obj = await env.IMAGES.get(key);
  if (!obj) return new Response('No encontrado.', { status: 404 });
  return new Response(obj.body, {
    headers: {
      'content-type': 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable',
      'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin', 'x-content-type-options': 'nosniff',
    },
  });
}

// ------------------------------------------------------------------ Pro (Stripe)

async function stripe(env, path, { method = 'GET', form } = {}) {
  const res = await fetch(`${STRIPE}${path}`, {
    method,
    headers: { authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, ...(form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) },
    body: form ? new URLSearchParams(form).toString() : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new HttpError(502, 'El servicio de pagos no respondió bien. Inténtalo en un momento.');
  return data;
}

async function checkout(req, env) {
  if (!env.STRIPE_SECRET_KEY || !env.STRIPE_PRICE_ID) throw new HttpError(503, 'Los pagos no están configurados.');
  const origin = req.headers.get('origin'); // ya validado por CORS
  let back = `${origin}/`;
  try {
    const b = await req.json();
    if (typeof b?.returnPath === 'string' && /^\/[\w\-/.]{0,100}$/.test(b.returnPath) && !b.returnPath.includes('..')) back = origin + b.returnPath;
  } catch { /* sin cuerpo */ }
  const session = await stripe(env, '/checkout/sessions', {
    method: 'POST',
    form: {
      mode: 'subscription',
      'line_items[0][price]': env.STRIPE_PRICE_ID,
      'line_items[0][quantity]': '1',
      success_url: `${back}?pro=ok&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${back}?pro=cancelado`,
      allow_promotion_codes: 'true',
    },
  });
  return json({ url: session.url });
}

async function claim(url, env) {
  if (!env.STRIPE_SECRET_KEY || !env.DB) throw new HttpError(503, 'Los pagos no están configurados.');
  const sid = url.searchParams.get('session_id') || '';
  if (!/^cs_(test_|live_)?[A-Za-z0-9]{8,200}$/.test(sid)) throw new HttpError(400, 'Sesión de pago inválida.');
  const existing = await env.DB.prepare('SELECT token, active FROM licenses WHERE session_id = ?').bind(sid).first();
  if (existing) return json({ license: existing.token, active: !!existing.active });
  const s = await stripe(env, `/checkout/sessions/${encodeURIComponent(sid)}`);
  if (s.status !== 'complete' || !['paid', 'no_payment_required'].includes(s.payment_status)) throw new HttpError(402, 'El pago todavía no está completo.');
  const token = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('');
  // INSERT OR IGNORE + relectura: si dos pestañas reclaman a la vez, ambas reciben la misma licencia
  await env.DB.prepare('INSERT OR IGNORE INTO licenses (token, session_id, customer, active, created) VALUES (?, ?, ?, 1, ?)')
    .bind(token, sid, String(s.customer || ''), new Date().toISOString()).run();
  const row = await env.DB.prepare('SELECT token, active FROM licenses WHERE session_id = ?').bind(sid).first();
  return json({ license: row.token, active: !!row.active });
}

/** Firma de Stripe (esquema v1: HMAC-SHA256 de "t.payload", con tolerancia de tiempo). */
export async function verifyStripeSignature(payload, header, secret, toleranceSec = 300, now = Date.now()) {
  if (!header || !secret) return false;
  const pairs = header.split(',').map((kv) => kv.trim().split('='));
  const t = Number(pairs.find(([k]) => k === 't')?.[1]);
  const sigs = pairs.filter(([k, v]) => k === 'v1' && v).map(([, v]) => v);
  if (!Number.isFinite(t) || !t || !sigs.length || Math.abs(now / 1000 - t) > toleranceSec) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${payload}`));
  const expected = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return sigs.some((s) => timingSafeEqual(s, expected));
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

async function stripeWebhook(req, env) {
  const payload = await req.text();
  if (!(await verifyStripeSignature(payload, req.headers.get('stripe-signature'), env.STRIPE_WEBHOOK_SECRET))) {
    return json({ error: 'Firma inválida.' }, 400);
  }
  let event;
  try { event = JSON.parse(payload); } catch { return json({ error: 'JSON inválido.' }, 400); }
  const obj = event.data?.object || {};
  if (env.DB && obj.customer && event.type === 'customer.subscription.deleted') {
    await env.DB.prepare('UPDATE licenses SET active = 0 WHERE customer = ?').bind(String(obj.customer)).run();
  }
  if (env.DB && obj.customer && event.type === 'customer.subscription.updated') {
    const active = ['active', 'trialing', 'past_due'].includes(obj.status) ? 1 : 0;
    await env.DB.prepare('UPDATE licenses SET active = ? WHERE customer = ?').bind(active, String(obj.customer)).run();
  }
  return json({ received: true });
}
