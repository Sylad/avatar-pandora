// L14 — page /nouveautes/ : contenu généré au build depuis nouveautes.json, lien du menu
// (barre latérale au bureau, tiroir au téléphone), contraste, clavier, visionneuse des
// captures et reflow à 320 px.
//
// Lit le site CONSTRUIT (frontend/dist) : lancer `npx astro build` avant. Les tests
// statiques échouent si dist est absent ou périmé ; les tests navigateur se mettent en
// « skip » sans playwright-core ni Chromium.
// EYWA_E2E_SHOTS=<dossier> enregistre une capture de la page à 1440, 390 et 320 px.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DIST, nextFrames, setupBrowser } from './lib/e2e-dist.mjs';
import { proseHtml } from '../frontend/src/lib/prose-breaks.ts';
// L68 — délais des tests relevés (garde-fous, pas exigences : R6 dépassait 240 s à charge ~115 en ouvrant ses 88
// visionneuses) ; chaque attente fixe après un geste est remplacée par l'état attendu ou par deux images rendues.

const DATA = JSON.parse(readFileSync(new URL('../frontend/public/nouveautes-data/nouveautes.json', import.meta.url), 'utf8'));
const PAGE = join(DIST, 'nouveautes', 'index.html');
const html = () => readFileSync(PAGE, 'utf8');
// L73 : un titre coupable est rendu en boîtes (<span class="title-word">) avec des U+00AD ; on compare son texte lu.
// Revue UX r1 de L73 : espace insécable avant « : » dans les titres ; comparé comme une espace (les deux côtés).
const spaces = (s) => s.replace(/[\u00a0\u202f]/g, ' ');
const untitle = (s) => spaces(s.replace(/<span class="title-word">([^<]*)<\/span>/g, '$1').replaceAll('\u00ad', ''));
// Balise <a> qui mène à /nouveautes/ dans la barre latérale d'une page construite.
const sidebarLink = (page) => {
  const aside = page.slice(page.indexOf('<aside id="eywa-sidebar"'), page.indexOf('</aside>'));
  return aside.match(/<a [^>]*href="\/nouveautes\/"[^>]*>/)?.[0];
};

test('dist/nouveautes/index.html est construit, titré « Nouveautés »', () => {
  assert.ok(existsSync(PAGE), 'page absente : lancer `npx astro build`');
  assert.match(html(), /<title>Nouveautés — Eywa<\/title>/);
  assert.match(html(), /<h1[^>]*>[^<]*<\/h1>/);
});

test('une entrée par nouveauté, dans l’ordre du JSON (la plus récente en haut), titre + date + texte', () => {
  const page = html();
  const ids = [...page.matchAll(/<article[^>]*class="news-entry[^"]*"[^>]*id="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids, DATA.entries.map((e) => e.slug));
  for (const e of DATA.entries) {
    const start = page.indexOf(`id="${e.slug}"`);
    const block = page.slice(start, page.indexOf('</article>', start));
    assert.ok(block.includes(`<time datetime="${e.date}"`), `${e.slug} : date absente`);
    // Astro échappe l'apostrophe (&#39;) dans le titre : le comparer au titre échappé, pas à celui du JSON.
    assert.ok(new RegExp(`<h2 id="${e.slug}-titre"[^>]*>${spaces(e.title).replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/"/g, '&quot;').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</h2>`).test(untitle(block)), `${e.slug} : titre absent`);
    // Le texte passe par proseHtml (mots collés isolés, espace insécable avant « : ; ! ? » depuis L76).
    assert.ok(block.includes(proseHtml(e.html).slice(0, 60)), `${e.slug} : texte absent`);
    for (const c of e.captures) {
      assert.ok(block.includes(`src="/nouveautes-data/${c}"`), `${e.slug} : capture ${c} absente`);
      assert.ok(existsSync(join(DIST, 'nouveautes-data', c)), `${c} non servie`);
    }
    assert.match(block, /<img [^>]*width="\d+"[^>]*height="\d+"/, `${e.slug} : dimensions des captures absentes`);
  }
});

