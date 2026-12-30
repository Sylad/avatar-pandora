// L74, L77 — les ~70 fiches du codex (et le texte des Nouveautés), texte agrandi sur écran étroit : P7, P8 et P9, sortis de
// title-breaks-pages.e2e.test.mjs par L90. Les trois lisent UN balayage : 320 et 390 px, texte 125 à 200 %, chaque page
// chargée une fois. Lit frontend/dist ; skip sans playwright-core.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setupBrowser } from './lib/e2e-dist.mjs';
import { titleLines } from './lib/title-lines.mjs';
import { wordBreaks } from './lib/word-breaks.mjs';
import { hyphenRuns } from './lib/hyphen-runs.mjs';
import { cutBoxes, fichePages, setText, sharedSweep, sideScroll } from './lib/title-sweep.mjs';
import { EXCEPTIONS } from '../frontend/src/lib/title-breaks.ts';
import { PERSON_NAME_SOURCE } from '../frontend/src/lib/prose-breaks.ts';

// Noms de personnes, jamais coupés (L73 m2, L74) : les entrées de EXCEPTIONS sans coupure, lues dans le texte affiché.
const NEVER_CUT = new Set(Object.entries(EXCEPTIONS).filter(([, v]) => !v.includes('-')).map(([k]) => k));

// P7 : défauts d'une coupure de titre.
function cutFaults(c) {
  const out = [];
  if (c.kind !== 'shy') out.push(`« ${c.word} » coupé sans trait`);
  else if (c.before < 3 || c.after < 3) out.push(`« ${c.word} » : ${c.before}/${c.after} lettres de part et d'autre`);
  const word = c.word.replace('-', '').toLowerCase().replace(/^[ld][’']/, '').replace(/[^\p{L}'’]/gu, '');
  if (NEVER_CUT.has(word.replace(/[’']s$/, ''))) out.push(`« ${c.word} » : nom de personne coupé`);
  return out;
}

async function titleFaults(page, found) {
  const titles = await titleLines(page, ['#contenu h1', '#contenu .entry-body h2', '#contenu .entry-body h3', '#contenu .entry-body h4']);
  const cuts = titles.flatMap((r) => r.cuts);
  found.cuts += cuts.length;
  const { broken } = await wordBreaks(page);
  return [...cuts.flatMap(cutFaults), ...(await cutBoxes(page, '#contenu')).fits, ...(broken.length ? [`mots cassés ${broken.join(', ')}`] : [])];
}

// P8 : noms de personnes affichés dans <main> ({ count, cut }). Noms échappés, apostrophes droite et typographique (revue
// de code r2 de L74).
const personNames = (page) => page.evaluate((src) => {
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${src})(?![\\p{L}\\p{N}])`, 'gu');
  const cut = [];
  let count = 0;
  const walker = document.createTreeWalker(document.getElementById('contenu'), NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.parentElement.checkVisibility()) continue;
    for (const m of n.data.matchAll(re)) {
      const range = document.createRange();
      range.setStart(n, m.index);
      range.setEnd(n, m.index + m[0].length);
      const rects = [...range.getClientRects()].filter((x) => x.width > 0.5);
      if (!rects.length) continue;
      count++;
      if (rects.some((a) => rects.some((b) => b.top > a.top + a.height / 2))) cut.push(m[0]);
    }
  }
  return { count, cut };
}, PERSON_NAME_SOURCE);

async function measureView(page, path, pct, found) {
  const scroll = await sideScroll(page);
  const faults = { P7: [], P8: [], P9: scroll ? [scroll] : [] };
  if (path !== '/nouveautes/') faults.P7.push(...(scroll ? [scroll] : []), ...await titleFaults(page, found));
  if (pct >= 150) {
    const names = await personNames(page);
    found.names += names.count;
    faults.P8.push(...names.cut.map((w) => `« ${w} » coupé`));
  }
  for (const r of await hyphenRuns(page, '#contenu .entry-summary, #contenu .entry-body, #contenu .news-body')) {
    found.cutLines += r.length;
    if (r.length > 3) faults.P9.push(`${r.length} lignes à trait de suite (${r.words.join(' | ')}) dans « ${r.block}… »`);
  }
  return faults;
}

const sweep = sharedSweep(async (t) => {
  const env = await setupBrowser(t);
  if (!env) return null;
  const found = { P7: [], P8: [], P9: [], cuts: 0, names: 0, cutLines: 0 };
  const page = await env.browser.newPage({ viewport: { width: 320, height: 900 }, reducedMotion: 'reduce' });
  for (const path of [...fichePages(), '/nouveautes/']) {
    await page.goto(env.base + path, { waitUntil: 'load' });
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const pct of [125, 150, 175, 200]) {
        await setText(page, pct / 100);
        const faults = await measureView(page, path, pct, found);
        for (const [k, list] of Object.entries(faults)) found[k].push(...list.map((f) => `${path} @${width}px texte ${pct} % : ${f}`));
      }
    }
  }
  await page.close();
  return found;
});
const noFault = (list) => assert.deepEqual(list, [], `${list.length} défaut(s) :\n${list.slice(0, 40).join('\n')}`);

// L74 — les ~70 fiches du codex à 320 et 390 px, texte 125 à 200 % : le h1 et les intertitres se coupaient sans trait
// (« Morpholog|ie », « propulsi|on », 549 défauts mesurés avant L74) et 29 réglages défilaient de côté (« qu'approxima-
// tivement », 360 px pour 320). Attendu (règle de L73) : aucun défilement de côté ; un titre ne se coupe qu'à un U+00AD,
// avec son trait, 3 lettres de chaque côté, et seulement si le mot ne tient pas sur la ligne ; un nom de personne jamais ;
// aucun mot du texte courant cassé sans trait (césure française du navigateur).
test('P7 — fiches du codex, 320 et 390 px, texte 125 à 200 % : titres et texte coupés à une syllabe, avec un trait, sans défilement', { timeout: 1_800_000 }, async (t) => {
  const fiches = fichePages().length;
  assert.ok(fiches >= 60, `${fiches} fiches seulement dans dist/`);
  const found = await sweep(t);
  if (!found) return;
  assert.ok(found.cuts > 100, `${found.cuts} coupures seulement : la mesure ne voit plus les titres coupés`);
  noFault(found.P7);
});

// L74 r1 (revue UX, M1) : la césure du navigateur coupait les noms de personnes du texte courant — 313 fois dans les
// fiches (« Qua-ritch », « Ney-tiri ») et 6 sur /nouveautes/, dont l'entrée L74 qui dit le contraire (« Ron-gloa », 320 px
// texte 200 %). Chaque occurrence d'un nom de PERSON_NAMES dans <main> doit tenir sur une seule ligne.
test('P8 — fiches et /nouveautes/, 320 et 390 px, texte 150 à 200 % : aucun nom de personne coupé', { timeout: 1_200_000 }, async (t) => {
  const found = await sweep(t);
  if (!found) return;
  assert.ok(found.names > 1000, `${found.names} noms seulement : la mesure ne les voit plus`);
  noFault(found.P8);
});

test('P9 — fiches et /nouveautes/, 320 et 390 px, texte 125 à 200 % : au plus 3 lignes de suite finies par une coupure, sans défilement', { timeout: 1_200_000 }, async (t) => {
  const found = await sweep(t);
  if (!found) return;
  // Mesure vivante : des milliers de lignes finies par une coupure sur ces 552 vues (5 300 environ au réglage de L77).
  assert.ok(found.cutLines > 1000, `${found.cutLines} lignes à trait seulement : la mesure ne les voit plus`);
  noFault(found.P9);
});
