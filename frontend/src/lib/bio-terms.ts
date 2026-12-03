/**
 * Termes du lore mis en lueur dans le texte des fiches (`.bio-word.bio-term`, script de CodexLayout, qui reçoit
 * `BIO_TERM_SOURCE` par `define:vars`).
 *
 * L76 : un terme n'est allumé que s'il est un mot entier — jamais « Pandora » dans « Pandorapedia », « Ilu » dans
 * « dilué », « RDA » dans « garda ». Un « s » de pluriel lui reste attaché (« Ikrans », « Tulkuns » : le mot entier
 * s'allume, pas « Ikran » suivi d'un « s » éteint). Élision et apostrophes (« d'Eywa », « Na'vi ») : l'apostrophe n'est
 * pas une lettre, le terme qui la suit s'allume.
 */
export const BIO_TERMS = [
  'Eywa', 'tsaheylu', 'Na’vi', "Na'vi", 'Pandora', 'Omatikaya',
  'Metkayina', 'Ash People', 'Arbre des Âmes', 'Hometree',
  'Ikran', 'Toruk', 'Toruk Makto', 'Thanator', 'Tulkun', 'Pa’li',
  "Pa'li", 'Ilu', 'Skimwing', 'Woodsprites', 'Atokirina',
  'RDA', 'Unobtanium', 'Hallelujah', 'Sa’nok', "Sa'nok",
] as const;

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Source de l'expression (drapeaux `giu`) : un groupe, le terme et son éventuel « s », mot entier. */
export const BIO_TERM_SOURCE = `(?<![\\p{L}\\p{N}])((?:${[...BIO_TERMS]
  .sort((a, b) => b.length - a.length)
  .map(escapeRegExp)
  .join('|')})s?)(?![\\p{L}\\p{N}])`;

export const BIO_TERM_FLAGS = 'giu';

/** Les termes allumés d'un texte, dans l'ordre (pour les tests). */
export const bioTermMatches = (text: string): string[] =>
  [...text.matchAll(new RegExp(BIO_TERM_SOURCE, BIO_TERM_FLAGS))].map((m) => m[1]);
