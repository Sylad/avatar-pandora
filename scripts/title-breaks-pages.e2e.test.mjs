// L73 — titres des pages hors des listes du codex, texte agrandi sur écran étroit. À 320 px texte 175 et 200 %, /langue/
// coupait ses titres sans trait (« lang|ue », « Na'|vi », « Alphab|et », « Gramm|aire », « Lexiqu|e ») et défilait de
// côté (363 px pour 320) ; même défaut ailleurs : À propos (« Claude », « Codex », 461 px), 404 (« n'existe »),
// Nouveautés (titres des entrées, 433 px), Plan de travail (« Récemment », 340 px), Vidéos (« recommandées »,
// « LinksTheSun »). Attendu, comme les 7 sections du codex (L71, L72) : coupures aux seuls U+00AD de titleBreaks,
// 3 lettres de chaque côté (repli à 2 avant dans un titre de section seulement), au plus 2 lignes à trait de suite,
// aucun U+00AD copié ni dans un nom accessible, aucun défilement horizontal. Rien ne change à 100 %.
// L90 : les fiches (P7, P8, P9) sont dans title-breaks-fiches.e2e.test.mjs ; P1, P4 et P5 lisent un seul balayage.
// L74 : mêmes règles sur les ~70 fiches du codex (h1, intertitres, texte courant : P7), le texte courant des Nouveautés
// n'est plus exempté (P1), et le texte d'À propos ne sort plus de sa carte (P4). L74 r1 : aucun nom de personne coupé
// dans le texte courant des fiches et des Nouveautés (P8). L77 : au plus 3 lignes de suite finies par une coupure dans
// ce texte (P9, usage typographique ; « 8 4 4 » en laissait 6 de suite sur /flore/unobtainium/ à 320 px texte 200 %).
// Texte agrandi joué comme les revues : taille de police de <html>. Lit frontend/dist ; skip sans playwright-core.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setupBrowser } from './lib/e2e-dist.mjs';
import { titleLines } from './lib/title-lines.mjs';
import { wordBreaks } from './lib/word-breaks.mjs';
import { CODEX, PAGES, SHY, TITLES, cutBoxes, setText, sharedSweep, sideScroll } from './lib/title-sweep.mjs';
import { addressParts, syllableBreaks } from '../frontend/src/lib/title-breaks.ts';

// Titres de section (repli à 2 lettres permis) : le h1 de /langue/ (section VI) et le bandeau de /videos/.
const SECTION_TITLES = new Set(["La langue Na'vi", 'Les voix qui ont fait grandir Pandora hors écran']);

// Texte affiché d'un élément (L74 : un titre de fiche porte deux versions, l'une en `display: none`).
function visibleText(el) {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let text = '';
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.parentElement.checkVisibility()) text += n.data;
  return text;
}

// ── Balayage de P1, P4 et P5 ────────────────────────────────────────────────
// Réglages de chaque test : largeurs et tailles de texte (en %). Le balayage joue leur union, une fois chacune.
const steps = (from, by) => Array.from({ length: (200 - from) / by + 1 }, (_, i) => from + i * by);
const P1 = { paths: PAGES, widths: [320, 390], sizes: () => steps(125, 25) };
const P4 = { paths: PAGES, widths: [320, 375, 385, 390, 414, 430, 768, 1024], sizes: (path) => steps(100, path === '/about/' ? 5 : 25) };
const P5 = { paths: [...PAGES, ...CODEX], widths: [320, 390, 768, 1024, 1440], sizes: () => steps(125, 25) };
const plays = (spec, path, width, pct) => spec.paths.includes(path) && spec.widths.includes(width) && spec.sizes(path).includes(pct);

