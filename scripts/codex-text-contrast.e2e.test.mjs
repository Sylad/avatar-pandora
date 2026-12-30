// L27 — WCAG 1.4.3 : texte du codex posé sur les particules WebGL, mesuré au PIRE PIXEL
// sous les glyphes (fiche : paragraphes de l'article ; cartes : résumés), à 1440 et 390 px,
// particules figées sur trois images différentes. Lit frontend/dist ; skip sans Chromium.
import test from 'node:test';
import assert from 'node:assert/strict';
import { freeze, thaw } from './lib/ambience.mjs';
import { setupBrowser, worstPixelContrast } from './lib/e2e-dist.mjs';

const PAGES = {
  '/clans/': [['.entry-card__summary', 'résumé de carte']],
  '/clans/omatikaya/': [
    ['article .font-body p', 'paragraphe de fiche'],
    ['article .entry-body > h2', 'intertitre de fiche (L29)'],
    ['article .entry-body > blockquote', 'source en citation (L29)'],
  ],
  '/langue/': [['header p.italic', 'chapô de la page Langue'], ['header h1', 'titre de la page Langue']],
};

// Chaque texte de la page mesuré sur trois images de l'ambiance ; page chargée une seule fois (L90).
async function measurePage(page, texts) {
  const out = [];
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800); // particules apparues
  for (const frame of [1, 2, 3]) {
    await page.waitForTimeout(700); // écart voulu : une autre image de l'ambiance
    await freeze(page);
    for (const [sel, label] of texts) {
      const el = page.locator(sel).first();
      await el.scrollIntoViewIfNeeded();
      const box = await el.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(150);
      out.push({ label, frame, ...(await worstPixelContrast(page, sel)) });
    }
    await thaw(page);
  }
  return out;
}

test('texte du codex (fiche, résumés de cartes) ≥ 4,5:1 au pire pixel du fond (1440/390 px)', { timeout: 360_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const failures = [];
  for (const [path, texts] of Object.entries(PAGES)) for (const width of [1440, 390]) {
    const context = await env.browser.newContext({ viewport: { width, height: width > 1000 ? 900 : 844 }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    await page.goto(`${env.base}${path}`, { waitUntil: 'load' });
    const measures = await measurePage(page, texts);
    assert.equal(measures.length, 3 * texts.length, `${path} @${width}px : mesures manquantes`);
    for (const { label, frame, worst, glyphs } of measures) {
      const where = `${path} ${label} @${width}px image ${frame}`;
      t.diagnostic(`${where} : ${worst.toFixed(2)}:1 (${glyphs} px)`);
      assert.ok(glyphs > 20, `${where} : glyphes non détectés`);
      if (worst < 4.5) failures.push(`${where} : ${worst.toFixed(2)}:1`);
    }
    await context.close();
  }
  assert.deepEqual(failures, []);
});
