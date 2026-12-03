// L76 — typographie du texte courant, sur le site construit (frontend/dist ; skip sans playwright-core/Chromium).
// T1 : l'emphase Markdown d'un résumé (« *Pandora Botanical Anatomy* », /personnages/grace/) est rendue en italique,
//      jamais d'astérisques à l'écran : en tête de fiche et sur la carte de la liste.
// T2 : la lueur des termes du lore (`.bio-term`, CodexLayout) ne s'allume jamais à l'intérieur d'un autre mot
//      (« Pandora » dans « Pandorapedia », « Ilu » dans « dilué »).
// T3 : aucun « : ; ? ! » précédé d'une espace sécable dans le texte courant des fiches et des Nouveautés (il pouvait se
//      retrouver seul en tête de ligne, « froideur / : c'est ») ; mesuré aussi en page : aucune ligne qui commence par
//      l'un d'eux.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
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

test('T1 — résumé de /personnages/grace/ : italique rendu, aucun astérisque (fiche et carte)', { timeout: 120_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const page = await env.browser.newPage({ viewport: { width: 390, height: 900 } });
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

test('T1b — aucune fiche ni carte ne montre d\'astérisque de Markdown dans un résumé', { timeout: 300_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const page = await env.browser.newPage({ viewport: { width: 1280, height: 900 } });
  for (const url of [...SECTIONS.map((s) => `/${s}/`), ...fiches()]) {
    await page.goto(`${env.base}${url}`, { waitUntil: 'load' });
    const bad = await page.evaluate(() =>
      [...document.querySelectorAll('.entry-summary, .entry-card__summary')].map((p) => p.textContent).filter((s) => /[*_]/.test(s)));
    assert.deepEqual(bad, [], `${url} : résumé avec Markdown brut`);
  }
});

test('T2 — la lueur d\'un terme du lore ne s\'allume jamais au milieu d\'un mot (« Pandorapedia »)', { timeout: 300_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const page = await env.browser.newPage({ viewport: { width: 1280, height: 900 } });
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

test('T3 — ponctuation haute jamais précédée d\'une espace sécable, jamais en tête de ligne (fiches, Nouveautés)', { timeout: 600_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const page = await env.browser.newPage({ viewport: { width: 390, height: 900 } });
  for (const url of [...fiches(), '/nouveautes/']) {
    await page.goto(`${env.base}${url}`, { waitUntil: 'load' });
    await nextFrames(page);
    const r = await page.evaluate(() => {
      const roots = [...document.querySelectorAll('.entry-summary, .entry-body, .news-body')];
      const breakable = [];
      const lineStart = [];
      for (const root of roots) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
          acceptNode: (n) => (n.parentElement.closest('code, pre, script, style, svg, .title-plain') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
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
            if (/[ \t\n\r]/.test(before)) breakable.push(`${s.slice(Math.max(0, i - 20), i + 10)}`);
            // Géométrie : la ponctuation est-elle la première chose de sa ligne ?
            const range = document.createRange();
            range.setStart(n, i);
            range.setEnd(n, i + 1);
            const box = range.getClientRects()[0];
            if (!box || box.width === 0) continue;
            const blockLeft = n.parentElement.closest('p, li, blockquote, h2, h3, h4, div').getBoundingClientRect().left;
            const prevRange = document.createRange();
            if (i > 0) { prevRange.setStart(n, i - 1); prevRange.setEnd(n, i); }
            const prevBox = i > 0 ? prevRange.getClientRects()[0] : null;
            if (prevBox && prevBox.top < box.top - 2 && box.left - blockLeft < 4) lineStart.push(s.slice(Math.max(0, i - 20), i + 10));
          }
          if (s.length) prev = s[s.length - 1];
        }
      }
      return { breakable, lineStart };
    });
    assert.deepEqual(r.breakable, [], `${url} : espace sécable avant une ponctuation haute`);
    assert.deepEqual(r.lineStart, [], `${url} : ponctuation haute en tête de ligne`);
  }
});
