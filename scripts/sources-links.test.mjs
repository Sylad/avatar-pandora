// L84 (revue L23 r2) : les fiches qui citent leurs sources en détail (ligne « > Sources : … », format
// de L23) donnent l'adresse de chaque page citée, comme l'annonce le README (« avec leur adresse ») :
// chaque titre entre guillemets est un lien, et « Avatar Wiki Fandom » nomme sa page, sur le wiki de
// James Cameron (avatar.fandom.com est celui d'« Avatar, le dernier maître de l'air »). Contrôlé sur
// le Markdown et sur le HTML construit (le lien arrive bien dans la page).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DIST } from './lib/e2e-dist.mjs';

const CONTENT = new URL('../frontend/src/content/', import.meta.url).pathname;
const LINK = /^\[[^\]]+\]\((https:\/\/[^)\s]+)\)$/;

function sourceLines() {
  const out = [];
  for (const section of readdirSync(CONTENT, { withFileTypes: true })) {
    if (!section.isDirectory()) continue;
    for (const f of readdirSync(join(CONTENT, section.name))) {
      if (!/\.mdx?$/.test(f)) continue;
      const lines = readFileSync(join(CONTENT, section.name, f), 'utf8').split('\n');
      lines.forEach((line, i) => {
        if (line.startsWith('> Sources :')) out.push({ slug: `${section.name}/${f.replace(/\.mdx?$/, '')}`, at: `${section.name}/${f}:${i + 1}`, line });
      });
    }
  }
  return out;
}

const LINES = sourceLines();

test('S0 : les fiches de L23 et celles citées par la revue ont une ligne « Sources : »', () => {
  const slugs = new Set(LINES.map((l) => l.slug));
  for (const s of ['bestiaire/medusoide', 'bestiaire/nightwraith', 'bestiaire/windray', 'clans/tlalim', 'clans/ash-people', 'personnages/varang', 'personnages/peylak', 'films/avatar-4-et-5']) {
    assert.ok(slugs.has(s), `${s} : ligne « > Sources : » introuvable`);
  }
});

test('S1 : chaque titre cité entre guillemets est un lien vers sa page', () => {
  for (const { at, line } of LINES) {
    const quoted = [...line.matchAll(/«\s*(.+?)\s*»/g)].map((m) => m[1]);
    assert.ok(quoted.length > 0, `${at} : aucun titre cité`);
    for (const q of quoted) assert.match(q, LINK, `${at} : « ${q} » cité sans adresse`);
  }
});

test('S2 : « Avatar Wiki Fandom » nomme sa page, sur le wiki de James Cameron', () => {
  for (const { at, line } of LINES) {
    for (const segment of line.split(' ; ').filter((s) => s.includes('Wiki Fandom'))) {
      const page = segment.match(/«\s*\[[^\]]+\]\((https:\/\/[^)]+)\)\s*»/);
      assert.ok(page, `${at} : « Avatar Wiki Fandom » sans page`);
      assert.match(page[1], /^https:\/\/james-camerons-avatar\.fandom\.com\/wiki\/[^/]+$/, `${at} : ${page[1]} n'est pas une page du wiki de James Cameron`);
    }
    assert.doesNotMatch(line, /\/\/avatar\.fandom\.com/, `${at} : avatar.fandom.com est le wiki du « dernier maître de l'air »`);
  }
});

test('S3 : dans le site construit, chaque adresse citée est un lien de la fiche', { skip: !existsSync(DIST) && 'frontend/dist absent' }, () => {
  for (const { slug, at, line } of LINES) {
    const file = join(DIST, slug, 'index.html');
    assert.ok(existsSync(file), `${slug} : page construite absente`);
    const html = readFileSync(file, 'utf8');
    for (const [, url] of line.matchAll(/\]\((https:\/\/[^)\s]+)\)/g)) {
      const href = url.replaceAll('&', '&amp;');
      assert.ok(html.includes(`href="${url}"`) || html.includes(`href="${href}"`), `${at} : ${url} absent des liens de /${slug}/`);
    }
  }
});
