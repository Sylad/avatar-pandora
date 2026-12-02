# Attendus QA — Eywa

Ce que le visiteur anonyme doit trouver sur le site public https://avatar-pandora-12q.pages.dev.
Brouillon écrit le 29-10-2026 (lot L43) à partir de la QA de L42 ; lu par l'agent `qa-reviewer` de cadence
après chaque livraison. Site 100 % statique : pas d'API, donc aucune ligne `api:`. Valeurs « mesuré le 29-10 » :
ordres de grandeur du jour sur `frontend/dist` (Chromium sans tête, 1440×900 et 390×900), pas des seuils —
l'attendu est la forme décrite. Les seuils chiffrés des fiches (16 px, `.entry-body` non vide) sont rejoués à chaque
build par `scripts/qa-expectations.test.mjs` (`cd frontend && npm run test:scripts`). Non couvert : l'ambiance
de l'accueil (boucle de 75 s, particules WebGL), couverte par ses propres tests de `scripts/`.

## *
- never: défilement horizontal de la page (scrollWidth == clientWidth) à 390 et à 1440 px (mesuré le 29-10 sur `/` et `/nouveautes/`) ; à 320 px aussi, **avec une barre de défilement classique** (clientWidth 305, pas 320 : un navigateur sans tête la masque et laisse passer le débordement ; `scripts/template-ux.e2e.test.mjs` R4 compare scrollWidth à clientWidth)
- never: « undefined », « [object Object] », « NaN » dans le texte visible

