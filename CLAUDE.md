# Eywa (Avatar Pandora) — guide Claude Code

Codex Avatar/Pandora **cadeau pour Eva** (nièce de Sylvain, 18 ans, fan absolue d'Avatar). Le nom du site est **Eywa** (déesse-réseau de Pandora) — clin d'œil à Eva (E_W_A vs E_V_A, une lettre d'écart). Astro statique pur, déployé sur **Cloudflare Pages**.

## Architecture

| | |
|---|---|
| Stack | Astro 5/6 + îlots React 19 + @react-three/fiber + GSAP + Tailwind |
| Contenu | Markdown/MDX via Astro Content Collections |
| Backend | Aucun — le backend NestJS (qui ne servait plus que `/api/health` après le retrait du proxy images Fandom) est supprimé depuis le 01-10-2026 |
| Cible publique | Cloudflare Pages (`https://avatar-pandora-12q.pages.dev`) — 100 % statique, plus de Function |
| Hébergement | Cloudflare Pages uniquement. Jusqu'au 01-10-2026, une copie tournait sur le NAS (Docker/nginx) ; elle est supprimée (le NAS ne sert plus que de médias et sauvegardes) |

## Public + ton

- **Destinataire principal** : Eva. Dédicace en page À propos. **Toujours dire "Eva"**, jamais "ma sœur" / "une amie" / etc.
- **Ton** : sobre + 1 vanne en ouverture, lyrique mais pas pompeux, tutoiement direct.
- Voir `feedback_about_tone.md` et `feedback_cta_encouragement_tone.md` (mémoires user-level).

## Règle d'identité visuelle CENTRALE : atmosphère temps-driven, PAS scroll-driven

**Validée 2026-05-03 après pivot.** Sur la landing :

- ✅ **Boucle temporelle 75s** sur viewport unique. L'ambiance bouge autour du visiteur sans qu'il fasse rien.
- ✅ Cross-fade d'images Pandora (6 atmosphères : forêt, Hometree, montagnes flottantes, océan Metkayina, volcan Fire & Ash, reveal).
- ✅ `ParticleField` WebGL synchronisé sur la même clock 75s.
- ✅ Logo + tagline + CTAs centrés au-dessus, lisibles via dark vignette + text-shadow.
- ❌ **Pas de scrollytelling 700vh forcé** sur la `/` racine. La V1 l'avait, user a détesté ("je devais scroller pour voir le contenu actionnable").
- ✅ L'option scroll reste valide pour des **pages dédiées immersion** (ex `/cinema` en bonus). Mais jamais sur `/`.

Lumière au toucher (L32) : `components/BioMoss.astro` (accueil + codex) — taches de mousse en éléments animés par Web Animations
(transform/opacity, pas de canvas : un canvas 2D bloquait la page ~85 s en Chromium sans tête), arrêtées par la pause, absentes en
mouvement réduit. Le calque couvre le document, AU-DESSUS du fond des cartes, et chaque tache porte un masque (`shieldMask`,
`mask-mode: luminance`) qui l'efface sous chaque ligne de texte, image, contrôle et sous la bande du menu ≥ 1024 px : jamais rien de
lisible sur la mousse (revue UX L32, le menu tombait à 1,91:1). Bord du masque en fondu doux de 12 px (D-6 : 8 couronnes en `opacity` de
groupe, pas de flou SVG, trop lent) ; une ligne de texte couvre tout son interligne. Une capture « pleine page » se fait fenêtre
agrandie à la hauteur du document : sinon le canvas fixe des particules et le menu collant s'arrêtent à 900 px (faux « pavé »). Toucher = allumé au lever du doigt, sans glissement. Contrôlé par
`scripts/bio-moss.e2e.test.mjs` (contraste au pire pixel avec et sans mousse, menu compris ; visibilité autour du doigt à 390 px).

Cartes qui s'éveillent (L33) : `components/EntryCard.astro` — au repos l'image dort (brightness 0,55), éveil par `:hover`, `:focus-visible` et `.is-awake` (posée au `pointerdown` tactile, une carte à la fois, rendormie 1,4 s après le lever du
doigt, sans intercepter la navigation) : liseré qui pulse, image éclairée, spores en CSS tirées au build d'une graine (l'adresse). Le texte
ne change pas de contraste. Un seul sélecteur d'éveil `:is(:focus-visible, .is-awake, :hover:not(.is-touched))` : le script pose
`.is-touched` sur la carte touchée (survol collé des écrans tactiles), une vraie souris l'ôte. Le pouls du liseré est un fondu
enchaîné de deux calques de lueur (`::before`, `::after`) en `opacity` seule — jamais animer `box-shadow` (revue L33). Mouvement
réduit : rien ne bouge, spores posées ; pause de l'ambiance : tout se fige.
Contrôlé par `scripts/entry-card-awake.e2e.test.mjs`.

Ikrans dans le ciel (L34) : `components/IkranSky.astro`, posé par `SectionHero` avec `ikrans` (Pandora et Bestiaire seulement) —
silhouettes SVG (4 ailes, longue queue ; jamais un dragon européen) qui traversent le bandeau toutes les 7 à 16 s, un toucher bref
ou un clic sur le bandeau en appelle un (un glissement non ; suivi du doigt commun avec la mousse, `tapTracker` de
`lib/bio-moss.ts`). Calque entre l'image et le voile, sous le texte, `pointer-events: none`, fondu d'entrée et de sortie calé sur la
position (1,3 taille d'ikran, `FLIGHT_FADE_SIZES`, jamais une part fixe du trajet : au téléphone l'ikran était presque opaque à moitié
hors du cadre) ; au grand écran la bande de vol reste au-dessus du texte (au téléphone, derrière lui). Web Animations en
transform/opacity ; battement asymétrique (abattée rapide, relevée repliée, ailes arrière en retard, montée et descente d'amplitude
douces vers le plané), logique pure et mesures dans `lib/ikran.ts`. Pause : ikrans figés, aucun nouveau ; mouvement réduit : aucun.
Contrôlé par `scripts/ikran.test.mjs` et `scripts/ikran-sky.e2e.test.mjs`.
Ailes et queue sont des `<div>` (une couche HTML par partie), jamais des `<g>` SVG animés, et le calque n'a pas de masque : avec
l'un ou l'autre, sous la charge de la porte, les transitions des cartes du Bestiaire (test L33, 900 ms) n'avaient plus fini à temps.

Jour et nuit (L35) : l'ambiance suit l'heure LOCALE du visiteur (`lib/day-night.ts` : jour 8 h–17 h, la nuit tombe 17 h–22 h,
nuit noire 22 h–5 h, aube 5 h–8 h), ou le choix « Selon ton heure / Jour / Nuit » du rond `components/SkySwitch.astro` (à gauche de la
pause, au-dessus d'elle sur le codex dès 1024 px pour ne masquer aucun texte ; avant elle dans le DOM, ordre du focus ; sur le codex, tous deux après la navigation et le contenu dans le DOM (WCAG 2.4.3) ; panneau qui tient sans défilement à 320 px texte 200 % (cibles en px) ;
panneau en `position: fixed` borné par la fenêtre, jamais ancré sur le rond : il sortait à 320 px et à texte 200 % ;
gardé dans localStorage `eywa.sky-v1`). `skyBoot` (même fichier, AUTONOME : sérialisé par `String()` dans le `<head>` de
BaseLayout) pose avant la première image `data-sky-mode`, `data-sky-lit` et les variables `--sky-*` sur `<html>`, et se rejoue après
chaque navigation (le ClientRouter remplace les attributs de `<html>`). Formules du prototype du 10-10 : voile noir 0,66 n, teinte
bleu nuit, crépuscule, copie de l'image en lueur cyan (même travelling que l'image) et points bioluminescents (`SkySpots.astro`,
4 groupes qui palpitent en opacité, pas une animation par point) — dans le bandeau (`SectionHero`, sous le voile de lecture) et au pied
de l'accueil ; halos et pollen du fond à 60 % de jour. De jour, lueur et points ne sont pas composés (`visibility: hidden`). Pause :
tout se fige ; mouvement réduit : rien ne palpite, le réglage reste. Au téléphone, voile du bandeau renforcé (sur-titre et accroche
tombaient à 3,8:1 de jour). Contrôlé par `scripts/day-night.test.mjs`, `scripts/sky-switch.e2e.test.mjs` (panneau dans la fenêtre, focus, recouvrement)
et `scripts/day-night.e2e.test.mjs` (heure simulée,
contraste au pire pixel de jour, au crépuscule et de nuit).

