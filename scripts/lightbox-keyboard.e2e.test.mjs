// L88 — visionneuse ouverte au clavier (WCAG 2.1.1). Critères tirés du lot et de la revue UX de L86, pas du code :
//  - sur une page de clan, la touche Tab seule atteint l'image du bandeau (un élément focalisable qui la porte) ;
//  - Entrée l'ouvre en plein écran, Échap la referme ; Espace l'ouvre aussi ; le bouton « Fermer » s'active au clavier ;
//  - à l'ouverture le focus est dans la visionneuse ; à la fermeture il revient à l'image du bandeau (WCAG 2.4.3) ;
//  - le nom de ce qui a le focus dit l'action et décrit l'image (texte alternatif de la fiche) ;
//  - fiche de l'océan : le bouton « Agrandir » joue ce rôle au clavier ;
//  - TOUTES les fiches construites dont le bandeau ouvre la visionneuse ont un élément focalisable qui l'ouvre.
// Lit frontend/dist (lancer le build avant).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DIST, nextFrames, setupBrowser } from './lib/e2e-dist.mjs';

const CLAN = '/clans/omatikaya/';
const WATER = '/clans/metkayina/';

const lightboxOpen = (page) => page.evaluate(() => !!document.getElementById('eywa-lightbox')?.open);
const focusInfo = (page) => page.evaluate(() => {
  const a = document.activeElement;
  return {
    inBanner: !!a?.closest('main [data-lightbox]'),
    inDialog: !!a?.closest('#eywa-lightbox'),
    tag: a?.tagName ?? null,
  };
});

// Tab jusqu'à ce que le focus soit dans le bandeau (ou que la page soit parcourue) ; renvoie le nombre de pressions.
async function tabToBanner(page, max = 200) {
  for (let i = 1; i <= max; i++) {
    await page.keyboard.press('Tab');
    if ((await focusInfo(page)).inBanner) return i;
  }
  return -1;
}

test('visionneuse au clavier', { timeout: 600_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;

  for (const width of [1440, 390]) {
    await t.test(`page de clan, ${width} px : Tab, Entrée, Échap, Espace, « Fermer »`, async () => {
      const context = await env.browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
      const page = await context.newPage();
      await page.goto(`${env.base}${CLAN}`, { waitUntil: 'load' });
      await nextFrames(page, 2);

      const presses = await tabToBanner(page);
      assert.ok(presses > 0, 'Tab n’atteint jamais l’image du bandeau');
      const alt = await page.locator('main [data-lightbox] img').first().getAttribute('alt');
      const name = await page.evaluate(() => {
        const a = document.activeElement;
        return (a.getAttribute('aria-label') || a.textContent.trim() + ' ' + [...a.querySelectorAll('img')].map((i) => i.alt).join(' ')).replace(/\s+/g, ' ').trim();
      });
      assert.match(name, /Agrandir/, `nom sans l’action : « ${name} »`);
      assert.ok(name.includes(alt), `nom sans la description de l’image : « ${name} »`);
      // Le nom calculé par le navigateur (arbre d'accessibilité) dit la même chose.
      assert.equal(await page.getByRole('button', { name: `Agrandir l’image : ${alt}` }).count(), 1, 'nom accessible du bouton');

      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.getElementById('eywa-lightbox')?.open);
      assert.ok((await focusInfo(page)).inDialog, 'focus hors de la visionneuse ouverte');
      assert.ok(await page.locator('.eywa-lightbox__img').isVisible(), 'image agrandie absente');
      assert.match(await page.locator('.eywa-lightbox__caption').innerText(), /20th Century Studios/, 'crédit absent de la légende');

      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.getElementById('eywa-lightbox')?.open);
      assert.ok((await focusInfo(page)).inBanner, 'focus non rendu à l’image après Échap');

      await page.keyboard.press(' ');
      await page.waitForFunction(() => document.getElementById('eywa-lightbox')?.open);
      // « Fermer » atteint et activé au clavier.
      for (let i = 0; i < 5 && !(await page.evaluate(() => !!document.activeElement?.closest('.eywa-lightbox__close'))); i++) {
        await page.keyboard.press('Tab');
      }
      assert.ok(await page.evaluate(() => !!document.activeElement?.closest('.eywa-lightbox__close')), '« Fermer » hors d’atteinte du clavier');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => !document.getElementById('eywa-lightbox')?.open);
      assert.ok((await focusInfo(page)).inBanner, 'focus non rendu à l’image après « Fermer »');
      assert.equal(await lightboxOpen(page), false);
      await context.close();
    });
  }

  await t.test('fiche de l’océan : « Agrandir » au clavier', async () => {
    const context = await env.browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto(`${env.base}${WATER}`, { waitUntil: 'load' });
    await nextFrames(page, 2);
    assert.ok(await tabToBanner(page) > 0, 'Tab n’atteint pas le bandeau');
    assert.ok(await page.evaluate(() => !!document.activeElement?.matches('[data-water-zoom]')), 'le focus n’est pas sur « Agrandir »');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('eywa-lightbox')?.open);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('eywa-lightbox')?.open);
    assert.ok(await page.evaluate(() => !!document.activeElement?.matches('[data-water-zoom]')), 'focus non rendu à « Agrandir »');
    await context.close();
  });
});

// Parcours de dist/ : chaque bandeau qui ouvre la visionneuse (`data-lightbox` dans <main>, hors Nouveautés dont les
// captures sont dans des liens) porte un bouton.
test('toute fiche à image a un déclencheur focalisable', (t) => {
  const pages = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (name === 'index.html') pages.push(p);
    }
  };
  try { walk(DIST); } catch { t.skip('frontend/dist absent'); return; }
  let banners = 0;
  const missing = [];
  for (const file of pages) {
    const html = readFileSync(file, 'utf8');
    const re = /<div[^>]*\bdata-lightbox\b[^>]*>([\s\S]*?)<\/div>/g;
    for (const m of html.matchAll(re)) {
      if (!/<img\b/.test(m[1]) || /news-captures/.test(m[0])) continue;
      banners++;
      if (!/<button\b[^>]*(data-lightbox-open|data-water-zoom)/.test(m[1])) missing.push(file.slice(DIST.length));
    }
  }
  assert.ok(banners >= 60, `trop peu de bandeaux trouvés (${banners}) : le parcours ne lit plus les fiches`);
  assert.deepEqual(missing, [], 'bandeau sans bouton pour le clavier');
});
