// L75 — réglages des outils de `cadence analyse` (clé analyse: de cadence.yaml) : chaque seuil de cadence est essayé au
// seuil (accepté) et juste au-dessus (refusé), pour ESLint (frontend/eslint.config.mjs) et ruff (scripts/lib/ruff.mjs).
// Les composants Astro sont lus avec leurs <script> en TypeScript (sinon fichier non analysé = rien de jugé).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { parse } from '../frontend/node_modules/yaml/dist/index.js';
import { analyser, SETTINGS } from './lib/ruff.mjs';

const racine = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(new URL('../frontend/package.json', import.meta.url));
const { ESLint } = require('eslint');

const eslint = new ESLint({ cwd: racine, overrideConfigFile: 'frontend/eslint.config.mjs' });

async function regles(code, filePath = 'scripts/lib/__seuil__.mjs') {
  const [r] = await eslint.lintText(code, { filePath });
  const fatales = r.messages.filter((m) => m.fatal || !m.ruleId);
  assert.deepEqual(fatales, [], `analyse impossible de ${filePath}`);
  return r.messages.map((m) => m.ruleId);
}

const ifs = (n, v = 'a') => Array.from({ length: n }, (_, i) => `  if (${v} === ${i}) r++;`).join('\n');
const fonction = (corps, params = 'a') => `export function f(${params}) {\n  let r = 0;\n${corps}\n  return r;\n}\n`;

test('ESLint : max-lines 400 par fichier', async () => {
  const lignes = (n) => Array.from({ length: n }, (_, i) => `export const v${i} = ${i};`).join('\n');
  assert.ok(!(await regles(lignes(400))).includes('max-lines'));
  assert.ok((await regles(lignes(401))).includes('max-lines'));
});

test('ESLint : max-lines-per-function 80', async () => {
  // 3 lignes autour du corps (en-tête, `let r`, `return r; }` sur 2 lignes) : corps de n - 4 lignes.
  const de = (n) => fonction(Array.from({ length: n - 4 }, () => '  r++;').join('\n'));
  assert.equal(de(80).trim().split('\n').length, 80);
  assert.ok(!(await regles(de(80))).includes('max-lines-per-function'));
  assert.ok((await regles(de(81))).includes('max-lines-per-function'));
});

test('ESLint : max-depth 4', async () => {
  const imbrique = (n) => fonction(`${'  if (a) {\n'.repeat(n)}  r++;\n${'  }\n'.repeat(n)}`);
  assert.ok(!(await regles(imbrique(4))).includes('max-depth'));
  assert.ok((await regles(imbrique(5))).includes('max-depth'));
});

test('ESLint : max-params 5', async () => {
  const avec = (n) => fonction('  r = a;', Array.from({ length: n }, (_, i) => (i ? `p${i}` : 'a')).join(', '));
  assert.ok(!(await regles(avec(5))).includes('max-params'));
  assert.ok((await regles(avec(6))).includes('max-params'));
});

test('ESLint : complexity 15 et sonarjs/cognitive-complexity 15', async () => {
  // Une fonction vaut 1 de complexité cyclomatique, plus 1 par `if` ; la complexité cognitive vaut 1 par `if` à plat.
  const c15 = await regles(fonction(ifs(14)));
  assert.ok(!c15.includes('complexity'));
  assert.ok((await regles(fonction(ifs(15)))).includes('complexity'));
  assert.ok(!(await regles(fonction(ifs(15)))).includes('sonarjs/cognitive-complexity'));
  assert.ok((await regles(fonction(ifs(16)))).includes('sonarjs/cognitive-complexity'));
});