Eau vivante (L36) : `components/WaterRipple.astro`, posé par `EntryCover` dans le cadre de l'image des fiches `water: true` (Metkayina,
La Voie de l'eau, Tulkun, Akula, Payakan ; jamais une créature détourée sur fond uni : rien à réfracter). Canevas WebGL (2, sinon 1)
transparent hors des anneaux, `pointer-events: none`, au-dessus de l'`<img>` qui reste intacte ; un shader réfracte l'image dans la
bande de chaque anneau (déplacement radial, liseré sur la crête), le plancton est un nuage de points en lumière ajoutée (couleur
prémultipliée valide : alpha = composante la plus forte, sinon les points assombrissaient l'image). Logique pure et BORNES du coût dans
`lib/water.ts` (texture fixe 1024 × 512 par `createImageBitmap`, canevas ≤ 1,5 × et ≤ 1600 px, 8 anneaux, 30/48 points, boucle
seulement bandeau visible et onglet affiché, contexte rendu au changement de page). Toucher = onde, PAS la visionneuse (elle cachait
l'eau) : bouton « Agrandir » dans le coin (icône seule sous 640 px, 44 px), qui ouvre la visionneuse sans dépendre de la scène (mouvement réduit, sans WebGL, contexte perdu : repli sur l'image fixe) ; anneau de focus bordé d'un halo sombre ; bandeau en `touch-action: pan-y pinch-zoom`. Un seul montage par arrivée (`astro:page-load` et l'appel direct ne refont pas le contexte). Pause : figé, toucher = visionneuse ; mouvement réduit :
aucun contexte WebGL. Aucun chiffre de fluidité tiré de Chromium sans tête (mesure dans le vrai Chrome de mini-blue). Contrôlé par
`scripts/water.test.mjs` et `scripts/water-ripple.e2e.test.mjs` (déformation mesurée en pixels autour du doigt).

Visionneuse au clavier (L88, WCAG 2.1.1) : une `<img>` ne prend pas le focus, donc toute image qui ouvre la visionneuse est
portée par un élément focalisable — bouton `data-lightbox-open` du bandeau des fiches (`EntryCover`, nom « Agrandir l’image : »
+ texte alternatif, anneau tracé dans l'image), « Agrandir » des fiches de l'océan, lien des captures des Nouveautés. À la
fermeture, le focus revient à ce qui l'avait. Contrôlé par `scripts/lightbox-keyboard.e2e.test.mjs` (page de clan : Tab,
Entrée, Échap, Espace, « Fermer » ; tout bandeau de `dist/` porte un bouton).

