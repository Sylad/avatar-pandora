// L54 — texte agrandi dans le navigateur (suites de L22) : sur l'accueil, le bouton de pause (et le rond du ciel,
// son voisin) ne recouvre ni le logo ni un lien de navigation, de 390 à 1280 px de large, la taille de la police
// réglée DANS LE NAVIGATEUR à 16, 24 et 32 px (Page.setFontSizes). Seuil du téléphone en rem (30rem) et non en px :
// à 24 px sur 600 px, la pause tombait sur « À propos » et « Plan de travail » ; à 24-32 px sur 390 px, sur le logo.
// Sur-titre des pages méta en rem : il suit la taille réglée. Aucun défilement de côté à 320 px.
// Lit frontend/dist (lancer `npm run build` avant) ; skip sans playwright-core/Chromium.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupBrowser, nextFrames } from './lib/e2e-dist.mjs';

const WIDTHS = [[390, 844], [600, 900], [1280, 800]];
const FONTS = [16, 24, 32];

async function pageAt(env, width, height, px) {
  const context = await env.browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Page.setFontSizes', { fontSizes: { standard: px } });
  return page;
}

test('R0 — seuils du téléphone et sur-titre en rem dans les sources', () => {
  for (const file of ['AtmospherePause', 'SkySwitch', 'AmbientAudio']) {
    const src = readFileSync(new URL(`../frontend/src/components/${file}.astro`, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /@media[^{]*\d+(\.\d+)?px/, `${file} : seuil de @media en px`);
  }
  const meta = readFileSync(new URL('../frontend/src/components/MetaHeader.astro', import.meta.url), 'utf8');
  assert.match(meta, /\.meta-eyebrow \{[^}]*font-size:\s*[\d.]+rem/, 'sur-titre en rem');
});

for (const [width, height] of WIDTHS) {
  for (const px of FONTS) {
    test(`accueil @${width}px, police ${px} px : pause et ciel loin du logo et des liens`, { timeout: 120_000 }, async (t) => {
      const env = await setupBrowser(t);
      if (!env) return;
      const page = await pageAt(env, width, height, px);
      await page.goto(env.base + '/', { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      await nextFrames(page);
      // En haut de la page, puis en bas quand le texte agrandi la fait défiler (ronds fixes, contenu qui défile).
      for (const where of ['haut', 'bas']) {
      if (where === 'bas') { await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await nextFrames(page); }
      const hits = await page.evaluate(() => {
        const box = (el) => el.getBoundingClientRect();
        const meet = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        const shown = (el) => { const r = box(el); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
        const rounds = [document.querySelector('#eywa-atmo-toggle'), document.querySelector('.sky-switch__toggle, .sky-switch > button')]
          .filter((el) => el && shown(el));
        const targets = [document.querySelector('#contenu h1 svg') ?? document.querySelector('#contenu h1'), ...document.querySelectorAll('#contenu a')]
          .filter((el) => el && shown(el));
        const out = [];
        for (const r of rounds) for (const el of targets) {
          if (meet(box(r), box(el))) out.push(`${r.id || r.className} ∩ ${el.tagName.toLowerCase()} « ${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30)} »`);
        }
        return { rounds: rounds.length, out };
      });
      assert.ok(hits.rounds >= 1, 'bouton de pause introuvable');
      assert.deepEqual(hits.out, [], `${where} de page : ${hits.out.join('\n')}`);
      }
    });
  }
}

test('sur-titre des pages méta : il suit la taille réglée dans le navigateur', { timeout: 120_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const sizes = [];
  for (const px of [16, 32]) {
    const page = await pageAt(env, 1280, 800, px);
    await page.goto(env.base + '/nouveautes/', { waitUntil: 'load' });
    sizes.push(await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.meta-eyebrow')).fontSize)));
  }
  assert.ok(Math.abs(sizes[1] / sizes[0] - 2) < 0.01, `sur-titre ${sizes[0]} px → ${sizes[1]} px (attendu ×2)`);
});

test('320 px, police réglée à 16, 24 et 32 px : aucun défilement de côté (accueil, pages méta)', { timeout: 180_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  for (const px of FONTS) {
    const page = await pageAt(env, 320, 568, px);
    for (const path of ['/', '/about/', '/nouveautes/', '/plan-de-travail/', '/pandora/']) {
      await page.goto(env.base + path, { waitUntil: 'load' });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(overflow <= 0, `${path} @${px}px : ${overflow}px de défilement de côté`);
    }
  }
});
