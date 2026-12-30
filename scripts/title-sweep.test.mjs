// Balayage partagé par plusieurs tests d'un fichier (`sharedSweep`, L90) : sans navigateur, CHAQUE test est compté en
// « skip » (la relecture de L90 en a vu sept verts sans rien mesurer) ; une erreur du balayage les fait tous échouer.
// Et le module s'importe sans site construit (L92) : ce fichier doit passer dans une copie fraîche, avant le build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sharedSweep } from './lib/title-sweep.mjs';

const fakeTest = () => ({ skipped: 0, skip() { this.skipped++; } });

test('sans navigateur : le balayage est joué une fois et chaque test qui le lit passe en « skip »', async () => {
  let runs = 0;
  const sweep = sharedSweep(async () => { runs++; return null; });
  const tests = [fakeTest(), fakeTest(), fakeTest()];
  for (const t of tests) assert.equal(await sweep(t), null);
  assert.equal(runs, 1);
  assert.deepEqual(tests.map((t) => t.skipped > 0), [true, true, true]);
});

test('avec un résultat : relu par tous, aucun « skip » ; une erreur est rendue à tous', async () => {
  const found = { count: 3 };
  const ok = sharedSweep(async () => found);
  const tests = [fakeTest(), fakeTest()];
  for (const t of tests) assert.equal(await ok(t), found);
  assert.deepEqual(tests.map((t) => t.skipped), [0, 0]);
  const broken = sharedSweep(async () => { throw new Error('page perdue'); });
  for (const t of tests) await assert.rejects(broken(t), /page perdue/);
});

// L92 (second avis de la revue de L90) : la liste des fiches était lue à l'import, d'où un ENOENT sur dist/pandora dans une
// copie sans build. La porte construit toujours avant : seule une copie de scripts/lib sans frontend/dist montre le défaut.
// Fiches de l'essai : les vraies, celles de frontend/src/content (Content Collections, une page par fichier).
test('sans site construit : le module s’importe, et la liste des fiches le dit au lieu d’être vide ; construit, il les liste', async (t) => {
  const copy = mkdtempSync(join(tmpdir(), 'eywa-sans-dist-'));
  t.after(() => rmSync(copy, { recursive: true, force: true }));
  cpSync(fileURLToPath(new URL('./lib/', import.meta.url)), join(copy, 'scripts/lib'), { recursive: true });
  const { CODEX, fichePages } = await import(pathToFileURL(join(copy, 'scripts/lib/title-sweep.mjs')).href);
  assert.throws(fichePages, { code: 'ENOENT' });

  // Sections lues dans src/content (tout sauf les vidéos, sans fiches), pas dans le module : une section perdue se voit.
  const content = fileURLToPath(new URL('../frontend/src/content/', import.meta.url));
  const sections = readdirSync(content).filter((s) => !s.startsWith('videos-'));
  assert.deepEqual([...CODEX].sort(), sections.map((s) => `/${s}/`).sort());
  const pages = sections.flatMap((s) => readdirSync(content + s).filter((f) => /\.mdx?$/.test(f)).map((f) => `/${s}/${f.replace(/\.mdx?$/, '')}/`));
  assert.ok(pages.length >= 60, `${pages.length} fiches seulement dans src/content`);
  for (const path of [...CODEX, ...pages]) {
    mkdirSync(join(copy, 'frontend/dist', path), { recursive: true });
    writeFileSync(join(copy, 'frontend/dist', path, 'index.html'), '');
  }
  assert.deepEqual(fichePages().sort(), pages.sort());
});