test('R7 (L51) — l’image de chaque capture porte le texte alternatif déclaré dans son entrée', () => {
  const page = html();
  const unescape = (v) => v.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  let declared = 0;
  for (const e of DATA.entries) {
    e.captures.forEach((c, i) => {
      const img = page.match(new RegExp(`<img [^>]*src="/nouveautes-data/${c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`));
      assert.ok(img, `${e.slug} : image ${c} absente`);
      const alt = unescape(img[0].match(/alt="([^"]*)"/)[1]);
      const want = e.alts?.[i]?.trim();
      if (want) { declared++; assert.equal(alt, want, `${e.slug} : alt de ${c}`); }
      else assert.match(alt, /^Capture d'écran/, `${e.slug} : repli attendu pour ${c}`);
    });
  }
  assert.ok(declared > 0, 'aucun alt déclaré dans le JSON : le test ne prouverait rien');
});

test('date affichée en français, « 1er » le premier du mois (« 1er octobre 2026 »)', () => {
  const times = [...html().matchAll(/<time datetime="2026-10-01"[^>]*>([\s\S]*?)<\/time>/g)].map((m) => m[1]);
  assert.ok(times.length > 0);
  for (const t of times) {
    assert.equal(t.replace(/<[^>]+>/g, ''), '1er octobre 2026');
    // Ordinal en exposant, hors des capitales de la ligne de date (« 1ᵉʳ », pas « 1ER »).
    assert.match(t, /^<span class="fr-ordinal-n[^"]*"[^>]*>1<\/span><sup class="fr-ordinal[^"]*"[^>]*>er<\/sup> octobre 2026$/);
  }
});

test('pas de page cadence brute servie sous /nouveautes-data/', () => {
  assert.ok(!existsSync(join(DIST, 'nouveautes-data', 'index.html')));
});

test('la barre latérale de toutes les pages du codex mène à /nouveautes/, active sur la page', () => {
  for (const p of ['pandora', 'pandora/eywa', 'bestiaire', 'langue', 'videos']) {
    assert.ok(sidebarLink(readFileSync(join(DIST, p, 'index.html'), 'utf8')), `${p} : lien Nouveautés absent`);
  }
  assert.match(sidebarLink(html()) ?? '', /aria-current="page"/);
  assert.doesNotMatch(sidebarLink(readFileSync(join(DIST, 'pandora', 'index.html'), 'utf8')), /aria-current/);
});

// ── Navigateur ──────────────────────────────────────────────────────────────

// Contraste WCAG du texte des entrées sur le fond de la carte, composé dans le PIRE cas
// (fond blanc sous la carte translucide : les particules et halos peuvent l'éclaircir).
const worstContrast = (page) => page.evaluate(() => {
  // rgb()/rgba() en 0–255, ou color(srgb r g b / a) en 0–1 (couleurs color-mix des termes du lore).
  const rgba = (s) => {
    const m = s.match(/[\d.]+/g).map(Number);
    if (s.startsWith('color(srgb')) return [m[0] * 255, m[1] * 255, m[2] * 255, m[3] ?? 1];
    return [m[0], m[1], m[2], m[3] ?? 1];
  };
  const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const over = ([r, g, b, a], [R, G, B]) => [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a)];
  const out = [];
  for (const card of document.querySelectorAll('.news-entry')) {
    const bg = over(rgba(getComputedStyle(card).backgroundColor), [255, 255, 255]);
    for (const el of card.querySelectorAll('h2, time, p, li, strong, a, span')) {
      const fg = over(rgba(getComputedStyle(el).color), bg);
      const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
      out.push({ sel: `${card.id} ${el.tagName}`, ratio: (a + 0.05) / (b + 0.05) });
    }
  }
  return out;
});

