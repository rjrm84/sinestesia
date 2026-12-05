// Galería de obras de dominio público (Wikimedia Commons). Se sirven desde la propia app
// (public/art/, mismo origen): no dependen de los límites de Wikimedia (429/422) y se
// pueden analizar en el lienzo y grabar en video sin problemas de CORS.

import { slug } from '../growth.js';

const BASE = import.meta.env?.BASE_URL ?? './';
const art = (path, file, title, author, hint, movement) => ({
  title, author, movement, hint: `${title} — ${author}${hint ? `. ${hint}` : ''}`,
  src: `${BASE}art/${slug(title)}.jpg`,
  thumb: `${BASE}art/${slug(title)}-330.jpg`,
  credit: `https://commons.wikimedia.org/wiki/File:${decodeURIComponent(file)}`,
});

export const PAINTINGS = [
  art('1/18', 'D%C3%BCrer_Melancholia_I.jpg', 'Melencolia I', 'Alberto Durero, 1514', 'Grabado: ángel pensativo, poliedro, cuadrado mágico, cometa', 'renacimiento'),
  art('6/66', 'VanGogh-starry_night_ballance1.jpg', 'La noche estrellada', 'Vincent van Gogh, 1889', '', 'postimpresionismo'),
  art('a/a5', 'Tsunami_by_hokusai_19th_century.jpg', 'La gran ola de Kanagawa', 'Katsushika Hokusai, c. 1831', '', 'ukiyoe'),
  art('b/b9', 'Caspar_David_Friedrich_-_Wanderer_above_the_sea_of_fog.jpg', 'El caminante sobre el mar de nubes', 'Caspar David Friedrich, 1818', '', 'romanticismo'),
  art('c/c5', 'Edvard_Munch%2C_1893%2C_The_Scream%2C_oil%2C_tempera_and_pastel_on_cardboard%2C_91_x_73_cm%2C_National_Gallery_of_Norway.jpg', 'El grito', 'Edvard Munch, 1893', '', 'expresionismo'),
  art('5/54', 'Claude_Monet%2C_Impression%2C_soleil_levant.jpg', 'Impresión, sol naciente', 'Claude Monet, 1872', '', 'impresionismo'),
  art('a/aa', 'Claude_Monet_-_Water_Lilies_-_1906%2C_Ryerson.jpg', 'Nenúfares', 'Claude Monet, 1906', '', 'impresionismo'),
  art('0/0b', 'Sandro_Botticelli_-_La_nascita_di_Venere_-_Google_Art_Project_-_edited.jpg', 'El nacimiento de Venus', 'Sandro Botticelli, c. 1485', '', 'renacimiento'),
  art('0/0f', '1665_Girl_with_a_Pearl_Earring.jpg', 'La joven de la perla', 'Johannes Vermeer, c. 1665', '', 'barroco'),
  art('9/96', 'The_Garden_of_earthly_delights.jpg', 'El jardín de las delicias', 'El Bosco, c. 1500', 'Tríptico: paraíso, jardín terrenal, infierno', 'gotico'),
  art('9/96', 'Turner_-_Rain%2C_Steam_and_Speed_-_National_Gallery_file.jpg', 'Lluvia, vapor y velocidad', 'J. M. W. Turner, 1844', '', 'romanticismo'),
  art('d/d8', 'Pieter_Bruegel_the_Elder_-_Hunters_in_the_Snow_%28Winter%29_-_Google_Art_Project.jpg', 'Cazadores en la nieve', 'Pieter Brueghel el Viejo, 1565', '', 'renacimiento'),
  art('f/f3', 'Gustav_Klimt_016.jpg', 'El beso', 'Gustav Klimt, 1908', '', 'modernismo'),
  art('b/b4', 'Vassily_Kandinsky%2C_1913_-_Composition_7.jpg', 'Composición VII', 'Vasili Kandinski, 1913', 'Abstracción pensada como música', 'abstracto'),
];
