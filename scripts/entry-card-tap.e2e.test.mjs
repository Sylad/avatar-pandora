// L30 (Nielsen 1, revue UX L3) — carte du codex touchée : la fiche s'ouvre tout de suite, par le
// ClientRouter (sans rechargement), et l'éclat de la carte (« bloom ») dure 200 ms au plus.
// Avant L30, le toucher attendait 1,5 s (setTimeout) puis rechargeait toute la page (location.assign) :
// 1 593 ms mesurées du toucher à la nouvelle adresse.
// Lit frontend/dist (lancer le build avant) ; skip sans playwright-core/Chromium.
// Un seul Chromium pour les trois cas : sa première image peut prendre plus d'une minute (cf. nextFrames).
import test from 'node:test';
import assert from 'node:assert/strict';
import { nextFrames, setupBrowser } from './lib/e2e-dist.mjs';

// Délai lever du doigt ou du bouton → départ de la navigation par le ClientRouter : l'ancien chemin attendait 1 500 ms (minuterie) puis
// rechargeait la page, sans ClientRouter.
const MAX_NAV_MS = 1000;
// Délai départ → nouvelle adresse (L66/t1) : chargement de la fiche, préparation et capture de la transition de vue. Mesuré
// de 100 à 450 ms à vide, jusqu'à 940 ms sous charge 150 sur 20 cœurs. Une attente ajoutée pendant la préparation
// (mutation M6 : `loader` retardé de 1,5 s dans `astro:before-preparation`) n'avance pas `depart`, et arrivait à
// 1 620–1 880 ms à vide : une borne à 2 000 ms ne la voyait pas. Borne stricte à 1 500 ms : une telle attente de 1,5 s
// échoue quelle que soit la charge.
const MAX_LOAD_MS = 1500;

async function openCodex(env, { width, height, touch }) {
  const context = await env.browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  const page = await context.newPage();
  await page.goto(`${env.base}/bestiaire/`, { waitUntil: 'load' });
  await nextFrames(page);
  const card = page.locator('a.entry-card').first();
  await card.scrollIntoViewIfNeeded();
  return { context, page, card };
}

// Délai mesuré sur l'HORLOGE DE LA PAGE (L68), plus à la montre du runner, et borné à ce qui dépend de la carte (L66).
// Repères posés en capture sur document (avant tout script de la carte) :
// - `lever` : le doigt ou le bouton se lève (`pointerup`, sinon `click`). Pas le `pointerdown` : Playwright envoie l'appui
//   et le lever par deux messages CDP, et leur écart (jusqu'à 140 ms sous charge 150) est du temps du runner. Le `click`
//   suit le lever dans la page (au toucher, jusqu'à 90 ms plus tard sous charge) : ce temps-là reste compté ;
// - `depart` : le ClientRouter commence la navigation (`astro:before-preparation`) ;
// - `adresse` : il change l'adresse (`history.pushState`).
// La borne MAX_NAV_MS porte sur `lever → depart` : c'est là que l'ancien chemin attendait (minuterie de 1,5 s puis
// `location.assign`, sans ClientRouter : `depart` n'arrive jamais) et là qu'un retard ajouté par la carte se verrait.
// `depart → adresse` (chargement de la fiche, préparation, capture de l'image d'avant par la transition de vue) suit la
// charge de la machine (L66 : jusqu'à 940 ms sous charge 150 sur 20 cœurs, contre 150 à 450 ms à vide) : il a sa propre
// borne, plus large, MAX_LOAD_MS (L66/t1), pour qu'une attente glissée dans la préparation ne passe pas.
// Bonne fiche (L66) : la page d'arrivée porte le titre de la carte touchée ; une carte qui pointe vers une autre fiche
// ou vers une adresse morte (404) échoue, même si le ClientRouter suit son lien.
async function measureNav(env, opts) {
  const { context, page, card } = await openCodex(env, opts);
  await page.evaluate(() => {
    window.__sansRechargement = true;
    const nav = (window.__nav = {});
    const mark = (k) => () => { nav[k] ??= performance.now(); };
    document.addEventListener('pointerdown', mark('geste'), true);
    document.addEventListener('pointerup', mark('lever'), true);
    document.addEventListener('click', mark('lever'), true);
    document.addEventListener('astro:before-preparation', mark('depart'));
    document.addEventListener('astro:page-load', mark('arrivee'));
    const push = history.pushState;
    history.pushState = function (...args) { mark('adresse')(); return push.apply(this, args); };
  });
  const href = await card.getAttribute('href');
  const title = await card.locator('.entry-card__title').getAttribute('aria-label');
  await Promise.all([
    page.waitForURL((u) => u.pathname === href, { waitUntil: 'commit' }),
    opts.touch ? card.tap() : card.click(),
  ]);
  // Arrivée : page chargée par le ClientRouter (`astro:page-load`), ou page rechargée (`__nav` perdu, échec plus bas).
  await page.waitForFunction((h) => location.pathname === h && (!window.__nav || window.__nav.arrivee), href);
  const { kept, nav, h1 } = await page.evaluate(() => ({
    kept: window.__sansRechargement === true,
    nav: window.__nav,
    h1: document.querySelector('main h1')?.innerText.replace(/\u00AD/g, '').replace(/\s+/g, ' ').trim() ?? null,
  }));
  await context.close();
  const ms = (a, b) => Math.round(nav?.[b] - nav?.[a]);
  return {
    href, title, h1, kept,
    start: ms('lever', 'depart'), url: ms('lever', 'adresse'), load: ms('depart', 'adresse'), gap: ms('geste', 'lever'),
  };
}

