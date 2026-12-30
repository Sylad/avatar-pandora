// L76 — typographie du texte courant, sur le site construit (frontend/dist ; skip sans playwright-core/Chromium).
// T1 : l'emphase Markdown d'un résumé (« *Pandora Botanical Anatomy* », /personnages/grace/) est rendue en italique,
//      jamais d'astérisques à l'écran : en tête de fiche et sur la carte de la liste.
// T2 : la lueur des termes du lore (`.bio-term`, CodexLayout) ne s'allume jamais à l'intérieur d'un autre mot
//      (« Pandora » dans « Pandorapedia », « Ilu » dans « dilué »).
// T3 : aucun « : ; ? ! » précédé d'une espace sécable dans le texte de TOUTES les pages construites (parcours de dist/,
//      pas une liste à la main : une page oubliée rougit ; 2e passe de L76, /langue/, /about/, /videos/, crédits des
//      listes) — il pouvait se retrouver seul en tête de ligne, « froideur / : c'est » ; mesuré aussi en page : aucune
//      ligne qui commence par l'un d'eux.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { DIST, setupBrowser, nextFrames } from './lib/e2e-dist.mjs';

const SECTIONS = ['pandora', 'clans', 'bestiaire', 'flore', 'personnages', 'films', 'engins'];

function fiches() {
  const out = [];
  for (const s of SECTIONS) {
    for (const d of readdirSync(join(DIST, s), { withFileTypes: true })) {
      if (d.isDirectory() && existsSync(join(DIST, s, d.name, 'index.html'))) out.push(`/${s}/${d.name}/`);
    }
  }
  return out;
}

// Toutes les pages HTML de dist/, en adresses servies (« /about/ », « /404.html »).
function allPages(dir = DIST) {
  const out = [];
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, d.name);
    if (d.isDirectory()) out.push(...allPages(p));
    else if (d.name.endsWith('.html')) {
      const rel = relative(DIST, p).split(sep).join('/');
      out.push(rel === 'index.html' ? '/' : rel.endsWith('/index.html') ? `/${rel.slice(0, -'index.html'.length)}` : `/${rel}`);
    }
  }
  return out.sort();
}

test('T1 — résumé de /personnages/grace/ : italique rendu, aucun astérisque (fiche et carte)', { timeout: 120_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const page = await env.browser.newPage({ viewport: { width: 390, height: 900 }, reducedMotion: 'reduce' });
  await page.goto(`${env.base}/personnages/grace/`, { waitUntil: 'load' });
  const fiche = await page.evaluate(() => {
    const p = document.querySelector('.entry-summary');
    const em = p?.querySelector('em');
    return { text: p?.textContent ?? '', em: em?.textContent ?? null, style: em ? getComputedStyle(em).fontStyle : null };
  });
  assert.ok(!fiche.text.includes('*'), `astérisques dans le résumé : ${fiche.text}`);
  assert.equal(fiche.em, 'Pandora Botanical Anatomy');
  // Emphase dans un résumé déjà en italique : en romain, sinon elle ne se voit pas.
  assert.equal(fiche.style, 'normal');

  await page.goto(`${env.base}/personnages/`, { waitUntil: 'load' });
  const card = await page.evaluate(() => {
    const p = document.querySelector('a[href="/personnages/grace/"] .entry-card__summary');
    return { text: p?.textContent ?? '', em: p?.querySelector('em')?.textContent ?? null };
  });
  assert.ok(!card.text.includes('*'), `astérisques sur la carte : ${card.text}`);
  assert.equal(card.em, 'Pandora Botanical Anatomy');
});