test('reflow 320/390/1440 px : aucun défilement horizontal, captures dans la largeur, contraste ≥ 4,5:1', { timeout: 300_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const shots = process.env.EYWA_E2E_SHOTS;
  if (shots) mkdirSync(shots, { recursive: true });
  for (const width of [320, 390, 1440]) {
    const context = await env.browser.newContext({ viewport: { width, height: width > 1000 ? 900 : 844 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto(`${env.base}/nouveautes/`, { waitUntil: 'load' });
    assert.equal(await page.locator('.news-entry').count(), DATA.entries.length, `${width}px : entrées absentes`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(overflow <= 0, `${width}px : débordement horizontal de ${overflow}px`);
    const wide = await page.evaluate(() => [...document.querySelectorAll('.news-entry img')]
      .filter((i) => i.getBoundingClientRect().right > innerWidth + 0.5).length);
    assert.equal(wide, 0, `${width}px : capture plus large que l'écran`);
    // Captures en loading="lazy" : forcer leur chargement, puis vérifier qu'elles s'affichent.
    await page.evaluate(() => document.querySelectorAll('.news-entry img').forEach((i) => { i.loading = 'eager'; }));
    await page.waitForFunction(() => [...document.querySelectorAll('.news-entry img')].every((i) => i.complete));
    const broken = await page.evaluate(() => [...document.querySelectorAll('.news-entry img')].filter((i) => !i.naturalWidth).map((i) => i.src));
    assert.deepEqual(broken, [], `${width}px : captures non chargées`);
    for (const { sel, ratio } of await worstContrast(page)) assert.ok(ratio >= 4.5, `${width}px ${sel} : ${ratio.toFixed(2)}:1`);
    if (shots) await page.screenshot({ path: join(shots, `nouveautes-${width}.png`), fullPage: true });
    await context.close();
  }
});

test('téléphone 390 px : le tiroir propose « Nouveautés » et y mène', { timeout: 180_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const context = await env.browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`${env.base}/pandora/`, { waitUntil: 'load' });
  await page.click('#eywa-burger');
  const link = page.locator('#eywa-sidebar a[href="/nouveautes/"]');
  await link.scrollIntoViewIfNeeded();
  await Promise.all([page.waitForURL((u) => u.pathname === '/nouveautes/'), link.click()]);
  await page.waitForSelector('.news-entry');
  await context.close();
});

test('bureau 1440 px, au clavier : Tab atteint « Nouveautés » dans la barre latérale, Entrée y mène', { timeout: 180_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const context = await env.browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${env.base}/pandora/`, { waitUntil: 'load' });
  let reached = false;
  for (let i = 0; i < 40 && !reached; i++) {
    await page.keyboard.press('Tab');
    reached = await page.evaluate(() => document.activeElement?.getAttribute('href') === '/nouveautes/');
  }
  assert.ok(reached, 'lien Nouveautés hors de l’ordre de tabulation');
  assert.ok(await page.evaluate(() => document.activeElement.getBoundingClientRect().width > 0), 'lien Nouveautés invisible au bureau');
  await Promise.all([page.waitForURL((u) => u.pathname === '/nouveautes/'), page.keyboard.press('Enter')]);
  await page.waitForSelector('.news-entry');
  await context.close();
});

// Entrée sur le lien d'une capture ouvre la visionneuse comme le clic, pas le PNG brut
// (leçon de la revue UX L13 d'evatosorus) — aussi après une navigation par le menu
// (ClientRouter : la page arrive sans rechargement complet).
test('visionneuse : Entrée et clic sur une capture l’ouvrent, Échap la ferme, liens du menu non interceptés', { timeout: 180_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const context = await env.browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const isOpen = () => page.evaluate(() => document.getElementById('eywa-lightbox')?.hasAttribute('open'));
  const check = async (label) => {
    await page.locator('.news-capture').first().focus();
    await page.keyboard.press('Enter');
    // L68 : état attendu (visionneuse ouverte, ou page quittée si Entrée suivait le lien) plutôt que 200 ms fixes.
    await page.waitForFunction(() => location.pathname !== '/nouveautes/' || document.getElementById('eywa-lightbox')?.hasAttribute('open'), null, { timeout: 30_000 }).catch(() => {});
    assert.equal(new URL(page.url()).pathname, '/nouveautes/', `${label} : Entrée a ouvert le PNG brut`);
    assert.ok(await isOpen(), `${label} : visionneuse fermée après Entrée`);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('eywa-lightbox').hasAttribute('open'));
    await page.locator('.news-capture img').first().click();
    assert.ok(await isOpen(), `${label} : visionneuse fermée après clic`);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('eywa-lightbox').hasAttribute('open'));
  };

  await page.goto(`${env.base}/nouveautes/`, { waitUntil: 'load' });
  await check('chargement direct');

  // Lien ordinaire de la barre latérale : navigation normale, pas de visionneuse.
  await Promise.all([page.waitForURL((u) => u.pathname === '/pandora/'), page.locator('#eywa-sidebar a[href="/pandora/"]').click()]);
  assert.ok(!(await isOpen()));
  // Retour par le menu (navigation ClientRouter), puis même contrôle.
  await Promise.all([page.waitForURL((u) => u.pathname === '/nouveautes/'), page.locator('#eywa-sidebar a[href="/nouveautes/"]').click()]);
  await page.waitForSelector('.news-capture');
  await check('après navigation par le menu');
  await context.close();
});

// Avant leur chargement, les captures occupent déjà leur place aux bonnes proportions
// (pas de saut de mise en page à 320 px).
test('320 px, captures pas encore chargées : la place est réservée aux bonnes proportions', { timeout: 180_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const context = await env.browser.newContext({ viewport: { width: 320, height: 700 } });
  const page = await context.newPage();
  await page.route('**/nouveautes-data/captures/**', (route) => route.abort());
  await page.goto(`${env.base}/nouveautes/`, { waitUntil: 'domcontentloaded' });
  const boxes = await page.evaluate(() => [...document.querySelectorAll('.news-capture img')].map((i) => {
    const r = i.getBoundingClientRect();
    return { src: i.getAttribute('src'), w: r.width, h: r.height, ratio: +i.getAttribute('width') / +i.getAttribute('height') };
  }));
  assert.ok(boxes.length > 0);
  for (const b of boxes) {
    assert.ok(b.w > 50, `${b.src} : largeur ${b.w}px`);
    assert.ok(Math.abs(b.w / b.h - b.ratio) < 0.05 * b.ratio, `${b.src} : ${b.w}×${b.h} au lieu du ratio ${b.ratio.toFixed(2)}`);
  }
  await context.close();
});

// Revue UX L14 : au téléphone, une capture de bureau (1440×900) n'était agrandie que
// ×1,18 (374×234 à 390 px). Sous 640 px, une capture plus large que 1,5 écran s'affiche à
// la hauteur disponible dans un cadre qui défile horizontalement, avec « glisse pour
// parcourir » et « Fermer » fixe ; les captures de téléphone et le bureau ne changent pas.
test('visionneuse au téléphone : capture de bureau à la hauteur disponible, défilement horizontal', { timeout: 300_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const open = async (page, file) => {
    const link = page.locator(`.news-capture:has(img[src$="${file}"])`).first();
    await link.scrollIntoViewIfNeeded();
    await link.locator('img').click();
    await page.waitForFunction(() => {
      const i = document.querySelector('#eywa-lightbox .eywa-lightbox__img');
      return document.getElementById('eywa-lightbox').hasAttribute('open') && i.complete && i.naturalWidth > 0;
    });
    await nextFrames(page); // L68 : mise en page et ResizeObserver de la visionneuse joués (deux images), pas 150 ms fixes
    return page.evaluate(() => {
      const d = document.getElementById('eywa-lightbox');
      const img = d.querySelector('.eywa-lightbox__img').getBoundingClientRect();
      const sc = d.querySelector('.eywa-lightbox__scroller');
      const close = d.querySelector('.eywa-lightbox__close').getBoundingClientRect();
      const hint = d.querySelector('.eywa-lightbox__hint');
      return {
        pan: d.classList.contains('is-pan'), w: img.width, h: img.height,
        scrollable: sc.scrollWidth > sc.clientWidth + 1, scrollerTab: sc.getAttribute('tabindex'),
        closeIn: close.left >= 0 && close.right <= innerWidth && close.top >= 0,
        hint: hint && getComputedStyle(hint).display !== 'none' ? hint.textContent.trim() : '',
        vw: innerWidth, vh: innerHeight,
      };
    });
  };
  for (const width of [320, 390]) {
    const context = await env.browser.newContext({ viewport: { width, height: 844 } });
    const page = await context.newPage();
    await page.goto(`${env.base}/nouveautes/`, { waitUntil: 'load' });
    const desk = await open(page, 'L2-accueil-bureau.png');
    assert.ok(desk.pan, `${width}px : capture de bureau sans mode défilement`);
    assert.ok(desk.h >= 0.6 * desk.vh, `${width}px : hauteur ${desk.h}px, attendu ≥ 60 % de ${desk.vh}`);
    assert.ok(Math.abs(desk.w / desk.h - 1440 / 900) < 0.05, `${width}px : proportions ${desk.w}×${desk.h}`);
    assert.ok(desk.w >= 2.5 * width, `${width}px : agrandie à ${desk.w}px seulement`);
    assert.ok(desk.scrollable && desk.scrollerTab === '0', `${width}px : cadre non défilable au clavier`);
    assert.ok(desk.closeIn, `${width}px : « Fermer » hors écran`);
    assert.match(desk.hint, /glisse pour parcourir/i);
    // Le cadre défile réellement (doigt ou flèches au clavier).
    await page.focus('#eywa-lightbox .eywa-lightbox__scroller');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    // L68 : défilement attendu (30 s au plus) plutôt que 300 ms fixes ; sans effet, l'assertion suivante échoue.
    await page.waitForFunction(() => document.querySelector('#eywa-lightbox .eywa-lightbox__scroller').scrollLeft > 0, null, { timeout: 30_000 }).catch(() => {});
    assert.ok(await page.evaluate(() => document.querySelector('#eywa-lightbox .eywa-lightbox__scroller').scrollLeft > 0), `${width}px : flèche → sans effet`);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('eywa-lightbox').hasAttribute('open'));
    const phone = await open(page, 'L2-accueil-telephone.png');
    assert.ok(!phone.pan && !phone.hint, `${width}px : capture de téléphone passée en mode défilement`);
    assert.ok(phone.w <= width + 0.5 && !phone.scrollable, `${width}px : capture de téléphone plus large que l'écran`);
    await page.keyboard.press('Escape');
    await context.close();
  }
  const context = await env.browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${env.base}/nouveautes/`, { waitUntil: 'load' });
  const desk = await open(page, 'L2-accueil-bureau.png');
  assert.ok(!desk.pan && !desk.scrollable && desk.w <= 1440, '1440px : bureau modifié');
  await context.close();
});

// Lien permanent (/nouveautes/#<slug>) : bouton « Copier le lien », arrivée sur l'ancre —
// voir scripts/nouveautes-l21.e2e.test.mjs (L21).

// Le cadre de la visionneuse (`overflow: hidden`) rogne ce qui le dépasse : la légende est tronquée
// quand son contenu déborde de la boîte du cadre (L53 R3). Mesurer `caption.scrollHeight` ne
// pouvait jamais échouer : une légende de hauteur automatique s'agrandit avec son texte.
const FIGURE_CLIPS_CAPTION = `() => {
  const fig = document.querySelector('#eywa-lightbox .eywa-lightbox__figure');
  const cap = fig.querySelector('.eywa-lightbox__caption');
  return fig.scrollHeight > fig.clientHeight + 1 || cap.getBoundingClientRect().bottom > fig.getBoundingClientRect().bottom + 0.5;
}`;

// Ouvre la visionneuse sur la capture dont le fichier se termine par `file` et attend l'image.
async function openViewer(page, file) {
  const link = page.locator(`.news-capture:has(img[src$="${file}"])`).first();
  await link.scrollIntoViewIfNeeded();
  await link.locator('img').click();
  await page.waitForFunction(() => {
    const im = document.querySelector('#eywa-lightbox .eywa-lightbox__img');
    return document.getElementById('eywa-lightbox').hasAttribute('open') && im.complete && im.naturalWidth > 0;
  });
  await nextFrames(page); // L68 : deux images (ResizeObserver joué), pas 100 ms fixes
}

test('R8 (L51) — visionneuse : la légende (texte alternatif déclaré, jusqu’à ~200 caractères) tient en entier à l’écran, à 390 et 320 px', { timeout: 600_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  for (const [width, height] of [[390, 844], [320, 568]]) {
    const context = await env.browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    await page.goto(`${env.base}/nouveautes/`, { waitUntil: 'load' });
    const n = await page.locator('.news-capture').count();
    assert.ok(n > 0, 'aucune capture');
    for (let i = 0; i < n; i++) {
      const link = page.locator('.news-capture').nth(i);
      await link.scrollIntoViewIfNeeded();
      await link.locator('img').click();
      await page.waitForFunction(() => {
        const im = document.querySelector('#eywa-lightbox .eywa-lightbox__img');
        return document.getElementById('eywa-lightbox').hasAttribute('open') && im.complete && im.naturalWidth > 0;
      });
      await nextFrames(page); // L68 : deux images (mise en page et ResizeObserver joués), pas 80 ms fixes
      const m = await page.evaluate(`(() => {
        const figureClipsCaption = ${FIGURE_CLIPS_CAPTION};
        const d = document.getElementById('eywa-lightbox');
        const cap = d.querySelector('.eywa-lightbox__caption');
        const fig = d.querySelector('.eywa-lightbox__figure');
        const c = cap.getBoundingClientRect();
        return {
          text: cap.textContent.slice(0, 40), bottom: c.bottom, figBottom: fig.getBoundingClientRect().bottom,
          clipped: figureClipsCaption(), vh: innerHeight,
        };
      })()`);
      const who = `${width}px, capture ${i + 1} (« ${m.text}… »)`;
      assert.ok(m.bottom <= m.vh + 0.5, `${who} : bas de la légende à ${m.bottom}px, écran de ${m.vh}px`);
      assert.ok(m.bottom <= m.figBottom + 0.5, `${who} : légende rognée par le cadre (${m.bottom} > ${m.figBottom})`);
      assert.ok(!m.clipped, `${who} : légende tronquée`);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.getElementById('eywa-lightbox').hasAttribute('open'));
    }
    await context.close();
  }
});

// L53 — suites de L51.
// Capture de bureau (1440×900) à la légende de 203 caractères / capture de téléphone (390 px) à 147.
const LONG_CAPTION = 'L27-cartes-clans.png';
const PHONE_SHOT = 'L13-lien-evitement-390.png';

test('R1 (L53) — visionneuse : la hauteur de la légende est re-mesurée au redimensionnement et au changement d’orientation, elle ne se coupe plus', { timeout: 900_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const context = await env.browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${env.base}/nouveautes/`, { waitUntil: 'load' });
  // L60 — première image rendue avant tout (démarrage du GPU parfois long sous charge, cf. nextFrames).
  await nextFrames(page);
  for (const file of [LONG_CAPTION, PHONE_SHOT]) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openViewer(page, file);
    for (const [width, height] of [[700, 400], [400, 700], [1440, 900], [320, 568], [568, 320]]) {
      await page.setViewportSize({ width, height });
      // L60 — « resize » et ResizeObserver ne partent qu'au rendu d'une image : sous charge, 250 ms fixes
      // pouvaient passer avant, et --cap-h était lu périmé. On attend la nouvelle taille, puis deux images.
      await page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [width, height]);
      await nextFrames(page);
      const m = await page.evaluate(`(() => {
        const clips = ${FIGURE_CLIPS_CAPTION};
        const d = document.getElementById('eywa-lightbox');
        const cap = d.querySelector('.eywa-lightbox__caption');
        const img = d.querySelector('.eywa-lightbox__img').getBoundingClientRect();
        return { clipped: clips(), capH: cap.offsetHeight, varH: parseFloat(d.style.getPropertyValue('--cap-h')),
          bottom: cap.getBoundingClientRect().bottom, vh: innerHeight, imgTop: img.top };
      })()`);
      const who = `${file} après redimensionnement à ${width}×${height}`;
      assert.ok(Math.abs(m.varH - m.capH) <= 1, `${who} : --cap-h (${m.varH}px) ≠ hauteur réelle de la légende (${m.capH}px)`);
      assert.ok(!m.clipped, `${who} : légende coupée`);
      assert.ok(m.bottom <= m.vh + 0.5, `${who} : bas de la légende à ${m.bottom}px, écran de ${m.vh}px`);
    }
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('eywa-lightbox').hasAttribute('open'));
  }
  await context.close();
});

