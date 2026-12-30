// Balayage partagé par plusieurs tests d'un fichier (`sharedSweep`, L90) : sans navigateur, CHAQUE test est compté en
// « skip » (la relecture de L90 en a vu sept verts sans rien mesurer) ; une erreur du balayage les fait tous échouer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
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
