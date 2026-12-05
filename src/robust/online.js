// Banner de «sin conexión»: avisa qué sigue funcionando y desaparece solo al volver internet.
import './robust.css';

export function initOfflineBanner(notify) {
  const bar = document.createElement('div');
  bar.id = 'offline-banner';
  bar.className = 'offline-banner';
  bar.setAttribute('role', 'status');
  bar.hidden = true;
  bar.innerHTML = '<span aria-hidden="true">📡</span><span class="ob-text">Sin conexión. Lo que ya cargó sigue andando; la IA y los instrumentos nuevos esperan a que vuelva internet.</span>';
  document.body.prepend(bar);
  const sync = () => { bar.hidden = navigator.onLine !== false; };
  window.addEventListener('offline', sync);
  window.addEventListener('online', () => {
    const wasOffline = !bar.hidden;
    sync();
    if (wasOffline) notify?.('Volvió la conexión.', { kind: 'info', ms: 3000 });
  });
  sync();
  return bar;
}
