// Ajustes de la IA (clave, modelo) y mensajes de error SIN el SDK de Anthropic: la interfaz de ajustes
// y los mensajes de error los usan desde el arranque, y el SDK (pesado) se carga solo al usar la IA
// (import() de ./claude.js, que reexporta todo esto).

import { friendlyError, redact } from '../robust/messages.js';
import { API_BASE } from '../api.js';

const KEY = 'sinestesia.apiKey';
const MODEL = 'sinestesia.model';
export const MODELS = [
  ['claude-opus-5-5', 'Claude Opus 5.5 (recomendado)'],
  ['claude-sonnet-5-5', 'Claude Sonnet 5.5'],
  ['claude-haiku-5-5', 'Claude Haiku 5.5 (económico)'],
];

const store = {
  get(k, area = localStorage) { try { return area.getItem(k) || ''; } catch { return ''; } },
  set(k, v, area = localStorage) { try { v ? area.setItem(k, v) : area.removeItem(k); } catch { /* modo privado */ } },
};
export const settings = {
  // Por defecto la clave vive solo en la pestaña (sessionStorage); "recordar" la pasa a localStorage.
  get apiKey() { return store.get(KEY, sessionStorage) || store.get(KEY); },
  get remember() { return !!store.get(KEY); },
  setApiKey(v, remember) {
    const key = String(v || '').trim();
    store.set(KEY, remember ? key : '');
    store.set(KEY, remember ? '' : key, sessionStorage);
  },
  get model() { return store.get(MODEL) || MODELS[0][0]; },
  set model(v) { store.set(MODEL, v); },
  get hasKey() { return !!this.apiKey; },
  // IA del servidor de Sinestesia (sin clave propia): se activa cuando /api/health dice ai: true
  serverAI: false,
  get canUseAI() { return this.hasKey || (this.serverAI && !!API_BASE); },
  get viaServer() { return !this.hasKey && this.serverAI && !!API_BASE; },
};

/** Mensaje de error sin depender del SDK (los errores propios de la API los traduce claude.js). */
export function describeLocalError(err) {
  let msg;
  if (err?.name === 'EncodingError' || /decode/i.test(err?.message || '')) msg = friendlyError(err);
  else msg = err?.message || String(err);
  return redact(msg); // nunca mostrar la clave en pantalla
}
