// La obra te habla: una voz (síntesis del navegador, sin red) narra la lectura y cada escena
// mientras la música recorre el cuadro. Si el navegador no tiene voces, no hace nada.

const synth = () => (typeof window !== 'undefined' ? window.speechSynthesis : null);

/** Mejor voz en español: primero las locales de buena calidad, después cualquier «es-». */
export function pickVoice(voices, lang = 'es') {
  const es = voices.filter((v) => (v.lang || '').toLowerCase().startsWith(lang));
  const score = (v) => (/natural|neural|premium|enhanced|google/i.test(v.name) ? 2 : 0) + (v.localService ? 1 : 0) + (/es-(419|mx|ar|us)/i.test(v.lang) ? 0.5 : 0);
  return es.sort((a, b) => score(b) - score(a))[0] || null;
}

export const narrator = {
  supported: () => !!synth() && typeof SpeechSynthesisUtterance !== 'undefined',
  say(text, { rate = 0.95, pitch = 0.95, volume = 1 } = {}) {
    const s = synth();
    if (!s || !text) return;
    s.cancel(); // la escena nueva reemplaza a la anterior
    const u = new SpeechSynthesisUtterance(String(text).slice(0, 400));
    const v = pickVoice(s.getVoices());
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'es-ES';
    u.rate = rate; u.pitch = pitch; u.volume = volume;
    s.speak(u);
  },
  stop() { synth()?.cancel(); },
};