## /<adresse inconnue>/
- shows: statut HTTP 404 (Cloudflare Pages sert `404.html` ; sans lui, il rendait l'accueil en 200), onglet « Page introuvable — Eywa », `h1` « Cette page n'existe pas », navigation « Repartir » vers `/` et `/pandora/`, barre latérale du codex (L61, `scripts/web-practices.e2e.test.mjs`)
- never: l'accueil rendu à la place, statut 200

## /
- shows: le titre de l'onglet « Eywa — Codex de Pandora » ; un seul `h1` dont le logo (svg `role=img`, nom « Eywa ») donne le nom
- shows: les deux boutons d'entrée vers `/pandora/intro/` et `/about/`, puis la rangée « Suivre le codex » avec Nouveautés (`/nouveautes/`) et Plan de travail (`/plan-de-travail/`), le tout visible sans défilement à 1440×900 et à 390×844
- shows: les liens de la phrase d'accroche vers `/pandora/eywa/`, `/clans/`, `/bestiaire/` et `/langue/`
- never: ChatGPT cité nulle part (règle du projet, même pour le nier)

## /nouveautes/
- shows: le titre de l'onglet « Nouveautés — Eywa » ; un `h1` « Ce qui a changé » ; au moins une entrée (`article` avec son `h2`, 10 le 29-10) en ordre antichronologique
- shows: sur chaque entrée un `article` avec `id=<slug>` (cible de `/nouveautes/#<slug>`) et un bouton « Copier le lien » (devient « Lien copié » ou « Lien dans l’adresse » après usage) dont le `data-slug` est cet id ; il n’y a pas de lien `<a>` `/nouveautes/#<slug>` dans l’entrée (mesuré le 31-10 : 18 `article`, 18 `id`, 18 boutons)
- shows: les captures de chaque entrée chargées (aucune image cassée : `naturalWidth > 0` pour toute `img` qui a une source ; la visionneuse vide n’en a pas)
- never: bandeau « N nouveautés depuis ta dernière visite » à la toute première visite (mémoire de base posée dès la première page vue)

## /videos/
- shows: un lien « Aller au contenu » premier arrêt de Tab, caché hors focus, qui place le focus sur `main#contenu`
- shows: des repères de navigation tous nommés, sans doublon : `aside` aria-label « Navigation du codex », `nav` aria-label « Sections du codex »
- shows: les trois intros de section (`.vid-section-intro`) portent `.codex-text-veil` (texte posé sur les particules, contraste ≥ 4,5:1 au pire pixel à 390 et 1440 px)
- never: défilement horizontal à 320 px, barre de défilement comprise (scrollWidth ≤ clientWidth ; le titre « Chaînes recommandées » mesurait 278 px dans une colonne de 270 px le 01-11, corrigé par L50)
- shows: le titre de l'onglet « Vidéos — Eywa » ; trois `h2` : Chaînes recommandées, Vidéos en vedette, Toutes les chaînes, chacun suivi d'une liste `ul` (mesuré le 23-11 : 5 `.channel-card`, 13 `.video-card`, 10 `.channel-link`)
- shows: chaque carte vidéo avec sa vignette chargée (`img.video-card__img`, `naturalWidth > 0`, `src` en `hqdefault.jpg` d'emblée), un `h3` qui ne contient QUE le titre de la vidéo (titres anglais dans un `span lang=en`), la chaîne, la pastille de langue et la description
- shows: la description de chaque carte et de chaque chaîne lisible en entier — ni `line-clamp`, ni ellipse, ni trop-plein caché (`scrollHeight ≤ clientHeight`) — à 1440, 390 et 320 px, et à 320 px avec le texte à 200 % (L47 ; 4 cartes sur 13 coupées à 320 px le 01-11)
- shows: tous les liens de `main` en `target=_blank` (28 le 23-11) avec le texte caché « (nouvel onglet) », posé dans le lien mais hors du `h3` pour les cartes vidéo
- never: « nouvel onglet » dans le texte d'un `h3` (la navigation par titres le lisait à chaque vidéo, L47)
- never: une demande de `maxresdefault.jpg` pour `muEMyQAJreg` (404 chez YouTube, L52) ; une erreur en console au chargement de la page et des 13 vignettes
- Rejoué sur la page construite par `scripts/videos-ux.e2e.test.mjs` (R10 à R12, YouTube simulé) et `scripts/video-thumb.test.mjs`.
- Non couvert ici : l'intro « Vidéos en vedette » sur les particules à 1,62:1 au pire pixel, suivie par le lot L13.

## /clans/
- shows: un lien « Aller au contenu » premier arrêt de Tab, caché hors focus, qui place le focus sur `main#contenu`
- shows: des repères de navigation tous nommés, sans doublon (`aside` aria-label « Navigation du codex », `nav` aria-label « Sections du codex »)
- never: défilement horizontal à 320 px, barre de défilement comprise (scrollWidth ≤ clientWidth, 305 mesuré le 01-11)

## /about/
- shows: le titre de l'onglet « À propos — Eywa », `html lang=fr` ; un seul `h1` « Vibe coded avec Claude Code & Codex » ; quatre `h2` : L'histoire courte, Sous le capot, Sources & inspirations, Mes autres sites (mesuré le 31-10 ; trois `h3` : Frontend, Identité, Infra)
- shows: `ul.about-sources` de 4 `li` et `ul.about-sites` de 4 `li`
- shows: 9 liens sortants, tous `target=_blank`, avec un vrai `href` et le texte caché « (nouvel onglet) » ; le lien en ligne « Claude Code » est souligné et montre un anneau net au clavier (`:focus-visible`, contour 2 px mesuré le 31-10)
- shows: deux éléments `[lang=en]` (« Vibe coded » et « Made with curiosity »)
- never: texte visible de `main` sous 12 px ; ChatGPT cité nulle part
- Rejoué sur la page construite par `scripts/qa-expectations.test.mjs` (R5), sans le texte sous 12 px ni l'anneau, mesurés par la QA dans un navigateur.

## /langue/
Brouillon de la QA de L10 (30-10), revu le 23-11 (lot L46) sur `frontend/dist` (Chromium sans tête, 320, 390 et 1440 px) : chaque attendu ci-dessous y a été mesuré. Remis à jour le 02-12 (lot L85) après L23, qui a ajouté la section « La langue grandit encore » et ses 6 mots nouveaux : la QA de 125e205 attendait encore 5 `h2` et 20 mots. Les nombres qui grandissent avec le contenu (mots Na'vi, lignes du lexique) s'écrivent « au moins N » et se comparent à la source, `frontend/src/pages/langue.astro`.
- shows: le titre de l'onglet « Langue Na'vi — Eywa », `html lang=fr` ; un seul `h1` « La langue Na'vi » ; six `h2` dans l'ordre (mesuré le 02-12) : Une langue, pas un effet sonore ; Alphabet & sons ; Grammaire en cinq points ; Lexique de base ; La langue grandit encore ; Pour aller plus loin — un `h2` ajouté plus tard se place avant « Pour aller plus loin », qui reste le dernier
- shows: un lien « Aller au contenu » premier arrêt de Tab, qui place le focus sur `main#contenu` ; repères nommés sans doublon (`aside` aria-label « Navigation du codex », `nav` aria-label « Sections du codex »)
- shows: 5 liens sortants dans l'`article` (`a[target=_blank]`, `rel=noopener`) avec un vrai `href` — naviteri.org et learnnavi.org dans l'introduction, puis naviteri.org, learnnavi.org et le Wiktionary (`en.wiktionary.org/wiki/Category:Na%27vi_lemmas`) sous « Pour aller plus loin » — tous soulignés (`text-decoration-line: underline`) et portant le texte caché « (nouvel onglet) » (un `.sr-only` par lien)
- shows: le lexique en `table` nommée par `aria-labelledby="lexique"` (le `h2` « Lexique de base »), au moins 13 lignes dans `tbody` (13 le 02-12 ; autant que de `<tr` dans le `tbody` de la source), deux en-têtes `th scope=col` « Na'vi » et « Français »
- shows: les mots Na'vi balisés `[lang="art-x-navi"]`, au moins 26 (mesuré le 02-12 : 13 dans le lexique, 7 dans les exemples de grammaire, 6 sous « La langue grandit encore ») et exactement autant que de `lang="art-x-navi"` dans la source `frontend/src/pages/langue.astro` — un écart dit qu'un mot a perdu sa balise au rendu, un nombre plus grand qu'un mot a été ajouté, pas un défaut ; aucune autre valeur de `lang` que `fr` et `art-x-navi`
- shows: le pied « Source : travaux du Dr Paul Frommer + communauté Naviteri. », suivi depuis L23 de la source des mots nouveaux (blog Naviteri de Paul Frommer, billets de juin et du 30 septembre 2026), lisible (pas d'opacité réduite, mesuré à 1 le 30-10)
- never: défilement horizontal à 320, 390 et 1440 px (scrollWidth == clientWidth, barre de défilement comprise : `scripts/template-ux.e2e.test.mjs` R4) ; texte visible de `main` sous 12 px (aucun le 23-11)
- never: image cassée — la page n'a qu'une `img`, celle de la visionneuse, cachée et sans source (à ne pas compter comme cassée) ; erreur dans la console (0 aux trois largeurs le 23-11)
- never: ChatGPT cité nulle part ; « NaN » au sens strict seulement — le motif insensible à la casse touche « consonantiques » (faux positif vu par la QA de L10)
- Appels : site statique, aucune ligne `api:`. La page ne dépend que de ses fichiers du même site (`/_astro/*.css` et `*.js`, polices `/fonts/cormorant-garamond/` et `/fonts/orbitron/`) : 19 réponses le 23-11, 20 le 02-12 (simple ordre de grandeur), aucune ≥ 400, aucun appel vers un autre domaine au chargement (les 5 liens sortants ne se chargent qu'au clic).
- Rejoué à chaque build par `scripts/langue-ux.e2e.test.mjs` (soulignement, « (nouvel onglet) », tableau nommé à en-têtes de colonne, mots Na'vi balisés) et `scripts/qa-expectations.test.mjs` (R9 : les `h2` écrits ici sont ceux de la page construite, dans l'ordre ; mots balisés et lignes du lexique de la page construite égaux à ceux de la source et au moins aux planchers écrits ici).

## /plan-de-travail/
- shows: le titre de l'onglet « Plan de travail — Eywa » ; un seul `h1` « Ce qui se prépare » ; trois `h2` dans l'ordre, En cours, Prévu, Récemment livré, chacun avec son nombre de lots entre parenthèses quand la liste n'est pas vide (mesuré le 01-11 sur `frontend/dist`)
- shows: sous chaque `h2` soit une liste ordonnée `ol.plan-list` de lots (`li.plan-lot` avec `data-status`, titre public en français, date « 1er octobre 2026 » pour un lot livré, avancement « étapes faites/total » s'il y en a), soit une phrase de remplacement (« Rien en cours pour l’instant. ») : jamais une section vide
- shows: dans « Récemment livré », un lien « Nouveautés » vers `/nouveautes/`
- never: notes, verdicts UX, raisons d'abandon, titres bruts de lot ou titres d'étapes du plan (`.cadence/raf.yaml`), identifiant de lot hors `data-id` / `id=lot-…` (rejoué sur tout `dist/` par `scripts/plan-page.e2e.test.mjs`)
- never: défilement horizontal à 320 px, barre de défilement comprise (scrollWidth ≤ clientWidth)

## /pandora/<fiche>/
- shows: `article .entry-body` non vide (texte > 0 caractère) ; le vide entre deux paragraphes voisins du corps (`.entry-body > p`) ≥ 16 px à 390 et à 1440 px (mesuré le 29-10 : ≈ 20 px, marge basse 1,1 em de 18 px)
- never: fiche sans `.entry-body` (les 7 modèles de fiche le portent)

## /clans/<fiche>/
- shows: `article .entry-body` non vide ; vide ≥ 16 px entre deux `p` voisins à 390 et à 1440 px
- never: fiche sans `.entry-body`

## /bestiaire/<fiche>/
- shows: `article .entry-body` non vide ; vide ≥ 16 px entre deux `p` voisins à 390 et à 1440 px
- never: fiche sans `.entry-body`

## /flore/<fiche>/
- shows: `article .entry-body` non vide ; vide ≥ 16 px entre deux `p` voisins à 390 et à 1440 px (fiche de référence : `/flore/hometree/`, mesuré le 29-10 : marge basse 1,1 em ≈ 21,66 px aux deux largeurs)
- never: fiche sans `.entry-body`

## /personnages/<fiche>/
- shows: `article .entry-body` non vide ; vide ≥ 16 px entre deux `p` voisins à 390 et à 1440 px
- never: fiche sans `.entry-body`

## /films/<fiche>/
- shows: `article .entry-body` non vide ; vide ≥ 16 px entre deux `p` voisins à 390 et à 1440 px
- never: fiche sans `.entry-body`

## /engins/<fiche>/
- shows: `article .entry-body` non vide ; vide ≥ 16 px entre deux `p` voisins à 390 et à 1440 px
- never: fiche sans `.entry-body`
