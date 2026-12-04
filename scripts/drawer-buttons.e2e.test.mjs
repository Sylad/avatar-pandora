// L80 — tiroir du codex, police réglée DANS LE NAVIGATEUR (Page.setFontSizes) : le rond jour/nuit, la pause et la
// croix du menu ne recouvrent ni le logo ni un lien du tiroir, tiroir fermé (avant toute ouverture), ouvert, défilé de
// haut en bas, puis refermé par Échap et par la croix (WCAG 1.4.4, 1.4.10). Tiroir fermé, les trois ronds de la bande
// sont visibles, actifs et sur la même ligne. Le 25-11, à 320 px police 32 px, le ciel et la croix couvraient le logo, puis « Langue Na'vi »
// une fois le tiroir défilé (capture du correctif L78). Seule la part VISIBLE d'un lien compte : un lien défilé hors
// du tiroir est coupé par lui. Cibles d'au moins 24 px (WCAG 2.5.8), aucun défilement de côté ; à 1280 px police 16,
// la barre latérale garde sa géométrie d'avant L80.
// Lit frontend/dist (lancer `npm run build` avant) ; skip sans playwright-core/Chromium.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setupBrowser, nextFrames } from './lib/e2e-dist.mjs';

const SIZES = [[320, 568], [390, 844], [1280, 720]];
const FONTS = [16, 32];
const PAGES = ['/pandora/', '/langue/'];

async function pageAt(env, width, height, px) {
  const context = await env.browser.newContext({ viewport: { width, height }, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Page.setFontSizes', { fontSizes: { standard: px } });
  return { context, page };
}

// Boutons posés au-dessus du tiroir (visibles seulement) contre le logo et les liens du tiroir, chaque lien réduit
// à sa part visible dans le tiroir et la fenêtre. Un bouton coupé par le bord de la fenêtre compte aussi (à 320 px
// police 32 px, le ciel sortait de 16 px par la gauche, tiroir fermé).
const collisions = () => {
  const rect = (el) => { const b = el.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom }; };
  const clip = (a, b) => ({ left: Math.max(a.left, b.left), right: Math.min(a.right, b.right), top: Math.max(a.top, b.top), bottom: Math.min(a.bottom, b.bottom) });
  const meet = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
  const shown = (el) => {
    const s = getComputedStyle(el);
    const b = el.getBoundingClientRect();
    return s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) > 0 && b.width > 0 && b.height > 0;
  };
  const sidebar = document.getElementById('eywa-sidebar');
  const view = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  const area = clip(rect(sidebar), view);
  const buttons = ['#eywa-burger', '#eywa-sky-toggle', '#eywa-atmo-toggle']
    .map((s) => document.querySelector(s)).filter((el) => el && shown(el));
  const targets = [sidebar.querySelector('.eywa-sidebar__brand svg'), ...sidebar.querySelectorAll('a')].filter(Boolean);
  const out = [];
  for (const btn of buttons) {
    const b = rect(btn);
    for (const el of targets) {
      const r = clip(rect(el), area);
      if (r.right - r.left <= 0.5 || r.bottom - r.top <= 0.5) continue;
      if (meet(b, r)) {
        const name = el.tagName === 'svg' ? 'logo' : (el.getAttribute('aria-label') || el.textContent || '').replace(/­/g, '').trim().replace(/\s+/g, ' ').slice(0, 30);
        out.push(`${btn.id} (${Math.round(b.left)}-${Math.round(b.right)} × ${Math.round(b.top)}-${Math.round(b.bottom)}) ∩ « ${name} » (${Math.round(r.left)}-${Math.round(r.right)} × ${Math.round(r.top)}-${Math.round(r.bottom)})`);
      }
    }
  }
  const small = buttons.map(rect).filter((b) => b.right - b.left < 24 || b.bottom - b.top < 24);
  const cut = buttons.filter((btn) => { const b = rect(btn); return b.left < -0.5 || b.right > innerWidth + 0.5 || b.top < -0.5; }).map((btn) => btn.id);
  return {
    out,
    cut,
    buttons: buttons.length,
    small: small.length,
    overflow: Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, sidebar.scrollWidth - sidebar.clientWidth),
  };
};

