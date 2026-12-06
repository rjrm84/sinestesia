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
  art('8/82', 'Francisco_de_Goya%2C_Saturno_devorando_a_su_hijo_%281819-1823%29.jpg', 'Saturno devorando a su hijo', 'Francisco de Goya, 1819-1823', 'Pintura negra: el dios devora a su hijo', 'romanticismo'),
  art('f/fd', 'El_Tres_de_Mayo%2C_by_Francisco_de_Goya%2C_from_Prado_thin_black_margin.jpg', 'El 3 de mayo de 1808', 'Francisco de Goya, 1814', 'Fusilamientos en Madrid', 'romanticismo'),
  art('1/15', 'JEAN_LOUIS_TH%C3%89ODORE_G%C3%89RICAULT_-_La_Balsa_de_la_Medusa_%28Museo_del_Louvre%2C_1818-19%29.jpg', 'La balsa de la Medusa', 'Théodore Géricault, 1818-1819', 'Náufragos que ven un barco a lo lejos', 'romanticismo'),
  art('5/5d', 'Eug%C3%A8ne_Delacroix_-_Le_28_Juillet._La_Libert%C3%A9_guidant_le_peuple.jpg', 'La Libertad guiando al pueblo', 'Eugène Delacroix, 1830', 'La revolución de julio', 'romanticismo'),
  art('6/65', 'Arnold_B%C3%B6cklin_-_Die_Toteninsel_III_%28Alte_Nationalgalerie%2C_Berlin%29.jpg', 'La isla de los muertos', 'Arnold Böcklin, 1883', 'Una barca lleva un ataúd a una isla de cipreses', 'romanticismo'),
  art('9/94', 'John_Everett_Millais_-_Ophelia_-_Google_Art_Project.jpg', 'Ofelia', 'John Everett Millais, 1851-1852', 'Ofelia flota en el río cantando', 'romanticismo'),
  art('f/f3', 'Vincent_van_Gogh_%281853-1890%29_-_Wheat_Field_with_Crows_%281890%29.jpg', 'Campo de trigo con cuervos', 'Vincent van Gogh, 1890', 'Cielo de tormenta, cuervos, un camino que se pierde', 'postimpresionismo'),
  art('7/7d', 'A_Sunday_on_La_Grande_Jatte%2C_Georges_Seurat%2C_1884.jpg', 'Un domingo en la Grande Jatte', 'Georges Seurat, 1884-1886', 'Puntillismo: un domingo junto al Sena', 'postimpresionismo'),
];
