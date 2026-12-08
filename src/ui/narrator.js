// La obra te habla: una voz (síntesis del navegador, sin red) narra la lectura y cada escena
// mientras la música recorre el cuadro. Si el navegador no tiene voces, no hace nada.

const synth = () => (typeof window !== 'undefined' ? window.speechSynthesis : null);

// Voces de mujer conocidas (Apple, Microsoft, Google) y voces «de juguete» de iOS que suenan robóticas
const FEMALE = /m[oó]nica|paulina|marisol|isabela|soledad|ang[eé]lica|francisca|esperanza|luciana|carmen|elvira|dalia|elena|ximena|helena|laura|sabina|paloma|salom[eé]|lupe|pen[eé]lope|conchita|lucia|luc[ií]a|mia|google espa[nñ]ol|female|mujer/i;
const MALE = /jorge|juan|diego|carlos|[aá]lvaro|pablo|ra[uú]l|tom[aá]s|enrique|miguel|andr[eé]s|gonzalo|male\b|hombre/i;
const TOY = /eddy|flo\b|grandma|grandpa|abuel|reed|rocko|sandy|shelley|bells|boing|bubbles|cellos|wobble|zarvox|trinoids|whisper|albert|bad news|good news|jester|organ|superstar|bahh|fred|junior|kathy|ralph/i;

/**
 * Mejor voz en español: las naturales/mejoradas primero, nunca las voces de juguete.
 * Con `female`, prefiere una voz de mujer (la meditación).
 */
export function pickVoice(voices, lang = 'es', { female = false } = {}) {
  const es = voices.filter((v) => (v.lang || '').toLowerCase().startsWith(lang));
  const score = (v) => (/natural|neural|premium|enhanced|mejorad|siri|google|online/i.test(v.name) ? 3 : 0)
    + (v.localService ? 0.5 : 0) + (/es-(419|mx|ar|us|co)/i.test(v.lang) ? 0.5 : 0)
    - (TOY.test(v.name) ? 10 : 0)
    + (female ? (FEMALE.test(v.name) ? 4 : 0) - (MALE.test(v.name) ? 4 : 0) : 0);
  return [...es].sort((a, b) => score(b) - score(a))[0] || null;
}

export const narrator = {
  supported: () => !!synth() && typeof SpeechSynthesisUtterance !== 'undefined',
  say(text, { rate = 0.95, pitch = 0.95, volume = 1, female = false } = {}) {
    const s = synth();
    if (!s || !text) return;
    s.cancel(); // la escena nueva reemplaza a la anterior
    const u = new SpeechSynthesisUtterance(String(text).slice(0, 400));
    const v = pickVoice(s.getVoices(), 'es', { female });
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'es-ES';
    u.rate = rate; u.pitch = pitch; u.volume = volume;
    s.speak(u);
  },
  stop() { synth()?.cancel(); },
};