Pattern technique réutilisable : `CinemaCanvas` mode `'time'` + `CycleBackdrop` qui cross-fade les images sur le même clock. Voir `frontend/src/components/cinema/`.

## Pas de ChatGPT — silence complet

**Important** : Eywa n'utilise **PAS** ChatGPT. Logo SVG codé custom, visuels = fonds et illustrations hébergés sur le site (le proxy wiki Fandom a été retiré le 01-10-2026).

❌ Ne pas mentionner ChatGPT dans la page About / README / commits — **même pour le nier**. Confirmé 2026-05-03 + reconfirmé 2026-05-06 : *"je ne l'ai pas utilisé, pas besoin d'en parler"*. Crédits = humain + Claude Code uniquement.

## Sources de contenu

1. **Pandorapedia** (officiel Disney/Cameron) — référence canon.
2. **Avatar Wiki Fandom** (https://avatar.fandom.com) — exhaustif, source de TEXTE. Plus aucune image n'en vient : le proxy `/api/wiki-image` est retiré (01-10-2026, défi anti-robot que Sylvain refuse de contourner). Les images viennent des sources officielles des films (Pandorapedia, pages des films d'avatar.com, images fournies par Sylvain), tracées dans `scripts/illustrations/films.json` (cf. Fair-use ci-dessous, L64). Fiche sans illustration (`bestiaire/glow-snake`, `pandora/moara-valley`, et les cinq fiches de L23 tant qu'aucune image officielle n'est tracée) → visuel par défaut `CoverFallback` (`src/lib/cover.ts`).
3. **Paul Frommer** — linguiste Na'vi, source pour la page Langue Na'vi.
4. **Synthèse Claude en français** pour les ~70 entrées lyriques du codex.

## Fair-use / publication publique

- ✅ **Toutes les fiches en images officielles des films** (L64, D-4, décision de Sylvain du 20-11-2026 : « faut revoir TOUTES les pages », portraits officiels pour tous les personnages, **humains compris** — fin de la règle L17 « jamais un visage d'acteur »). Chaque fiche montre son sujet nommé tel qu'il est dans les films : image de Pandorapedia (avatar.com, `lumiere-a.akamaihd.net`) ou plan officiel publié sur la page du film (`avatar.com/movies/…`), avec le crédit discret « © 20th Century Studios » en légende de chaque image (`coverCredit`, repris par la visionneuse), sous chaque liste de section (`components/SectionCredit.astro`) et dans À propos. Source exacte et réglage de chaque image dans `scripts/illustrations/films.json` (types `pandorapedia`, `film`, `sylvain` ; `fond_blanc`/`trous`/`serrer` détourent les images sur fond blanc) ; `films.py <dossier-refs>` refait les WebP et le front matter (et pose `pandorapedia:`), et réécrit l'empreinte `sha256` de chaque WebP dans `films.json` ; R13 la compare aux fichiers servis (un WebP remplacé à la main échoue). Images sources hors du dépôt (`~/projects/developpeur/tmp/l63-refs/`, `_l64/`, `_l64-films/`). Exclues : images du jeu Frontiers of Pandora, photos du parc Disney. Les modèles 3D sur grille refusés par Sylvain le 20-11 (akula, nantang, hexapede) restent tracés avec `"retenue": false`.
- ✅ **Ambiances générées gardées** (L17, SDXL base 1.0, licence CreativeML Open RAIL++-M, `scripts/illustrations/generer.py` + `preparer.py`, `illustrations.json`) : seulement `pandora/atmosphere`, `pandora/bioluminescent-night`, `clans/anurai`, `clans/tipani` (pas de sujet précis des films, ni page Pandorapedia pour ces deux clans). Leur légende de source et de licence (L86, D-3) : « Image générée pour Eywa avec Stable Diffusion XL 1.0 (Stability AI), licence CreativeML Open RAIL++-M » (`coverCredit`, tracé en `credit` dans `illustrations.json`, écrit par `preparer.py`), sous le bandeau et dans la visionneuse, pas sous les listes. Les 49 autres entrées sont `"branchee": false` avec `remplacee`. **Sans image** (`CoverFallback`), faute d'image officielle sûre : `bestiaire/glow-snake`, `pandora/moara-valley`, et les fiches nouvelles de L23 (`NOUVELLES_L23` : écrites sans image, ni générée ni copiée) — mieux vaut pas d'image qu'une image fausse. `scripts/illustrations.test.mjs` (R9, R13) tient ces deux listes.
- ✅ Images des films permises **seulement avec le crédit discret**, et toutes les pages restent en `<meta name="robots" content="noindex, nofollow">` (`scripts/robots-noindex.test.mjs`).
- ❌ **Jamais** de fan-art (œuvre signée d'un particulier), d'image d'Avatar Wiki Fandom ou de Pinterest, ni d'image générée d'une créature, d'un personnage ou d'un sujet nommé des films (les entrées remplacées restent dans `illustrations.json` avec `"branchee": false`, jamais rebranchées). Rien de nu ni de violent. `scripts/illustrations.test.mjs` refuse une image sans source officielle tracée et sans crédit, hors des quatre ambiances. Aucune fiche « Na'vi » générale.
- ✅ Repo public-ready (LICENSE MIT/CC). Auto-deploy Cloudflare Pages sur `git push origin main`.

## Codex (7 sections)

`Pandora` (8 entrées) · `Clans Na'vi` (8) · `Bestiaire` (17) · `Flore` (5) · `Personnages` (23) · `Films` (4) · `Engins` (8) · `Langue Na'vi` (standalone). ~75 entrées. Fiches ajoutées par L23 (02-12-2026, sources lues en ligne et citées en fin de fiche, renvois internes en liens Markdown stylés par `.entry-body a`) : `clans/tlalim`, `bestiaire/medusoide`, `bestiaire/windray`, `bestiaire/nightwraith`, `films/avatar-4-et-5`.

Sidebar 320px sticky pattern warhammer (lore court, liens rapides, ressources externes).

## Workflow dev

Dev local : `cd frontend && source ~/.nvm/nvm.sh && nvm use && npm run dev` (Node ≥ 22.23.4, 22.23.5 épinglé dans `.nvmrc`, que `nvm use` lit). Cloudflare Pages construit et publie lui-même à chaque `git push origin main` (~2 min) ; la livraison se fait par `cadence deliver` (config dans `cadence.yaml`), qui vérifie que la page d'accueil porte le sha poussé.

## Tests

`cd frontend && npm run build` (87 pages, dont `404.html`) valide la cohérence (Content Collections + schéma Zod, types, intégrations Astro).
Puis `npm run test:scripts` (`node --test ../scripts/*.test.mjs`, Node ≥ 22.18 : les tests importent les
modules `.ts` tels quels — `export PATH=$HOME/.nvm/versions/node/v22.23.5/bin:$PATH` ; Astro 7 refuse de démarrer avant Node 22.23.4, `.nvmrc` épingle 22.23.5 ; les scripts `dev`, `build`, `preview` et `astro`
passent par `scripts/lib/astro-node.mjs`, qui relance Astro avec le Node de `.nvmrc` (nvm) quand celui du PATH est trop ancien,
comme dans la porte des vagues) : données des
Nouveautés et du Plan de travail, et tests navigateur sur le site **construit** (`frontend/dist`, lancer le
build avant) — pages Nouveautés et Plan de travail (dont l'absence de tout texte privé du plan dans `dist/`),
tiroir du téléphone (y compris après une navigation ClientRouter), contraste au pire pixel. Sans `frontend/dist`,
`test:scripts` s'arrête d'emblée (`pretest:scripts` → `scripts/lib/require-dist.mjs`) : le 17-11, la porte avait tourné
sans lui, 158 échecs trompeurs sur 246. Les fichiers de test
tournent `CADENCE_TEST_WORKERS` à la fois (`--test-concurrency`, 4 sans la variable) : chacun lance son Chromium,
et tous en parallèle sur les 32 cœurs, un test navigateur dépassait son délai sous la charge. Chromium via
`playwright-core` (devDependency) ; les tests navigateur passent en « skip » s'il manque.
`playwright-core` est épinglé à la version dont la révision Chromium est installée dans `~/.cache/ms-playwright`
(1.65.1 → `chromium_headless_shell-1255`) : jusqu'au 17-11-2026, la 1.63.0 cherchait la révision 1243, absente,
et 156 tests sur 242 passaient en « skip » sans que la suite échoue — compter les `# skipped` après une montée.
Astro 7 (L59, 17-11-2026) embarque Vite 8 : l'ancien `overrides.vite` (qui forçait Vite 7 sous Astro 6) est retiré.
`compressHTML: true` dans `astro.config.mjs` garde les espaces entre éléments en ligne (défaut `'jsx'` d'Astro 7 :
le texte des 81 pages changeait). Le minifieur CSS de Vite 8 fusionne `transform` et `translate` d'une même règle en
un seul `transform` : ne pas les poser ensemble quand `translate` doit annuler un utilitaire Tailwind 4 (tiroir de la Sidebar).
Tests navigateur sous charge (L68, 23-11-2026 : portes rouges sans changement de code quand d'autres runs chargent
Big-Blue) : jamais un délai fixe au mur du runner avant de lire un état. Attendre l'état (`waitForFunction`), deux
images rendues (`nextFrames`) ou la fin des transitions sur l'horloge de la page (`settleAnimations` de
`scripts/lib/e2e-dist.mjs`, qui rend aussi leur durée propre pour garder une exigence de temps) ; un délai exigé se
mesure dans la page (`performance.now`, temps de la scène comme `__eywaWater.time`), pas avec `Date.now` du runner.
Les délais de Playwright sont relevés dans `setupBrowser` (120 s par action, 180 s par navigation) : ce sont des
garde-fous. Réseau de la machine qui change (L76 : `net::ERR_NETWORK_CHANGED` quand les conteneurs d'autres runs naissent ou
meurent, page chargée sans sa feuille ou sans un module : mousse absente, titre césuré à 100 %) : `setupBrowser` rejoue `goto`
(3 fois au plus) pour cette seule erreur et note toute autre requête perdue en diagnostic. Éprouver une porte sous charge : `node scripts/lib/charge.mjs 48 1800 &` (fils de calcul, stress-ng absent)
puis la porte ; aucun chiffre qui en sort ne mesure la fluidité.
Cache (L82) : le HTML n'a AUCUNE règle `Cache-Control` dans `frontend/public/_headers` (défaut Pages : `max-age=0,
must-revalidate`) ; jamais de `Cache-Control` sur `/*` (Pages concatène les valeurs des règles) ni sur un dossier qui porte des
pages (l'ancienne règle d'images `/films/*` servait `/films/…/` 30 jours). `_astro/*` un an `immutable`, `/illustrations/*` un
jour (noms non versionnés). Contrôlé par `scripts/cache-headers.test.mjs` ; après livraison, `curl -I` d'une page `/films/…/`.
Descriptions (L62) : chaque page passe sa propre `description` (obligatoire dans `BaseLayout` et `CodexLayout`, aucun repli commun) ;
fiches = leur `summary`, index, méta et 404 = texte dédié ; `lib/meta-description.ts` la coupe à 160 caractères sur un mot entier
(« … », jamais après un petit mot de liaison), reprise telle quelle par `og:description` (avec `og:title`). Contrôlé par
`scripts/meta-description.test.mjs` (aucun doublon, ≤ 160, cohérente avec le résumé ou le titre).
`EYWA_E2E_SHOTS=<dossier>` enregistre des captures de /nouveautes/ à 1440, 390 et 320 px.

Durée de la porte (L90, 30-12-2026) : suite de 1 545 s avant (machine chargée ; portes précédentes 1 190 à 1 248 s ; 3 travailleurs, 3 670 s cumulées) ; après, environ 1 050 s cumulées, soit
environ 6 min estimées build compris (fichiers mesurés par lots, pas encore la porte d'un seul tenant), pour une cible de 8 min. Pour la tenir : `setupBrowser` donne un navigateur et un serveur par FICHIER, jamais
un par test ni un seul pour toute la porte (mesuré : 76 s contre 31 s, tout le WebGL passe alors par un seul processus graphique) ;
un balayage charge la page UNE fois et change largeur et texte dedans (`setText`, `sharedSweep` de `lib/title-sweep.mjs`) ;
transitions menées à leur fin (`finishTransitions` de `lib/ambience.mjs`), pas attendues ; ambiance WebGL en pause (option `paused: true`
de `newPage`/`newContext`, le réglage du bouton) quand le test ne la regarde pas, jamais pour un contraste, et jamais
`reducedMotion: 'reduce'` là où se mesurent un débordement ou des boutons : le bouton de pause y disparaît (permis, et moins cher, là où seuls
des mots ou la visionneuse sont lus) ; plusieurs textes par capture (`lib/contrast.mjs`) ;
ce qui se lit dans `dist/` se lit sans navigateur.

⚠ ClientRouter : un script `is:inline` identique sur toutes les pages ne s'exécute qu'au premier
chargement, alors que le DOM est remplacé à chaque navigation. Poser les écouteurs une seule fois
sur `document` et retrouver les éléments à chaque événement (cf. tiroir de CodexLayout, Lightbox).

## Pas de deadline

Qualité avant tout. Spec validée : `docs/superpowers/specs/2026-05-02-avatar-pandora-design.md`.

## Plan, sessions et revue UX (cadence)

Le reste à faire vit dans `.cadence/raf.yaml`, tenu par `raf`
([cadence](https://github.com/Sylad/cadence)) : chaque commit cite son lot dans le
message (`fix(L4): …`, `L2/t1`), `raf now` dit la suite, `raf check` repère les
écarts. Début et fin de session : skills `/cadence:session-start` et
`/cadence:session-close`.

**Porte de tests des vagues** (`orchestrate` de `cadence.yaml`, L38) : `build` = `cd frontend && npm run build`,
`test` = `cd frontend && npm run build && npm run test:scripts` (les tests navigateur lisent `frontend/dist`).
Il n'y a pas d'autre suite que le `node --test` des scripts. `precheck: true`.

**Analyse statique** (L75, clé `analyse:` de `cadence.yaml`, jouée par la porte de `cadence run` après `build`) : ESLint
(`frontend/eslint.config.mjs`, lancé depuis la racine : `frontend/` et `scripts/` ; typescript-eslint typé pour le TS du
tsconfig, `eslint-plugin-astro` avec ses `<script>` lus en TypeScript, `eslint-plugin-sonarjs`), `tsc --noEmit` dans
`frontend/` et ruff (`scripts/lib/ruff.mjs`, build WebAssembly officielle `@astral-sh/ruff-wasm-nodejs`, ni pip ni `.venv`).
Seuils de cadence : max-lines 400, max-lines-per-function 80, max-depth 4, max-params 5, complexity 15, cognitive 15.
L'existant est figé dans `.cadence/analyse/<outil>.json` (au 04-12-2026 : 135 ESLint, 7 tsc, 195 ruff) : seule une
violation NOUVELLE est refusée ; corriger le code, jamais la base. Changer un seuil ou une exclusion (fichiers de
`configs`) est l'affaire d'un lot `config: true`. Réglages contrôlés par `scripts/analyse-seuils.test.mjs`.

**Revue UX obligatoire** (règle de Sylvain du 2026-09-28, tous les projets perso) : toute nouvelle
page ou modification d'écran est un lot `--visible`, revu par l'agent `cadence:ux-reviewer` (captures
1440 et 390 px, écarts fondés sur une règle nommée ou une mesure) avant `raf done`. Le verdict
s'enregistre avec `raf ux <lot> "…"`, sinon `raf done` refuse. Les lots « Revue UX — … » planifient
la revue de chaque écran existant ; les écarts trouvés deviennent des sous-tâches du lot.

**Nouveautés** (page `/nouveautes/`, L14, signature commune des apps) : les entrées vivent dans
`docs/nouveautes/*.md` (captures dans `docs/nouveautes/captures/`, jamais plus de 6× plus larges que
hautes ; guillemets « » tenus par une espace fine insécable U+202F). Après tout ajout ou modification
d'une entrée, lancer `cd frontend && npm run news` (= `cadence news build` vers
`frontend/public/nouveautes-data/`) et **commiter le résultat** : Cloudflare Pages construit sans
cadence, la page lit ce JSON au build. `npm run test:scripts` échoue si le JSON versionné n'est plus à jour.
Lien permanent `/nouveautes/#<slug>` par entrée : bouton visible « Copier le lien » dans la ligne de date
(le titre est du texte ; copier ne fait ni défiler ni changer l'adresse, retour dans le libellé à largeur
réservée ; `src/lib/news-anchor.ts` + script de `nouveautes.astro`) ; arrivée sur l'ancre = entrée signalée
et focalisée, sous le bouton menu. Pastille « non vues » sur TOUS les liens Nouveautés (un seul composant
`components/NewsBadge.astro` : menu, tiroir, accueil), nombre dans le nom du bouton menu au téléphone,
bandeau « N nouveautés depuis ta dernière visite », marque « Nouveau » et séparateur « Déjà vu lors de ta
visite du … » — HORS des listes (`role="separator"` nommé entre deux `<ol>`, WCAG 1.3.1), seulement si toutes
les nouvelles sont au-dessus. Un seul script dans `BaseLayout.astro` (index léger `#eywa-news-index`,
rejoué à chaque `astro:page-load`), logique pure `src/lib/news-seen.ts` : localStorage `eywa.news.seen-v1`
= tous les slugs vus (`all: true`) ; mémoire de base posée dès la première page vue ; l'ancien format de
L14 (sans `all`, déjà chez des visiteurs) reste lu — ne jamais changer la clé ni casser ce format.

**Navigation** (consigne de Sylvain) : Nouveautés ET Plan de travail sont proposés partout où le site a une
navigation — barre latérale / tiroir du codex (Plan de travail juste après Nouveautés) et accueil (seconde
rangée « Suivre le codex » sous les deux boutons, deux liens côte à côte jusqu'à 320 px, jamais seuls sur
leur ligne). Contrôlé par `scripts/navigation.e2e.test.mjs` : accueil sans défilement à 1440×900,
1366×768 et jusqu'à 320×568 ; les 12 liens de la barre latérale visibles à 1280×720 (marges resserrées
sous 820 px de haut). La page À propos, sans menu, porte la même rangée avec un « ← Accueil » en tête
(`components/FollowLinks.astro`, partagé par l'accueil et À propos). Au téléphone, le bouton de pause de
l'ambiance est en haut à droite de l'accueil (en bas, il recouvrait « Plan de travail » à 320×568) — seuil en rem (`max-width: 30rem`, L54 : la police réglée à 24 px dans le navigateur met 600 px en page comme 400), en `position: absolute` (il défile avec la page, ainsi que le ciel : fixes, ils couvraient « clans », « faune » au texte agrandi) ; sous 400 px (ronds en haut, sous 30 rem) le contenu commence sous eux à toute taille de police (revue UX L54 : à 320 px au réglage normal, ils recouvraient le logo de 17 px), écarts entre blocs resserrés sous 600 px de haut pour que 320×568 ne défile pas. Contrôlé par `scripts/home-pause-text-size.e2e.test.mjs` (360, 390, 600, 1280 px × police 16, 24, 32 px, haut et bas de page ; 320×568, racine 16 et 17,5 px, police 17 et 18 px : boîtes des ronds et du logo sans intersection) ; un
texte agrandi (×1,25, espacement WCAG 1.4.12) fait passer un libellé à la ligne dans son lien, jamais
déborder la rangée.

**Barre latérale ou tiroir du codex** (L69) : `CodexLayout` est un conteneur (`container: eywa-codex / inline-size`) ; la barre
latérale n'est posée que si la fenêtre fait au moins 64 rem du réglage initial ET le gabarit au moins 44 em de sa police
(`@media (min-width: 64rem) { @container eywa-codex (min-width: 44em) { … } }`), sinon tiroir. Une media query seule ne voit
pas le texte agrandi par la page : à 1024 px texte 200 %, la barre de 20 rem laissait 37 % au contenu. Même double condition
dans Sidebar, SkySwitch, AtmospherePause, MetaHeader et nouveautes ; jamais de `lg:` Tailwind pour ce qui dépend du mode. Le
script du tiroir lit le mode sur la page (barre `sticky` ou `fixed`). Contrôlé par `scripts/codex-wide-text.e2e.test.mjs`.
Tiroir sous la bande (L80) : en mode tiroir, `Sidebar` commence sous la bande du haut (`top: 4.1rem`), qui passe au-dessus du voile
quand le tiroir est ouvert et ne porte plus que la croix (ciel et pause, inertes, en `visibility: hidden`) : à 320 px police 32 px,
la croix et le ciel couvraient le logo, puis « Langue Na'vi » une fois le tiroir défilé. Sous 10,75 em de gabarit, menu, pause et
ciel de la bande gardent 44 px (le ciel sortait de 16 px par la gauche). Contrôlé par `scripts/drawer-buttons.e2e.test.mjs`
(320, 390, 1280 px × police 16 et 32 px, fermé avant toute ouverture, ouvert, défilé pas à pas, refermé par Échap et par la croix ;
ronds de la bande visibles, actifs et centrés sur une ligne tiroir fermé — le ciel en `display: flex` sous 10,75 em, en ligne il tombait
de 7 px ; barre latérale de 1280 px police 16 inchangée, logo mesuré animation arrêtée à son début : il flotte de 2 px).
Grille des cartes des 7 sections (L70) : `.codex-grid` de `global.css`, colonnes d'au moins 14,5 em (`auto-fill`, 4 au plus),
jamais de `md:/xl:grid-cols-*` (points de rupture de la fenêtre, aveugles au texte agrandi : 32 mots cassés à 1440 px texte 175 %).
Titres des cartes et du bandeau en rem, JAMAIS plafonnés par leur cadre (cqi, vw) : à 390 px texte 200 %, un plafond en cqi les
laissait à 100–117 %, plus petits que le texte (WCAG 1.4.4, F94 ; revue UX de L70). Un mot trop long se coupe à ses syllabes,
avec un trait : `titleBreaks` (`lib/title-breaks.ts`) pose des U+00AD (le dictionnaire de Chromium refuse « peu-ples »,
« œu-vres » ; un mot qui porte un U+00AD perd ses césures automatiques, d'où toutes les syllabes), actives seulement en
`hyphens: manual` (L72 : jamais le dictionnaire ; 3 lettres de chaque côté, table `EXCEPTIONS` des mots anglais et na'vi, repli à 2 lettres pour les seuls bandeaux ; U+00AD retirés du texte copié par `lib/soft-hyphen-copy.ts` et absents du nom accessible par `aria-label`, contrôlé par `scripts/title-breaks.e2e.test.mjs`), posé par container query quand le cadre est plus étroit que le plus long mot (`hyphens: none` sinon : rendu à
100 % inchangé). Marges latérales du bandeau `min(…, 7cqi)`. Gabarit très étroit pour son texte (L71, `@container eywa-codex (max-width: 10.75em)`, soit 320 px texte
175 et 200 %, jamais 390 px ni 100 %) : marges latérales de la page, du bandeau et des cartes à leur taille du réglage normal
(0,5 / 0,5 / 0,75 rem), pour que la plus longue syllabe tienne (« seaux », « Mo'at'ite », « (2009) »). Détecteur commun des mots cassés : `scripts/lib/word-breaks.mjs`
(une coupure à une césure, avec trait, est permise). Mouvement réduit : tiroir, voile et bouton menu sans transition. Contrôlé
par `scripts/codex-grid-text.e2e.test.mjs` (R1 et R5 de 320 à 1440 px ; R5 : chaque titre grandit autant que le texte à 200 % ; R6 : où le mode étroit s'allume) et `title-breaks.test.mjs`.
Titres hors des listes du codex et bandeaux (L73) : `components/TitleText.astro` (`titleSegments`) met en boîte inline-block
(`.title-word`) tout mot qui porte une coupure : il passe entier à la ligne et ne se coupe que s'il est plus large qu'elle ;
espace insécable avant « : ; ! ? » ; titre anglais (`lang="en"`, vidéos) coupé à la seule table `EN_EXCEPTIONS`, jamais à
la division française. Une adresse (« refactoringui.com ») passe à la ligne avant son point (`<wbr>`). Contrôlé par
`scripts/title-breaks-pages.e2e.test.mjs` (P4 : aucun défilement de côté de 100 à 200 % par pas de 5 sur /about/ ; P5 : mot
coupé alors qu'il tenait ; P6 : syllabes anglaises).
Fiches du codex (L74) : h1 et intertitres en deux versions (`TitleText dual`, `proseHtml` de `lib/prose-breaks.ts` qui passe
`entry.rendered.html` : Sätteri, le moteur Markdown d'Astro 7, refuse les plugins rehype sans dépendance de plus) — texte
d'origine (`.title-plain`) et boîtes de mots (`.title-boxed`), celles-ci seulement sous 17,5 em de gabarit `eywa-codex` :
même invisibles, les boîtes changeaient l'arrondi d'une ligne pleine au pixel près (« Iknimaya », 1024 px). Noms de personnes
jamais coupés (`EXCEPTIONS` sans trait ; titre de carte à l'espacement normal sous 7 em de carte, pour « Ateyo'itan »). Texte courant : césure du navigateur sous 10 em de colonne (`hyphens: auto`,
`hyphenate-limit-chars: 10 5 5` depuis L77 : à « 6 3 3 », 91 suites de 4 lignes à trait ou plus, 18 à « 8 4 4 », 0 ensuite, 3 de suite au plus, contrôlé par P9) ; noms de personnes
(`PERSON_NAMES` de `lib/prose-breaks.ts`) en `<span class="prose-name">` (`hyphens: manual`), jamais césurés dans le texte des
fiches et des Nouveautés (revue UX de L74, M1 : 313 « Qua-ritch », « Ron-gloa »… ; P8) — un nouveau nom de 8 lettres ou plus s'y ajoute (liste exportée en `PERSON_NAME_SOURCE`, lue par P8) ; Chromium ne césure pas un mot collé à une espace insécable (guillemets), d'où un `<span>` nu
autour (`proseSegments`). Voile et titre resserrés sous 12,5 em. À propos : sources et sites sur deux colonnes seulement si la
page fait 24 em de sa police (768 px texte 195 % débordait) ; règle « adresse » unique `addressParts`. Contrôlé par P7 à P9 (toutes
les fiches) de `title-breaks-fiches.e2e.test.mjs`, P2, P3 et P4 (texte contre le bord de sa carte) de `title-breaks-pages.e2e.test.mjs` et `prose-breaks.test.mjs`.

Typographie du texte courant (L76) : résumé d'une fiche (`summary` du front matter) rendu par `proseInlineHtml`
(`lib/prose-breaks.ts`, via `ProseText.astro`) en tête de fiche ET sur sa carte (`EntryCard`) : emphase Markdown `*…*`,
`_…_`, `**…**` en `<em>`/`<strong>` (« *Pandora Botanical Anatomy* », Grace, montrait ses astérisques), en romain dans le
résumé déjà italique. Espace insécable avant « : ; ! ? » au build dans tout le texte courant (`frenchSpaces` de
`lib/title-breaks.ts`, repris par `proseHtml` et `proseInlineHtml` : U+00A0 devant « : », U+202F devant les autres) ET
dans tout texte de toutes les pages (2e passe de L76) : texte écrit à la main dans un `.astro` en `&nbsp;:` / `&#8239;?`
(À propos, Langue), données passées par `frenchSpaces` (descriptions des vidéos, titres du Plan de travail, titre et
`aria-label` des cartes, phrase d'heure du ciel), `&nbsp;:` dans `SectionCredit` et le libellé caché de « Copier le lien ».
T3 parcourt TOUTES les pages de `dist/` (aucune liste à la main) : une page oubliée rougit.
Lueur des termes du lore (`lib/bio-terms.ts`, passée au script de CodexLayout par `define:vars`) : mots entiers seulement,
« s » de pluriel compris (jamais « Pandora » dans « Pandorapedia »). Contrôlé par `scripts/prose-typography.e2e.test.mjs`,
`bio-terms.test.mjs` et `prose-breaks.test.mjs`.

Toutes les pages (L78, QA de L74 : « Avata|r » sans trait sur /films/avatar-2009/ quand la feuille de CodexLayout ne chargeait pas) : le conteneur `eywa-codex` est déclaré dans `global.css`, avec les règles qui l'interrogent, et la version SÛRE d'un titre `dual` (boîtes) est celle par défaut — `.title-plain` ne s'affiche que sous `@container eywa-codex (width > 17.5em)`. Les titres passent par `TitleText` (MetaHeader de Nouveautés et Plan de travail en `dual`, h3 d'À propos), sauf deux : le h1 de `404.astro`, texte nu (« n'existe » sans coupure permise, réglé par sa propre feuille), et le titre des cartes (`EntryCard.astro`), qui appelle `titleBreaks` sans boîtes de mots (grille L70). Copie d'un titre `dual` (L79) : `lib/soft-hyphen-copy.ts` retire du HTML copié la version masquée (`.title-plain` ou `.title-boxed`), sinon le titre était doublé au collage riche (C4 de `title-breaks.e2e.test.mjs`). Une adresse passe à la ligne entre les mots de son nom (`addressParts(name, words)`, « refactoring / ui.com »), jamais avec un trait. Contrôlé par `scripts/all-routes-breaks.e2e.test.mjs` sur toutes les routes de `dist/` : R1 (320 px AVEC la barre de défilement classique d'un Chrome de bureau, soit 305 px de page ; texte 175 et 200 % posé sur la page, 32 et 35 px, ET réglé dans le navigateur à 28 et 32 px par `Page.setFontSizes` — QA de prod du 25-11 : sans barre ni réglage du navigateur, « Claud|e », « Augustin|e », « unobtainium. » passaient ; tiroir fermé compris, il est mis en page), R2 (seule la feuille globale servie), R3 (1440 px texte 100 % : rien de coupé, versions d'origine). Sous 10,75 em de gabarit (`eywa-codex`, et `eywa-about` sur À propos) : marge de la page à 0,25 rem, tiroir sur toute la largeur avec ses libellés en `TitleText` (`aria-label` sans U+00AD), capitales espacées ramenées à l'espacement normal ; jamais à 100 %.

**Plan de travail** (page `/plan-de-travail/`, L20, modèle evatosorus/finance-tracker) : en cours, prévu,
récemment livré, rendue **au build** depuis `.cadence/raf.yaml` (`src/lib/plan-public.ts`, lu depuis
`frontend/` : `../.cadence/raf.yaml`, vrai aussi sur Cloudflare Pages dont la commande est
`cd frontend && …`). `raf.yaml` absent ou sans `lots` = build en échec. Ne sont publiés que les lots
`visible: true`, non abandonnés, qui ont un **titre public** : champ `public:` du lot, sinon titre de la
Nouveauté la plus récente qui le cite ; les lots « Revue … » exigent un `public:` ; sinon masqués. Liste
blanche : id (en `data-id` seulement), titre public, état, date de livraison, étapes faites/total
(abandonnées exclues). Jamais notes, verdicts UX, raisons, titres bruts ni titres d'étapes —
`scripts/plan-page.e2e.test.mjs` le vérifie sur tout `dist/`. Un `public:` non conforme (> 80 caractères,
« / », fichier, identifiant de lot, nom de technique, sujet de sécurité) fait échouer le build : écrire
`public:` en français pour le lecteur. Dates par le formateur unique `src/lib/format-date.mjs`
(« 1er octobre 2026 »), rendues dans les pages par `components/FrDate.astro` (ordinal en exposant, qui
garde sa casse dans les lignes en capitales). En-tête commun aux deux pages méta : `components/MetaHeader.astro`.
