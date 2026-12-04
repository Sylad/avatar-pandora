// ESLint pour `cadence analyse` (L75, docs/analyse.md de cadence) : lancé depuis la racine du dépôt
// (`frontend/node_modules/.bin/eslint -c frontend/eslint.config.mjs -f json .`), pour juger frontend/ ET scripts/.
// Le fichier est ici pour que ses imports se résolvent dans frontend/node_modules. Seuils de cadence (docs/qualite.md) ;
// l'existant est figé dans .cadence/analyse/eslint.json, jamais corrigé ici. Fichier dans `configs` : le changer
// (seuil, exclusion) est l'affaire d'un lot `config: true`.
import astro from 'eslint-plugin-astro';
import sonarjs from 'eslint-plugin-sonarjs';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export const SEUILS = {
  'max-lines': ['error', { max: 400 }],
  'max-lines-per-function': ['error', { max: 80 }],
  'max-depth': ['error', 4],
  'max-params': ['error', 5],
  complexity: ['error', 15],
  'sonarjs/cognitive-complexity': ['error', 15],
};

const TS = ['frontend/**/*.ts', 'frontend/**/*.tsx'];
// Les <script> d'un composant deviennent des fichiers virtuels `X.astro/0_0.ts`, hors du tsconfig : jamais typés.
const VIRTUELS = ['**/*.astro/*'];

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/',
      '**/dist/',
      'frontend/.astro/',
      'frontend/public/',
      'frontend/eslint.config.mjs',
      'docs/',
    ],
  },
  // Code JS et TS (scripts .mjs, composants React, lib) : règles recommandées, typées pour le TS du tsconfig de frontend/.
  ...tseslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked.map((c) => ({ ...c, files: TS, ignores: VIRTUELS })),
  {
    files: TS,
    ignores: VIRTUELS,
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  // Composants Astro : analyseur d'Astro (front matter et <script> en TypeScript), sans typage.
  ...astro.configs['flat/recommended'],
  {
    files: ['**/*.astro'],
    processor: 'astro/client-side-ts',
    languageOptions: { parserOptions: { parser: tseslint.parser, extraFileExtensions: ['.astro'] } },
  },
  { files: VIRTUELS, languageOptions: { parser: tseslint.parser } },
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { sonarjs },
    rules: SEUILS,
  },
);
