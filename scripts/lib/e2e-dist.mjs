// Outils communs aux tests navigateur sur le site CONSTRUIT (frontend/dist) :
// petit serveur statique + Chromium via playwright-core (skip propre s'il manque).
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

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
        if (!NETWORK_CHANGED.test(String(e?.message)) || attempt >= 3) throw e;
        t.diagnostic(`réseau de la machine changé, ${url} rechargée (navigation perdue)`);
      } finally {
        page.off('requestfailed', onFail);
      }
    }
  };
}

// Renvoie { browser, base } ou null (test passé en skip) ; ferme tout en fin de test.
// `scrollbars: true` garde les barres de défilement classiques (15 px) : Chromium sans tête les
// masque, et un débordement qui ne se voit qu'avec elles (clientWidth < largeur de la fenêtre) échappe alors.
export async function setupBrowser(t, { scrollbars = false } = {}) {
  let chromium;
  try {
    const require = createRequire(new URL('../../frontend/package.json', import.meta.url));
    ({ chromium } = require('playwright-core'));
  } catch {
    t.skip('playwright-core non installé');
    return null;
  }
  // Chromium sans tête lancé SANS DISPLAY ni WAYLAND_DISPLAY (L32) : sous WSL2, ces variables (WSLg)
  // font parfois attendre le processus GPU 70 à 105 s avant la première image (mesuré : 1 lancement
  // sur 3 environ avec, 0 sur 20 sans) ; les tests qui attendent une image dépassaient leurs 30 s.
  const env = { ...process.env };
  delete env.DISPLAY;
  delete env.WAYLAND_DISPLAY;
  let browser;
  try {
    browser = await chromium.launch({ env, ...(scrollbars ? { ignoreDefaultArgs: ['--hide-scrollbars'] } : {}) });
  } catch (e) {
    t.skip(`Chromium indisponible (${String(e.message).split('\n')[0]})`);
    return null;
  }
  // Délais par défaut de Playwright (30 s) relevés (L68) : ce sont des garde-fous contre un blocage, pas une exigence.
  // Sous charge 40-70 (autres runs sur Big-Blue), un `goto` jusqu'à `load` ou une action dont Playwright attend la
  // stabilité sur deux images dépassait 30 s sans aucun défaut de la page ; le délai du test borne toujours l'ensemble.
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (options) => {
    const context = await newContext(options);
    context.setDefaultTimeout(120_000);
    context.setDefaultNavigationTimeout(180_000);
    context.on('page', (page) => guardNetwork(page, t));
    return context;
  };
  const newPage = browser.newPage.bind(browser);
  browser.newPage = async (options) => {
    const page = await newPage(options);
    page.context().setDefaultTimeout(120_000);
    page.context().setDefaultNavigationTimeout(180_000);
    guardNetwork(page, t);
    return page;
  };
  const server = await serveDist();
  t.after(async () => {
    await browser.close();
    await new Promise((r) => server.close(r));
  });
  return { browser, base: `http://127.0.0.1:${server.address().port}` };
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

// Contraste au PIRE PIXEL d'un texte posé sur un fond non uni (image, vidéo).
// Deux captures de la boîte de l'élément : texte transparent (le fond tel qu'il est
// vu derrière les lettres, ombre portée comprise), puis texte visible ; les pixels qui
// changent sont ceux des glyphes. Pour chacun, contraste couleur du texte / pixel du fond.
// Renvoie { worst, glyphs } (ratio minimal, nombre de pixels de glyphes mesurés).
export async function worstPixelContrast(page, selector) {
  const el = page.locator(selector).first();
  const box = await el.boundingBox();
  const clip = { x: Math.floor(box.x), y: Math.floor(box.y), width: Math.ceil(box.width), height: Math.ceil(box.height) };
  const color = await el.evaluate((n) => getComputedStyle(n).color);
  await el.evaluate((n) => { n.dataset.prevColor = n.style.color; n.style.setProperty('color', 'transparent', 'important'); });
  const bg = await page.screenshot({ clip, animations: 'disabled' });
  await el.evaluate((n) => { n.style.color = n.dataset.prevColor; delete n.dataset.prevColor; });
  const fg = await page.screenshot({ clip, animations: 'disabled' });
  return page.evaluate(async ({ bg, fg, color }) => {
    const load = async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, c.width, c.height).data;
    };
    const [a, b] = [await load(bg), await load(fg)];
    const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    const lum = (r, g, bl) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(bl);
    const [r, g, bl] = color.match(/[\d.]+/g).map(Number);
    const L = lum(r, g, bl);
    let worst = Infinity; let glyphs = 0;
    for (let i = 0; i < a.length; i += 4) {
      const diff = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
      // Cœur des glyphes seulement : le pixel rendu est proche de la couleur du texte
      // (l'anticrénelage des bords mélange texte et fond, il ne se mesure pas).
      const near = Math.abs(b[i] - r) + Math.abs(b[i + 1] - g) + Math.abs(b[i + 2] - bl) < 60;
      if (diff < 30 || !near) continue;
      glyphs++;
      const B = lum(a[i], a[i + 1], a[i + 2]);
      const ratio = (Math.max(L, B) + 0.05) / (Math.min(L, B) + 0.05);
      if (ratio < worst) worst = ratio;
    }
    return { worst, glyphs };
  }, { bg: bg.toString('base64'), fg: fg.toString('base64'), color });
}

