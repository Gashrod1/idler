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
