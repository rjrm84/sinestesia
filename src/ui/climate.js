// Modo «Clima»: busca una ciudad, trae su historial (Open-Meteo, sin clave ni cuenta) y muestra
// el año en doce meses; cada mes se escucha y se pinta con el modo Emoción.
import { monthlyFromDaily, typicalClimate, readMonth, monthColor, monthName } from '../compose/climate.js';
import { EMOTIONS } from '../compose/emotion.js';
import { MOVEMENTS } from '../compose/movements.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CACHE = 'sinestesia.climate.';

async function json(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/** Ciudades que coinciden con el nombre (geocodificación de Open-Meteo). */
export async function geocode(name) {
  const u = `https://geocoding-api.open-meteo.com/v1/search?${new URLSearchParams({ name, count: '6', language: 'es', format: 'json' })}`;
  const d = await json(u);
  return (d.results || []).map((r) => ({ name: r.name, admin: r.admin1 || '', country: r.country || '', countryCode: r.country_code || '', lat: r.latitude, lon: r.longitude }));
}

/** Promedios por mes de los últimos tres años completos (se guardan en el dispositivo). */
export async function climateOf(place) {
  const key = `${CACHE}${place.lat.toFixed(2)},${place.lon.toFixed(2)}`;
  try { const c = JSON.parse(localStorage.getItem(key) || 'null'); if (c?.months?.length === 12) return c.months; } catch { /* sin caché */ }
  const y = new Date().getFullYear() - 1;
  const u = `https://archive-api.open-meteo.com/v1/archive?${new URLSearchParams({
    latitude: String(place.lat), longitude: String(place.lon), start_date: `${y - 2}-01-01`, end_date: `${y}-12-31`, timezone: 'auto',
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,sunshine_duration,daylight_duration',
  })}`;
  const months = monthlyFromDaily((await json(u)).daily);
  try { localStorage.setItem(key, JSON.stringify({ months, at: Date.now() })); } catch { /* sin espacio */ }
  return months;
}

export function initClimate({ status, play }) {
  const panel = document.getElementById('panel-clima');
  if (!panel) return;
  panel.innerHTML = `
    <div class="controls clima-controls">
      <p class="hint">¿Cómo suena un día de cada mes en tu ciudad? Busca una ciudad: leo su clima de los últimos tres años (temperatura, lluvia, viento, sol y horas de luz) y cada mes se convierte en música y pintura.</p>
      <form id="clima-form" class="row" role="search">
        <label class="field grow"><span>Ciudad</span><input id="clima-city" type="search" placeholder="Buenos Aires, Madrid, Ciudad de México…" autocomplete="off" required /></label>
        <button class="primary" type="submit">Buscar</button>
      </form>
      <ul id="clima-results" class="clima-results" hidden></ul>
      <div class="row"><button id="clima-generic" type="button" class="ghost">Sin ciudad: las cuatro estaciones de un clima templado</button></div>
      <h2 id="clima-title" class="clima-title" hidden></h2>
      <div id="clima-year" class="clima-year" role="radiogroup" aria-labelledby="clima-title"></div>
      <div id="clima-reading" class="reading" hidden></div>
      <div class="row actions">
        <button id="clima-play" class="primary big" type="button" disabled>Escuchar y pintar este mes ▶</button>
      </div>
      <p class="hint small">Datos históricos de <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> (ERA5, Copernicus). Solo se envía el nombre de la ciudad que buscas y sus coordenadas; nada más.</p>
    </div>`;
  const $ = (id) => document.getElementById(id);
  const S = { place: null, months: null, sel: null };

  function showYear(place, months) {
    S.place = place; S.months = months;
    $('clima-title').hidden = false;
    $('clima-title').textContent = place ? `El año de ${place.name}${place.country ? ` (${place.country})` : ''}` : 'Un año templado (sin ciudad)';
    $('clima-year').innerHTML = months.map((c) => {
      const r = readMonth(c, { lat: place?.lat ?? 40, city: place?.name, countryCode: place?.countryCode });
      return `<button type="button" class="clima-month" role="radio" aria-checked="false" data-m="${c.month}" style="--mc:${monthColor(c)}">
        <span class="mm">${esc(monthName(c.month).slice(0, 3))}</span><span class="me" aria-hidden="true">${r.emoji}</span>
        <span class="mt">${Number.isFinite(c.tmean) ? Math.round(c.tmean) : '–'}°</span><span class="sr-only">${esc(EMOTIONS[r.emotion].label)}</span></button>`;
    }).join('');
    $('clima-year').querySelectorAll('.clima-month').forEach((b) => b.addEventListener('click', () => pick(Number(b.dataset.m))));
    pick(new Date().getMonth());
  }

  function pick(m) {
    const c = S.months[m];
    S.sel = readMonth(c, { lat: S.place?.lat ?? 40, city: S.place?.name, countryCode: S.place?.countryCode });
    $('clima-year').querySelectorAll('.clima-month').forEach((b) => b.setAttribute('aria-checked', String(Number(b.dataset.m) === m)));
    const r = S.sel;
    $('clima-reading').hidden = false;
    $('clima-reading').innerHTML = `<p>${esc(r.text)}</p><p class="chips"><span class="chip">${EMOTIONS[r.emotion].emoji} ${esc(EMOTIONS[r.emotion].label)}</span>
      <span class="chip">${esc(MOVEMENTS[r.movement]?.label || r.movement)}</span><span class="chip">${r.seconds} s</span></p>`;
    $('clima-play').disabled = false;
  }

  $('clima-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = $('clima-city').value.trim();
    if (!q) return;
    status('Buscando la ciudad…', 'busy');
    try {
      const res = await geocode(q);
      const ul = $('clima-results');
      ul.hidden = !res.length;
      ul.innerHTML = res.map((r, i) => `<li><button type="button" data-i="${i}">${esc(r.name)}${r.admin ? `, ${esc(r.admin)}` : ''} — ${esc(r.country)}</button></li>`).join('');
      ul.querySelectorAll('button').forEach((b) => b.addEventListener('click', async () => {
        const place = res[Number(b.dataset.i)];
        ul.hidden = true;
        status(`Leyendo el clima de ${place.name} de los últimos tres años…`, 'busy');
        try { showYear(place, await climateOf(place)); status(`Listo: elige un mes de ${place.name}.`, 'ok'); }
        catch { showYear(place, typicalClimate(place.lat)); status('No pude bajar el historial (¿sin conexión?): uso un clima típico para esa latitud.', 'error'); }
      }));
      status(res.length ? 'Elige tu ciudad de la lista.' : 'No encontré esa ciudad. Prueba con otro nombre.', res.length ? 'ok' : 'error');
    } catch {
      status('Sin conexión: puedes probar las cuatro estaciones sin ciudad.', 'error');
    }
  });
  $('clima-generic').addEventListener('click', () => showYear(null, typicalClimate(40)));
  $('clima-play').addEventListener('click', () => S.sel && play(S.sel));
}