// Contraste de l'ANNEAU autour des glyphes (méthode du relecteur UX L14) : pixels à 2 px
// au plus des lettres, hors lettres, comparés à la couleur du texte, sur plusieurs images
// de l'animation de fond. Le masque des glyphes est pris texte magenta, sans ombre ni
// particules. Renvoie { share, p1, min, ring } (part des pixels < 4,5:1, 1er percentile).
export async function ringContrast(page, selector, { frames = 8, gap = 350 } = {}) {
  const el = page.locator(selector).first();
  const box = await el.boundingBox();
  const vw = page.viewportSize().width;
  const clip = { x: Math.max(0, Math.floor(box.x - 4)), y: Math.max(0, Math.floor(box.y - 4)), width: Math.ceil(Math.min(box.width + 8, vw - Math.max(0, box.x - 4))), height: Math.ceil(box.height + 8) };
  const color = await el.evaluate((n) => getComputedStyle(n).color);
  const tag = await page.addStyleTag({ content: `canvas{visibility:hidden!important} ${selector}{color:#ff00ff!important;text-shadow:none!important}` });
  const maskShot = await page.screenshot({ clip });
  await tag.evaluate((n) => n.remove());
  const shots = [];
  for (let f = 0; f < frames; f++) {
    await page.waitForTimeout(gap);
    shots.push((await page.screenshot({ clip })).toString('base64'));
  }
  return page.evaluate(async ({ mask, shots, color }) => {
    const load = async (b64) => {
      const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      return { w: img.width, h: img.height, d: x.getImageData(0, 0, img.width, img.height).data };
    };
    const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const L = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    const [r, g, b] = color.match(/[\d.]+/g).map(Number);
    const Lt = L(r, g, b);
    const m = await load(mask);
    const glyph = new Uint8Array(m.w * m.h);
    for (let i = 0; i < m.w * m.h; i++) {
      const R = m.d[i * 4], G = m.d[i * 4 + 1], B = m.d[i * 4 + 2];
      if (R - G > 25 && B - G > 25) glyph[i] = 1;
    }
    const ring = [];
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      if (glyph[y * m.w + x]) continue;
      let near = false;
      for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) {
        const yy = y + dy, xx = x + dx;
        if (yy >= 0 && yy < m.h && xx >= 0 && xx < m.w && glyph[yy * m.w + xx]) { near = true; break; }
      }
      if (near) ring.push(y * m.w + x);
    }
    const ratios = [];
    for (const s of shots) {
      const d = (await load(s)).d;
      for (const i of ring) {
        const B = L(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
        ratios.push((Math.max(Lt, B) + 0.05) / (Math.min(Lt, B) + 0.05));
      }
    }
    ratios.sort((a, c) => a - c);
    return {
      ring: ring.length,
      min: ratios[0],
      p1: ratios[Math.floor(ratios.length * 0.01)],
      share: ratios.filter((x) => x < 4.5).length / ratios.length,
    };
  }, { mask: maskShot.toString('base64'), shots, color });
}
