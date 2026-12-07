// L20 — page « Plan de travail » : ce qui est publié du plan (.cadence/raf.yaml).
// Repris d'evatosorus (L28), modèle finance-tracker : un lot n'apparaît que s'il est
// `visible: true` ET a un titre PUBLIC — son champ `public:`, sinon le titre de son entrée
// Nouveautés, sinon il est masqué ; JAMAIS le titre brut du plan. Liste blanche : id, titre
// public, état, date de livraison, décompte des sous-tâches (abandonnées exclues).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { publicPlan, stepsOf, parsePublicPlan, loadPublicPlan, publicTitleOf, newsTitlesByLot, checkPublicTitle, publicTitleText, planSummary, stepsLabel, isPrivateTitle, RECENT_DONE } from '../frontend/src/lib/plan-public.ts';

const { parse } = createRequire(new URL('../frontend/package.json', import.meta.url))('yaml');

const SECRET = 'PRIVE-NE-DOIT-PAS-SORTIR';

const plan = {
  version: 1,
  project: 'demo',
  lots: [
    { id: 'L1', title: `${SECRET} brut L1`, public: 'Ancienne amélioration', visible: true, status: 'done', created: '2026-09-01', finished: '2026-09-02', notes: [{ date: '2026-09-02', text: SECRET }] },
    { id: 'L2', title: `${SECRET} brut L2`, public: 'Ce qui est sur l’établi', visible: true, status: 'doing', created: '2026-09-03', started: '2026-09-04', notes: [{ date: '2026-09-04', text: SECRET }],
      tasks: [{ id: 't1', title: `${SECRET} sous-tâche`, status: 'done' }, { id: 't2', title: 'x', status: 'todo' }, { id: 't3', title: 'y', status: 'dropped' }, { id: 't4', title: 'z', status: 'dropped' }] },
    { id: 'L3', title: `${SECRET} brut L3`, visible: true, status: 'todo', created: '2026-09-05' },
    { id: 'L4', title: `${SECRET} brut L4`, public: 'Abandonné', visible: true, status: 'dropped', created: '2026-09-05', reason: SECRET },
    { id: 'L5', title: `${SECRET} brut L5`, visible: true, status: 'done', created: '2026-09-06', finished: '2026-09-20', ux: { date: '2026-09-20', verdict: SECRET } },
    { id: 'L6', title: `${SECRET} brut L6`, public: 'Invisible au visiteur', status: 'done', created: '2026-09-10', finished: '2026-09-21' },
    { id: 'L7', title: `${SECRET} brut L7`, public: 'La suite prévue', visible: true, status: 'todo', created: '2026-09-07' },
    { id: 'L8', title: 'Revue UX — Codex', visible: true, status: 'todo', created: '2026-09-07' },
  ],
};
// L5 a une Nouveauté ; L8 aussi, mais c'est un lot de processus (revue) : public: exigé.
const news = new Map([['L5', 'Une Nouveauté livrée'], ['L8', 'Le codex revu'], ['L3', undefined]]);

test('un lot n’apparaît que visible ET avec un titre public (public:, sinon titre de sa Nouveauté) ; abandonnés absents', () => {
  const p = publicPlan(plan, { newsTitles: news });
  assert.deepEqual(p.doing.map((l) => l.id), ['L2']);
  assert.deepEqual(p.todo.map((l) => l.id), ['L7'], 'L3 sans titre public, L8 revue sans public: → masqués');
  assert.deepEqual(p.done.map((l) => l.id), ['L5', 'L1'], 'L6 non visible → masqué');
  assert.equal(p.done[0].title, 'Une Nouveauté livrée');
  assert.equal(p.todo[0].title, 'La suite prévue');
});

test('liste blanche : id, titre PUBLIC, état, date de livraison, sous-tâches faites/total (abandonnées exclues des deux nombres)', () => {
  const p = publicPlan(plan, { newsTitles: news });
  assert.deepEqual(p.doing[0], { id: 'L2', title: 'Ce qui est sur l’établi', status: 'doing', tasks: { done: 1, total: 2 } });
  assert.deepEqual(p.done[1], { id: 'L1', title: 'Ancienne amélioration', status: 'done', finished: '2026-09-02', tasks: { done: 1, total: 1 } });
  assert.ok(!JSON.stringify(p).includes(SECRET), 'titre brut, note, verdict, raison ou sous-tâche publié');
});

