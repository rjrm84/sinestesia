// Plataforma en la que corre la app: navegador, PWA instalada o app de Google Play (Trusted Web Activity).
//
// Por qué importa: dentro de la app de Google Play no se pueden vender bienes digitales (Pro) con Stripe;
// la política de pagos de Play exige su sistema de facturación. Así que en la TWA se oculta la compra.
//
// Cómo se reconoce la TWA (ver android/twa-manifest.json → startUrl "/sinestesia/?source=twa"):
//   1. document.referrer empieza por "android-app://" (Chrome lo pone al abrir una TWA), o
//   2. la URL trae ?source=twa (o &source=twa) y además es Android en modo app (standalone/fullscreen).
//      Exigir el modo app evita que un enlace compartido con ?source=twa, abierto en un navegador
//      normal, se confunda con la app de Play.
// El resultado se guarda en sessionStorage: la app navega dentro de la misma pestaña y en las cargas
// siguientes ya no hay referrer ni parámetro. Además se quita ?source=twa de la barra para que no viaje
// en los enlaces que la persona comparta.

const KEY = 'sinestesia:platform';
const TWA_PARAM = 'source';
const TWA_VALUE = 'twa';

const safe = (fn, fallback) => { try { return fn(); } catch { return fallback; } };

/**
 * Detección pura (sin tocar window): sirve para las pruebas y para el arranque.
 * @param {{ referrer?: string, search?: string, ua?: string, standalone?: boolean, stored?: string|null }} env
 *   standalone: la app corre en modo app (display-mode standalone/fullscreen/minimal-ui).
 *   stored: lo guardado en sessionStorage en una carga anterior de esta pestaña.
 * @returns {{ platform: 'twa'|'pwa'|'browser', search: string|null }}
 *   search: la query sin ?source=twa (con «?» si queda algo) o null si no había que limpiarla.
 */
export function detectPlatform({ referrer = '', search = '', ua = '', standalone = false, stored = null } = {}) {
  const params = new URLSearchParams(search);
  const fromParam = params.get(TWA_PARAM) === TWA_VALUE;
  let cleaned = null;
  if (fromParam) {
    // solo ese parámetro; el resto, como ?modo= o ?pro=, queda intacto
    params.delete(TWA_PARAM);
    const qs = params.toString();
    cleaned = qs ? `?${qs}` : '';
  }
  const fromAndroidApp = String(referrer).startsWith('android-app://');
  const twa = stored === 'twa' || fromAndroidApp || (fromParam && /Android/i.test(ua) && !!standalone);
  return { platform: twa ? 'twa' : standalone ? 'pwa' : 'browser', search: cleaned };
}

/** ¿Se puede ofrecer la compra con Stripe en esta plataforma? (versión pura de canSellDigitalGoods) */
export const canSellOn = (p) => p !== 'twa';

const appMode = () => safe(() => ['standalone', 'fullscreen', 'minimal-ui'].some((m) => matchMedia(`(display-mode: ${m})`).matches), false);

function detect() {
  if (typeof window === 'undefined' || typeof location === 'undefined') return 'browser';
  const { platform: p, search } = detectPlatform({
    referrer: safe(() => document.referrer, ''),
    search: safe(() => location.search, ''),
    ua: safe(() => navigator.userAgent, ''),
    standalone: appMode(),
    stored: safe(() => sessionStorage.getItem(KEY), null),
  });
  if (search !== null) safe(() => history.replaceState(history.state, '', `${location.pathname}${search}${location.hash}`));
  if (p === 'twa') safe(() => sessionStorage.setItem(KEY, 'twa'));
  return p;
}

// Se calcula una sola vez, al importar el módulo (antes de que nadie toque la URL).
const PLATFORM = detect();

/** 'twa' (app de Google Play) | 'pwa' (instalada desde el navegador) | 'browser'. */
export const platform = () => PLATFORM;

/** ¿Corre dentro de la app de Google Play (Trusted Web Activity)? */
export const isTWA = () => PLATFORM === 'twa';

/**
 * ¿Se puede ofrecer la compra de Pro con Stripe?
 * false en la app de Google Play: la política de pagos de Play no permite cobrar bienes digitales con otro
 * sistema ni dirigir a la persona a pagar fuera. Si algún día se integra Google Play Billing (Digital Goods
 * API), esa compra irá por otra vía, no por esta función.
 */
export const canSellDigitalGoods = () => canSellOn(PLATFORM);

/**
 * Quita de un mensaje (p. ej. un error del servidor) las frases que invitan a comprar Pro.
 * En la app de Google Play eso sería *steering* hacia un pago fuera de Play.
 */
export function withoutUpsell(msg) {
  return String(msg ?? '')
    .replace(/\s*Con Pro tienes muchas más,?\s*o vuelve mañana\./gi, ' Vuelve mañana.')
    .replace(/[^.!?]*\b(Hazte Pro|Con Pro|Pásate a Pro|Pasate a Pro|compra Pro|comprar Pro)\b[^.!?]*[.!?]?/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
