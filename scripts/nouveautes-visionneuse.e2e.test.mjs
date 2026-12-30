// L51, L53 — visionneuse des captures de /nouveautes/ : légende entière, image jamais effondrée. Sorti de
// nouveautes-page.e2e.test.mjs par L90. R2, R6, R7 et R8 ouvrent TOUTES les captures, l'une après l'autre dans la même
// page (`eachCapture`). Mouvement réduit : rien ne se calcule derrière la visionneuse, qui n'a aucune règle
// de mouvement et cache les seuls boutons qu'il change.
// Lit frontend/dist (lancer `npm run build` avant) ; skip sans playwright-core.
import test from 'node:test';
import assert from 'node:assert/strict';
import { nextFrames, setupBrowser } from './lib/e2e-dist.mjs';

// Le cadre de la visionneuse (`overflow: hidden`) rogne ce qui le dépasse : la légende est tronquée
// quand son contenu déborde de la boîte du cadre (L53 R3). Mesurer `caption.scrollHeight` ne
// pouvait jamais échouer : une légende de hauteur automatique s'agrandit avec son texte.
const FIGURE_CLIPS_CAPTION = `() => {
  const fig = document.querySelector('#eywa-lightbox .eywa-lightbox__figure');
  const cap = fig.querySelector('.eywa-lightbox__caption');
  return fig.scrollHeight > fig.clientHeight + 1 || cap.getBoundingClientRect().bottom > fig.getBoundingClientRect().bottom + 0.5;
}`;

// Ouvre la visionneuse sur la capture dont le fichier se termine par `file` et attend l'image.
const openViewer = (page, file) => openLink(page, page.locator(`.news-capture:has(img[src$="${file}"])`).first());
async function openLink(page, link) {
  await link.scrollIntoViewIfNeeded();
  await link.locator('img').click();
  await page.waitForFunction(() => {
    const im = document.querySelector('#eywa-lightbox .eywa-lightbox__img');
    return document.getElementById('eywa-lightbox').hasAttribute('open') && im.complete && im.naturalWidth > 0;
  });
  await nextFrames(page); // L68 : deux images (ResizeObserver joué), pas 100 ms fixes
}

async function closeViewer(page) {
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('eywa-lightbox').hasAttribute('open'));
}

// Ouvre et referme chaque capture de /nouveautes/, à la suite dans la MÊME page (l'effondrement de L53 dépendait de la
// capture ouverte juste avant) ; `check(page, i)` mesure la visionneuse ouverte.
async function eachCapture(env, [width, height], check) {
  const context = await env.browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`${env.base}/nouveautes/`, { waitUntil: 'load' });
  const captures = page.locator('.news-capture');
  const n = await captures.count();
  assert.ok(n > 0, 'aucune capture');
  for (let i = 0; i < n; i++) {
    await openLink(page, captures.nth(i));
    await check(page, i);
    await closeViewer(page);
  }
  await context.close();
}

test('R8 (L51) — visionneuse : la légende (texte alternatif déclaré, jusqu’à ~200 caractères) tient en entier à l’écran, à 390 et 320 px', { timeout: 600_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  for (const [width, height] of [[390, 844], [320, 568]]) {
    await eachCapture(env, [width, height], async (page, i) => {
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
    });
  }
});

// L53 — suites de L51.
// Capture de bureau (1440×900) à la légende de 203 caractères / capture de téléphone (390 px) à 147.
const LONG_CAPTION = 'L27-cartes-clans.png';
const PHONE_SHOT = 'L13-lien-evitement-390.png';

test('R1 (L53) — visionneuse : la hauteur de la légende est re-mesurée au redimensionnement et au changement d’orientation, elle ne se coupe plus', { timeout: 900_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const context = await env.browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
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
    await closeViewer(page);
  }
  await context.close();
});

// Largeur minimale de la légende (figure `min-width: min(20rem, 96vw)`, Lightbox.astro) : sous cette largeur, un texte
// de ~200 caractères ferait plus de lignes qu'il n'en faut pour effondrer l'image (L53, 2e passe).
const CAPTION_FLOOR = '() => Math.min(20 * parseFloat(getComputedStyle(document.documentElement).fontSize), 0.96 * innerWidth)';

test('R2 (L53) — visionneuse au bureau : la légende ne dépasse pas la largeur de l’image (sauf sa largeur minimale de 20rem), pour toutes les captures', { timeout: 600_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  // Toutes les captures : les portraits de téléphone (390×844) sont les plus étroites, celles qu'un plancher de largeur élargirait.
  for (const [width, height] of [[1440, 900], [1280, 720], [1024, 768]]) {
    await eachCapture(env, [width, height], async (page) => {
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
    });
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
    await eachCapture(env, [width, height], async (page, i) => {
      const m = await page.evaluate(VIEWER_STATE);
      assertViewerSound(m, `${width}×${height}, capture ${i + 1} (${m.src})`);
    });
  }
});

test('R7 (L53) — visionneuse ouverte à 1440×900 puis fenêtre réduite à 1024×500 : l’image ne s’effondre pas, pour toutes les captures', { timeout: 600_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  await eachCapture(env, [1440, 900], async (page, i) => {
    for (const [width, height] of [[1024, 500], [1366, 768]]) {
      await page.setViewportSize({ width, height });
      // L68 (comme L60 pour R1) : nouvelle taille vue par la page, puis deux images pour « resize » et ResizeObserver ;
      // 250 ms fixes passaient parfois avant sous charge, et la légende était mesurée périmée (« légende tronquée »).
      await page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [width, height]);
      await nextFrames(page);
      const m = await page.evaluate(VIEWER_STATE);
      assertViewerSound(m, `capture ${i + 1} (${m.src}) réduite à ${width}×${height}`);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  });
});

test('R3 (L53) — la vérification « légende tronquée » sait échouer : un cadre qui rogne la légende est détecté', { timeout: 300_000 }, async (t) => {
  const env = await setupBrowser(t);
  if (!env) return;
  const context = await env.browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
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
  const context = await env.browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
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
  const context = await env.browser.newContext({ viewport: { width: 320, height: 800 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`${env.base}/nouveautes/`, { waitUntil: 'load' });
  for (const file of [LONG_CAPTION, PHONE_SHOT]) {
    await openViewer(page, file);
    const m = await page.evaluate(() => {
      const d = document.getElementById('eywa-lightbox');
      return { cap: d.querySelector('.eywa-lightbox__caption').getBoundingClientRect().bottom, fig: d.querySelector('.eywa-lightbox__figure').getBoundingClientRect().bottom };
    });
    assert.ok(Math.abs(m.fig - m.cap) <= 1, `${file} : le cadre finit à ${m.fig}px, la légende à ${m.cap}px`);
    await closeViewer(page);
  }
  await context.close();
});