function checkNav(st, geste, { href, title, h1, kept, start, url, load, gap }) {
  st.diagnostic(`${geste} → ${href} : ClientRouter parti à ${start} ms, adresse à ${url} ms du lever (départ → adresse ${load} ms, appui → lever ${gap} ms), horloge de la page`);
  assert.match(href ?? '', /^\/bestiaire\/[a-z0-9-]+\/$/, `lien de la carte inattendu : ${href}`);
  assert.ok(kept, 'page rechargée : la navigation ne passe pas par le ClientRouter');
  assert.ok(Number.isFinite(start), `${geste} : le ClientRouter n'a pas pris la navigation`);
  assert.ok(start < MAX_NAV_MS, `${geste} → départ de la navigation en ${start} ms (attendu < ${MAX_NAV_MS})`);
  assert.ok(Number.isFinite(url) && url >= start, `${geste} : adresse jamais changée par le ClientRouter`);
  assert.ok(load < MAX_LOAD_MS, `${geste} : départ de la navigation → adresse de la fiche en ${load} ms (attendu < ${MAX_LOAD_MS})`);
  assert.equal(h1, title, `${geste} : la fiche ouverte n'est pas celle de la carte`);
}

test('cartes du codex : navigation immédiate par le ClientRouter, éclat ≤ 200 ms', { timeout: 240_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;

  await t.test('390 px au toucher : la fiche s’ouvre sans attendre ni recharger la page', async (st) => {
    checkNav(st, 'toucher', await measureNav(env, { width: 390, height: 844, touch: true }));
  });

  await t.test('1440 px à la souris : la fiche s’ouvre par le ClientRouter', async (st) => {
    checkNav(st, 'clic', await measureNav(env, { width: 1440, height: 900, touch: false }));
  });

  await t.test('390 px au toucher : l’éclat apparaît au toucher, dure 200 ms au plus et s’éteint', async () => {
    const { context, page, card } = await openCodex(env, { width: 390, height: 844, touch: true });
    // Navigation retenue pour observer l'éclat seul : clic annulé sur <body>, après le script de la carte
    // (capture sur document) et avant le ClientRouter (bulle sur document).
    await page.evaluate(() => {
      window.__bloom = [];
      document.body.addEventListener('click', (e) => {
        const c = e.target.closest('a.entry-card');
        if (!c) return;
        e.preventDefault();
        const cs = getComputedStyle(c);
        window.__bloom.push({ on: c.classList.contains('is-blooming'), name: cs.animationName, dur: cs.animationDuration });
      });
    });
    await card.tap();
    const [seen] = await page.evaluate(() => window.__bloom);
    assert.ok(seen?.on, 'aucun éclat au toucher');
    assert.equal(seen.name, 'entry-card-bloom');
    const durMs = parseFloat(seen.dur) * (seen.dur.endsWith('ms') ? 1 : 1000);
    assert.ok(durMs > 0 && durMs <= 200, `éclat de ${seen.dur} (attendu ≤ 200 ms)`);
    // Rien ne reste « allumé » si la navigation n'a pas lieu.
    // L68 : état attendu sans délai de 2 s au mur (sous charge, la minuterie de 200 ms de la page part en retard) ; la
    // durée de l'éclat est déjà bornée plus haut, lue dans la page (animation-duration).
    await page.waitForFunction(() => !document.querySelector('a.entry-card.is-blooming'));
    assert.equal(new URL(page.url()).pathname, '/bestiaire/', 'la navigation devait être retenue');
    await context.close();
  });
});
