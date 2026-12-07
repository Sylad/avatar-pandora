// L87 (revue Codex, 2e passe) — avancement de chaque ligne de /plan-de-travail/ dans le site CONSTRUIT
// (lancer le build avant), recalculé ici depuis .cadence/raf.yaml sans passer par le calcul de lib/plan-public.ts
// (seul son prédicat des titres privés est repris, L89).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DIST } from './lib/e2e-dist.mjs';
import { isPrivateTitle } from '../frontend/src/lib/plan-public.ts';

const { parse } = createRequire(new URL('../frontend/package.json', import.meta.url))('yaml');
const lots = parse(readFileSync(new URL('../.cadence/raf.yaml', import.meta.url), 'utf8')).lots;
const PAGE = join(DIST, 'plan-de-travail', 'index.html');
const html = () => {
  assert.ok(existsSync(PAGE), 'page absente : lancer le build');
  return readFileSync(PAGE, 'utf8').replaceAll('&nbsp;', ' ');
};

// L87 (revue Codex) : avancement affiché, recalculé ici depuis raf.yaml. Livré : TOUTES ses étapes faites, total =
// sous-tâches comptées (1 s'il n'y en a pas) ; en cours ou prévu : faites sur comptées, rien sans sous-tâche.
// Ligne fondue (data-also) : étapes additionnées. L89 : « comptées » = ni abandonnées NI au titre privé (liste noire,
// même prédicat que la page, `isPrivateTitle`), les deux filtres de `stepsOf`.
const counted = (lot) => (lot.tasks ?? []).filter((t) => t.status !== 'dropped' && !isPrivateTitle(t.title));
function checkSteps(page, planLots) {
  const items = [...page.matchAll(/<li[^>]*class="plan-lot" data-status="(\w+)" data-id="([^"]+)"(?: id="[^"]*")?(?: data-also="([^"]*)")?[^>]*>([\s\S]*?)<\/li>/g)];
  assert.ok(items.some(([, st]) => st === 'done'), 'aucun lot livré affiché');
  for (const [, status, id, also, body] of items) {
    let done = 0;
    let total = 0;
    for (const lid of [id, ...(also ? also.split(' ') : [])]) {
      const kept = counted(planLots.find((l) => l.id === lid));
      if (status === 'done') { const n = Math.max(kept.length, 1); done += n; total += n; }
      else { done += kept.filter((t) => t.status === 'done').length; total += kept.length; }
    }
    const span = body.match(/<span class="plan-tasks"[^>]*>([^<]*)<\/span>/);
    if (total === 0) { assert.equal(span, null, `${id} : avancement affiché sans sous-tâche`); continue; }
    const want = `${done} ${done > 1 ? 'étapes faites' : 'étape faite'} sur ${total}`;
    assert.ok(span, `${id} : avancement absent, attendu « ${want} »`);
    assert.equal(span[1].replace(/[\s\u00a0]+/g, ' ').trim(), want, `${id} (${status})`);
  }
}

test('avancement de chaque ligne : un lot livré affiche N étapes faites sur N, N = ses étapes non abandonnées', () => {
  checkSteps(html(), lots);
});

// L89 : une sous-tâche privée (faite ou non) ajoutée à chaque lot ne change pas ce qu'attend le test — la page,
// construite sans elle, la masquerait de même. Sans le filtre des titres privés, ce test rougirait à tort.
test('avancement attendu inchangé quand chaque lot porte une sous-tâche privée', () => {
  const privateTasks = [
    { id: 'tp1', title: 'Faille de sécurité privée', status: 'todo' },
    { id: 'tp2', title: 'Jeton secret à changer', status: 'done' },
  ];
  for (const t of privateTasks) assert.ok(isPrivateTitle(t.title), `« ${t.title} » doit être un titre privé`);
  checkSteps(html(), lots.map((l) => ({ ...l, tasks: [...(l.tasks ?? []), ...privateTasks] })));
});