// Largeur minimale de la légende (figure `min-width: min(20rem, 96vw)`, Lightbox.astro) : sous cette largeur, un texte
// de ~200 caractères ferait plus de lignes qu'il n'en faut pour effondrer l'image (L53, 2e passe).
const CAPTION_FLOOR = '() => Math.min(20 * parseFloat(getComputedStyle(document.documentElement).fontSize), 0.96 * innerWidth)';

test('R2 (L53) — visionneuse au bureau : la légende ne dépasse pas la largeur de l’image (sauf sa largeur minimale de 20rem), pour toutes les captures', { timeout: 600_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  for (const [width, height] of [[1440, 900], [1280, 720], [1024, 768]]) {
    const context = await env.browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    await page.goto(`${env.base}/nouveautes/`, { waitUntil: 'load' });
    const n = await page.locator('.news-capture').count();
    assert.ok(n > 0, 'aucune capture');
    // Toutes les captures : les portraits de téléphone (390×844) sont les plus étroites, celles qu'un plancher de largeur élargirait.
    for (let i = 0; i < n; i++) {
      const link = page.locator('.news-capture').nth(i);
      await link.scrollIntoViewIfNeeded();
      await link.locator('img').click();
      await page.waitForFunction(() => {
        const im = document.querySelector('#eywa-lightbox .eywa-lightbox__img');
        return document.getElementById('eywa-lightbox').hasAttribute('open') && im.complete && im.naturalWidth > 0;
      });
      await nextFrames(page); // L68 : deux images (mise en page et ResizeObserver joués), pas 60 ms fixes
      const m = await page.evaluate(`(() => {
        const d = document.getElementById('eywa-lightbox');
        const im = d.querySelector('.eywa-lightbox__img');
        return {
          src: im.getAttribute('src'),
          img: im.getBoundingClientRect().width,
          fig: d.querySelector('.eywa-lightbox__figure').getBoundingClientRect().width,
          cap: d.querySelector('.eywa-lightbox__caption').getBoundingClientRect().width,
          floor: (${CAPTION_FLOOR})(),
        };
      })()`);
      const widest = Math.max(m.img, m.floor);
      assert.ok(m.cap <= widest + 1, `${width}px, ${m.src} : légende de ${m.cap}px pour une image de ${m.img}px (plancher ${m.floor}px)`);
      assert.ok(m.fig <= widest + 1, `${width}px, ${m.src} : cadre de ${m.fig}px pour une image de ${m.img}px (plancher ${m.floor}px)`);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.getElementById('eywa-lightbox').hasAttribute('open'));
    }
    await context.close();
  }
});

