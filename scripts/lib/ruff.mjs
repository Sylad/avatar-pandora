// ruff pour `cadence analyse` (L75) : ruff n'est pas sur la machine ni dans le dépôt (pas de pip ni de .venv à tenir) ;
// sa build officielle WebAssembly (@astral-sh/ruff-wasm-nodejs, devDependency de frontend/) vient avec `npm ci`.
// Écrit sur la sortie standard le rapport de `ruff check --output-format json` ([{ filename, code, message, location }],
// code nul pour une erreur de syntaxe) pour chaque fichier Python suivi par git. Ce fichier porte aussi les réglages
// (seuils de cadence, docs/qualite.md) : il est dans `configs` de l'outil, figé avec la ligne de base.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const SETTINGS = {
  'line-length': 88,
  lint: {
    preview: false,
    select: ['E', 'F', 'B', 'C901', 'PLR'],
    mccabe: { 'max-complexity': 15 },
    pylint: { 'max-args': 5 },
  },
};

const racine = fileURLToPath(new URL('../../', import.meta.url));
const require = createRequire(new URL('../../frontend/package.json', import.meta.url));

export function analyser(fichiers, lire) {
  const { Workspace, PositionEncoding } = require('@astral-sh/ruff-wasm-nodejs');
  const espace = new Workspace(SETTINGS, PositionEncoding.Utf32);
  return fichiers.flatMap((filename) =>
    espace.check(lire(filename)).map((d) => ({
      filename,
      // La CLI écrit `code: null` pour une erreur de syntaxe (cadence la range sous `syntax-error`) ; la build wasm, « invalid-syntax ».
      code: d.code === 'invalid-syntax' ? null : d.code,
      message: d.message,
      location: d.start_location,
      end_location: d.end_location,
    })),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const fichiers = execFileSync('git', ['ls-files', '-z', '--', '*.py', '*.pyi'], { cwd: racine, encoding: 'utf8' })
    .split('\0')
    .filter(Boolean);
  const rapport = analyser(fichiers, (f) => readFileSync(new URL(f, pathToFileURL(racine)), 'utf8'));
  process.stdout.write(`${JSON.stringify(rapport, null, 1)}\n`);
}
