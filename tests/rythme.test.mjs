// Garde-fou du rythme : le joueur automatique doit passer les jalons dans leur fourchette.
// Étape 3 du plan : base + Contrats + Élagage, calés pour un 1er entraînement vers 5 h (doc de design).
// Le Laboratoire, les Données et les Évaluations internes repousseront le mur vers 30 h.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulate, fmtTime } from '../tools/sim.mjs';

const r = simulate({ hours: 12 });
const within = (key, lo, hi) => {
  const v = r.ms[key];
  assert.ok(v !== undefined, `${key} jamais atteint`);
  assert.ok(v >= lo * 60 && v <= hi * 60, `${key} à ${fmtTime(v)}, attendu entre ${lo} et ${hi} min`);
};

test('premier niveau d\'intelligence avant 5 min', () => within('lvl1', 1, 5));
test('Contrats (1e30) vers 30 min', () => within('1e30', 20, 45));
test('premier contrat réussi avant 50 min', () => within('rep1', 20, 50));
test('Élagage (1e60) vers 1 h 15', () => within('1e60', 50, 100));
test('première Percée entre 3 h et 5 h', () => within('perc1', 180, 300));
test('premier entraînement vers 5 h', () => within('train1', 270, 330));
test('mur des données entre 7 et 11 h (avant Laboratoire)', () => within('wall', 420, 660));
test('jamais plus de 25 min sans événement', () => assert.ok(r.maxGap <= 25 * 60, `temps mort de ${fmtTime(r.maxGap)}`));
// Les entraînements sans achat restants sont des parties de 2 à 3 min.
test('la plupart des entraînements du début achètent quelque chose', () => assert.ok(r.emptyTrains <= 6, `${r.emptyTrains} entraînements sans achat`));
test('pas d\'emballement : jamais plus de 3 améliorations d\'un coup', () => {
  const byT = {};
  r.events.filter(e => e.kind === 'upg').forEach(e => { byT[e.t] = (byT[e.t] || 0) + 1; });
  assert.ok(Math.max(0, ...Object.values(byT)) <= 3);
});