// État effondré (2e revue de L53) : la légende mesurée avant que l'image ait une largeur était très haute, --cap-h
// réduisait l'image à son plancher de 6rem (49 px de large), et une légende de 49 px de large restait très haute :
// un point fixe stable, que ni le chargement ni le redimensionnement ne défaisaient. Intermittent : dépendait de
// l'ordre d'ouverture des captures dans la même page.
const VIEWER_STATE = `(() => {
  const clips = ${FIGURE_CLIPS_CAPTION};
  const d = document.getElementById('eywa-lightbox');
  const im = d.querySelector('.eywa-lightbox__img');
  const r = im.getBoundingClientRect();
  const cap = d.querySelector('.eywa-lightbox__caption');
  return { src: im.getAttribute('src').split('/').pop(), w: r.width, h: r.height, natH: im.naturalHeight, clipped: clips(),
    capBottom: cap.getBoundingClientRect().bottom, vh: innerHeight, capH: cap.offsetHeight, varH: parseFloat(d.style.getPropertyValue('--cap-h')) };
})()`;
const assertViewerSound = (m, who) => {
  // Image jamais effondrée : au moins la moitié de l'écran de haut (ou sa taille réelle si elle est plus petite).
  const minH = Math.min(m.natH, m.vh / 2);
  assert.ok(m.h >= minH - 1, `${who} : image effondrée à ${Math.round(m.w)}×${Math.round(m.h)}px (au moins ${Math.round(minH)}px de haut attendus)`);
  assert.ok(!m.clipped, `${who} : légende tronquée (image ${Math.round(m.w)}×${Math.round(m.h)}, légende ${m.capH}px de haut)`);
  assert.ok(m.capBottom <= m.vh + 0.5, `${who} : bas de la légende à ${m.capBottom}px, écran de ${m.vh}px`);
  assert.ok(Math.abs(m.varH - m.capH) <= 1, `${who} : --cap-h (${m.varH}px) ≠ hauteur réelle de la légende (${m.capH}px)`);
};

