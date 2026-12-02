// L62 (revue UX L61) : chaque page du site construit a sa propre meta description — plus de
// « Codex de Pandora » commun à tout le codex (aperçu de lien partagé et résultat de recherche
// indistincts). Non vide, au plus 160 caractères, sans mot coupé, cohérente avec la page, unique,
// et og:description identique.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { DIST } from './lib/e2e-dist.mjs';
import { metaDescription, META_DESCRIPTION_MAX } from '../frontend/src/lib/meta-description.ts';

function htmlFiles(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return htmlFiles(p);
    return f.endsWith('.html') ? [p] : [];
  });
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
function decode(s) {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&(\w+);/g, (m, n) => ENTITIES[n] ?? m);
}
const text = (html) => decode(html.replace(/<[^>]+>/g, '')).replace(/[\u00ad*]/g, '').replace(/\s+/g, ' ').trim();
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function metas(html, attr, name) {
  const head = html.match(/<head[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? '';
  const re = new RegExp(`<meta\\s+${attr}="${name}"\\s+content="([^"]*)"\\s*/?>`, 'gi');
  return [...head.matchAll(re)].map((m) => decode(m[1]));
}

function pages() {
  return htmlFiles(DIST).map((p) => {
    const html = readFileSync(p, 'utf8');
    return {
      route: '/' + relative(DIST, p).replace(/index\.html$/, ''),
      html,
      title: decode(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? ''),
      desc: metas(html, 'name', 'description'),
      og: metas(html, 'property', 'og:description'),
    };
  });
}

test('M1 — metaDescription : courte telle quelle, longue coupée à un mot entier avec « … »', () => {
  assert.equal(metaDescription('  Un  texte\ncourt. '), 'Un texte court.');
  assert.equal(metaDescription('autrice de la *Pandora Botanical Anatomy*.'), 'autrice de la Pandora Botanical Anatomy.');
  const long = 'Lorem ipsum dolor sit amet, '.repeat(10);
  const d = metaDescription(long);
  assert.ok(d.length <= META_DESCRIPTION_MAX, `${d.length} caractères`);
  assert.ok(d.endsWith('…'));
  assert.ok(long.startsWith(d.slice(0, -1)), 'la coupe garde le début du texte');
  assert.match(long.slice(d.length - 1), /^[\s,]/, 'coupe à une frontière de mot');
  assert.equal(metaDescription(`${'mot '.repeat(36)}c'est de la magie`, 156), `${'mot '.repeat(36).trim()} c'est…`, 'pas de « … » après « de la »');
  assert.throws(() => metaDescription('   '));
});

test('M2 — une description par page, non vide, ≤ 160 caractères, og:description identique', () => {
  const all = pages();
  assert.ok(all.length >= 80, `${all.length} pages HTML seulement dans dist/`);
  const fautes = [];
  for (const p of all) {
    if (p.desc.length !== 1) { fautes.push(`${p.route} : ${p.desc.length} meta description`); continue; }
    const d = p.desc[0];
    if (!d.trim()) fautes.push(`${p.route} : description vide`);
    if ([...d].length > META_DESCRIPTION_MAX) fautes.push(`${p.route} : ${[...d].length} caractères`);
    if (d === 'Codex de Pandora') fautes.push(`${p.route} : ancienne description commune`);
    if (p.og.length !== 1 || p.og[0] !== d) fautes.push(`${p.route} : og:description ${JSON.stringify(p.og)} ≠ description`);
  }
  assert.deepEqual(fautes, []);
});

test('M3 — aucune description en double entre deux pages', () => {
  const seen = new Map();
  const doublons = [];
  for (const p of pages()) {
    const d = p.desc[0];
    if (seen.has(d)) doublons.push(`${seen.get(d)} et ${p.route} : ${d}`);
    else seen.set(d, p.route);
  }
  assert.deepEqual(doublons, []);
});

test('M4 — description cohérente avec la page : résumé de la fiche, sinon un mot du titre', () => {
  const fautes = [];
  for (const p of pages()) {
    const d = p.desc[0];
    const summary = p.html.match(/<p class="entry-summary[^"]*">([\s\S]*?)<\/p>/)?.[1];
    if (summary !== undefined) {
      // Fiche du codex : la description est le résumé affiché sous le titre (coupé à un mot s'il est long).
      const s = text(summary);
      const ok = d.endsWith('…') ? s.startsWith(d.slice(0, -1)) && /^[\s,;:.]/.test(s.slice(d.length - 1)) : s === d;
      if (!ok) fautes.push(`${p.route} : « ${d} » ≠ résumé « ${s} »`);
      continue;
    }
    // Accueil, index de section, pages méta, 404 : un mot d'au moins 4 lettres du titre (hors « Eywa »
    // si le titre en a un autre) figure dans la description.
    const words = fold(p.title).split(/[^\p{L}']+/u).filter((w) => w.length >= 4);
    const specific = words.filter((w) => w !== 'eywa');
    const need = specific.length ? specific : words;
    if (!need.some((w) => fold(d).includes(w))) fautes.push(`${p.route} : « ${d} » sans rapport avec « ${p.title} »`);
  }
  assert.deepEqual(fautes, []);
});
