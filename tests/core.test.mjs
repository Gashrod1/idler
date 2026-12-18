// Tests de fumée de la logique du jeu (node --test).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/core.js';

const C = globalThis.IdleCore;

test('une partie neuve démarre avec 10 FLOP et 4 couches', () => {
  const s = C.fresh();
  assert.ok(s.c.eq(10));
  assert.equal(C.unlocked(s), 4);
});

test('acheter un neurone produit du calcul', () => {
  const s = C.fresh();
  assert.equal(C.buyTier(s, 0, false), 1);
  assert.ok(s.c.eq(0));
  for (let i = 0; i < 100; i++) C.tick(s, 0.1);
  assert.ok(s.c.gt(0));
});

test('une couche verrouillée ne s\'achète pas', () => {
  const s = C.fresh();
  s.c = new C.Decimal(1e30);
  assert.equal(C.buyTier(s, 5, true), 0);
});

test('l\'entraînement donne des Paramètres et remet à zéro', () => {
  const s = C.fresh();
  s.c = C.TRAIN_AT.mul(1e20);
  const g = C.train(s);
  assert.ok(g.gte(1));
  assert.ok(s.P.eq(g));
  assert.equal(s.trains, 1);
  assert.ok(s.c.eq(10));
});

test('dix minutes de jeu automatique restent finies', () => {
  const s = C.fresh();
  for (let i = 0; i < 6000; i++) {
    C.tick(s, 0.1);
    C.buyClock(s, true);
    for (let k = 7; k >= 0; k--) C.buyTier(s, k, true);
    if (C.canLevel(s)) C.levelUp(s);
  }
  assert.ok(Number.isFinite(s.c.log10()));
  assert.ok(s.best.gt(1e6));
});

test('les quantités dépassent 1e308 sans devenir infinies', () => {
  const s = C.fresh();
  s.lvl = 4;
  s.t[7].a = new C.Decimal('1e300');
  s.t[6].a = new C.Decimal('1e300');
  C.tick(s, 1e20);
  assert.ok(s.t[6].a.gt('1e308'));
  assert.ok(Number.isFinite(s.t[6].a.log10()));
});

test('le calcul est plafonné au mur des données', () => {
  const s = C.fresh();
  s.t[0].a = new C.Decimal('1e400');
  C.tick(s, 1);
  assert.ok(s.c.eq(C.WALL));
});

test('une sauvegarde v1 (nombres) est relue en Decimal', () => {
  const v1 = { v: 1, c: 1.5e50, best: 2e60, P: 7, Ptot: 12, t: [{ a: 3e40, b: 25 }], lvl: 3 };
  const s = C.revive(Object.assign(C.fresh(), JSON.parse(JSON.stringify(v1))));
  assert.ok(s.c.eq(1.5e50));
  assert.ok(s.P.eq(7));
  assert.equal(s.t[0].b, 25);
  assert.ok(s.t[0].a.eq(3e40));
  assert.ok(s.t[7].a.eq(0));
  assert.equal(s.v, 2);
});

test('une sauvegarde v2 fait l\'aller-retour JSON', () => {
  const s = C.fresh();
  s.c = new C.Decimal('4.2e512'); s.Ptot = new C.Decimal('1e320');
  const back = C.revive(Object.assign(C.fresh(), JSON.parse(JSON.stringify(s))));
  assert.ok(back.c.eq(s.c));
  assert.ok(back.Ptot.eq(s.Ptot));
});

// ---------- Contrats ----------
function withContracts() {
  const s = C.fresh();
  s.c = new C.Decimal('1e31'); s.best = s.c; s.rb = s.c;
  for (let i = 0; i < 4; i++) { s.play += 60; C.tick(s, 0); } // ouvre le tableau et mesure la vitesse
  return s;
}

test('les contrats s\'ouvrent à 1e30 avec trois offres', () => {
  const s = C.fresh();
  C.tick(s, 0);
  assert.equal(s.ctr.on, false);
  const t = withContracts();
  assert.equal(t.ctr.on, true);
  assert.equal(t.ctr.board.length, 3);
});

test('un contrat réussi donne +15 % de production et quitte le tableau', () => {
  const s = withContracts();
  const before = C.globalMult(s);
  assert.ok(C.acceptCtr(s, 0));
  s.c = s.ctr.act.goal.mul(10);
  C.tick(s, 0);
  assert.equal(s.ctr.rep, 1);
  assert.equal(s.ctr.act, null);
  assert.equal(s.ctr.board.length, 2);
  assert.ok(Math.abs(C.globalMult(s).div(before).toNumber() - 1.15) < 1e-9);
});

test('un contrat sans horloge bloque l\'horloge, un entraînement l\'annule', () => {
  const s = withContracts();
  const o = { k: 9, who: 'test', rule: 'noclock', f: 1, min: 10 };
  s.ctr.board.push(o);
  assert.ok(C.acceptCtr(s, 9));
  s.c = new C.Decimal('1e40');
  assert.equal(C.buyClock(s, true), 0);
  s.c = new C.Decimal('1e120');
  C.train(s);
  assert.equal(s.ctr.act, null);
});

test('un contrat raté libère la place sans réputation', () => {
  const s = withContracts();
  assert.ok(C.acceptCtr(s, 1));
  s.play += 16 * 60; C.tick(s, 0);
  assert.equal(s.ctr.act, null);
  assert.equal(s.ctr.rep, 0);
  assert.equal(s.ctr.last.ok, false);
});

// ---------- Élagage ----------
test('l\'élagage renforce les Sphères et vide les couches 1 à 7', () => {
  const s = C.fresh();
  s.lvl = 4; s.best = new C.Decimal('1e61'); C.tick(s, 0);
  assert.equal(s.sacOn, true);
  s.t[0].a = new C.Decimal('1e40'); s.t[3].a = new C.Decimal('1e10'); s.t[7].a = new C.Decimal(5); s.t[7].b = 5;
  assert.ok(C.canSac(s));
  const before = C.tierMult(s, 7);
  assert.ok(C.sacrifice(s));
  assert.ok(s.sac.eq(16)); // (40 / 10)²
  assert.ok(s.t[0].a.eq(0) && s.t[3].a.eq(0) && s.t[7].a.eq(5));
  assert.ok(C.tierMult(s, 7).div(before).eq(16));
  assert.equal(C.canSac(s), false); // pas de gain tant que les Neurones n'ont pas dépassé 1e40
});

test('l\'entraînement remet l\'élagage à ×1', () => {
  const s = C.fresh();
  s.sac = new C.Decimal(50); s.c = new C.Decimal('1e120');
  C.train(s);
  assert.ok(s.sac.eq(1));
});
