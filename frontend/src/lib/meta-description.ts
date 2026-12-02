// L62 (revue UX L61) : une meta description propre à chaque page, au plus 160 caractères, sans couper un mot.
// Reprise telle quelle par og:description (aperçu d'un lien partagé).
export const META_DESCRIPTION_MAX = 160;

const TRAILING_LINK_WORD = /\s(?:de|du|des|la|le|les|un|une|et|ou|à|au|aux|pour|par|sur|dans|en|avec|sans|qui|que|leur|leurs|son|sa|ses)$/iu;

/** Ramène un texte à une description : espaces normalisés, U+00AD et astérisques (emphase Markdown) retirés, coupé à un mot entier avec « … » s'il dépasse `max`. */
export function metaDescription(text: string, max = META_DESCRIPTION_MAX): string {
  const clean = text.replace(/[\u00ad*]/g, '').replace(/\s+/g, ' ').trim();
  if (clean.length === 0) throw new Error('meta description vide');
  if (clean.length <= max) return clean;
  const room = clean.slice(0, max - 1); // place pour « … »
  const cut = room.lastIndexOf(' ');
  if (cut <= 0) throw new Error(`meta description sans espace dans ses ${max} premiers caractères : ${clean}`);
  let head = room.slice(0, cut);
  // Pas de « … » après un petit mot de liaison (« de la… », « pour… ») : on le laisse tomber.
  for (;;) {
    const next = head.replace(/[\s,;:.—–-]+$/u, '').replace(TRAILING_LINK_WORD, '');
    if (next === head) break;
    head = next;
  }
  return `${head}…`;
}