// Lu dans le HTML construit (L90) : le texte d'un résumé est celui du build, aucun script du site ne le réécrit.
test('T1b — aucune fiche ni carte ne montre d\'astérisque de Markdown dans un résumé', (t) => {
  if (!existsSync(DIST)) return t.skip('frontend/dist absent : lancer le build');
  for (const url of [...SECTIONS.map((s) => `/${s}/`), ...fiches()]) {
    const html = readFileSync(join(DIST, url, 'index.html'), 'utf8');
    const texts = [...html.matchAll(/<p [^>]*class="(?:[^"]* )?(?:entry-summary|entry-card__summary)[ "][^>]*>([\s\S]*?)<\/p>/g)]
      .map((m) => m[1].replace(/<[^>]+>/g, ''));
    assert.ok(texts.length > 0, `${url} : aucun résumé trouvé`);
    assert.deepEqual(texts.filter((s) => /[*_]/.test(s)), [], `${url} : résumé avec Markdown brut`);
  }
});

test('T2 — la lueur d\'un terme du lore ne s\'allume jamais au milieu d\'un mot (« Pandorapedia »)', { timeout: 300_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const page = await env.browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  let terms = 0;
  let pedia = 0;
  for (const url of fiches()) {
    await page.goto(`${env.base}${url}`, { waitUntil: 'load' });
    await page.waitForFunction(() => [...document.querySelectorAll('article p')].every((p) => p.dataset.bioSplit === '1'));
    const r = await page.evaluate(() => {
      const letter = /[\p{L}\p{N}]/u;
      const bad = [];
      const all = [...document.querySelectorAll('.bio-term')];
      for (const span of all) {
        const p = span.closest('p, li');
        const text = p.textContent;
        // Position du terme dans le texte du bloc.
        const range = document.createRange();
        range.setStart(p, 0);
        range.setEndBefore(span);
        const at = range.toString().length;
        const before = text[at - 1] ?? '';
        const after = text[at + span.textContent.length] ?? '';
        // Un « s » de pluriel (« Ikrans ») fait partie du terme allumé, jamais d'un autre mot.
        if (letter.test(before) || letter.test(after)) bad.push(`${before}[${span.textContent}]${after}`);
      }
      const pedia = [...document.querySelectorAll('article p, article li')].filter((p) => p.textContent.includes('Pandorapedia')).length;
      return { bad, count: all.length, pedia };
    });
    assert.deepEqual(r.bad, [], `${url} : terme allumé dans un mot`);
    terms += r.count;
    pedia += r.pedia;
  }
  assert.ok(terms > 100, `termes allumés : ${terms}`); // la lueur reste là où elle doit être
  assert.ok(pedia > 5, `blocs qui citent Pandorapedia : ${pedia}`);
});

test('T3 — ponctuation haute jamais précédée d\'une espace sécable, jamais en tête de ligne (toutes les pages)', { timeout: 900_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const pages = allPages();
  assert.ok(pages.length >= 80, `pages trouvées dans dist/ : ${pages.length}`);
  const page = await env.browser.newPage({ viewport: { width: 390, height: 900 }, reducedMotion: 'reduce' });
  const failures = [];
  for (const url of pages) {
    await page.goto(`${env.base}${url}`, { waitUntil: 'load' });
    await nextFrames(page);
    const r = await page.evaluate(() => {
      const breakable = [];
      const lineStart = [];
      // Tout le texte de la page, contenu des balises de code excepté — les DEUX versions d'un titre `dual` comprises
      // (L76 r3 : `.title-plain`, exclue jusque-là, est celle qu'on voit dès 17,5 em de gabarit, 390 px compris).
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode: (n) => (n.parentElement.closest('code, pre, script, style, svg, template, textarea') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
      });
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      // Texte suivi à travers les balises (« </em> : »).
      let prev = '';
      for (const n of nodes) {
        const s = n.data;
        for (let i = 0; i < s.length; i++) {
          if (!/[:;!?]/.test(s[i])) continue;
          const before = i > 0 ? s[i - 1] : prev;
          if (/[ \t\n\r]/.test(before)) breakable.push(`${s.slice(Math.max(0, i - 20), i + 10)}`.replace(/\s+/g, ' '));
          // Géométrie : la ponctuation est-elle la première chose de sa ligne ?
          const range = document.createRange();
          range.setStart(n, i);
          range.setEnd(n, i + 1);
          const box = range.getClientRects()[0];
          if (!box || box.width === 0) continue;
          const block = n.parentElement.closest('p, li, blockquote, h1, h2, h3, h4, dd, dt, td, th, figcaption, div');
          if (!block) continue;
          const blockLeft = block.getBoundingClientRect().left;
          const prevRange = document.createRange();
          if (i > 0) { prevRange.setStart(n, i - 1); prevRange.setEnd(n, i); }
          const prevBox = i > 0 ? prevRange.getClientRects()[0] : null;
          if (prevBox && prevBox.top < box.top - 2 && box.left - blockLeft < 4) lineStart.push(s.slice(Math.max(0, i - 20), i + 10));
        }
        if (s.length) prev = s[s.length - 1];
      }
      return { breakable, lineStart };
    });
    if (r.breakable.length) failures.push(`${url} : espace sécable avant une ponctuation haute (${r.breakable.length}) : ${JSON.stringify(r.breakable)}`);
    if (r.lineStart.length) failures.push(`${url} : ponctuation haute en tête de ligne : ${JSON.stringify(r.lineStart)}`);
  }
  // Toutes les pages fautives d'un coup, pas seulement la première.
  assert.deepEqual(failures, []);
});