test('public: prime sur le titre de la Nouveauté ; une revue avec public: est publiée', () => {
  const p = publicPlan({ lots: [
    { id: 'L1', title: 'brut', public: 'Titre choisi', visible: true, status: 'todo' },
    { id: 'L2', title: 'Revue UX — Films', public: 'Les pages Films revues', visible: true, status: 'todo' },
  ] }, { newsTitles: new Map([['L1', 'Titre de la Nouveauté']]) });
  assert.deepEqual(p.todo.map((l) => l.title), ['Titre choisi', 'Les pages Films revues']);
});

test('titre public non conforme (trop long, chemin, fichier, technique, identifiant de lot, sécurité) : le build échoue', () => {
  assert.equal(checkPublicTitle('  Un titre clair  ', 'L1'), 'Un titre clair');
  // Mots proches d'un nom de technique mais français courant : acceptés.
  for (const ok of ['Des variantes de couleurs', 'Une rapide visite', 'Le menu du téléphone']) assert.equal(checkPublicTitle(ok, 'L1'), ok);
  for (const bad of ['', 'x'.repeat(81), 'Page /nouveautes/', 'Lu depuis raf.yaml', 'Mémoire localStorage', 'Suite de L14', 'Faille XSS corrigée', 'Rôle ARIA du séparateur', 'Conforme WCAG', 'Généré au build', 'Navigation ClientRouter']) {
    assert.throws(() => checkPublicTitle(bad, 'L1'), /non conforme/, bad);
  }
  assert.throws(() => publicPlan({ lots: [{ id: 'L1', title: 'b', public: 'voir L2', visible: true, status: 'todo' }] }), /non conforme/);
});

test(`récemment livré : les ${RECENT_DONE} derniers lots terminés publiés, avec leur total`, () => {
  const many = { lots: Array.from({ length: RECENT_DONE + 4 }, (_, i) => ({ id: `L${i + 1}`, title: 'b', public: `Titre ${i + 1}`, visible: true, status: 'done', finished: `2026-09-${String(i + 1).padStart(2, '0')}` })) };
  const p = publicPlan(many);
  assert.equal(p.done.length, RECENT_DONE);
  assert.equal(p.done[0].id, `L${RECENT_DONE + 4}`);
  assert.deepEqual(p.counts, { doing: 0, todo: 0, done: RECENT_DONE + 4 });
});

test('plan vide, illisible ou lot incomplet : pas d’exception', () => {
  for (const bad of [null, undefined, {}, { lots: 'x' }, { lots: [null, 3, { id: 'L1' }, { id: 'L2', public: 'Titre', visible: true }] }]) {
    const p = publicPlan(bad);
    assert.deepEqual([p.doing, p.todo, p.done], [[], [], []], JSON.stringify(bad));
  }
});

test('newsTitlesByLot : titre de l’entrée la plus récente (première du JSON) citant le lot', () => {
  const m = newsTitlesByLot([
    { title: 'Récente', lots: ['L2', 'L3'] },
    { title: 'Ancienne', lots: ['L2'] },
    { title: 'Sans lots' },
  ]);
  assert.deepEqual([...m], [['L2', 'Récente'], ['L3', 'Récente']]);
});

test('le vrai raf.yaml : aucun titre brut (sauf s’il est aussi le titre public), aucune note ni sous-tâche publiée', () => {
  const text = readFileSync(new URL('../.cadence/raf.yaml', import.meta.url), 'utf8');
  const entries = JSON.parse(readFileSync(new URL('../frontend/public/nouveautes-data/nouveautes.json', import.meta.url), 'utf8')).entries;
  const p = parsePublicPlan(text, entries);
  const shown = [...p.doing, ...p.todo, ...p.done];
  assert.ok(shown.length > 0);
  const raf = parse(text);
  const titles = new Set(shown.map((l) => l.title));
  const out = JSON.stringify(p);
  for (const l of raf.lots) {
    if (!titles.has(l.title)) assert.ok(!out.includes(l.title), `${l.id} : titre brut publié`);
    for (const n of l.notes ?? []) assert.ok(!out.includes(n.text), `${l.id} : note publiée`);
    for (const t of l.tasks ?? []) if (!titles.has(t.title)) assert.ok(!out.includes(t.title), `${l.id}/${t.id} publié`);
  }
  for (const l of shown) assert.equal(raf.lots.find((x) => x.id === l.id).visible, true, `${l.id} non visible publié`);
});