test('R6 (L53) — visionneuse au bureau : l’image ne s’effondre jamais, la légende reste entière, pour les 22 captures ouvertes à la suite à 1366×768, 1280×600, 1024×500 et 800×481', { timeout: 900_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  for (const [width, height] of [[1366, 768], [1280, 600], [1024, 500], [800, 481]]) {
    const context = await env.browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    await page.goto(`${env.base}/nouveautes/`, { waitUntil: 'load' });
    const n = await page.locator('.news-capture').count();
    assert.ok(n > 0, 'aucune capture');
    // Dans la MÊME page, l'une après l'autre : l'effondrement dépendait de la capture ouverte juste avant.
    for (let i = 0; i < n; i++) {
      const link = page.locator('.news-capture').nth(i);
      await link.scrollIntoViewIfNeeded();
      await link.locator('img').click();
      await page.waitForFunction(() => {
        const im = document.querySelector('#eywa-lightbox .eywa-lightbox__img');
        return document.getElementById('eywa-lightbox').hasAttribute('open') && im.complete && im.naturalWidth > 0;
      });
      await nextFrames(page); // L68 : deux images (mise en page et ResizeObserver joués), pas 60 ms fixes
      const m = await page.evaluate(VIEWER_STATE);
      assertViewerSound(m, `${width}×${height}, capture ${i + 1} (${m.src})`);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.getElementById('eywa-lightbox').hasAttribute('open'));
    }
    await context.close();
  }
});

