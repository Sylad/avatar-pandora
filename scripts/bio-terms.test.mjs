// L76 — termes du lore mis en lueur (frontend/src/lib/bio-terms.ts, script de CodexLayout) : mots entiers seulement.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bioTermMatches } from '../frontend/src/lib/bio-terms.ts';

test('un terme au milieu d’un autre mot ne s’allume pas', () => {
  assert.deepEqual(bioTermMatches('Source : Pandorapedia'), []);
  assert.deepEqual(bioTermMatches('une couleur diluée'), []);
  assert.deepEqual(bioTermMatches('il garda le silence'), []);
  assert.deepEqual(bioTermMatches('Eywanesque, prePandora'), []);
});

test('les termes entiers s’allument, pluriel, élision et casse compris', () => {
  assert.deepEqual(bioTermMatches('La lune Pandora, selon Pandorapedia.'), ['Pandora']);
  assert.deepEqual(bioTermMatches("le réseau d'Eywa et les Na'vi"), ['Eywa', "Na'vi"]);
  assert.deepEqual(bioTermMatches('des ikrans et des Tulkuns'), ['ikrans', 'Tulkuns']);
  assert.deepEqual(bioTermMatches('devenir Toruk Makto'), ['Toruk Makto']);
  assert.deepEqual(bioTermMatches('la RDA arrive'), ['RDA']);
});
