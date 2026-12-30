// L67 — WCAG 1.4.3 : chaque libellé du menu du codex (barre latérale au bureau, tiroir au
// téléphone) ≥ 4,5:1 au PIRE PIXEL de son fond réel : particules WebGL, halo du curseur, voile.
// Revue UX L32 r2 (hors lot) : barre transparente au bureau, une particule claire passait derrière
// un mot et le faisait tomber jusqu'à 1,0:1 (10 libellés sur 13 sous 4,5:1).
// États mesurés : au repos (pointeur sur le contenu), au survol (pointeur sur le libellé : le halo
// et les particules le suivent), au focus clavier, et à l'état actif (section courante, page courante).
// Particules figées (requestAnimationFrame suspendu) sur deux images différentes de l'animation.
// La mousse (L32) est mesurée sur le menu par bio-moss.e2e.test.mjs ; elle est masquée sous sa bande.
// Lit frontend/dist ; skip sans Chromium.
import test from 'node:test';
import assert from 'node:assert/strict';
import { finishTransitions, freeze, thaw } from './lib/ambience.mjs';
import { nextFrames, setupBrowser, worstPixelContrasts } from './lib/e2e-dist.mjs';

// Les 13 libellés : marque, 9 sections, 3 liens du bas (le texte seul, sans l'icône ni la pastille).
const LABELS = [
  '.eywa-sidebar__brand > span.uppercase',
  ...Array.from({ length: 9 }, (_, i) => `.eywa-sidebar nav a >> nth=${i}`),
  ...Array.from({ length: 3 }, (_, i) => `.eywa-sidebar .eywa-about__link >> nth=${i} >> span >> nth=0`),
];

const CASES = [
  // Section courante « Clans Na'vi » : état actif d'un lien de section.
  { path: '/clans/omatikaya/', viewport: [1440, 900] },
  { path: '/clans/omatikaya/', viewport: [390, 844] },
  // Page courante « Nouveautés » : état actif d'un lien du bas.
  { path: '/nouveautes/', viewport: [1440, 900] },
];

async function openMenu(env, path, [width, height]) {
  const context = await env.browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await page.goto(`${env.base}${path}`, { waitUntil: 'load', timeout: 180_000 });
  await page.evaluate(() => document.fonts.ready);
  await nextFrames(page);
  if (width < 1024) {
    await page.locator('#eywa-burger').click();
    await finishTransitions(page); // translation du tiroir (300 ms)
  }
  await page.waitForTimeout(600); // particules apparues
  return { context, page };
}

// Les libellés à mesurer ensemble dans chaque état : tous dans la même image au repos (rien ne change de l'un à l'autre),
// un par un au survol et au focus, qui n'ont qu'un libellé à la fois.
const ALONE = LABELS.map((sel) => [sel]);
const STATES = { repos: [LABELS], survol: ALONE, focus: ALONE };
const linkOf = (page, sel) => page.locator(sel).locator('xpath=ancestor-or-self::a[1]');

// Met le menu dans l'état voulu (pour `sel` au survol et au focus), puis fige l'ambiance.
async function enter(page, state, sel, [width, height]) {
  if (state === 'repos') {
    // Pointeur loin du menu (au téléphone : sur le voile, hors du tiroir).
    const main = await page.locator('main').boundingBox();
    await page.mouse.move(width - 20, Math.min(main.y + 300, height - 20));
  } else if (state === 'survol') {
    const box = await page.locator(sel).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  } else {
    await page.mouse.move(width - 20, height - 20);
    await page.keyboard.press('Shift'); // dernière interaction au clavier : :focus-visible
    await linkOf(page, sel).focus();
  }
  // Au survol et au repos, les particules rejoignent (ou quittent) le pointeur peu à peu : une vraie durée, à attendre. Au
  // focus, il n'a bougé que pour le premier libellé, mesuré juste après le survol : ensuite, deux images suffisent.
  if (state === 'focus' && sel !== LABELS[0]) await nextFrames(page);
  else await page.waitForTimeout(400);
  await finishTransitions(page); // couleurs (300 ms)
  await freeze(page);
}

test('menu du codex : chaque libellé ≥ 4,5:1 au pire pixel, au repos, au survol, au focus et actif (1440/390 px)', { timeout: 900_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const failures = [];
  let measured = 0;
  const report = async (page, sel, { worst, glyphs }, state) => {
    const active = await linkOf(page, sel).evaluate((a) => a.getAttribute('aria-current') === 'page');
    const name = (await page.locator(sel).innerText()).trim();
    const where = `« ${name} »${active ? ' (actif)' : ''} ${state}`;
    t.diagnostic(`${where} : ${worst.toFixed(2)}:1 (${glyphs} px)`);
    assert.ok(glyphs > 20, `${where} : glyphes non détectés`);
    measured++;
    if (worst < 4.5) failures.push(`${where} : ${worst.toFixed(2)}:1`);
  };
  for (const { path, viewport } of CASES) {
    const { context, page } = await openMenu(env, path, viewport);
    for (const frame of [1, 2]) for (const [state, groups] of Object.entries(STATES)) for (const group of groups) {
      await enter(page, state, group[0], viewport);
      // Transitions de couleur coupées : la mesure rend le texte transparent puis le remet.
      const still = await page.addStyleTag({ content: '.eywa-sidebar a, .eywa-sidebar a * { transition: none !important; }' });
      const results = await worstPixelContrasts(page, group);
      await still.evaluate((n) => n.remove());
      await thaw(page);
      for (const [i, sel] of group.entries()) await report(page, sel, results[i], `${state} ${path} @${viewport[0]}px image ${frame}`);
      if (state === 'focus') await linkOf(page, group[0]).evaluate((a) => a.blur()); // après la mesure seulement
    }
    await context.close();
  }
  assert.equal(measured, CASES.length * 2 * 3 * LABELS.length);
  assert.deepEqual(failures, []);
});