// Ronds de la bande du haut (menu, pause, ciel), tiroir fermé : chacun rendu, visible, hors de tout `inert`, et premier
// élément touché en son centre (actif) ; tous trois sur la même ligne (revue r1 de L80 : sous 10,75 em de gabarit, le
// ciel était 7 px plus bas que pause et menu, 37-81 contre 30-74 à 320 px police 32 px).
const band = () => ['#eywa-burger', '#eywa-atmo-toggle', '#eywa-sky-toggle'].map((sel) => {
  const el = document.querySelector(sel);
  if (!el) return { sel, missing: true };
  const s = getComputedStyle(el);
  const b = el.getBoundingClientRect();
  const rendered = s.display !== 'none' && b.width > 0 && b.height > 0;
  const hit = rendered ? document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2) : null;
  return {
    sel,
    // La pause n'est pas rendue en mouvement réduit (le ciel prend sa place) : seule une absence voulue est permise.
    rendered,
    visible: s.visibility === 'visible' && Number(s.opacity) > 0,
    inert: Boolean(el.closest('[inert]')),
    hit: Boolean(hit && el.contains(hit)),
    top: b.top,
    bottom: b.bottom,
  };
});
function assertBand(list, where) {
  const shown = list.filter((b) => b.rendered);
  assert.equal(shown.length, 3, `${where} : ronds de la bande rendus ${JSON.stringify(list.map((b) => [b.sel, b.rendered]))}`);
  for (const b of shown) {
    assert.ok(b.visible, `${where} : ${b.sel} masqué`);
    assert.ok(!b.inert, `${where} : ${b.sel} inerte`);
    assert.ok(b.hit, `${where} : ${b.sel} recouvert en son centre`);
  }
  // Même ligne = même centre vertical : hors du gabarit très étroit, le menu (2,75 rem) est plus grand que pause et
  // ciel (2,5 rem) et centré sur eux ; dessous, les trois font 44 px et ont donc aussi même haut et même bas.
  const mids = shown.map((b) => (b.top + b.bottom) / 2);
  assert.ok(Math.max(...mids) - Math.min(...mids) <= 0.5,
    `${where} : ronds de la bande pas sur la même ligne ${JSON.stringify(shown.map((b) => [b.sel, Math.round(b.top), Math.round(b.bottom)]))}`);
}

// Fin des transitions et animations finies de la page, sur son horloge (L68).
const settle = (page) => page.evaluate(() => Promise.all(document.getAnimations()
  .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));

for (const [width, height] of SIZES) {
  for (const px of FONTS) {
    test(`tiroir @${width}×${height}, police ${px} px : boutons loin du logo et des liens, fermé, ouvert, défilé`, { timeout: 180_000 }, async (t) => {
      const env = await setupBrowser(t);
      if (!env) return;
      const { context, page } = await pageAt(env, width, height, px);
      for (const path of PAGES) {
        await page.goto(env.base + path, { waitUntil: 'load' });
        await page.evaluate(() => document.fonts.ready);
        await nextFrames(page);
        const drawer = await page.evaluate(() => getComputedStyle(document.getElementById('eywa-sidebar')).position === 'fixed');
        const check = async (label) => {
          const r = await page.evaluate(collisions);
          const where = `${path} @${width}px police ${px} px, tiroir ${label}`;
          assert.ok(r.buttons >= 1 || !drawer, `${where} : aucun bouton trouvé`);
          assert.deepEqual(r.out, [], `${where} :\n${r.out.join('\n')}`);
          assert.deepEqual(r.cut, [], `${where} : bouton coupé par le bord de la fenêtre`);
          assert.equal(r.small, 0, `${where} : bouton de moins de 24 px`);
          assert.ok(r.overflow <= 0, `${where} : ${r.overflow} px de défilement de côté`);
          return where;
        };
        // Tiroir fermé, mesuré AVANT toute ouverture (revue r1 de L80) : en mode tiroir, les trois ronds de la bande
        // sont visibles, actifs et sur la même ligne.
        const closedWhere = await check('fermé');
        if (drawer) assertBand(await page.evaluate(band), closedWhere);
        if (drawer) {
          const open = async () => {
            await page.click('#eywa-burger');
            await page.waitForFunction(() => Math.abs(document.getElementById('eywa-sidebar').getBoundingClientRect().left) < 1);
            // Fin du glissement et du fondu sur l'horloge de la page (aucun délai fixe, L68).
            await settle(page);
          };
          await open();
          const max = await page.evaluate(() => { const s = document.getElementById('eywa-sidebar'); return s.scrollHeight - s.clientHeight; });
          const states = [['ouvert', 0]];
          // Défilé pas à pas : chaque lien passe sous le haut du tiroir, là où sont les boutons.
          const step = Math.max(8, Math.round(height / 12));
          for (let y = step; y < max; y += step) states.push([`défilé de ${y} px`, y]);
          if (max > 0) states.push([`défilé en bas (${max} px)`, max]);
          for (const [label, y] of states) {
            await page.evaluate((top) => { document.getElementById('eywa-sidebar').scrollTop = top; }, y);
            await nextFrames(page);
            await check(label);
          }
          // Refermé par Échap, puis rouvert et refermé par la croix : ciel et pause sont de retour, visibles et actifs.
          for (const [how, close] of [['Échap', () => page.keyboard.press('Escape')], ['la croix', () => page.click('#eywa-burger')]]) {
            if (how === 'la croix') await open();
            await close();
            await page.waitForFunction(() => !document.documentElement.hasAttribute('data-drawer-open'));
            await settle(page);
            const where = await check(`refermé par ${how}`);
            assertBand(await page.evaluate(band), where);
          }
        }
      }
      await context.close();
    });
  }
}

