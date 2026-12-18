// Garde-fou du rythme : le joueur automatique doit passer les jalons dans leur fourchette.
// Ces fourchettes décrivent l'équilibrage actuel ; elles changent avec chaque étape du plan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulate, fmtTime } from '../tools/sim.mjs';

const r = simulate({ hours: 4 });
const within = (key, lo, hi) => {
  const v = r.ms[key];
  assert.ok(v !== undefined, `${key} jamais atteint`);
  assert.ok(v >= lo * 60 && v <= hi * 60, `${key} à ${fmtTime(v)}, attendu entre ${lo} et ${hi} min`);
};

test('premier niveau d\'intelligence', () => within('lvl1', 3, 7));
test('premier entraînement', () => within('train1', 20, 30));
test('mur des données', () => within('wall', 90, 150));