test('bandeau de décomptes : accordé, espaces insécables, sans les groupes vides (« 0 prévu » n’est pas affiché)', () => {
  assert.deepEqual(planSummary({ doing: 2, todo: 0, done: 9 }), ['2\u00a0travaux en cours', '9\u00a0livrés']);
  assert.deepEqual(planSummary({ doing: 1, todo: 1, done: 1 }), ['1\u00a0travail en cours', '1\u00a0prévu', '1\u00a0livré']);
  assert.deepEqual(planSummary({ doing: 0, todo: 6, done: 0 }), ['6\u00a0prévus']);
  assert.deepEqual(planSummary({ doing: 0, todo: 0, done: 0 }), []);
});

test('lots au même titre public (une Nouveauté pour deux lots) : une seule ligne par groupe, date la plus récente, étapes additionnées', () => {
  const p = publicPlan({ lots: [
    { id: 'L19', title: 'b', visible: true, status: 'done', finished: '2026-10-01', tasks: [{ id: 't1', status: 'done' }] },
    { id: 'L20', title: 'b', visible: true, status: 'done', finished: '2026-10-03', tasks: [{ id: 't1', status: 'todo' }, { id: 't2', status: 'done' }] },
    { id: 'L21', title: 'b', visible: true, status: 'done', finished: '2026-10-02' },
    { id: 'L22', title: 'b', public: 'Même suite', visible: true, status: 'todo' },
    { id: 'L23', title: 'b', public: 'Même suite', visible: true, status: 'todo' },
  ] }, { newsTitles: new Map([['L19', 'Le codex se lit mieux'], ['L20', 'Le codex se lit mieux'], ['L21', 'Autre'], ['L22', 'Même suite'], ['L23', 'Même suite']]) });
  assert.deepEqual(p.done, [
    { id: 'L20', title: 'Le codex se lit mieux', status: 'done', finished: '2026-10-03', tasks: { done: 3, total: 3 }, also: ['L19'] }, // L20 : 2 étapes (une notée à faire), L19 : 1
    { id: 'L21', title: 'Autre', status: 'done', finished: '2026-10-02', tasks: { done: 1, total: 1 } },
  ]);
  assert.deepEqual(p.todo, [{ id: 'L22', title: 'Même suite', status: 'todo', also: ['L23'] }]);
  assert.deepEqual(p.counts, { doing: 0, todo: 1, done: 2 });
  // Même titre mais états différents : deux lignes (une en cours, une livrée).
  const q = publicPlan({ lots: [
    { id: 'A1', title: 'b', public: 'Même titre', visible: true, status: 'done', finished: '2026-10-01' },
    { id: 'A2', title: 'b', public: 'Même titre', visible: true, status: 'doing' },
  ] });
  assert.equal(q.done.length + q.doing.length, 2);
});

test('avancement : accord sur le nombre d’étapes faites (0 et 1 au singulier), espaces insécables', () => {
  const nb = (x) => x.replaceAll('\u00a0', ' ');
  assert.equal(nb(stepsLabel({ done: 0, total: 1 })), '0 étape faite sur 1');
  assert.equal(nb(stepsLabel({ done: 1, total: 2 })), '1 étape faite sur 2');
  assert.equal(nb(stepsLabel({ done: 2, total: 3 })), '2 étapes faites sur 3');
  assert.equal(nb(stepsLabel({ done: 13, total: 13 })), '13 étapes faites sur 13');
  assert.doesNotMatch(stepsLabel({ done: 2, total: 3 }), / /, 'espace sécable : le nombre peut se retrouver seul en fin de ligne');
});

test('raf.yaml absent ou illisible au build : erreur explicite (le build échoue), jamais une page vide', () => {
  assert.throws(() => loadPublicPlan('/nexiste/pas/raf.yaml', []), /raf\.yaml/);
  assert.throws(() => parsePublicPlan('version: 1\nproject: x\n', []), /lots/, 'plan sans liste de lots');
});

