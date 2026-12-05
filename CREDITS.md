# Créditos de audio

Todo el audio grabado que usa Sinestesia tiene licencia libre. Las muestras propias están en
`public/samples/v1/` y se generan con `python3 scripts/build-samples.py` desde las fuentes originales
(que se descargan en `.sample-src/` y no se suben al repositorio). El script recorta, hace fundidos,
normaliza por instrumento (sin borrar la diferencia entre capas de dinámica), corrige la afinación de
cada nota midiéndola y exporta MP3 mono (piano y sala en estéreo).

## Orquesta: VSCO-2 Community Edition

- Versatile Studio Chamber Orchestra 2, Community Edition, de Sam Gossner y Simon Dalzell; corte de
  muestras de Elan Hickler (Soundemote).
- Fuente: <https://github.com/sgossner/VSCO-2-CE>
- Licencia: **CC0 1.0** (dominio público). No exige atribución; la dejamos por gratitud.
- Usado: violines, violas, violonchelos y contrabajos (sostenido, spiccato, pizzicato y trémolo), violín
  solista, arpa, trompa, trompeta, trombón, tuba, flauta, oboe, clarinete, fagot, flautín, timbales
  (golpe y redoble), glockenspiel, marimba, platos, plato suspendido, gong, bombo, caja y shaker.

## Piano: Salamander Grand Piano V3

- Yamaha C5 grabado por Alexander Holm.
- Fuente: <https://freepats.zenvoid.org/Piano/acoustic-grand-piano.html>
- Licencia: **CC BY 3.0** <https://creativecommons.org/licenses/by/3.0/>
- Usado: una nota cada tercera menor de C1 a C7, capas de dinámica 5 y 12, recortadas y en MP3.

## Sala: OpenAIR, Usina del Arte Symphony Hall

- Respuesta al impulso de la sala sinfónica de la Usina del Arte (Buenos Aires), posición S1-P5, de la
  biblioteca OpenAIR (AudioLab, University of York).
- Fuente: <https://www.openairlib.net/> (archivo servido desde `webfiles.york.ac.uk/OPENAIR/IRs/`)
- Licencia: **CC BY 4.0** <https://creativecommons.org/licenses/by/4.0/>
- Modificaciones: se atenuó el sonido directo, se cortó la cola a -70 dB, se normalizó la energía y se
  exportó a MP3 (`public/samples/v1/ir/usina-del-arte-s1-p5.mp3`).

## Respaldo: FluidR3_GM

- Soundfont FluidR3_GM de Frank Wen, servida como MP3 por
  [midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts) (Benjamin Gleitzman).
- Licencia: **CC BY 3.0** <https://creativecommons.org/licenses/by/3.0/>
- Se usa para los timbres que el paquete propio no cubre: coro y voces, celesta, clave, órgano, pads y
  leads sintéticos, bajo sintético, piano eléctrico, guitarra y laúd, koto, sitar, shakuhachi, flauta de
  pan, flauta dulce, acordeón, gaita, dulcémele, vibráfono, caja de música, campanas y el **saxo alto**
  (`alto_sax`) del jazz. También es el respaldo de cualquier instrumento propio si su descarga falla.

## Jazz, rock y electrónica: síntesis propia

- Los sintes (supersaw, pad con sidechain, pluck con eco, bajo ácido, subgrave 808, piano eléctrico tipo
  Rhodes), la guitarra con distorsión, el bajo eléctrico y las baterías (bombo/caja/clap/hats
  electrónicos, ride, escobillas, kit de rock y tamboril) se generan en el navegador con Web Audio
  (`src/audio/modern.js`). No hay muestras descargadas para esos timbres.