// P1 : coupures d'un titre (`r` de titleLines). Renvoie les défauts ; compte les coupures dans `found.cuts`.
function titleCutFaults(r, found) {
  const title = r.title.trim();
  const out = [];
  for (const c of r.cuts) {
    found.cuts++;
    if (c.kind !== 'shy') { out.push(`${title} : « ${c.word} » coupé sans trait`); continue; }
    const fallback = SECTION_TITLES.has(title) && c.before >= 2 && syllableBreaks(c.word.replace('-', '')).length === 0;
    if (c.before < 3 && !fallback) out.push(`${title} : « ${c.word} », ${c.before} lettre(s) en fin de ligne`);
    if (c.after < 3) out.push(`${title} : « ${c.word} », ${c.after} lettre(s) en début de ligne`);
  }
  if (r.dashRun > 2) out.push(`${title} : ${r.dashRun} lignes à trait de suite — ${r.lines.join(' / ')}`);
  return out;
}

// P1 : aucun mot cassé sans trait, texte courant des Nouveautés compris (L74 : « bioluminescen|te » y était cassé).
async function brokenWords(page) {
  await page.evaluate(() => { document.body.id ||= 'eywa-body'; });
  const { broken } = await wordBreaks(page, await page.evaluate(() => document.body.id));
  // Une adresse (« refactoringui.com », À propos) passe à la ligne avant son point, puis se coupe sans trait si son nom
  // ne tient pas : jamais de trait ajouté dans une adresse. Même règle que la page (addressParts).
  const names = await page.evaluate(() => [...document.querySelectorAll('.about-source-name')]
    .map((e) => [...e.childNodes].filter((n) => !n.classList?.contains('sr-only')).map((n) => n.textContent).join('').trim()));
  const domains = names.filter((n) => addressParts(n)).map((n) => addressParts(n).join(''));
  const words = broken.filter((w) => !domains.some((d) => d.startsWith(w.split(' ')[0])));
  return words.length ? [`mots cassés ${words.join(', ')}`] : [];
}

// P4 : lignes de texte d'À propos qui sortent de leur carte ({ res, n } : défauts, lignes mesurées).
const outOfCards = (page) => page.evaluate(() => {
  const res = [];
  let n = 0;
  for (const card of document.querySelectorAll('.about-card, .about-site, .about-box, .about-stack > div')) {
    const cs = getComputedStyle(card);
    const box = card.getBoundingClientRect();
    const right = box.right - parseFloat(cs.borderRightWidth);
    const left = box.left + parseFloat(cs.borderLeftWidth);
    const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      if (!t.data.trim() || t.parentElement.closest('.sr-only, svg') || !t.parentElement.checkVisibility()) continue;
      const r = document.createRange();
      r.selectNodeContents(t);
      for (const rect of [...r.getClientRects()].filter((x) => x.width >= 0.5)) {
        n++;
        const over = Math.max(rect.right - right, left - rect.left);
        if (over > 0.5) res.push(`« ${t.data.trim().slice(0, 30)} » sort de sa carte (${card.className.split(' ')[0]}) de ${over.toFixed(1)} px`);
      }
    }
  }
  return { res, n };
});

// P5 : coupures de titre posées hors d'une boîte de mot.
const looseBreaks = (page, sel) => page.evaluate(([shy, s]) => [...document.querySelectorAll(s)].flatMap((h) => {
  const out = [];
  const walker = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.data.includes(shy) && !n.parentElement.closest('.title-word')) out.push(`coupure hors boîte « ${n.data.replaceAll(shy, '·')} »`);
  }
  return out;
}), [SHY, sel]);

// Une vue (page, largeur, taille) : les défauts de chaque test qui la joue.
async function measureView(page, path, [p1, p4, p5], found) {
  const faults = { P1: [], P4: [], P5: [] };
  const scroll = p1 || p4 ? await sideScroll(page) : null;
  if (scroll && p1) faults.P1.push(scroll);
  if (scroll && p4) faults.P4.push(scroll);
  const lines = p1 || p5 ? await titleLines(page, CODEX.includes(path) ? ['.section-hero__title'] : TITLES) : [];
  if (p1) faults.P1.push(...lines.flatMap((r) => titleCutFaults(r, found)), ...await brokenWords(page));
  if (p4 && path === '/about/') {
    const out = await outOfCards(page);
    found.measured += out.n;
    faults.P4.push(...out.res);
  }
  if (p5) {
    const sel = CODEX.includes(path) ? '.section-hero__title' : 'h1, h2, h3';
    const boxes = await cutBoxes(page, sel);
    found.split += boxes.count;
    faults.P5.push(...await looseBreaks(page, sel), ...boxes.fits,
      ...lines.filter((r) => r.lines.slice(1).some((l) => /^[:;!?]/.test(l))).map((r) => `ponctuation en tête de ligne — ${r.lines.join(' / ')}`));
  }
  return faults;
}

