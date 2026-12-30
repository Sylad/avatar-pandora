# Eywa — Codex de Pandora

[![Built with Claude Code](https://img.shields.io/badge/Built%20with-Claude%20Code-D97757?logo=anthropic&logoColor=white)](https://claude.com/claude-code)
[![Reviewed with Codex](https://img.shields.io/badge/Reviewed%20with-Codex-111827?logo=openai&logoColor=white)](https://openai.com/codex)
[![Astro 7](https://img.shields.io/badge/Astro-7-FF5D01?logo=astro&logoColor=white)](https://astro.build)
[![Three.js](https://img.shields.io/badge/Three.js-R3F-000000?logo=three.js&logoColor=white)](https://r3f.docs.pmnd.rs)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

> *« Je te vois. »*

Un codex visuel de l'univers Avatar (Pandora, clans Na'vi, faune, flore, langue, films), construit comme cadeau pour ma nièce Eva, fan absolue de l'œuvre de James Cameron.

**Code et contenu construits en pair-programming avec [Claude Code](https://claude.com/claude-code), puis relus et ajustés avec Codex.** Direction artistique humaine, implémentation assistée, aucune IA au runtime. Voir [HOW-IT-WORKS.md](./HOW-IT-WORKS.md) pour le détail : site entièrement statique, fiches du codex pré-rédigées à build-time.

🌐 **Live** : [https://avatar-pandora-12q.pages.dev](https://avatar-pandora-12q.pages.dev) — accessible partout dans le monde via Cloudflare Pages.

![Landing — EYWA logo et Hometree en fond, particules bioluminescentes](docs/screenshots/01-landing-banshee.png)

Le site est aussi un labo perso : 4ᵉ projet où j'explore des stacks que je ne croise pas dans mon métier de dev Java côté serveur. Ici, c'est WebGL (R3F + Three.js), animations GSAP, et le paradigme islands d'Astro.

## Aperçu

- **Page d'accueil** — landing à viewport unique : logo Eywa (le `V` caché du `W` recompose le prénom **Eva** de la dédicataire) + définition d'Eywa cliquable + tagline + 2 CTAs, et dessous les liens **Nouveautés** (pastille des nouveautés non vues) et **Plan de travail**. En fond, six images de Pandora se cross-fadent en boucle de 75 s (Pandora globe → Banshee → Hometree → Hallelujah → Metkayina → Fire & Ash), pendant qu'un champ de particules WebGL synchronisé sur le même clock change de palette par scène. Pas de scroll forcé : le visiteur s'assoit, l'atmosphère bouge autour de lui. Un bouton rond de **pause** (WCAG 2.2.2), présent aussi sur toutes les pages du codex, fige images, particules et animations de fond ; le choix est mémorisé, et le bouton disparaît en mouvement réduit.
- **Codex** — sidebar 320 px sticky avec 8 sections : Pandora (lune, Eywa, biomes, sites sacrés), Clans Na'vi (Omatikaya, Metkayina, Ash People, Tipani, Tlalim…), Bestiaire (ikran, toruk, thanator, tulkun, pa'li, ilu, skimwing, médusoïde, windray, nightwraith…), Flore (Hometree, Arbre des Âmes, woodsprites, plantes hélicoptères…), Personnages (23 figures de la saga, enfants Sully en détail, Quaritch, Mo'at, Tonowari, Ronal, Eytukan, Trudy Chacon, Spider, Varang…), Langue Na'vi (alphabet, grammaire, lexique de Paul Frommer), Films (Avatar 2009, La Voie de l'Eau 2022, Fire and Ash 2025, Avatar 4 et 5 à venir), Engins (vaisseaux, AMP suit, Sea Dragon…).
- **Effets bioluminescents** — mousse lumineuse qui s'allume autour du doigt ou de la souris sur l'accueil et le codex (taches qui s'étendent puis s'éteignent en 3 s, 4,2 s au toucher ; quelques taches faibles au repos ; masquée sous chaque ligne de texte, image, contrôle et sous le menu ; un glissement du doigt n'allume rien ; arrêtée par la pause, absente en mouvement réduit — `components/BioMoss.astro`, testée par `scripts/bio-moss.e2e.test.mjs`), halo cyan qui suit le curseur, cartes du codex qui dorment au repos (image dans la pénombre) et s'éveillent comme la mousse Pandora sous les pas de Jake — au survol de la souris, au clavier (Tab) et au toucher (une carte à la fois, rendormie 1,4 s après le lever du doigt) : liseré qui pulse (en `opacity` seulement), image qui s'éclaire, titre cyan, spores qui montent ; figées par la pause, immobiles en mouvement réduit où l'éveil reste lisible — `components/EntryCard.astro`, testées par `scripts/entry-card-awake.e2e.test.mjs` ; ikrans (quatre ailes, longue queue) qui traversent de temps en temps les bandeaux Pandora et Bestiaire, un toucher ou un clic sur le bandeau en appelle un (battement souple : abattée rapide, relevée repliée, ailes arrière en retard), sous le texte et sans prendre de clic, figés par la pause, absents en mouvement réduit — `components/IkranSky.astro` + `lib/ikran.ts`, testés par `scripts/ikran.test.mjs` et `scripts/ikran-sky.e2e.test.mjs`; mots qui scintillent en cyan quand on les survole, sidebar qui respire (item actif pulse en 4 s).
- **Eau vivante** — sur les fiches de l'océan (Metkayina, La Voie de l'eau, Tulkun, Akula, Payakan : front matter `water: true`, seulement une image où l'on voit l'eau), le bandeau ondoie sous le doigt ou la souris : un anneau naît au point touché, s'élargit et réfracte l'image (rendu WebGL, canevas transparent hors des anneaux posé sur l'`<img>`, qui reste intacte), le plancton lumineux dérive et s'en écarte, une goutte tombe de temps en temps sans geste. Au doigt, un toucher fait l'onde au lieu d'ouvrir la visionneuse ; le bouton **« Agrandir »** du coin du bandeau l'ouvre (doigt et clavier), le clic de la souris aussi. Pause : l'eau se fige, le toucher rouvre la visionneuse ; mouvement réduit : aucun rendu, image fixe ; sans WebGL ou contexte perdu : image fixe — « Agrandir » ouvre la visionneuse dans tous ces cas. Un seul contexte WebGL par arrivée sur une fiche. Coût borné (texture 1024 × 512, canevas ≤ 1,5 × et ≤ 1600 px de large, 8 anneaux, 30 à 48 points, boucle seulement bandeau visible) — `components/WaterRipple.astro` + `lib/water.ts`, testés par `scripts/water.test.mjs` et `scripts/water-ripple.e2e.test.mjs`.
- **Jour et nuit** — l'ambiance suit l'heure **locale** du visiteur (celle de son appareil, fuseau et heure d'été compris) : plein jour de 8 h à 17 h, la nuit tombe de 17 h à 22 h (lueur de crépuscule la plus forte vers 19 h 20), nuit noire de 22 h à 5 h, aube de 5 h à 8 h. À mesure que la nuit vient, l'image des bandeaux s'assombrit sous une teinte bleu nuit, la forêt s'illumine d'une lueur cyan et des points bioluminescents palpitent (bandeaux du codex et pied de l'accueil). Le ciel est posé avant la première image : pas d'éclair de jour la nuit. Un rond **« Jour et nuit »**, à côté de la pause (accueil et codex), ouvre trois choix — **Selon ton heure** (par défaut ; le panneau dit l'heure et la phase du ciel), **Jour**, **Nuit** — au clavier comme au doigt ; le choix est mémorisé pour tout le site (navigation et rechargement). Pause : tout se fige ; mouvement réduit : rien ne palpite, le réglage reste. `lib/day-night.ts` + `components/SkySwitch.astro`, testés par `scripts/day-night.test.mjs`, `scripts/day-night.e2e.test.mjs` et `scripts/sky-switch.e2e.test.mjs`.
- **Gabarit commun** (accueil, À propos, codex) — un lien « Aller au contenu » est le premier arrêt de Tab sur chaque page (caché hors focus, il amène sur le contenu principal) ; la barre latérale porte deux repères distincts (« Navigation du codex » et « Sections du codex ») ; le texte nu posé sur les particules prend la classe `.codex-text-veil` (voile sombre, `global.css`), appliquée aux intros de section de Vidéos. Testé par `scripts/template-ux.e2e.test.mjs`.
- **Vidéos** — cartes de vidéos YouTube ; la vignette est `hqdefault.jpg`, améliorée en `maxresdefault.jpg` côté navigateur. Une fiche de `src/content/videos-list/` dont la haute définition répond 404 déclare `maxres: false` : la page ne la demande alors jamais (pas d'erreur console). Testé par `scripts/video-thumb.test.mjs`.
- **À propos** — la dédicace à Eva, l'explication du logo, la stack technique, les sources.
- **Nouveautés** et **Plan de travail** — le journal de ce qui a changé (le texte alternatif d'une capture est celui déclaré dans l'entrée, `alt:` ; repli sur le titre de l'entrée s'il manque), et ce qui est en cours, prévu et récemment livré (généré au build depuis le plan du projet, titres publics seulement).

## Galerie

| | |
|---|---|
| ![Eywa codex entry](docs/screenshots/02-codex-eywa.png) | ![Clans Na'vi index](docs/screenshots/03-codex-clans.png) |
| Entrée codex `/pandora/eywa/` — la déesse-réseau, le *tsaheylu*, le clin d'œil EVA / EYWA. | Index Clans Na'vi — hero 21:9 avec Jake & Neytiri + grille de cards image-first. |
| ![Bestiaire](docs/screenshots/05-bestiaire.png) | ![Page À propos](docs/screenshots/04-about.png) |
| Bestiaire — banshee de montagne en hero, cards Ikran / Toruk / Thanator. | Page À propos — la dédicace, la stack, et l'aveu "vibe coded with Claude Code". |

## Stack technique

| Couche | Choix |
|---|---|
| Frontend | **Astro 7** (paradigme islands, statique-first), **React 19** pour les îlots interactifs, **TypeScript strict** |
| Style | **Tailwind CSS 4** (vite plugin + tokens `@theme`), palette bioluminescente Pandora custom |
| WebGL | **@react-three/fiber** + **@react-three/drei** + **three** — ParticleField shader GLSL custom |
| Animation | **GSAP** (animations + ScrollTrigger réservé Plan 2 si besoin) |
| Contenu | **Astro Content Collections** (markdown + Zod schema) |
| Backend | **Aucun** — site 100 % statique ; l'ancien proxy d'images Fandom (NestJS + Cloudflare Function) et le backend NestJS ont été retirés le 01-10-2026 |
| Dev local | `npm run dev` dans `frontend/` (Node ≥ 22.23.4, 22.23.5 épinglé dans `.nvmrc`) |
| Infra public | **Cloudflare Pages** — build auto sur push, CDN mondial, HTTPS auto, free tier généreux |

## Sources canoniques pour le contenu

- **[Avatar Fandom](https://james-camerons-avatar.fandom.com/)** — wiki communautaire avec page dédiée pour chaque créature, lieu, personnage, objet de Pandora. Source de texte ; ce n'est plus une source d'images (le proxy a été retiré le 01-10-2026, Fandom répondant par un défi anti-robot).
- **[Pandorapedia](https://www.pandorapedia.com/)** — encyclopédie officielle Disney/20th Century pour le lore canonique.
- **[Naviteri.org](https://naviteri.org/)** — blog du Dr Paul Frommer, créateur de la langue Na'vi.
- **Synthèse Claude Code** — chaque entrée du codex est une réécriture personnelle en français, pas un copier-coller.

## Développement local

Pré-requis : Node ≥ 22.23.4 (Astro 7 refuse de démarrer en dessous ; 22.23.5 épinglé dans `.nvmrc`), npm.

```bash
cd frontend
nvm use      # lit .nvmrc (22.23.5)
npm install
npm run dev
# → http://localhost:4321
```

## Tests

Le site n'a plus de backend : c'est le build qui valide la cohérence (Content Collections + schéma Zod, types, intégrations Astro). Les pages Nouveautés et Plan de travail, la navigation et le menu du téléphone sont testés dans un navigateur sur le site construit (Node ≥ 22.18, Chromium via `playwright-core`), dont le contraste du texte du codex (fiches et résumés de cartes) au pire pixel, voile sombre sous le texte (WCAG 1.4.3), et l'espacement des paragraphes du corps des fiches (règle `.entry-body` de `global.css`, mesurée sur toutes les fiches à 390 px), la taille de base du texte en pourcentage (`html { font-size: 109.375% }`, soit 17,5 px au réglage par défaut du navigateur, qui suit la taille de police réglée — WCAG 1.4.4 ; `scripts/text-size.e2e.test.mjs` : les 81 pages construites, police du navigateur réglée à 16, 18, 20, 24 et 32 px × largeurs 320, 375, 390, 414 et 480 px, sans défilement horizontal ni texte coupé par son cadre ; au réglage par défaut, aucun mot coupé en son milieu sur aucune page de 320 à 414 px ; les titres de fiche suivent la largeur de la colonne — `.entry-title`, `clamp(1.3rem, 10cqi, 2.25rem)`, `cqi` = largeur de la colonne, barre de défilement exclue — et `overflow-wrap: anywhere` sur `h1`/`h2` ne coupe un mot qu'en dernier recours, police agrandie ; sur `body` la même règle ne joue que sous 19,9 rem de large ; points de rupture de la navigation en rem, `64rem`, pour que barre latérale et bouton menu suivent la police réglée), le lien « Aller au contenu » (premier arrêt de Tab, avant la barre latérale) et le bouton menu fixe, contenu dans la bande du haut au défilement.

Ce que la QA attend du site public (accueil, Nouveautés, une fiche par section : `.entry-body` non vide, vide ≥ 16 px entre deux paragraphes à 390 et 1440 px) est écrit dans [`docs/qa/expectations.md`](docs/qa/expectations.md), et ses mesures sur les fiches sont rejouées par `scripts/qa-expectations.test.mjs`.

```bash
cd frontend && npm run build   # 87 pages (dont 404.html)
npm run test:scripts           # node --test ../scripts/*.test.mjs, CADENCE_TEST_WORKERS fichiers à la fois (4 par défaut)
```

Build et tests : environ 6 min estimées à 3 travailleurs (environ 20 min avant le lot L90) ; les règles qui tiennent cette durée sont dans `CLAUDE.md`, section « Tests ».

## Build & déploiement

### Cloudflare Pages (seule cible)

Auto-déploiement à chaque push sur `main` via l'intégration GitHub. Voir **[DEPLOY.md](./DEPLOY.md)** pour la procédure complète (build settings, custom domain).

Livraison : `cadence deliver` (voir `cadence.yaml`). Jusqu'au 01-10-2026, une copie tournait aussi sur un NAS Synology (Docker + nginx) ; elle a été retirée.

## Architecture du repo

```
avatar-pandora/
├── README.md                 ← ce fichier
├── DEPLOY.md                 ← guide Cloudflare Pages
├── LICENSE                   ← MIT (voir disclaimer Avatar IP plus bas)
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/       ← EywaLogo, Sidebar, EntryCard, cinema/
│   │   ├── content/          ← markdown du codex (~40 entries)
│   │   ├── layouts/          ← BaseLayout, CodexLayout
│   │   ├── pages/            ← landing + codex + entries dynamiques
│   │   └── styles/global.css
└── docs/superpowers/
    └── specs/                ← spec design initial
```

## Crédits

- **Code & contenu** — Sylvain Ladoire ([@Sylad](https://github.com/Sylad)), avec [Claude Code](https://claude.com/claude-code) comme pair-programmeur principal, puis Codex pour la relecture, les corrections ciblées et les itérations
- **Univers Avatar** — James Cameron, 20th Century Studios, et toute l'équipe créative derrière Pandora
- **Langue Na'vi** — Dr Paul Frommer
- **Images** — images officielles des films, © 20th Century Studios, crédit discret sous chaque image, sous chaque liste de section et dans À propos (décisions de Sylvain du 19-11 et du 20-11-2026) : images de Pandorapedia, plans officiels publiés sur les pages des films d'avatar.com et images des films fournies par Sylvain, pour toutes les fiches illustrées, personnages compris. La source exacte, le réglage et l'empreinte de chaque image sont notés dans `scripts/illustrations/films.json`, que `films.py` lit pour refaire les WebP. Les fiches renvoient vers leur fiche officielle sur Pandorapedia quand elle existe. Quatre ambiances sans sujet précis des films (atmosphère de Pandora, nuit bioluminescente, clans Anurai et Tipani) gardent une illustration générée en local avec le modèle libre Stable Diffusion XL base 1.0 (licence CreativeML Open RAIL++-M ; `generer.py` et `preparer.py`, réglages dans `illustrations.json`). Sept fiches sans image officielle sûre gardent le visuel par défaut aux couleurs d'Eywa : glow snake, vallée Mo'ara, et les cinq fiches ajoutées le 2-12-2026 (Tlalim, médusoïde, windray, nightwraith, Avatar 4 et 5), écrites sans image. Ces fiches nouvelles citent leurs sources en fin de texte, avec leur adresse. Aucun fan-art, aucune image de wiki, aucune image générée d'une créature, d'un personnage ou d'un lieu nommé des films. Toutes les pages portent `noindex, nofollow`

## Disclaimer Avatar IP

> *Avatar*®, *Pandora*, *Na'vi* et l'ensemble de l'univers fictionnel auquel ce site fait référence sont la propriété de **James Cameron** et de **20th Century Studios** (Disney). Ce site est un projet personnel non-commercial à vocation de découverte et de partage entre fans, sans aucune affiliation avec les ayants-droits officiels.
>
> Les fiches du codex montrent des images officielles des films (© 20th Century Studios, crédit sous chaque image) ; aucune image de wiki ni de fan n'est affichée, et seules quatre ambiances sans sujet précis des films sont des illustrations générées en local. Le site n'est pas indexé par les moteurs de recherche. Le contenu textuel (descriptions des créatures, clans, personnages, lieux) est une synthèse personnelle en français, écrite à partir de connaissances publiques sur la franchise — pas une copie du contenu Pandorapedia ou autres wikis.
>
> Pour toute demande relative à la propriété intellectuelle Avatar, contacter directement 20th Century Studios.

## Licence

Le **code source** de ce site est sous licence MIT — voir [LICENSE](./LICENSE).

Le **contenu textuel** (descriptions du codex en français, dans `frontend/src/content/`) est mis à disposition sous **[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)** — réutilisable pour usage non-commercial avec attribution, sous la même licence.

L'**univers Avatar** lui-même n'est pas couvert par ces licences (voir disclaimer ci-dessus).

---

*« Je te vois, Eva. » — Pandora est ton terrain de jeu désormais.*
