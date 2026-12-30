// Outils communs aux tests navigateur sur le site CONSTRUIT (frontend/dist) :
// petit serveur statique + Chromium via playwright-core (skip propre s'il manque).
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { after } from 'node:test';
import { pauseAmbience } from './ambience.mjs';

export const DIST = fileURLToPath(new URL('../../frontend/dist/', import.meta.url));

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp4': 'video/mp4',
};

function serveDist() {
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (path.includes('..')) { res.writeHead(400).end(); return; }
    let file = join(DIST, path);
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

// Requêtes vers le serveur local perdues par Chromium quand les interfaces réseau de la machine changent
// (`net::ERR_NETWORK_CHANGED` : conteneurs d'autres runs qui naissent ou meurent sur Big-Blue). La page se
// chargeait alors sans sa feuille ou sans un module (porte de L76 : mousse jamais montée, « plai-nes » césuré au
// réglage normal faute de la règle `hyphens: none`) — un défaut de la machine, pas du site. `goto` est rejoué (3 fois
// au plus) si la navigation ou une requête de la page a échoué ainsi ; si la 3e tentative perd encore une requête, `goto`
// échoue avec la liste des requêtes perdues (jamais le 200 d'une page amputée rendu en silence). Toute autre requête
// perdue reste une erreur visible du test (diagnostic), jamais rejouée.
const NETWORK_CHANGED = /ERR_NETWORK_CHANGED/;
export function guardNetwork(page, t) {
  if (page.__eywaGuarded) return;
  page.__eywaGuarded = true;
  const goto = page.goto.bind(page);
  page.goto = async (url, options) => {
    for (let attempt = 1; ; attempt++) {
      const lost = [];
      const onFail = (r) => {
        const why = r.failure()?.errorText ?? '';
        if (NETWORK_CHANGED.test(why)) lost.push(r.url());
        // ERR_ABORTED : requête coupée par la navigation suivante ou par le test, bruit normal.
        else if (!/ERR_ABORTED/.test(why)) t.diagnostic(`requête perdue (${why}) : ${r.url()}`);
      };
      page.on('requestfailed', onFail);
      try {
        const res = await goto(url, options);
        if (!lost.length) return res;
        // Dernière tentative encore amputée : la page servie n'est pas celle du site, le dire au lieu de rendre son 200.
        if (attempt >= 3) {
          throw new Error(`réseau de la machine changé à chaque tentative (${attempt}) : ${url} chargée sans ${lost.length} requête(s) — ${lost.join(', ')}`);
        }
        t.diagnostic(`réseau de la machine changé, ${url} rechargée (${lost.length} requête(s) perdue(s))`);
      } catch (e) {
        // La navigation peut aussi mourir sans nommer la cause (L90 : « interrupted by another navigation to
        // chrome-error:// ») : la requête perdue relevée pendant l'essai la dit.
        if (!(NETWORK_CHANGED.test(String(e?.message)) || (lost.length && /chrome-error:/.test(String(e?.message)))) || attempt >= 3) throw e;
        t.diagnostic(`réseau de la machine changé, ${url} rechargée (navigation perdue)`);
      } finally {
        page.off('requestfailed', onFail);
      }
    }
  };
}

// Chromium et serveur du FICHIER de tests (L90) : un processus Node par fichier, donc un seul lancement par fichier et par
// réglage de `scrollbars`, au lieu d'un par test. Jamais un navigateur commun à plusieurs fichiers : tous passeraient par
// son unique processus graphique (rendu logiciel), mesuré 2,4 fois plus lent que trois navigateurs (76 s contre 31 s).
const shared = new Map();
let server = null;

async function launchBrowser(scrollbars) {
  let chromium;
  try {
    const require = createRequire(new URL('../../frontend/package.json', import.meta.url));
    ({ chromium } = require('playwright-core'));
  } catch {
    return { skip: 'playwright-core non installé' };
  }
  // Chromium sans tête lancé SANS DISPLAY ni WAYLAND_DISPLAY (L32) : sous WSL2, ces variables (WSLg)
  // font parfois attendre le processus GPU 70 à 105 s avant la première image (mesuré : 1 lancement
  // sur 3 environ avec, 0 sur 20 sans) ; les tests qui attendent une image dépassaient leurs 30 s.
  const env = { ...process.env };
  delete env.DISPLAY;
  delete env.WAYLAND_DISPLAY;
  try {
    return { browser: await chromium.launch({ env, ...(scrollbars ? { ignoreDefaultArgs: ['--hide-scrollbars'] } : {}) }) };
  } catch (e) {
    return { skip: `Chromium indisponible (${String(e.message).split('\n')[0]})` };
  }
}

after(async () => {
  for (const launched of shared.values()) await (await launched).browser?.close();
  if (server) (await server).close();
});

// Renvoie { browser, base } ou null (test passé en skip). `browser` ouvre des contextes propres au test (stockage, réglages
// et caches séparés), tous fermés à la fin du test ; le navigateur lui-même est fermé à la fin du fichier.
// `scrollbars: true` garde les barres de défilement classiques (15 px) : Chromium sans tête les
// masque, et un débordement qui ne se voit qu'avec elles (clientWidth < largeur de la fenêtre) échappe alors.
export async function setupBrowser(t, { scrollbars = false } = {}) {
  // Navigateur tombé pendant un test : le test suivant en relance un, il n'hérite pas de la panne.
  const previous = await shared.get(scrollbars);
  if (!previous?.browser?.isConnected()) shared.set(scrollbars, launchBrowser(scrollbars));
  const { browser, skip } = await shared.get(scrollbars);
  if (skip) {
    t.skip(skip);
    return null;
  }
  server ??= serveDist();
  const contexts = [];
  // Délais par défaut de Playwright (30 s) relevés (L68) : ce sont des garde-fous contre un blocage, pas une exigence.
  // Sous charge 40-70 (autres runs sur Big-Blue), un `goto` jusqu'à `load` ou une action dont Playwright attend la
  // stabilité sur deux images dépassait 30 s sans aucun défaut de la page ; le délai du test borne toujours l'ensemble.
  // `paused: true` : ambiance du site en pause (L90), rien d'autre ne change à l'écran.
  const newContext = async ({ paused = false, ...options } = {}) => {
    const context = await browser.newContext(options);
    if (paused) await pauseAmbience(context);
    contexts.push(context);
    context.setDefaultTimeout(120_000);
    context.setDefaultNavigationTimeout(180_000);
    context.on('page', (page) => guardNetwork(page, t));
    return context;
  };
  // Comme browser.newPage de Playwright : un contexte par page, fermé avec elle.
  const newPage = async (options) => {
    const context = await newContext(options);
    const page = await context.newPage();
    guardNetwork(page, t);
    page.close = () => context.close();
    return page;
  };
  t.after(() => Promise.all(contexts.map((c) => c.close().catch(() => {}))));
  return { browser: { newContext, newPage }, base: `http://127.0.0.1:${(await server).address().port}` };
}

// Attend `n` images rendues (requestAnimationFrame), sans délai propre : seul celui du test borne l'attente (L60).
// - Première image d'une page : le processus GPU de Chromium (SwiftShader) met parfois jusqu’à une minute à démarrer, plus
//   souvent sous charge ; d'ici là aucune image n'est produite, et la première capture ou le premier
//   `scrollIntoViewIfNeeded` (qui en attendent une) dépassaient leur délai de 30 s.
// - Après un redimensionnement : l'événement `resize` et les rappels ResizeObserver partent au rendu d'une image,
//   pas après un délai fixe ; deux images garantissent qu'ils ont tourné.
// Attend la FIN des transitions et animations finies (iterations ≠ Infinity) de l'élément `selector` n° `index` et de
// ses descendants, pseudo-éléments compris, sur l'horloge de la page (L68) — au lieu d'un délai fixe au mur du runner :
// sous charge, la page produit peu d'images et une transition de 700 ms n'avait parfois pas commencé 900 ms après le
// survol (brightness encore 0,55). Renvoie la durée PROPRE de chacune, lue dans la page ({ prop, end } : délai +
// durée active en ms, `prop` = propriété de la transition ou nom de l'animation), pour que le test garde son exigence
// de temps (ex. « éclairée en 900 ms ») sans la mesurer à la montre de Playwright. Appeler après le geste (et après
// `nextFrames` si le geste passe par un état CSS comme :hover) : getAnimations() recalcule le style et crée les transitions.
export function settleAnimations(page, selector, index = 0) {
  return page.evaluate(async ([sel, i]) => {
    const el = document.querySelectorAll(sel)[i];
    const finite = el.getAnimations({ subtree: true })
      .filter((a) => a.effect && a.effect.getComputedTiming().iterations !== Infinity);
    const timings = finite.map((a) => ({
      prop: a.transitionProperty ?? a.animationName ?? '',
      end: a.effect.getComputedTiming().endTime,
    }));
    // Une transition remplacée (état changé entre-temps) rejette `finished` : elle ne bloque pas l'attente.
    await Promise.all(finite.map((a) => a.finished.catch(() => {})));
    return timings;
  }, [selector, index]);
}

export function nextFrames(page, n = 2) {
  return page.evaluate((count) => new Promise((resolve) => {
    const step = () => (--count <= 0 ? resolve() : requestAnimationFrame(step));
    requestAnimationFrame(step);
  }), n);
}

// Contrastes mesurés en pixels : lib/contrast.mjs (L90), repris ici pour les tests qui les importent d'ici.
export { ringContrasts, worstPixelContrast, worstPixelContrasts } from './contrast.mjs';
