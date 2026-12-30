// L43 — docs/qa/expectations.md : le fichier existe, porte les pages attendues, et ses deux
// mesures sur les fiches (corps non vide, vide ≥ 16 px entre deux paragraphes) tiennent sur le site
// construit. Le volet navigateur lit frontend/dist ; skip sans playwright-core/Chromium.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIST, nextFrames, setupBrowser } from './lib/e2e-dist.mjs';

const DOC = fileURLToPath(new URL('../docs/qa/expectations.md', import.meta.url));
const SECTIONS = ['pandora', 'clans', 'bestiaire', 'flore', 'personnages', 'films', 'engins'];

function titresDeSections(md) {
  return [...md.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim());
}

test('R1 — expectations.md décrit l\'accueil, Nouveautés et une section par rubrique du codex', () => {
  assert.ok(existsSync(DOC), 'docs/qa/expectations.md est absent');
  const titres = titresDeSections(readFileSync(DOC, 'utf8'));
  for (const attendu of ['/', '/nouveautes/', ...SECTIONS.map((s) => `/${s}/<fiche>/`)]) {
    assert.ok(titres.includes(attendu), `section « ## ${attendu} » absente (trouvées : ${titres.join(', ')})`);
  }
});

test('R2 — chaque section de la page porte au moins une ligne « shows: » ou « never: »', () => {
  const md = readFileSync(DOC, 'utf8');
  const blocs = md.split(/^## /m).slice(1);
  assert.ok(blocs.length >= 9, `${blocs.length} sections`);
  for (const b of blocs) {
    const titre = b.split('\n')[0];
    assert.match(b, /^- (shows|never): /m, `« ## ${titre} » sans attendu`);
  }
});

function section(md, titre) {
  return (md.split(/^## /m).slice(1).find((b) => b.split('\n')[0].trim() === titre) ?? '');
}

const dist = (chemin) => join(DIST, chemin, 'index.html');
// L73 : un titre coupable est rendu en boîtes (<span class="title-word">) avec des U+00AD ; on compare son texte lu.
const untitle = (s) => s.replace(/<span class="title-word">([^<]*)<\/span>/g, '$1').replaceAll('\u00ad', '');

test('R5 — expectations.md porte une section /about/ dont chaque attendu se vérifie sur la page construite', (t) => {
  const bloc = section(readFileSync(DOC, 'utf8'), '/about/');
  assert.match(bloc, /^- (shows|never): /m, 'section « ## /about/ » absente ou sans attendu');
  if (!existsSync(dist('about'))) return t.skip('frontend/dist absent : lancer le build');
  const html = readFileSync(dist('about'), 'utf8');
  assert.match(bloc, /À propos — Eywa/);
  assert.ok(html.includes('<title>À propos — Eywa</title>'), 'titre de l\'onglet');
  assert.match(bloc, /Vibe coded avec Claude Code & Codex/);
  assert.equal([...html.matchAll(/<h1[ >]/g)].length, 1, 'h1 unique');
  assert.match(html, /<h1[^>]*>\s*<span lang="en"[^>]*>Vibe coded<\/span> avec Claude Code (&|&#38;|&amp;) Codex/);
  for (const h2 of ["L'histoire courte", 'Sous le capot', 'Sources & inspirations', 'Mes autres sites']) {
    assert.ok(bloc.includes(h2), `« ${h2} » absent de l'attendu`);
  }
  assert.equal([...html.matchAll(/<h2[ >]/g)].length, 4, 'h2 ×4');
  for (const classe of ['about-sources', 'about-sites']) {
    const ul = html.match(new RegExp(`<ul[^>]*class="${classe}[^"]*"[^>]*>([\\s\\S]*?)</ul>`));
    assert.ok(ul, `ul.${classe} absente`);
    assert.equal([...ul[1].matchAll(/<li[ >]/g)].length, 4, `ul.${classe} : 4 li`);
  }
  const sortants = [...html.matchAll(/<a [^>]*target="_blank"[^>]*>[\s\S]*?<\/a>/g)].map((m) => m[0]);
  assert.equal(sortants.length, 9, '9 liens sortants');
  for (const a of sortants) {
    assert.match(a, /href="https?:\/\//);
    assert.match(a, /\(nouvel onglet\)/);
  }
  assert.equal([...html.matchAll(/lang="en"/g)].length, 2, '[lang=en] ×2');
  assert.doesNotMatch(html, /ChatGPT/i);
});

test('R6 — la ligne du permalien de /nouveautes/ décrit ce que la page porte (id=<slug> + data-slug), pas un lien <a>', (t) => {
  const bloc = section(readFileSync(DOC, 'utf8'), '/nouveautes/');
  assert.doesNotMatch(bloc, /lien permanent `\/nouveautes\/#<slug>`/, 'ancienne formulation : aucun <a href="#…"> n\'existe');
  assert.match(bloc, /id=<slug>/);
  assert.match(bloc, /data-slug/);
  if (!existsSync(dist('nouveautes'))) return t.skip('frontend/dist absent : lancer le build');
  const html = readFileSync(dist('nouveautes'), 'utf8');
  const articles = [...html.matchAll(/<article [^>]*class="news-entry"[^>]*>/g)].map((m) => m[0]);
  assert.ok(articles.length > 0);
  for (const a of articles) assert.match(a, /id="[^"]+"/);
  const ids = articles.map((a) => a.match(/id="([^"]+)"/)[1]);
  const slugs = [...html.matchAll(/data-slug="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(slugs, ids, 'data-slug de chaque bouton = id de son article');
});

test('R3 — la règle du seuil écrite dans expectations.md est celle que le test mesure (16 px, 390 et 1440)', () => {
  const md = readFileSync(DOC, 'utf8');
  assert.match(md, /16 px/);
  assert.match(md, /390/);
  assert.match(md, /1440/);
  assert.match(md, /\.entry-body/);
});

function fiches() {
  const out = [];
  for (const s of SECTIONS) {
    for (const d of readdirSync(join(DIST, s), { withFileTypes: true })) {
      if (d.isDirectory() && existsSync(join(DIST, s, d.name, 'index.html'))) out.push(`/${s}/${d.name}/`);
    }
  }
  return out;
}

test('R4 — toutes les fiches @390px et @1440px : .entry-body non vide et vide ≥ 16 px entre deux paragraphes voisins', { timeout: 300_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const page = await env.browser.newPage({ viewport: { width: 390, height: 900 }, reducedMotion: 'reduce' });
  const urls = fiches();
  assert.ok(urls.length >= 60, `fiches trouvées : ${urls.length}`);
  for (const url of urls) {
    await page.goto(`${env.base}${url}`, { waitUntil: 'load' }); // une fois par fiche, les deux largeurs dedans (L90)
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await nextFrames(page);
      const m = await page.evaluate(() => {
        const body = document.querySelector('article .entry-body');
        const ps = body ? [...body.querySelectorAll(':scope > p')] : [];
        return {
          present: !!body,
          texte: body ? body.textContent.trim().length : 0,
          gaps: ps.slice(1).map((p, i) => p.getBoundingClientRect().top - ps[i].getBoundingClientRect().bottom),
          vw: innerWidth,
        };
      });
      const where = `${url} @${width}px`;
      assert.equal(m.vw, width, `${where} : fenêtre non redimensionnée`);
      assert.ok(m.present, `${where} : pas de .entry-body`);
      assert.ok(m.texte > 0, `${where} : .entry-body vide`);
      for (const g of m.gaps) assert.ok(g >= 16, `${where} : vide ${g.toFixed(1)} px entre deux paragraphes`);
    }
  }
});

test('R7 — expectations.md décrit /videos/ et /clans/ (lien d\'évitement, repères nommés, voile, 320 px) et les pages construites portent lien, repères et voile (le 320 px est mesuré par template-ux R4)', (t) => {
  const md = readFileSync(DOC, 'utf8');
  for (const chemin of ['/videos/', '/clans/']) {
    const bloc = section(md, chemin);
    assert.match(bloc, /^- (shows|never): /m, `section « ## ${chemin} » absente ou sans attendu`);
    assert.match(bloc, /Aller au contenu/, `${chemin} : lien d'évitement`);
    assert.match(bloc, /aria-label/, `${chemin} : repères nommés`);
    assert.match(bloc, /320/, `${chemin} : 320 px sans débordement`);
    assert.match(bloc, /scrollWidth/, `${chemin} : mesure du débordement`);
  }
  assert.match(section(md, '/videos/'), /codex-text-veil/, 'voile des intros de /videos/');
  assert.doesNotMatch(md, /Non couvert :[^]*`\/videos\/`/, '/videos/ n\'est plus « non couvert »');
  if (!existsSync(dist('videos')) || !existsSync(dist('clans'))) return t.skip('frontend/dist absent : lancer le build');
  const videos = readFileSync(dist('videos'), 'utf8');
  assert.match(videos, /Aller au contenu/);
  assert.equal([...videos.matchAll(/class="vid-section-intro codex-text-veil"/g)].length, 3, 'trois intros voilées');
  const clans = readFileSync(dist('clans'), 'utf8');
  assert.match(clans, /Aller au contenu/);
  for (const [nom, html] of [['/videos/', videos], ['/clans/', clans]]) {
    for (const repere of ['Navigation du codex', 'Sections du codex']) {
      assert.match(html, new RegExp(`aria-label="${repere}"`), `${nom} : repère « ${repere} »`);
    }
  }
});

test('R8 — expectations.md décrit /plan-de-travail/ (titre, h1, trois sections, aucun texte privé) et ne la déclare plus « non couverte » ; la page construite porte ce qu\'il décrit', (t) => {
  const md = readFileSync(DOC, 'utf8');
  const bloc = section(md, '/plan-de-travail/');
  assert.match(bloc, /^- (shows|never): /m, 'section « ## /plan-de-travail/ » absente ou sans attendu');
  assert.match(bloc, /Plan de travail — Eywa/, 'titre de l\'onglet');
  assert.match(bloc, /Ce qui se prépare/, 'h1');
  for (const titre of ['En cours', 'Prévu', 'Récemment livré']) assert.match(bloc, new RegExp(titre), `section « ${titre} »`);
  assert.match(bloc, /scrollWidth/, 'mesure du débordement');
  assert.match(bloc, /^- never: .*(notes|verdicts)/m, 'aucun texte privé du plan');
  assert.doesNotMatch(md.split(/^## /m)[0], /Non couvert :[^]*`\/plan-de-travail\/`/, '/plan-de-travail/ n\'est plus « non couverte »');
  if (!existsSync(dist('plan-de-travail'))) return t.skip('frontend/dist absent : lancer le build');
  const html = untitle(readFileSync(dist('plan-de-travail'), 'utf8'));
  assert.match(html, /<title>Plan de travail — Eywa<\/title>/);
  assert.equal([...html.matchAll(/<h1[ >]/g)].length, 1, 'un seul h1');
  // L78 : h1 en deux versions (TitleText dual, MetaHeader) : nom accessible et texte d'origine.
  assert.match(html, /<h1[^>]*aria-label="Ce qui se prépare"[^>]*><span class="title-plain">Ce qui se prépare<\/span>/);
  for (const titre of ['En cours', 'Prévu', 'Récemment livré']) {
    assert.match(html, new RegExp(`<h2 id="plan-[a-z-]+"[^>]*>${titre}`), `h2 « ${titre} »`);
  }
});

// L85 — depuis L23, /langue/ a 6 h2 et 26 mots Na'vi ; la QA de 125e205 attendait encore 5 et 20. Les h2 écrits dans
// l'attendu sont comparés à la page construite ; les nombres qui grandissent avec le contenu sont écrits « au moins N »
// et rapportés à la source de la page, pour qu'un mot ajouté ne casse ni l'attendu ni ce test.
const LANGUE_SRC = fileURLToPath(new URL('../frontend/src/pages/langue.astro', import.meta.url));
const decode = (s) => s.replaceAll('&amp;', '&').replaceAll('&#39;', "'");

test('R9 — expectations.md décrit /langue/ telle qu\'elle est construite : h2 dans l\'ordre, mots Na\'vi et lignes du lexique liés à la source', (t) => {
  const bloc = section(readFileSync(DOC, 'utf8'), '/langue/');
  assert.match(bloc, /^- (shows|never): /m, 'section « ## /langue/ » absente ou sans attendu');
  const ligneH2 = bloc.match(/^- shows: .*`h2` dans l'ordre[^:]*: ([^\n]*?)(?: — |\n|$)/m);
  assert.ok(ligneH2, 'ligne des h2 dans l\'ordre absente');
  const h2Attendus = ligneH2[1].split(' ; ').map((s) => s.trim());
  const plancherMots = Number(bloc.match(/`\[lang="art-x-navi"\]`, au moins (\d+)/)?.[1]);
  const plancherLignes = Number(bloc.match(/au moins (\d+) lignes dans `tbody`/)?.[1]);
  assert.ok(plancherMots > 0, 'plancher « au moins N » des mots Na\'vi absent');
  assert.ok(plancherLignes > 0, 'plancher « au moins N » des lignes du lexique absent');
  assert.doesNotMatch(bloc, /cinq `h2`|, 20 en tout/, 'anciens attendus d\'avant L23');

  const src = readFileSync(LANGUE_SRC, 'utf8');
  const motsSource = [...src.matchAll(/lang="art-x-navi"/g)].length;
  const lignesSource = [...src.match(/<tbody[\s\S]*?<\/tbody>/)[0].matchAll(/<tr[ >]/g)].length;
  assert.ok(motsSource >= plancherMots, `source : ${motsSource} mots balisés, attendu au moins ${plancherMots}`);
  assert.ok(lignesSource >= plancherLignes, `source : ${lignesSource} lignes, attendu au moins ${plancherLignes}`);

  if (!existsSync(dist('langue'))) return t.skip('frontend/dist absent : lancer le build');
  const html = readFileSync(dist('langue'), 'utf8');
  const h2 = [...html.matchAll(/<h2[^>]*aria-label="([^"]*)"/g)].map((m) => decode(m[1]));
  assert.deepEqual(h2, h2Attendus, 'h2 de la page construite = ceux de l\'attendu, dans l\'ordre');
  assert.equal(h2.at(-1), 'Pour aller plus loin');
  assert.equal([...html.matchAll(/lang="art-x-navi"/g)].length, motsSource, 'mots balisés : page construite = source');
  const tbody = html.match(/<tbody[\s\S]*?<\/tbody>/)?.[0] ?? '';
  assert.equal([...tbody.matchAll(/<tr[ >]/g)].length, lignesSource, 'lignes du lexique : page construite = source');
  assert.deepEqual([...new Set([...html.matchAll(/ lang="([^"]*)"/g)].map((m) => m[1]))].sort(), ['art-x-navi', 'fr']);
});