const sweep = sharedSweep(async (t) => {
  const env = await setupBrowser(t);
  if (!env) return null;
  const found = { P1: [], P4: [], P5: [], cuts: 0, measured: 0, split: 0 };
  const specs = [P1, P4, P5];
  const page = await env.browser.newPage({ viewport: { width: 320, height: 900 }, reducedMotion: 'reduce' });
  for (const path of P5.paths) {
    await page.goto(env.base + path, { waitUntil: 'load' });
    for (const width of [...new Set(specs.flatMap((s) => s.widths))].sort((a, b) => a - b)) {
      await page.setViewportSize({ width, height: 900 });
      for (const pct of steps(100, 5)) {
        const who = specs.map((s) => plays(s, path, width, pct));
        if (!who.some(Boolean)) continue;
        await setText(page, pct / 100);
        const faults = await measureView(page, path, who, found);
        for (const [k, list] of Object.entries(faults)) found[k].push(...list.map((f) => `${path} @${width}px texte ${pct} % : ${f}`));
      }
    }
  }
  await page.close();
  return found;
});
const noFault = (list) => assert.deepEqual(list, [], `${list.length} défaut(s) :\n${list.slice(0, 40).join('\n')}`);

test('P1 — 320 et 390 px, texte 125 à 200 % : aucun défilement de côté, titres coupés aux seuls U+00AD, 3 lettres, 2 traits de suite au plus', { timeout: 1_200_000 }, async (t) => {
  const found = await sweep(t);
  if (!found) return;
  assert.ok(found.cuts > 40, `${found.cuts} coupures seulement : la mesure ne voit plus les titres coupés`);
  noFault(found.P1);
});