test('ESLint : <script> TypeScript d’un composant Astro lu et jugé', async () => {
  const composant = (n) =>
    `---\ninterface Props { titre: string }\nconst { titre } = Astro.props as Props;\n---\n<h1>{titre}</h1>\n` +
    `<script>\n  const m = new Map<Element, number>();\n  export function f(a: number) {\n  let r = m.size;\n${ifs(n)}\n  return r;\n  }\n</script>\n`;
  assert.ok(!(await regles(composant(14), 'frontend/src/components/__Seuil__.astro')).includes('complexity'));
  assert.ok((await regles(composant(15), 'frontend/src/components/__Seuil__.astro')).includes('complexity'));
  // Tous les composants du site sont lisibles (sans le processeur client-side-ts, BioMoss et nouveautes ne l'étaient pas).
  // Par le CLI, lancé depuis la racine comme la commande de cadence.yaml : la lecture des .astro dépend du dossier courant.
  const sortie = spawnSync(
    'frontend/node_modules/.bin/eslint',
    ['-c', 'frontend/eslint.config.mjs', '-f', 'json', 'frontend/src/**/*.astro'],
    { cwd: racine, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  const rapport = JSON.parse(sortie.stdout);
  assert.ok(rapport.length >= 40, `${rapport.length} composants lus`);
  const illisibles = rapport.filter((r) => r.messages.some((m) => m.fatal || !m.ruleId)).map((r) => r.filePath);
  assert.deepEqual(illisibles, []);
});

test('ESLint : le TypeScript de frontend/src est analysé avec ses types', async () => {
  const fichier = 'frontend/src/lib/format-date.mjs';
  const ts = 'frontend/src/lib/water.ts';
  await regles(readFileSync(new URL(`../${fichier}`, import.meta.url), 'utf8'), fichier);
  // Règle typée : signalée seulement si le service de projet a bien chargé les types du fichier.
  const code = `${readFileSync(new URL(`../${ts}`, import.meta.url), 'utf8')}\nexport const __n = 1 as number as number;\n`;
  assert.ok((await regles(code, ts)).includes('@typescript-eslint/no-unnecessary-type-assertion'));
});

test('ruff : C901 au-delà de 15, PLR0913 au-delà de 5 arguments, erreur de syntaxe', () => {
  const py = (n, args = 'a') =>
    `def f(${args}):\n    r = 0\n${Array.from({ length: n }, (_, i) => `    if a == ${i}:\n        r += 1\n`).join('')}    return r\n`;
  const codes = (src) => analyser(['x.py'], () => src).map((d) => d.code);
  assert.equal(SETTINGS.lint.mccabe['max-complexity'], 15);
  // PLR0912 (branches, 12 par défaut de ruff) se déclenche aussi : seul C901 est jugé ici.
  assert.ok(!codes(py(14)).includes('C901'));
  assert.ok(codes(py(15)).includes('C901'));
  assert.ok(!codes(py(1, 'a, b, c, d, e')).includes('PLR0913'));
  assert.ok(codes(py(1, 'a, b, c, d, e, g')).includes('PLR0913'));
  const syntaxe = analyser(['scripts/y.py'], () => 'def f(:\n');
  assert.ok(syntaxe.length > 0);
  assert.ok(syntaxe.every((d) => d.filename === 'scripts/y.py'));
  assert.ok(syntaxe.some((d) => d.code === null));
  assert.deepEqual(analyser(['z.py'], () => 'x = 1\n'), []);
});

test('cadence.yaml : les trois outils et leurs réglages figés', () => {
  const { analyse } = parse(readFileSync(new URL('../cadence.yaml', import.meta.url), 'utf8'));
  const parNom = Object.fromEntries(analyse.map((o) => [o.name, o]));
  assert.deepEqual(Object.keys(parNom).sort(), ['eslint', 'ruff', 'tsc']);
  assert.deepEqual(parNom.eslint.configs, ['frontend/eslint.config.mjs']);
  assert.deepEqual(parNom.tsc.configs, ['frontend/tsconfig.json']);
  assert.deepEqual(parNom.ruff.configs, ['scripts/lib/ruff.mjs']);
  for (const o of analyse) {
    assert.ok(readFileSync(new URL(`../.cadence/analyse/${o.name}.json`, import.meta.url), 'utf8').startsWith('{'));
  }
});