test('le vrai plan : tout lot en cours, visible et avec public: est publié en cours sous son titre public (vrai quel que soit l’état du plan)', () => {
  const text = readFileSync(new URL('../.cadence/raf.yaml', import.meta.url), 'utf8');
  const entries = JSON.parse(readFileSync(new URL('../frontend/public/nouveautes-data/nouveautes.json', import.meta.url), 'utf8')).entries;
  const raf = parse(text);
  const p = parsePublicPlan(text, entries);
  for (const lot of raf.lots.filter((l) => l.status === 'doing' && l.visible === true && l.public)) {
    const shown = p.doing.find((l) => l.id === lot.id || l.also?.includes(lot.id));
    assert.ok(shown, `${lot.id} en cours non publié en cours`);
    assert.equal(shown.title, lot.public.trim());
  }
});

test('le plan publié : les lots en cours visibles avec public: sont publiés en cours (plan de fixture, fait foi sans le vrai plan)', () => {
  const text = [
    'version: 1', 'project: demo', 'lots:',
    '  - { id: A1, title: brut, public: "Chantier un", visible: true, status: doing }',
    '  - { id: A2, title: brut, public: "Chantier deux", visible: true, status: doing }',
    '  - { id: A3, title: brut, public: "Caché", status: doing }',
  ].join('\n');
  const p = parsePublicPlan(text, []);
  assert.deepEqual(p.doing.map((l) => [l.id, l.title]), [['A1', 'Chantier un'], ['A2', 'Chantier deux']]);
});

test('public: qui n’est pas un texte d’une ligne (objet, liste, nombre, saut de ligne) : le build échoue', () => {
  for (const bad of [{ a: 'b' }, ['x', 'y'], 42, true, 'Deux\nlignes', 'Retour\r chariot']) {
    assert.throws(() => publicPlan({ lots: [{ id: 'L1', title: 'b', public: bad, visible: true, status: 'todo' }] }), /non conforme/, JSON.stringify(bad));
  }
  assert.throws(() => checkPublicTitle({ a: 'b' }, 'L1'), /non conforme/);
  assert.throws(() => checkPublicTitle(['x', 'y'], 'L1'), /non conforme/);
});

test('titre de Nouveauté en repli : pour un lot LIVRÉ seulement ; un lot prévu ou en cours qui partage la Nouveauté d’un lot livré reste masqué sans public:', () => {
  const news = new Map([['L1', 'Le codex se lit mieux'], ['L2', 'Le codex se lit mieux'], ['L3', 'Le codex se lit mieux']]);
  const p = publicPlan({ lots: [
    { id: 'L1', title: 'b', visible: true, status: 'done', finished: '2026-10-01' },
    { id: 'L2', title: 'b', visible: true, status: 'todo' },
    { id: 'L3', title: 'b', visible: true, status: 'doing' },
  ] }, { newsTitles: news });
  assert.deepEqual(p.done.map((l) => l.id), ['L1']);
  assert.deepEqual([p.todo, p.doing], [[], []]);
  assert.equal(publicTitleOf({ id: 'L2', title: 'b', status: 'todo' }, news), undefined);
  assert.equal(publicTitleOf({ id: 'L2', title: 'b', public: 'La suite', status: 'todo' }, news), 'La suite');
  assert.equal(publicTitleOf({ id: 'L1', title: 'b', status: 'done' }, news), 'Le codex se lit mieux');
  assert.equal(publicTitleOf({ id: 'L1', title: 'Audit des pages', status: 'done' }, news), undefined, 'lot de processus');
});

// L76 r3 : un titre public est rendu avec apostrophe typographique et espace insécable avant « : ; ! ? » ; la page et
// son test passent par la même fonction (le test cherchait le titre littéral, « Fiches : … » l'aurait fait échouer).
test('publicTitleText : apostrophe typographique, espace insécable avant la ponctuation haute', () => {
  assert.equal(publicTitleText('Fiches : compléter les crédits'), 'Fiches\u00A0: compléter les crédits');
  assert.equal(publicTitleText("L'eau vivante ?"), 'L’eau vivante\u202F?');
  assert.equal(publicTitleText('Titre simple'), 'Titre simple');
});