test('P2 — /langue/ et une fiche à 320 px texte 200 % : titres copiés sans U+00AD, noms accessibles des titres et liens sans U+00AD', { timeout: 300_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const failures = [];
  const context = await env.browser.newContext({ viewport: { width: 320, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'], reducedMotion: 'reduce' });
  const page = await context.newPage();
  // L74 : h1 et intertitre d'une fiche (deux versions dans le DOM, une seule affichée : copiée une fois).
  const COPIES = [['/langue/', 'h1', "La langue Na'vi"], ['/pandora/bioluminescent-night/', 'h1', "La nuit bioluminescente — quand Pandora s'allume"],
    ['/bestiaire/akula/', '.entry-body h2', 'Morphologie']];
  for (const [path, sel, expected] of COPIES) {
    await page.goto(env.base + path, { waitUntil: 'load' });
    await setText(page, 2);
    assert.ok(await page.evaluate(([s, f]) => eval(`(${f})`)(document.querySelector(s)).includes('­'), [sel, visibleText.toString()]), `${path} ${sel} ne porte plus de coupure`);
    await page.evaluate((s) => {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector(s));
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    }, sel);
    await page.keyboard.press('ControlOrMeta+C');
    const copied = await page.evaluate(async () => {
      const out = {};
      for (const item of await navigator.clipboard.read()) for (const type of item.types) out[type] = await (await item.getType(type)).text();
      return out;
    });
    if (copied['text/plain']?.trim() !== expected) failures.push(`${path} ${sel} copié : ${JSON.stringify(copied['text/plain'])}`);
    if (!copied['text/html'] || copied['text/html'].includes(SHY)) failures.push(`${path} ${sel} copié (HTML) : ${JSON.stringify(copied['text/html'])}`);
  }
  const cdp = await context.newCDPSession(page);
  for (const path of [...PAGES, '/pandora/bioluminescent-night/', '/bestiaire/akula/', '/personnages/tsutey/', '/pandora/sites-sacres/']) {
    await page.goto(env.base + path, { waitUntil: 'load' });
    await setText(page, 2);
    const { nodes } = await cdp.send('Accessibility.getFullAXTree');
    for (const n of nodes) {
      if (['heading', 'link'].includes(n.role?.value) && n.name?.value?.includes(SHY)) failures.push(`${path} ${n.role.value} « ${n.name.value.replaceAll(SHY, '·')} »`);
    }
    // Chaque titre coupé garde son nom exact (texte sans U+00AD).
    const titles = await page.evaluate((f) => [...document.querySelectorAll('h1, h2, h3')].map(eval(`(${f})`)).filter((t) => t.includes('­'))
      .map((t) => t.replaceAll('­', '').replace(/[ \t\n\u00a0\u202f]+/g, ' ').trim()), visibleText.toString());
    // Espaces insécables (« : » des titres, L73 r1 ; guillemets) lues comme des espaces des deux côtés.
    const names = new Set(nodes.filter((n) => n.role?.value === 'heading').map((n) => n.name?.value?.replace(/[\u00a0\u202f]/g, ' ')));
    for (const title of titles) if (!names.has(title)) failures.push(`${path} : aucun titre nommé « ${title} »`);
  }
  await context.close();
  assert.deepEqual(failures, [], failures.join('\n'));
});

test('P3 — texte 100 %, 390 à 1440 px : aucun titre coupé, aucun mot en boîte passé à la ligne en deux', { timeout: 300_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const failures = [];
  for (const width of [390, 768, 1024, 1440]) {
    const page = await env.browser.newPage({ viewport: { width, height: 900 } });
    // L74 : des fiches aussi (rendu identique à celui d'avant L74 à 100 %, intertitre « Iknimaya » de /pandora/sites-sacres/
    // compris : il remplit sa ligne au pixel près à 1024 px).
    for (const path of [...PAGES, '/flore/', '/engins/', '/films/', '/pandora/sites-sacres/', '/pandora/bioluminescent-night/', '/bestiaire/akula/', '/personnages/grace/']) {
      await page.goto(env.base + path, { waitUntil: 'load' });
      await setText(page, 1);
      for (const r of await titleLines(page, [...TITLES, '#contenu .entry-card__title', '#contenu .entry-body h2', '#contenu .entry-body h3'])) {
        if (r.cuts.length) failures.push(`${path} @${width}px : « ${r.lines.join(' / ')} » coupé`);
      }
      const split = await page.evaluate(() => [...document.querySelectorAll('.title-word')].filter((w) => w.getClientRects().length > 1 || w.getBoundingClientRect().height > parseFloat(getComputedStyle(w).fontSize) * 2).map((w) => w.textContent));
      if (split.length) failures.push(`${path} @${width}px : mots en boîte sur deux lignes ${split.join(', ')}`);
    }
    await page.close();
  }
  assert.deepEqual(failures, [], failures.join('\n'));
});

// Revue UX r1 de L73, M1 : /about/ défilait encore de côté de 4 à 15 px entre 150 et 195 % de texte (320 px 150 % +11,
// 375 px 180 % +13, 390 px 185 % +11, 414 px 195 % +15 ; « refactoringui.com » sortait de sa carte), juste sous le seuil
// du gabarit étroit. Attendu (WCAG 1.4.10) : aucun défilement horizontal de 100 à 200 %, par pas de 5 %, aux largeurs
// citées ; les autres pages sont balayées aussi.
// Revue UX r2 de L73, m3 : sur /about/, « refactoringui », « Finance » et « COMMUNAUTÉ » sortaient de leur carte de 1 à
// 31 px entre 145 et 200 % de texte, de 320 à 430 px, sans que la page défile (le contenu de la carte débordait dans la
// marge). Mesuré ici : le bord droit de chaque ligne de texte contre le bord intérieur de sa carte.
test('P4 — 320 à 768 px, texte 100 à 200 % par pas de 5 : aucune page ne défile de côté, texte d’À propos dans sa carte', { timeout: 1_200_000 }, async (t) => {
  const found = await sweep(t);
  if (!found) return;
  assert.ok(found.measured > 1000, `${found.measured} lignes de texte mesurées dans les cartes d'À propos seulement`);
  noFault(found.P4);
});

// Revue UX r1 de L73, m1 : le h1 de /flore/ coupait « plan-/tes » et « sa-/crées » alors que le mot tenait entier sur la
// ligne (768 px 200 % : « sacrées » 560 px pour une ligne de 563). Attendu : un mot ne se coupe que s'il est plus large
// que la ligne. Mesuré sur le rendu : chaque mot coupé, à sa largeur naturelle dans la police du titre, comparé à la
// largeur de la ligne ; et nulle part une coupure de titre hors de sa boîte de mot (elle se ferait sans que le mot ait
// d'abord essayé la ligne suivante). Sur les sections du codex, le bandeau seul : les titres des cartes et des fiches
// sont l'objet d'un autre lot. Note de la même revue (/nouveautes/) : jamais « : », « ; », « ! » ou « ? » seul en
// début de ligne.
test('P5 — 320 à 1440 px, texte 125 à 200 % : un mot de titre ne se coupe que s’il ne tient pas sur la ligne, ponctuation haute jamais en tête de ligne', { timeout: 1_200_000 }, async (t) => {
  const found = await sweep(t);
  if (!found) return;
  assert.ok(found.split > 10, `${found.split} mots coupés seulement : la mesure ne voit plus les mots coupés`);
  noFault(found.P5);
});

// Revue UX r1 de L73, m2 : les titres anglais de /videos/ (lang="en") étaient coupés à la française (« Unders-tands »,
// « Filmma-kers ») et portaient des U+00AD faux (« Minu·tes », « Came·ron »). Attendu : une coupure d'un titre anglais
// tombe à une frontière de syllabe anglaise (dictionnaire, ci-dessous, écrit d'après la césure anglaise et non d'après
// le code) ; un mot absent de cette liste ne porte aucune coupure.
const EN_SYLLABLES = ['un-der-stands', 'film-mak-ers', 'min-utes', 'cam-er-on', 'en-cy-clo-pae-di-a', 'ev-ery-thing',
  'bi-ol-o-gy', 'of-fi-cial', 'sig-our-ney', 'pan-do-ra', 'av-a-tar', 'win-ning', 'trail-er', 'noth-ings', 'art-ists', 'tedx-usc'];
test('P6 — /videos/ : titres anglais coupés aux seules syllabes anglaises', { timeout: 300_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const allowed = new Map(EN_SYLLABLES.map((w) => [w.replaceAll('-', ''), new Set([...w].reduce((acc, c, i) => (c === '-' ? [...acc, i - acc.length] : acc), []))]));
  const failures = [];
  const page = await env.browser.newPage({ viewport: { width: 320, height: 900 }, reducedMotion: 'reduce' });
  await page.goto(env.base + '/videos/', { waitUntil: 'load' });
  const words = await page.evaluate((shy) => [...document.querySelectorAll('[lang="en"]')].filter((e) => e.closest('h1, h2, h3'))
    .flatMap((e) => e.textContent.split(/[^\p{L}'’­]+/u)).filter((w) => w.includes(shy)), SHY);
  assert.ok(words.length >= 5, `${words.length} mots anglais coupables seulement : la mesure ne voit plus les titres anglais`);
  for (const word of words) {
    const plain = word.replaceAll(SHY, '');
    const ok = allowed.get(plain.toLowerCase().replace(/['’]s$/, '')); // possessif : « Cam-eron's »
    let at = 0;
    for (const part of word.split(SHY).slice(0, -1)) {
      at += part.length;
      if (!ok?.has(at)) failures.push(`« ${word.replaceAll(SHY, '-')} » : coupure ${plain.slice(0, at)}-${plain.slice(at)} hors des syllabes anglaises`);
    }
  }
  for (const factor of [1.75, 2]) {
    await setText(page, factor);
    for (const r of await titleLines(page, ['.video-card__title'])) {
      for (const c of r.cuts) if (c.kind !== 'shy') failures.push(`texte ${factor * 100} % : « ${c.word} » coupé sans trait`);
    }
  }
  await page.close();
  assert.deepEqual(failures, [], failures.join('\n'));
});
