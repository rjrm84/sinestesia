// Red de seguridad global: un error inesperado no rompe la app, se muestra un aviso discreto.
import { friendlyError, shouldIgnoreError, makeLimiter, redact } from './messages.js';

/** Instala los manejadores globales. `notify(msg, opts)` suele ser toast. Devuelve una función para quitarlos. */
export function installGlobalHandlers(notify, { log = console.error } = {}) {
  const allow = makeLimiter(3, 10000);
  const report = (err, ev) => {
    if (shouldIgnoreError(ev)) return;
    log('[sinestesia]', redact(err?.stack || err?.message || err)); // la consola nunca ve una clave
    if (allow()) notify(friendlyError(err, { online: navigator.onLine !== false }), { kind: 'error' });
  };
  const onError = (ev) => report(ev.error || ev.message, ev);
  const onRejection = (ev) => { report(ev.reason, ev); ev.preventDefault?.(); };
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
  };
}