test('L87 — avancement : un lot livré compte toutes ses étapes comme faites, un lot en cours compte ses étapes, un lot prévu sans étape n’en affiche pas', () => {
  const t = (status) => ({ id: 't', title: 'x', status });
  // Lot livré sans sous-tâche : une étape, faite (QA 125e205 : L54 affichait « 0 étape faite sur 1 »).
  assert.deepEqual(stepsOf('done', undefined), { done: 1, total: 1 });
  assert.deepEqual(stepsOf('done', []), { done: 1, total: 1 });
  assert.deepEqual(stepsOf('done', [t('dropped')]), { done: 1, total: 1 }, 'seulement abandonnées : comme sans sous-tâche');
  // L89 : une sous-tâche au titre privé (liste noire) n'est pas comptée non plus.
  const priv = (status) => ({ id: 'p', title: 'Faille de sécurité', status });
  assert.deepEqual(stepsOf('done', [t('todo'), priv('todo')]), { done: 1, total: 1 });
  assert.deepEqual(stepsOf('doing', [t('done'), t('todo'), priv('done')]), { done: 1, total: 2 });
  assert.equal(stepsOf('todo', [priv('todo')]), undefined);
  // Lot livré : total = sous-tâches non abandonnées (revue Codex de L87), toutes faites, quel que soit leur état noté.
  assert.deepEqual(stepsOf('done', [t('todo')]), { done: 1, total: 1 });
  assert.deepEqual(stepsOf('done', [t('todo'), t('todo')]), { done: 2, total: 2 });
  assert.deepEqual(stepsOf('done', [t('dropped'), t('doing')]), { done: 1, total: 1 });
  assert.deepEqual(stepsOf('done', [t('done'), t('done'), t('done')]), { done: 3, total: 3 });
  assert.deepEqual(stepsOf('done', [t('done'), t('todo'), t('done'), t('dropped')]), { done: 3, total: 3 });
  // Lot en cours, sous-tâches partielles : faites sur non abandonnées (inchangé).
  assert.deepEqual(stepsOf('doing', [t('done'), t('doing'), t('todo'), t('dropped')]), { done: 1, total: 3 });
  assert.deepEqual(stepsOf('doing', [t('todo'), t('todo')]), { done: 0, total: 2 });
  assert.deepEqual(stepsOf('doing', [t('done'), t('done')]), { done: 2, total: 2 });
  assert.equal(stepsOf('doing', undefined), undefined);
  // Lot à faire : rien de fait ; sans sous-tâche, pas d’avancement.
  assert.deepEqual(stepsOf('todo', [t('todo'), t('todo')]), { done: 0, total: 2 });
  assert.equal(stepsOf('todo', undefined), undefined);
  assert.equal(stepsOf('todo', [t('dropped')]), undefined);
  // Même règle dans le plan public, et libellé rendu.
  const p = publicPlan({ lots: [
    { id: 'L54', title: 'b', public: 'Livré avec une suite', visible: true, status: 'done', finished: '2026-12-01', tasks: [t('todo')] },
    { id: 'L60', title: 'b', public: 'Livré sans étape', visible: true, status: 'done', finished: '2026-11-30' },
    { id: 'L62', title: 'b', public: 'Livré à deux suites', visible: true, status: 'done', finished: '2026-11-29', tasks: [t('todo'), t('todo')] },
    { id: 'L63', title: 'b', public: 'Livré mixte', visible: true, status: 'done', finished: '2026-11-28', tasks: [t('done'), t('done'), t('todo'), t('dropped')] },
    { id: 'L64', title: 'b', public: 'En cours', visible: true, status: 'doing', tasks: [t('done'), t('todo'), t('todo')] },
    { id: 'L61', title: 'b', public: 'Prévu', visible: true, status: 'todo' },
  ] });
  assert.deepEqual(p.done.map((l) => [l.id, l.tasks]), [['L54', { done: 1, total: 1 }], ['L60', { done: 1, total: 1 }], ['L62', { done: 2, total: 2 }], ['L63', { done: 3, total: 3 }]]);
  assert.equal(stepsLabel(p.done[0].tasks), '1\u00a0étape\u00a0faite\u00a0sur\u00a01');
  assert.equal(stepsLabel(p.done[3].tasks), '3\u00a0étapes\u00a0faites\u00a0sur\u00a03');
  assert.deepEqual(p.doing[0].tasks, { done: 1, total: 3 });
  assert.equal(p.todo[0].tasks, undefined);
});

