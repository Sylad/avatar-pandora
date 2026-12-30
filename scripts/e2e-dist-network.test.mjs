// L76 (2e passe) — `goto` des tests navigateur (`guardNetwork`, scripts/lib/e2e-dist.mjs) face à `net::ERR_NETWORK_CHANGED` :
// rejoué tant qu'une requête est perdue ainsi, et ÉCHEC à la 3e tentative encore amputée (jamais le 200 d'une page
// chargée sans sa feuille rendu en silence). Page simulée : aucun navigateur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { guardNetwork } from './lib/e2e-dist.mjs';

// Page factice : `losses[k]` = requêtes perdues pendant la k-ième navigation, `errors[k]` = message de son échec.
function fakePage(losses, errors = []) {
  const listeners = new Set();
  let calls = 0;
  return {
    get calls() { return calls; },
    on(_, fn) { listeners.add(fn); },
    off(_, fn) { listeners.delete(fn); },
    async goto(url) {
      for (const lost of losses[calls] ?? []) {
        for (const fn of listeners) fn({ url: () => lost, failure: () => ({ errorText: 'net::ERR_NETWORK_CHANGED' }) });
      }
      const error = errors[calls++];
      if (error) throw new Error(error);
      return { status: () => 200, url };
    },
  };
}
const fakeT = () => ({ notes: [], diagnostic(m) { this.notes.push(m); } });

test('une requête perdue puis une page entière : rejouée une fois, réponse rendue', async () => {
  const page = fakePage([['http://x/_astro/a.css'], []]);
  const t = fakeT();
  guardNetwork(page, t);
  const res = await page.goto('http://x/');
  assert.equal(res.status(), 200);
  assert.equal(page.calls, 2);
  assert.equal(t.notes.length, 1);
});

test('trois tentatives amputées : goto échoue avec les requêtes perdues', async () => {
  const lost = 'http://x/_astro/a.css';
  const page = fakePage([[lost], [lost], [lost]]);
  guardNetwork(page, fakeT());
  await assert.rejects(page.goto('http://x/about/'), (e) => {
    assert.match(e.message, /http:\/\/x\/about\//);
    assert.ok(e.message.includes(lost), e.message);
    return true;
  });
  assert.equal(page.calls, 3);
});

// Porte de L90 : message relevé tel quel dans la mesure de référence du 30-12 (text-size, /clans/anurai/).
const INTERRUPTED = 'page.goto: Navigation to "http://x/clans/anurai/" is interrupted by another navigation to "chrome-error://chromewebdata/"';

test('navigation interrompue par la page d’erreur après une requête perdue par le réseau : rejouée', async () => {
  const page = fakePage([['http://x/clans/anurai/'], []], [INTERRUPTED]);
  const t = fakeT();
  guardNetwork(page, t);
  assert.equal((await page.goto('http://x/clans/anurai/')).status(), 200);
  assert.equal(page.calls, 2);
  assert.equal(t.notes.length, 1);
});

test('navigation interrompue sans requête perdue par le réseau, ou autre échec : jamais rejouée', async () => {
  for (const [lost, message] of [[[], INTERRUPTED], [['http://x/a.css'], 'page.goto: Timeout 180000ms exceeded.']]) {
    const page = fakePage([lost, []], [message]);
    guardNetwork(page, fakeT());
    await assert.rejects(page.goto('http://x/clans/anurai/'), { message });
    assert.equal(page.calls, 1);
  }
});