// Géométrie de la barre latérale à 1280×720 police 16 relevée AVANT L80 (/pandora/) : le correctif ne touche que le
// tiroir et ses ronds. Haut du logo hors transform : 26,25 px avant comme après L80 (26,5 au demi-pixel ; la première
// référence, 26, avait été lue en plein flottement).
const SIDEBAR_1280 = [["aside",[0,0,350,720]],["logo",[26.5,26.5,200,57]],["/",[26.5,26.5,296.5,93]],["/pandora/",[26.5,145.5,296.5,39.5]],["/clans/",[26.5,189.5,296.5,39.5]],["/bestiaire/",[26.5,233,296.5,39.5]],["/flore/",[26.5,277,296.5,39.5]],["/personnages/",[26.5,320.5,296.5,39.5]],["/langue/",[26.5,364.5,296.5,39.5]],["/films/",[26.5,408,296.5,39.5]],["/engins/",[26.5,452,296.5,39.5]],["/videos/",[26.5,495.5,296.5,39.5]],["/nouveautes/",[26.5,581.5,163.5,39]],["/plan-de-travail/",[26.5,620.5,183,39]],["/about/",[26.5,659.5,133.5,39]]];

test('barre latérale @1280×720 police 16 : inchangée par L80', { timeout: 120_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const { context, page } = await pageAt(env, 1280, 720, 16);
  await page.goto(env.base + '/pandora/', { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await nextFrames(page);
  const got = await page.evaluate(() => {
    const half = (v) => Math.round(v * 2) / 2;
    const r = (el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(half); };
    const s = document.getElementById('eywa-sidebar');
    // Logo mesuré HORS de son transform (revue r1 de L80) : `eywa-logo-breath` le fait flotter de 0 à -2 px, et sa
    // boîte lue à un instant quelconque variait de 24,5 à 26,5 px au demi-pixel. Ses animations sont arrêtées à leur
    // début (keyframe 0 % : `translateY(0)` exact) ; retrancher la matrice lue ne suffisait pas : le haut du logo est à
    // 26,25 px, pile sur une limite du demi-pixel, et l'arrondi de la matrice le faisait tomber à 26 ou à 26,5.
    const svg = s.querySelector('.eywa-sidebar__brand svg');
    for (const a of s.querySelector('.eywa-sidebar__brand').getAnimations({ subtree: true })) { a.pause(); a.currentTime = 0; }
    const moved = [];
    for (let el = svg; el && el !== s; el = el.parentElement) {
      const tr = getComputedStyle(el).transform;
      if (tr && tr !== 'none' && !new DOMMatrixReadOnly(tr).isIdentity) moved.push(`${el.className?.baseVal ?? el.className} ${tr}`);
    }
    const logo = moved.length ? moved : r(svg);
    return [['aside', r(s)], ['logo', logo], ...[...s.querySelectorAll('a')].map((a) => [a.getAttribute('href'), r(a)])];
  });
  assert.deepEqual(got, SIDEBAR_1280);
  await context.close();
});
