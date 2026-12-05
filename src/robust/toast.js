// Avisos no bloqueantes: un cartelito arriba que se va solo. No roba el foco ni tapa los controles.
import './robust.css';

const MAX_VISIBLE = 3;
let box;

function container() {
  if (box && box.isConnected) return box;
  box = document.createElement('div');
  box.id = 'toasts';
  box.className = 'toasts';
  box.setAttribute('role', 'status');
  box.setAttribute('aria-live', 'polite');
  document.body.append(box);
  return box;
}

/**
 * @param {string} message texto ya amable (se inserta como texto, nunca como HTML)
 * @param {{kind?: 'info'|'warn'|'error', ms?: number, action?: {label: string, run: () => void}}} [o]
 */
export function toast(message, { kind = 'info', ms = 6500, action } = {}) {
  const host = container();
  // mismo texto ya visible: no lo repetimos
  for (const t of host.children) if (t.dataset.msg === message) return t;
  while (host.children.length >= MAX_VISIBLE) host.firstElementChild.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.dataset.kind = kind;
  el.dataset.msg = message;
  const text = document.createElement('span');
  text.className = 'toast-text';
  text.textContent = message;
  el.append(text);
  if (action) {
    const a = document.createElement('button');
    a.type = 'button';
    a.className = 'toast-btn';
    a.textContent = action.label;
    a.addEventListener('click', () => { try { action.run(); } finally { el.remove(); } });
    el.append(a);
  }
  const x = document.createElement('button');
  x.type = 'button';
  x.className = 'toast-x';
  x.setAttribute('aria-label', 'Cerrar aviso');
  x.textContent = '×';
  x.addEventListener('click', () => el.remove());
  el.append(x);
  host.append(el);
  if (ms > 0) setTimeout(() => el.remove(), ms);
  return el;
}