test('R7 (L53) — visionneuse ouverte à 1440×900 puis fenêtre réduite à 1024×500 : l’image ne s’effondre pas, pour toutes les captures', { timeout: 600_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const context = await env.browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${env.base}/nouveautes/`, { waitUntil: 'load' });
  const n = await page.locator('.news-capture').count();
  assert.ok(n > 0, 'aucune capture');
  for (let i = 0; i < n; i++) {
    await page.setViewportSize({ width: 1440, height: 900 });
    const link = page.locator('.news-capture').nth(i);
    await link.scrollIntoViewIfNeeded();
    await link.locator('img').click();
    await page.waitForFunction(() => {
      const im = document.querySelector('#eywa-lightbox .eywa-lightbox__img');
      return document.getElementById('eywa-lightbox').hasAttribute('open') && im.complete && im.naturalWidth > 0;
    });
    for (const [width, height] of [[1024, 500], [1366, 768]]) {
      await page.setViewportSize({ width, height });
      // L68 (comme L60 pour R1) : nouvelle taille vue par la page, puis deux images pour « resize » et ResizeObserver ;
      // 250 ms fixes passaient parfois avant sous charge, et la légende était mesurée périmée (« légende tronquée »).
      await page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [width, height]);
      await nextFrames(page);
      const m = await page.evaluate(VIEWER_STATE);
      assertViewerSound(m, `capture ${i + 1} (${m.src}) réduite à ${width}×${height}`);
    }
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('eywa-lightbox').hasAttribute('open'));
  }
  await context.close();
});

test('R3 (L53) — la vérification « légende tronquée » sait échouer : un cadre qui rogne la légende est détecté', { timeout: 300_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const context = await env.browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(`${env.base}/nouveautes/`, { waitUntil: 'load' });
  await openViewer(page, PHONE_SHOT);
  const run = () => page.evaluate(`(${FIGURE_CLIPS_CAPTION})()`);
  assert.equal(await run(), false, 'état sain : rien de tronqué');
  // Image forcée à la hauteur de l'écran : le cadre (92vh, rogné) ne tient plus la légende.
  await page.addStyleTag({ content: '#eywa-lightbox .eywa-lightbox__img { max-height: none !important; height: 100vh !important; }' });
  assert.equal(await run(), true, 'cadre qui rogne la légende : la vérification doit échouer');
  await context.close();
});

test('R4 (L53) — visionneuse : le texte de la capture n’est lu qu’une fois (image décorative, la légende le porte)', { timeout: 300_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const context = await env.browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${env.base}/nouveautes/`, { waitUntil: 'load' });
  await openViewer(page, LONG_CAPTION);
  const m = await page.evaluate(() => {
    const d = document.getElementById('eywa-lightbox');
    return { alt: d.querySelector('.eywa-lightbox__img').getAttribute('alt'), cap: d.querySelector('.eywa-lightbox__caption').textContent.trim() };
  });
  assert.ok(m.cap.length > 100, 'la légende porte le texte déclaré');
  assert.equal(m.alt, '', 'l’image de la visionneuse doit avoir alt="" (la légende dit déjà la même chose)');
  await context.close();
});

test('R5 (L53) — visionneuse à 320×800 : la légende ne laisse pas d’écart sous le cadre', { timeout: 300_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const context = await env.browser.newContext({ viewport: { width: 320, height: 800 } });
  const page = await context.newPage();
  await page.goto(`${env.base}/nouveautes/`, { waitUntil: 'load' });
  for (const file of [LONG_CAPTION, PHONE_SHOT]) {
    await openViewer(page, file);
    const m = await page.evaluate(() => {
      const d = document.getElementById('eywa-lightbox');
      return { cap: d.querySelector('.eywa-lightbox__caption').getBoundingClientRect().bottom, fig: d.querySelector('.eywa-lightbox__figure').getBoundingClientRect().bottom };
    });
    assert.ok(Math.abs(m.fig - m.cap) <= 1, `${file} : le cadre finit à ${m.fig}px, la légende à ${m.cap}px`);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('eywa-lightbox').hasAttribute('open'));
  }
  await context.close();
});
