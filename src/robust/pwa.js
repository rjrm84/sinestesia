// Service worker: registro y aviso de versión nueva (sin recargar a la fuerza en medio de una grabación).
export function registerServiceWorker(notify, { url = './sw.js' } = {}) {
  if (!('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  let announced = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || announced) return; // primera instalación: no hay nada que actualizar
    announced = true;
    notify('Hay una versión nueva de Sinestesia.', { kind: 'info', ms: 0, action: { label: 'Recargar', run: () => location.reload() } });
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(url).catch(() => { /* sin SW la app anda igual, solo sin modo sin conexión */ });
  });
}