// L89 (relecture Codex de L87 r2) : l'avancement attendu se recalcule avec LES DEUX filtres de la page — sous-tâches
// abandonnées et sous-tâches au titre privé (liste noire) —, et le vrai plan se lit avec les titres des Nouveautés,
// comme au build (sans eux, seuls les lots à `public:` sortaient : 8 lignes, dont 2 seulement parmi les 8 de la page).
const PRIVATE_TASKS = [
  { id: 'tp1', title: 'Faille de sécurité privée', status: 'todo' },
  { id: 'tp2', title: 'Jeton secret à changer', status: 'done' },
];
const keptTasks = (raw) => (raw.tasks ?? []).filter((x) => x.status !== 'dropped' && !isPrivateTitle(x.title));
const expectedSteps = (rawById, line) => {
  const ids = [line.id, ...(line.also ?? [])];
  if (line.status === 'done') {
    const n = ids.reduce((acc, id) => acc + Math.max(keptTasks(rawById.get(id)).length, 1), 0);
    return { done: n, total: n };
  }
  const kept = ids.flatMap((id) => keptTasks(rawById.get(id)));
  return kept.length ? { done: kept.filter((x) => x.status === 'done').length, total: kept.length } : undefined;
};
const checkLines = (p, rawById, label) => {
  for (const l of [...p.doing, ...p.todo, ...p.done]) {
    const want = expectedSteps(rawById, l);
    assert.deepEqual(l.tasks, want, `${label} — ${l.id} (${l.status}) : ${JSON.stringify(l.tasks)}, attendu ${JSON.stringify(want)}`);
  }
};

test('L89 — le vrai plan, titres des Nouveautés compris : les 8 lignes livrées et toutes les autres ont l’avancement attendu', () => {
  const rafPath = new URL('../.cadence/raf.yaml', import.meta.url).pathname;
  const news = JSON.parse(readFileSync(new URL('../frontend/public/nouveautes-data/nouveautes.json', import.meta.url), 'utf8')).entries;
  const rawLots = parse(readFileSync(rafPath, 'utf8')).lots;
  const real = loadPublicPlan(rafPath, news);
  assert.equal(real.done.length, RECENT_DONE, `${real.done.length} lignes livrées contrôlées sur ${RECENT_DONE}`);
  checkLines(real, new Map(rawLots.map((l) => [l.id, l])), 'plan réel');
});

test('L89 — une sous-tâche privée injectée dans chaque lot du vrai plan : ni comptée par la page, ni attendue par le test', () => {
  const news = JSON.parse(readFileSync(new URL('../frontend/public/nouveautes-data/nouveautes.json', import.meta.url), 'utf8')).entries;
  const rawLots = parse(readFileSync(new URL('../.cadence/raf.yaml', import.meta.url), 'utf8')).lots;
  const injected = rawLots.map((l) => ({ ...l, tasks: [...(l.tasks ?? []), ...PRIVATE_TASKS] }));
  for (const t of PRIVATE_TASKS) assert.ok(isPrivateTitle(t.title), `« ${t.title} » doit être un titre privé`);
  const newsTitles = newsTitlesByLot(news);
  const before = publicPlan({ lots: rawLots }, { newsTitles });
  const after = publicPlan({ lots: injected }, { newsTitles });
  // Mêmes lignes, même avancement : la sous-tâche privée ne compte pas.
  assert.deepEqual(after, before);
  assert.equal(after.done.length, RECENT_DONE);
  checkLines(after, new Map(injected.map((l) => [l.id, l])), 'plan réel + sous-tâches privées');
  // L'injection mord : sans le filtre des titres privés, chaque ligne livrée attendrait 2 étapes de plus par lot.
  const naive = (l) => [l.id, ...(l.also ?? [])].reduce((n, id) => n + Math.max((injected.find((r) => r.id === id).tasks).filter((x) => x.status !== 'dropped').length, 1), 0);
  for (const l of after.done) assert.ok(naive(l) > l.tasks.total, `${l.id} : injection sans effet sur le décompte naïf`);
});
