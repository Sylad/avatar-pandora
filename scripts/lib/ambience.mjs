// Ambiance animée du site dans les tests navigateur (L90) : la mettre en pause quand le test ne la regarde pas, la figer le
// temps d'une mesure de pixels quand il la regarde.

// En pause dès le chargement, par le réglage que le bouton du site enregistre (`eywa-atmosphere-paused`) : le bouton de
// pause reste rendu (il ne l'est pas en mouvement réduit), mais plus aucune image WebGL ne se calcule derrière la page.
export function pauseAmbience(context) {
  return context.addInitScript(() => { localStorage.setItem('eywa-atmosphere-paused', 'true'); });
}

// Fige l'animation (rappels de requestAnimationFrame mis de côté), puis la relance là où elle en était.
export function freeze(page) {
  return page.evaluate(() => {
    window.__eywaRaf ??= window.requestAnimationFrame;
    window.__eywaRafQueue ??= [];
    window.requestAnimationFrame = (cb) => { window.__eywaRafQueue.push(cb); return 0; };
  });
}
export function thaw(page) {
  return page.evaluate(() => {
    window.requestAnimationFrame = window.__eywaRaf;
    for (const cb of window.__eywaRafQueue.splice(0)) window.__eywaRaf.call(window, cb);
  });
}

// Mène à leur fin les transitions CSS en cours (l'état lu est celui de leur fin, sans les attendre).
export function finishTransitions(page) {
  return page.evaluate(() => {
    for (const a of document.getAnimations()) if (a instanceof CSSTransition) a.finish();
  });
}
