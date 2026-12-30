// Mesures des titres et du texte agrandi communes aux tests du codex (L73, L74, L77), sorties de
// title-breaks-pages.e2e.test.mjs par L90. Règle de ces balayages : la page est chargée UNE fois, puis la fenêtre et la
// taille du texte changent dedans ; tout ce qui se lit dans le même état est mesuré au même passage.
import { readdirSync } from 'node:fs';
import { DIST } from './e2e-dist.mjs';

export const SHY = '\u00AD';
export const PAGES = ['/langue/', '/about/', '/404.html', '/nouveautes/', '/plan-de-travail/', '/videos/', '/'];
export const TITLES = ['h1', 'h2', 'h3', '.about-site .block.font-display', '.channel-link__name', '.channel-card__name'];

const CODEX_SECTIONS = ['pandora', 'clans', 'bestiaire', 'flore', 'personnages', 'films', 'engins'];
export const CODEX = CODEX_SECTIONS.map((s) => `/${s}/`);

// Les fiches des 7 sections du codex, lues dans le site construit À L'APPEL (L92) : lues à l'import, elles faisaient
// planter tout test qui importe ce module avant le build, même sans navigateur. Site absent = erreur, jamais une liste vide.
export const fichePages = () => CODEX_SECTIONS.flatMap((s) => readdirSync(DIST + s, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => `/${s}/${d.name}/`));

// Taille du texte posée sur la page (facteur de la taille de base), lue une fois la mise en page stable.
export async function setText(page, factor) {
  await page.evaluate(async (f) => {
    const frame = () => new Promise((r) => { requestAnimationFrame(r); });
    document.documentElement.style.fontSize = `calc(109.375% * ${f})`;
    await document.fonts.ready;
    await frame();
    await frame();
    // Transitions lancées par le changement de taille (cartes d'À propos en `transition-all` : leurs marges en rem
    // glissent de l'ancienne taille à la nouvelle) : on lit l'état une fois qu'elles ont fini. Menées à leur fin tout de
    // suite (L90) : l'état lu est le même, et les attendre prenait 0,3 s à chacune des ~1 100 vues.
    const running = () => document.getAnimations().filter((a) => a instanceof CSSTransition && a.playState !== 'finished');
    for (let list = running(); list.length; list = running()) {
      list.forEach((a) => a.finish());
      await frame();
    }
    await frame();
  }, factor);
}

// Un balayage partagé par plusieurs tests d'un fichier : joué par le premier qui le demande, relu par les autres. Une
// erreur du balayage les fait donc tous échouer ; `null` (pas de navigateur) les met tous en « skip »
// (`run` n'a que le `t` du premier : les autres seraient verts sans rien mesurer).
export function sharedSweep(run) {
  let result;
  return async (t) => {
    const found = await (result ??= run(t));
    if (found === null) t.skip('navigateur absent : balayage non joué');
    return found;
  };
}

// Défilement de côté : message, ou null.
export async function sideScroll(page) {
  const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  return sw > cw ? `la page défile de côté (${sw} px pour ${cw})` : null;
}

// Mots de titre en boîte (`.title-word`) sous `scope` coupés : { count, fits }, `fits` = ceux qui tenaient pourtant entiers
// sur la ligne (largeur naturelle du mot dans la police du titre ; arrondis du sous-pixel : une demi-unité de marge).
export function cutBoxes(page, scope) {
  return page.evaluate(([sel, shy]) => {
    const fits = [];
    let count = 0;
    const words = [...document.querySelectorAll(sel)].flatMap((h) => [...h.querySelectorAll('.title-word')]);
    for (const w of new Set(words)) {
      if (!w.checkVisibility()) continue;
      const lineHeight = parseFloat(getComputedStyle(w).lineHeight) || parseFloat(getComputedStyle(w).fontSize) * 1.2;
      if (w.getBoundingClientRect().height < lineHeight * 1.5) continue;
      count++;
      const line = w.getBoundingClientRect().width;
      const before = w.style.width;
      w.style.width = 'max-content';
      const natural = w.getBoundingClientRect().width;
      w.style.width = before;
      if (natural <= line - 0.5) fits.push(`« ${w.textContent.replaceAll(shy, '')} » coupé alors qu'il tient sur la ligne (${natural.toFixed(0)} px, ligne ${line.toFixed(0)})`);
    }
    return { fits, count };
  }, [scope, SHY]);
}
