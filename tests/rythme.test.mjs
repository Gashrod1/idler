// Garde-fou du rythme : le joueur automatique doit passer les jalons dans leur fourchette.
// Ces fourchettes décrivent l'équilibrage actuel (étape 2 : base ralentie + Contrats, sans Élagage).
// Elles changent avec chaque étape du plan ; la cible finale est un 1er entraînement vers 5 h.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulate, fmtTime } from '../tools/sim.mjs';

const r = simulate({ hours: 8 });
const within = (key, lo, hi) => {
  const v = r.ms[key];
  assert.ok(v !== undefined, `${key} jamais atteint`);
  assert.ok(v >= lo * 60 && v <= hi * 60, `${key} à ${fmtTime(v)}, attendu entre ${lo} et ${hi} min`);
};

test('premier niveau d\'intelligence avant 4 min', () => within('lvl1', 1, 4));
test('1e30 et ouverture des Contrats vers 15 min', () => within('1e30', 10, 25));
test('premier contrat réussi avant 30 min', () => within('rep1', 15, 30));
test('cinq contrats réussis entre 1 h et 2 h 30', () => within('rep5', 60, 150));
test('1e60 (futur Élagage) vers 25 min', () => within('1e60', 18, 40));
test('premier entraînement vers 2 h 30', () => within('train1', 120, 180));
test('mur des données entre 3 et 7 h', () => within('wall', 180, 420));
// Les entraînements sans achat restants sont des parties de 2 à 3 min (avant : 8 sur 15, dès la 1re heure).
test('la plupart des entraînements du début achètent quelque chose', () => assert.ok(r.emptyTrains <= 6, `${r.emptyTrains} entraînements sans achat`));
test('pas d\'emballement : jamais plus de 3 améliorations d\'un coup', () => {
  const byT = {};
  r.events.filter(e => e.kind === 'upg').forEach(e => { byT[e.t] = (byT[e.t] || 0) + 1; });
  assert.ok(Math.max(0, ...Object.values(byT)) <= 3);
});
